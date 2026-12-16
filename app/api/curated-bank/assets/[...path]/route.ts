import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { resolveCuratedFigureAsset } from '@/lib/server/curated-bank';

export const runtime = 'nodejs';

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  try {
    const { path: segments } = await context.params;
    const abs = resolveCuratedFigureAsset(segments ?? []);
    if (!abs) {
      return new NextResponse('Not found', { status: 404 });
    }
    const ext = path.extname(abs).toLowerCase();
    const contentType = MIME[ext] ?? 'application/octet-stream';
    const buf = await readFile(abs);
    const headers: Record<string, string> = {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=86400, immutable',
      'X-Content-Type-Options': 'nosniff',
    };
    if (ext === '.svg') {
      headers['Content-Security-Policy'] = 'sandbox';
    }
    return new NextResponse(buf, { status: 200, headers });
  } catch {
    return new NextResponse('Not found', { status: 404 });
  }
}
