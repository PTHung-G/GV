import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { query, queryOne } from '@/lib/server/db';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type VersionRow = {
  id: string;
  title: string;
  content: string;
  label: string;
  created_at: string;
};

const MAX_VERSIONS_PER_DOC = 40;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireDatabase();
    const user = await requireUser();
    const { id } = await params;
    const docId = id.trim().slice(0, 128);
    if (!docId) throw new HttpError(400, 'Thiếu mã tài liệu.', 'missing_doc_id');
    const rows = await query<VersionRow>(
      `select id, title, content, label, created_at
       from document_versions
       where owner_id = $1 and doc_id = $2
       order by created_at desc
       limit 20`,
      [user.id, docId],
    );
    return NextResponse.json(
      {
        versions: rows.map((r) => ({
          id: r.id,
          title: r.title,
          content: r.content,
          label: r.label,
          createdAt: r.created_at,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireDatabase();
    const user = await requireUser();
    enforceRateLimit('doc-versions', user.id, 30, 60_000);
    const { id } = await params;
    if (!id.trim() || id.length > 128) throw new HttpError(400, 'Mã tài liệu không hợp lệ.', 'invalid_doc_id');
    const body = await readJson<{ title?: unknown; content?: unknown; label?: unknown }>(req);
    const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 240) : 'Đề thi';
    const content = typeof body?.content === 'string' ? body.content : '';
    const label = typeof body?.label === 'string' ? body.label.trim().slice(0, 120) : '';
    if (!content.trim() || content.length > 2_000_000) {
      throw new HttpError(400, 'Nội dung phiên bản không hợp lệ.', 'invalid_version');
    }

    // Deduplicate against the immediately preceding snapshot if identical content & label is empty.
    const latest = await queryOne<{ id: string; content: string; title: string; label: string; created_at: string }>(
      `select id, title, content, label, created_at
       from document_versions
       where owner_id = $1 and doc_id = $2
       order by created_at desc
       limit 1`,
      [user.id, id],
    );
    if (latest && latest.content === content && latest.title === title && (!label || latest.label === label)) {
      return NextResponse.json({
        version: {
          id: latest.id,
          title: latest.title,
          content: latest.content,
          label: latest.label,
          createdAt: latest.created_at,
        },
        deduplicated: true,
      });
    }

    const inserted = await queryOne<VersionRow>(
      `insert into document_versions (owner_id, doc_id, title, content, label)
       values ($1, $2, $3, $4, $5)
       returning id, title, content, label, created_at`,
      [user.id, id, title, content, label],
    );

    // Prune oldest snapshots past cap.
    await query(
      `delete from document_versions
       where id in (
         select id from document_versions
         where owner_id = $1 and doc_id = $2
         order by created_at desc
         offset $3
       )`,
      [user.id, id, MAX_VERSIONS_PER_DOC],
    );

    return NextResponse.json({
      version: inserted
        ? {
            id: inserted.id,
            title: inserted.title,
            content: inserted.content,
            label: inserted.label,
            createdAt: inserted.created_at,
          }
        : null,
    });
  } catch (error) {
    return jsonError(error);
  }
}
