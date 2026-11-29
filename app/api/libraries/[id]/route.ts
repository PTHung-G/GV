import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { jsonError, requireDatabase } from '@/lib/server/http';
import {
  deleteUserLibraryFile,
  getUserLibraryFileDetail,
  updateUserLibraryFile,
} from '@/lib/server/file-library';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    requireDatabase();
    const user = await requireUser();
    const { id } = await context.params;
    const file = await getUserLibraryFileDetail(user.id, id);
    if (!file) return NextResponse.json({ error: 'Không tìm thấy tài liệu.' }, { status: 404 });
    return NextResponse.json({ file }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    requireDatabase();
    const user = await requireUser();
    const { id } = await context.params;
    const body = (await req.json()) as { title?: string; folder?: string; subject?: string };
    const ok = await updateUserLibraryFile(user.id, id, body);
    if (!ok) return NextResponse.json({ error: 'Không tìm thấy tài liệu.' }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    requireDatabase();
    const user = await requireUser();
    const { id } = await context.params;
    const ok = await deleteUserLibraryFile(user.id, id);
    if (!ok) return NextResponse.json({ error: 'Không tìm thấy tài liệu.' }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (err) {
    return jsonError(err);
  }
}
