import { NextResponse } from 'next/server';
import { currentUser, requireUser } from '@/lib/server/auth';
import { isDatabaseConfigured, query, queryOne } from '@/lib/server/db';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    if (!isDatabaseConfigured()) {
      return NextResponse.json({ slugs: [] });
    }
    const user = await currentUser();
    if (!user) return NextResponse.json({ slugs: [] });
    const rows = await query<{ exam_slug: string }>(
      `select exam_slug from community_exam_bookmarks where owner_id = $1 order by created_at desc`,
      [user.id],
    );
    return NextResponse.json({ slugs: rows.map((r) => r.exam_slug) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(req: Request) {
  try {
    requireDatabase();
    const user = await requireUser();
    const body = await readJson<{ slug?: string }>(req);
    const slug = typeof body?.slug === 'string' ? body.slug.trim().slice(0, 160) : '';
    if (!slug) throw new HttpError(400, 'Thiếu mã đề thi.', 'invalid_slug');

    const existing = await queryOne<{ exam_slug: string }>(
      `select exam_slug from community_exam_bookmarks where owner_id = $1 and exam_slug = $2`,
      [user.id, slug],
    );
    if (existing) {
      await query(
        `delete from community_exam_bookmarks where owner_id = $1 and exam_slug = $2`,
        [user.id, slug],
      );
      return NextResponse.json({ bookmarked: false, slug });
    }
    await query(
      `insert into community_exam_bookmarks (owner_id, exam_slug) values ($1, $2) on conflict do nothing`,
      [user.id, slug],
    );
    return NextResponse.json({ bookmarked: true, slug });
  } catch (error) {
    return jsonError(error);
  }
}
