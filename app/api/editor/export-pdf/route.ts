import { NextRequest, NextResponse } from 'next/server';
import { chromium, type Browser } from '@playwright/test';
import { currentUser } from '@/lib/server/auth';
import { HttpError, jsonError, readJson } from '@/lib/server/http';
import { Semaphore, enforceRateLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const pdfSemaphore = new Semaphore(2);
let cachedBrowser: Browser | null = null;

async function getBrowser(): Promise<Browser> {
  if (cachedBrowser && cachedBrowser.isConnected()) {
    return cachedBrowser;
  }
  cachedBrowser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  return cachedBrowser;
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

function injectBaseHref(html: string, origin: string): string {
  if (/<base\b/i.test(html)) return html;
  const baseTag = `<base href="${origin.replace(/\/+$/, '')}/" />`;
  if (/<head\b[^>]*>/i.test(html)) {
    return html.replace(/<head\b[^>]*>/i, (m) => `${m}\n${baseTag}`);
  }
  return `<!doctype html><html><head>${baseTag}</head><body>${html}</body></html>`;
}

export async function POST(req: NextRequest) {
  try {
    const user = await currentUser().catch(() => null);
    const ip =
      req.headers.get('x-real-ip') ||
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'unknown';
    enforceRateLimit('editor-export-pdf', user?.id ?? `ip:${ip}`, 15, 60_000);

    const body = await readJson<{ html?: unknown; title?: unknown }>(req);
    const rawHtml = typeof body.html === 'string' ? body.html.trim() : '';
    const title = typeof body.title === 'string' ? body.title.trim() : 'tai-lieu-a4';
    if (!rawHtml) {
      throw new HttpError(400, 'Không có nội dung HTML để xuất PDF.', 'empty_html');
    }
    if (rawHtml.length > 2_500_000) {
      throw new HttpError(413, 'Nội dung tài liệu quá lớn để xuất PDF.', 'payload_too_large');
    }

    const port = process.env.PORT?.trim() || '3000';
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.trim() || '';
    const localOrigin = `http://127.0.0.1:${port}${basePath}`;
    const fullHtml = injectBaseHref(rawHtml, localOrigin);
    const cookieHeader = req.headers.get('cookie') ?? '';

    const pdfBuffer = await pdfSemaphore.run(async () => {
      const browser = await getBrowser();
      const context = await browser.newContext({
        extraHTTPHeaders: cookieHeader ? { cookie: cookieHeader } : undefined,
      });
      try {
        const page = await context.newPage();
        await page.setContent(fullHtml, { waitUntil: 'networkidle', timeout: 20_000 }).catch(async () => {
          await page.waitForLoadState('domcontentloaded').catch(() => {});
        });
        await page.emulateMedia({ media: 'print' });
        return await page.pdf({
          format: 'A4',
          printBackground: true,
          preferCSSPageSize: true,
        });
      } finally {
        await context.close();
      }
    });

    const filename = safeFileName(title);
    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': `attachment; filename="${filename}"`,
        'cache-control': 'no-store',
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
