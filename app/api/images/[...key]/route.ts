import { NextRequest, NextResponse } from 'next/server';
import { getObject } from '@/lib/server/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ key: string[] }> },
) {
  try {
    const { key } = await context.params;
    const joined = (key ?? []).join('/');
    // Only allow serving AI-generated exam illustrations from this route.
    if (!joined.startsWith('generated-images/')) {
      return NextResponse.json({ error: 'Không có quyền truy cập tệp này.' }, { status: 403 });
    }
    const buf = await getObject(joined);
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        'content-type': 'image/png',
        'cache-control': 'public, max-age=31536000, immutable',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Không tìm thấy hình ảnh.' }, { status: 404 });
  }
}
