import { NextRequest, NextResponse } from 'next/server';
import { currentUser, requireUser } from '@/lib/server/auth';
import { isDatabaseConfigured, queryOne } from '@/lib/server/db';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';
import { DEFAULT_SETTINGS_DOC_ID, normalizeDocSettings } from '@/lib/doc-settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Row = { settings: Record<string, unknown> | null };

function sanitizeDocId(raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value || value.length > 128 || /[\s\\/]/.test(value)) {
    throw new HttpError(400, 'Mã tài liệu không hợp lệ.', 'invalid_doc_id');
  }
  return value;
}

export async function GET(req: NextRequest) {
  try {
    if (!isDatabaseConfigured()) {
      return NextResponse.json({ settings: null, source: 'none' }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const user = await currentUser();
    if (!user) {
      return NextResponse.json({ settings: null, source: 'anon' }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const docIdParam = req.nextUrl.searchParams.get('docId');
    const defaultRow = await queryOne<Row>(
      `select settings from user_doc_settings where owner_id = $1 and doc_id = $2`,
      [user.id, DEFAULT_SETTINGS_DOC_ID],
    );
    const docRow = docIdParam && docIdParam !== DEFAULT_SETTINGS_DOC_ID
      ? await queryOne<Row>(
          `select settings from user_doc_settings where owner_id = $1 and doc_id = $2`,
          [user.id, sanitizeDocId(docIdParam)],
        )
      : null;

    if (!defaultRow?.settings && !docRow?.settings) {
      return NextResponse.json({ settings: null, source: 'empty' }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const merged = normalizeDocSettings({
      ...(defaultRow?.settings ?? {}),
      ...(docRow?.settings ?? {}),
    });
    return NextResponse.json(
      { settings: merged, source: docRow?.settings ? 'document' : 'default' },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(req: NextRequest) {
  try {
    requireDatabase();
    const user = await requireUser();
    const body = await readJson<{ docId?: unknown; settings?: unknown; saveAsDefault?: unknown }>(req);
    if (!body || typeof body !== 'object' || !body.settings || typeof body.settings !== 'object') {
      throw new HttpError(400, 'Dữ liệu thiết lập không hợp lệ.', 'invalid_settings');
    }
    const docId = body.docId ? sanitizeDocId(body.docId) : DEFAULT_SETTINGS_DOC_ID;
    const normalized = normalizeDocSettings(body.settings as Record<string, unknown>);
    const json = JSON.stringify(normalized);

    await queryOne(
      `insert into user_doc_settings (owner_id, doc_id, settings, updated_at)
       values ($1, $2, $3::jsonb, now())
       on conflict (owner_id, doc_id)
       do update set settings = excluded.settings, updated_at = now()`,
      [user.id, docId, json],
    );

    if (body.saveAsDefault === true && docId !== DEFAULT_SETTINGS_DOC_ID) {
      await queryOne(
        `insert into user_doc_settings (owner_id, doc_id, settings, updated_at)
         values ($1, $2, $3::jsonb, now())
         on conflict (owner_id, doc_id)
         do update set settings = excluded.settings, updated_at = now()`,
        [user.id, DEFAULT_SETTINGS_DOC_ID, json],
      );
    }

    return NextResponse.json({ success: true, settings: normalized });
  } catch (error) {
    return jsonError(error);
  }
}
