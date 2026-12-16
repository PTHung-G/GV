import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { chromium, type Browser } from '@playwright/test';
import { parse, serialize, type DefaultTreeAdapterMap } from 'parse5';
import { BASE_PATH } from '@/lib/api-url';
import { GENERATED_IMAGE_KEY, GENERATED_IMAGE_PREFIX } from '@/lib/generated-image';
import { currentUser } from '@/lib/server/auth';
import { resolveCuratedFigureAsset } from '@/lib/server/curated-bank';
import { HttpError, jsonError, readJson } from '@/lib/server/http';
import { Semaphore, enforceRateLimit } from '@/lib/server/rate-limit';
import { getObject } from '@/lib/server/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const pdfSemaphore = new Semaphore(2, { maxQueue: 24, timeoutMs: 45_000 });
const BROWSER_IDLE_MS = 180_000;
const MAX_JOBS_PER_BROWSER = 40;
const MAX_PDF_CACHE_ITEMS = 20;
const PDF_CACHE_TTL_MS = 10 * 60_000;

let cachedBrowser: Browser | null = null;
let browserLaunchPromise: Promise<Browser> | null = null;
let activeJobs = 0;
let browserJobs = 0;
let recyclePending = false;
let browserIdleTimer: ReturnType<typeof setTimeout> | null = null;

const pdfCache = new Map<string, { bytes: Uint8Array; expiresAt: number }>();

function getCachedPdf(hash: string): Uint8Array | null {
  const entry = pdfCache.get(hash);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    pdfCache.delete(hash);
    return null;
  }
  // Refresh LRU order
  pdfCache.delete(hash);
  pdfCache.set(hash, entry);
  return entry.bytes;
}

function setCachedPdf(hash: string, bytes: Uint8Array) {
  if (bytes.byteLength > 8_000_000) return; // Don't pin huge PDFs in memory
  if (pdfCache.has(hash)) pdfCache.delete(hash);
  pdfCache.set(hash, { bytes, expiresAt: Date.now() + PDF_CACHE_TTL_MS });
  while (pdfCache.size > MAX_PDF_CACHE_ITEMS) {
    const oldestKey = pdfCache.keys().next().value;
    if (oldestKey === undefined) break;
    pdfCache.delete(oldestKey);
  }
}

async function closeCachedBrowser() {
  if (browserIdleTimer) {
    clearTimeout(browserIdleTimer);
    browserIdleTimer = null;
  }
  if (activeJobs > 0) {
    recyclePending = true;
    return;
  }
  const b = cachedBrowser;
  cachedBrowser = null;
  browserJobs = 0;
  recyclePending = false;
  if (b) {
    await b.close().catch(() => {});
  }
}

function scheduleBrowserIdleClose() {
  if (activeJobs > 0) return;
  if (recyclePending) {
    void closeCachedBrowser();
    return;
  }
  if (browserIdleTimer) clearTimeout(browserIdleTimer);
  browserIdleTimer = setTimeout(() => {
    void closeCachedBrowser();
  }, BROWSER_IDLE_MS);
  browserIdleTimer.unref?.();
}

// Intercepted inside Chromium. This origin has no upstream HTTP server.
const PRINT_URL = new URL('https://print.invalid/');
const PRINT_CSP = "default-src 'none'; base-uri 'none'; form-action 'none'; img-src 'self' data:; style-src 'unsafe-inline'";
const NON_PRINT_TAGS = new Set([
  'base', 'meta', 'link', 'script', 'noscript', 'template', 'iframe', 'frame', 'frameset',
  'object', 'embed', 'applet', 'audio', 'video', 'source', 'track', 'foreignobject',
]);
const CURATED_IMAGE_TYPES = new Map([
  ['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'], ['.gif', 'image/gif'], ['.svg', 'image/svg+xml'],
]);
const CURATED_IMAGE_PREFIX = '/api/curated-bank/assets/';

async function getBrowser(): Promise<Browser> {
  if (browserIdleTimer) {
    clearTimeout(browserIdleTimer);
    browserIdleTimer = null;
  }
  if (cachedBrowser && cachedBrowser.isConnected()) {
    if (browserJobs >= MAX_JOBS_PER_BROWSER) {
      if (activeJobs === 0) {
        await closeCachedBrowser();
      } else {
        recyclePending = true;
        return cachedBrowser;
      }
    } else {
      return cachedBrowser;
    }
  }
  if (!browserLaunchPromise) {
    browserLaunchPromise = chromium
      .launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
      })
      .then((b) => {
        cachedBrowser = b;
        browserJobs = 0;
        recyclePending = false;
        browserLaunchPromise = null;
        return b;
      })
      .catch((err) => {
        browserLaunchPromise = null;
        throw err;
      });
  }
  return browserLaunchPromise;
}

