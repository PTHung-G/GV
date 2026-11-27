import { NextResponse } from 'next/server';
import { getSubjectTree, queryCuratedQuestions } from '@/lib/server/curated-bank';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const subject = url.searchParams.get('subject')?.trim() || '';
  if (!subject) {
    return NextResponse.json({ total: 0, page: 1, pageSize: 20, items: [] });
  }
  const diffRaw = url.searchParams.get('difficulty');
  const includeTree = url.searchParams.get('includeTree') === '1';
  const result = queryCuratedQuestions({
    subject,
    node: url.searchParams.get('node') ?? undefined,
    q: url.searchParams.get('q') ?? undefined,
    type: url.searchParams.get('type') ?? undefined,
    cognitive: url.searchParams.get('cognitive') ?? undefined,
    difficulty: diffRaw ? Number(diffRaw) : null,
    hasFigure: url.searchParams.get('hasFigure') === '1',
    page: Number(url.searchParams.get('page') ?? 1) || 1,
    pageSize: Number(url.searchParams.get('pageSize') ?? 20) || 20,
  });
  return NextResponse.json(
    { ...result, ...(includeTree ? { tree: getSubjectTree(subject) } : {}) },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
