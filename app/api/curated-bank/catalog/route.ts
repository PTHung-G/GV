import { NextResponse } from 'next/server';
import { getCuratedCatalog, getSubjectTree } from '@/lib/server/curated-bank';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const subject = url.searchParams.get('subject')?.trim();
  const catalog = getCuratedCatalog();
  const tree = subject ? getSubjectTree(subject) : null;
  return NextResponse.json(
    { ...catalog, catalog, ...(subject ? { tree } : {}) },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