function safeFileName(title: string): string {
  const ascii = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return (ascii || 'tai-lieu-a4') + '.pdf';
}

function printImagePath(pathname: string): string {
  // Older documents store root-relative paths even on subpath installations.
  return BASE_PATH && pathname.startsWith(`${BASE_PATH}/`) ? pathname.slice(BASE_PATH.length) : pathname;
}

function canLoadPrintImage(pathname: string): boolean {
  return pathname.startsWith(CURATED_IMAGE_PREFIX) || (
    pathname.startsWith(GENERATED_IMAGE_PREFIX) && GENERATED_IMAGE_KEY.test(pathname.slice(GENERATED_IMAGE_PREFIX.length))
  );
}

function preparePrintHtml(html: string, requestOrigin: string): string {
  const doc = parse(html, { scriptingEnabled: false });
  const clean = (parent: DefaultTreeAdapterMap['parentNode']) => {
    parent.childNodes = parent.childNodes.filter((node) => {
      if (!('tagName' in node)) return true;
      const tag = node.tagName.toLowerCase();
      // Remove browser resource hints and navigation before handing HTML to Chromium.
      if (NON_PRINT_TAGS.has(tag)) return false;
      node.attrs = node.attrs.filter(({ name, value }) => {
        if (name.startsWith('on') || ['srcset', 'ping', 'background'].includes(name)) return false;
        if (name === 'href') return /^(use|textpath)$/.test(tag) && value.startsWith('#');
        return name !== 'src' || tag === 'img';
      });
      if (tag === 'img') {
        const src = node.attrs.find(({ name }) => name === 'src');
        if (!src) return false;
        if (!/^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(src.value)) {
          const url = URL.parse(src.value, requestOrigin);
          if (url?.origin !== requestOrigin || url.search || !canLoadPrintImage(printImagePath(url.pathname))) return false;
          src.value = url.pathname;
        }
        node.attrs = node.attrs.filter(({ name }) => name !== 'loading');
      }
      clean(node);
      return true;
    });
  };
  clean(doc);
  return serialize(doc);
}

function sniffImageMime(buf: Buffer | Uint8Array): string {
  const sig = Buffer.from(buf.subarray(0, 12)).toString('hex');
  if (sig.startsWith('ffd8ff')) return 'image/jpeg';
  if (/^52494646[\da-f]{8}57454250/.test(sig)) return 'image/webp';
  if (/^474946383[79]61/.test(sig)) return 'image/gif';
  return 'image/png';
}

async function loadPrintImage(pathname: string) {
  const assetPath = printImagePath(pathname);
  if (!canLoadPrintImage(assetPath)) return null;
  if (assetPath.startsWith(CURATED_IMAGE_PREFIX)) {
    const file = resolveCuratedFigureAsset(assetPath.slice(CURATED_IMAGE_PREFIX.length).split('/'));
    const contentType = file ? CURATED_IMAGE_TYPES.get(path.extname(file).toLowerCase()) : undefined;
    return file && contentType ? { body: await readFile(file), contentType } : null;
  }
  const body = await getObject(assetPath.slice(GENERATED_IMAGE_PREFIX.length));
  return { body, contentType: sniffImageMime(body) };
}

