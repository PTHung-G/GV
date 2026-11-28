import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { isDatabaseConfigured } from '@/lib/server/db';
import { jsonError } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { complete } from '@/lib/server/model';
import { errorBody, newRequestId } from '@/lib/server/chat-exam-types';
import { withAiUsageContext } from '@/lib/server/credits';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const SYSTEM = `[editor-autocomplete] Bạn là trợ lý viết nối tiếp trực tiếp trên dòng (inline ghost-text) cho giáo viên Việt Nam đang soạn đề thi.

Quy tắc nghiêm ngặt:
- Dựa vào phần cuối đoạn văn giáo viên đang gõ dở, viết phần NỐI TIẾP tự nhiên (1-2 câu hoặc các phương án còn thiếu A/B/C/D, hoặc ý a/b/c/d, hoặc bước giải tiếp theo).
- KHÔNG lặp lại những chữ giáo viên đã gõ.
- Dùng ký hiệu toán LaTeX gọn gàng bằng $...$ khi có công thức; KHÔNG bọc thẻ HTML hay markdown fence.
- Ngắn gọn (tối đa ~180 ký tự), văn phong chuẩn đề thi Việt Nam.
Chỉ trả về JSON một dòng: {"suggestion":"..."}`;

export async function POST(req: NextRequest) {
  const requestId = newRequestId();
  try {
    let userId: string | null = null;
    if (isDatabaseConfigured()) {
      const user = await requireUser();
      userId = user.id;
      enforceRateLimit('editor-autocomplete', user.id, 60, 60_000);
    }

    let body: {
      examTitle?: string;
      currentBlockText?: string;
      precedingContext?: string;
      variant?: number;
    };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        errorBody(400, 'Dữ liệu yêu cầu không hợp lệ.', 'invalid_json', requestId),
        { status: 400 },
      );
    }

    const current = (body.currentBlockText ?? '').trim();
    if (current.length < 6) {
      return NextResponse.json({ suggestion: '' });
    }

    const prompt = [
      body.examTitle ? `Tiêu đề đề: ${body.examTitle.trim()}` : '',
      body.precedingContext ? `Ngữ cảnh ngay trước:\n${body.precedingContext.slice(-450)}` : '',
      `Biến thể gợi ý: ${Number(body.variant ?? 0)}`,
      `Đoạn đang gõ dở (cần viết nối tiếp ngay sau chữ cuối cùng): ${current.slice(-300)}`,
    ]
      .filter(Boolean)
      .join('\n');

    const { text } = await withAiUsageContext(
      { userId, feature: 'autocomplete', endpoint: '/api/editor/autocomplete' },
      () =>
        complete({
          signal: req.signal,
          maxTokens: 600,
          reasoning: 'fast',
          json: true,
          messages: [
            { role: 'system', content: SYSTEM },
            { role: 'user', content: prompt },
          ],
        }),
    );

    const suggestion = parseSuggestion(text);
    return NextResponse.json({ suggestion });
  } catch (err) {
    return jsonError(err);
  }
}

function parseSuggestion(raw: string): string {
  const cleaned = raw.replace(/```[a-z]*\n?/gi, '').trim();
  const candidates = [cleaned];
  const s = cleaned.indexOf('{');
  const e = cleaned.lastIndexOf('}');
  if (s >= 0 && e > s) candidates.push(cleaned.slice(s, e + 1));
  for (const c of candidates) {
    try {
      const parsed = JSON.parse(c) as { suggestion?: unknown };
      if (typeof parsed.suggestion === 'string') {
        return parsed.suggestion.replace(/<\/?[^>]+>/g, '').slice(0, 280);
      }
    } catch {
      continue;
    }
  }
  return '';
}