export async function POST(req: NextRequest) {
  try {
    const contentLength = Number(req.headers.get('content-length') ?? '0');
    if (contentLength > 2_800_000) {
      throw new HttpError(413, 'Nội dung tài liệu quá lớn để xuất PDF.', 'payload_too_large');
    }
    const user = await currentUser().catch(() => null);
    const ip =
      req.headers.get('cf-connecting-ip')?.trim() ||
      req.headers.get('x-real-ip')?.trim() ||
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'unknown';
    enforceRateLimit('editor-export-pdf', user?.id ?? `ip:${ip}`, user ? 60 : 20, 60_000);

    const body = await readJson<{
      html?: unknown;
      title?: unknown;
      showPageNumbers?: unknown;
      footerPrefix?: unknown;
      fontFamily?: unknown;
    }>(req);
    const rawHtml = typeof body.html === 'string' ? body.html.trim() : '';
    const title = typeof body.title === 'string' ? body.title.trim() : 'tai-lieu-a4';
    const showPageNumbers = body.showPageNumbers === true;
    const footerPrefix =
      typeof body.footerPrefix === 'string' ? body.footerPrefix.trim().slice(0, 60) : '';
    const rawFont = typeof body.fontFamily === 'string' ? body.fontFamily.trim().slice(0, 80) : '';
    const footerFont = /^[A-Za-z0-9 ,'-]+$/.test(rawFont)
      ? rawFont
      : "'Times New Roman', Times, serif";
    if (!rawHtml) {
      throw new HttpError(400, 'Không có nội dung HTML để xuất PDF.', 'empty_html');
    }
    if (rawHtml.length > 2_500_000) {
      throw new HttpError(413, 'Nội dung tài liệu quá lớn để xuất PDF.', 'payload_too_large');
    }

    // Behind a reverse proxy Next may see the internal host. The browser origin
    // is used only to strip same-origin image URLs down to allowlisted local paths.
    const browserOrigin = URL.parse(req.headers.get('origin') ?? '');
    const documentOrigin = browserOrigin && /^https?:$/.test(browserOrigin.protocol)
      ? browserOrigin.origin
      : req.nextUrl.origin;
    const fullHtml = preparePrintHtml(rawHtml, documentOrigin);
    const cacheKey = createHash('sha256')
      .update(fullHtml)
      .update(JSON.stringify({ showPageNumbers, footerPrefix, footerFont }))
      .digest('hex');
    const cached = getCachedPdf(cacheKey);
    const filename = safeFileName(title);
    if (cached) {
      return new NextResponse(new Uint8Array(cached), {
        status: 200,
        headers: {
          'content-type': 'application/pdf',
          'content-disposition': `attachment; filename="${filename}"`,
          'cache-control': 'no-store',
          'x-pdf-cache': 'HIT',
        },
      });
    }

    const pdfBuffer = await pdfSemaphore.run(async () => {
      activeJobs += 1;
      try {
        const browser = await getBrowser();
        browserJobs += 1;
        const context = await browser.newContext({
          javaScriptEnabled: false,
          serviceWorkers: 'block',
          acceptDownloads: false,
        });
        try {
          const page = await context.newPage();
          await context.route('**/*', async (route) => {
            const request = route.request();
            if (request.isNavigationRequest() && request.url() === PRINT_URL.href && request.frame() === page.mainFrame()) {
              return route.fulfill({
                contentType: 'text/html; charset=utf-8',
                headers: { 'content-security-policy': PRINT_CSP, 'x-dns-prefetch-control': 'off' },
                body: fullHtml,
              });
            }
            const url = new URL(request.url());
            if (request.method() === 'GET' && request.resourceType() === 'image' && url.origin === PRINT_URL.origin && !url.search) {
              const image = await loadPrintImage(url.pathname).catch(() => null);
              if (image) return route.fulfill(image);
            }
            return route.abort('blockedbyclient');
          });
          await page.emulateMedia({ media: 'print' });
          await page.goto(PRINT_URL.href, { waitUntil: 'load', timeout: 20_000 });
          const escFooter = (s: string) =>
            s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
          const prefixHtml = footerPrefix ? `${escFooter(footerPrefix)} — ` : '';
          const safeFontAttr = escFooter(footerFont);
          return await page.pdf({
            format: 'A4',
            printBackground: true,
            preferCSSPageSize: true,
            ...(showPageNumbers
              ? {
                  displayHeaderFooter: true,
                  headerTemplate: '<div></div>',
                  footerTemplate: `<div style="width:100%;font-size:9pt;font-family:${safeFontAttr};color:#333;text-align:center;padding:0 15mm 3mm;">${prefixHtml}Trang <span class="pageNumber"></span> / <span class="totalPages"></span></div>`,
                }
              : {}),
          });
        } finally {
          await context.close().catch(() => {});
        }
      } finally {
        activeJobs = Math.max(0, activeJobs - 1);
        scheduleBrowserIdleClose();
      }
    });

    const bytes = new Uint8Array(pdfBuffer);
    setCachedPdf(cacheKey, bytes);
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': `attachment; filename="${filename}"`,
        'cache-control': 'no-store',
        'x-pdf-cache': 'MISS',
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
