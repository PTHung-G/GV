/**
 * POST /api/exam-matrices/generate — AI generates a structured ExamMatrix blueprint
 * (CV 7991, Thông tư 27, THPT 2025, or custom) from a teacher's description & topics.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { isDatabaseConfigured } from '@/lib/server/db';
import { HttpError, jsonError, readJson } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { assertSufficientCredits, withAiUsageContext } from '@/lib/server/credits';
import { completeWithRetry } from '@/lib/server/model';
import {
  matrixError,
  matrixForms,
  matrixLevels,
  type ExamMatrix,
  type SpecRow,
} from '@/lib/exam-matrix';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type Standard = 'cv7991' | 'thpt2025' | 'tt27' | 'custom';

function normalizeRows(raw: unknown[], standard: Standard): SpecRow[] {
  const allowedForms = new Set<string>(matrixForms);
  const allowedLevels = new Set<string>(matrixLevels);
  const defaultLevel: SpecRow['level'] = standard === 'tt27' ? 'Mức 1' : 'Nhận biết';
  const rows: SpecRow[] = [];
  const nextBySection = new Map<number, number>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const topic = String(r.topic ?? '').trim().slice(0, 200);
    const outcome = String(r.outcome ?? '').trim().slice(0, 800);
    if (!topic || !outcome) continue;

    const rawForm = String(r.form ?? 'Trắc nghiệm').trim();
    const form = (allowedForms.has(rawForm) ? rawForm : 'Trắc nghiệm') as SpecRow['form'];

    const rawLevel = String(r.level ?? defaultLevel).trim();
    const level = (allowedLevels.has(rawLevel) ? rawLevel : defaultLevel) as SpecRow['level'];

    const sectionRaw = Number(r.section);
    const section = Number.isInteger(sectionRaw) && sectionRaw >= 0 && sectionRaw <= 20 ? sectionRaw : 1;

    const rawFirst = Number(r.first);
    const rawLast = Number(r.last);
    const rawCount = Number(r.count);
    const count = Number.isInteger(rawCount) && rawCount >= 1
      ? rawCount
      : Number.isInteger(rawFirst) && Number.isInteger(rawLast) && rawLast >= rawFirst
        ? rawLast - rawFirst + 1
        : 1;

    const cursor = nextBySection.get(section) ?? 1;
    const first = cursor;
    const last = cursor + count - 1;
    nextBySection.set(section, last + 1);

    const ptsRaw = Number(r.points);
    const points = Number.isFinite(ptsRaw) && ptsRaw > 0 && ptsRaw <= 10
      ? Math.round(ptsRaw * 1000) / 1000
      : 0.5;

    rows.push({ section, first, last, points, topic, outcome, level, form });
  }
  return rows;
}

export async function POST(req: NextRequest) {
  try {
    let userId: string | null = null;
    if (isDatabaseConfigured()) {
      const user = await requireUser();
      userId = user.id;
      enforceRateLimit('exam-matrix-generate', user.id, 15, 60_000);
      await assertSufficientCredits(user.id, 'chat-exam-plan', '/api/exam-matrices/generate');
    }

    const body = await readJson<{
      title?: string;
      subject?: string;
      grade?: string;
      duration?: string;
      topics?: string;
      standard?: Standard;
      totalPoints?: number;
      notes?: string;
    }>(req);

    const subject = String(body?.subject ?? '').trim().slice(0, 80);
    const grade = String(body?.grade ?? '').trim().slice(0, 40);
    const topics = String(body?.topics ?? '').trim().slice(0, 1500);
    if (!subject || !grade || !topics) {
      throw new HttpError(400, 'Hãy nhập môn học, khối lớp và danh sách chủ đề/chương.', 'invalid_matrix_prompt');
    }

    const standard: Standard =
      body.standard === 'thpt2025' || body.standard === 'tt27' || body.standard === 'custom'
        ? body.standard
        : 'cv7991';
    const duration = String(body.duration ?? '45 phút').trim().slice(0, 40);
    const totalPoints =
      typeof body.totalPoints === 'number' && body.totalPoints >= 1 && body.totalPoints <= 100
        ? body.totalPoints
        : 10;
    const notes = String(body.notes ?? '').trim().slice(0, 600);
    const defaultTitle =
      String(body.title ?? '').trim().slice(0, 180) ||
      `Ma trận đề kiểm tra ${subject} lớp ${grade}`;

    const standardRule =
      standard === 'tt27'
        ? 'Theo Thông tư 27 (Tiểu học): dùng 3 mức độ "Mức 1" (40%), "Mức 2" (30%), "Mức 3" (30%).'
        : standard === 'thpt2025'
          ? 'Theo cấu trúc tốt nghiệp THPT 2025: Phần 1 = 12 câu Trắc nghiệm (0.25đ/câu), Phần 2 = 4 câu Đúng/sai (1đ/câu), Phần 3 = 6 câu Trả lời ngắn (0.5đ/câu). Dùng mức "Nhận biết", "Thông hiểu", "Vận dụng".'
          : 'Theo Công văn 7991 (THCS/THPT): tỉ lệ điểm chuẩn 40% Nhận biết / 30% Thông hiểu / 30% Vận dụng. Kết hợp Trắc nghiệm (0.25đ), Đúng/sai (1đ), Trả lời ngắn (0.5đ) và Tự luận.';

    const system = `Bạn là chuyên gia xây dựng ma trận & bản đặc tả đề kiểm tra GDPT 2018 Việt Nam.
Trả về DUY NHẤT một JSON hợp lệ:
{
  "title": "Tên ma trận",
  "rows": [
    {
      "section": 1,
      "count": 4,
      "points": 0.25,
      "topic": "Tên chương/chủ đề ngắn gọn",
      "outcome": "Yêu cầu cần đạt cụ thể theo GDPT 2018",
      "form": "Trắc nghiệm" | "Đúng/sai" | "Trả lời ngắn" | "Tự luận",
      "level": "Nhận biết" | "Thông hiểu" | "Vận dụng" | "Vận dụng cao" | "Mức 1" | "Mức 2" | "Mức 3"
    }
  ]
}
Quy tắc bắt buộc:
- ${standardRule}
- Tổng (count * points) của tất cả dòng phải ĐÚNG BẰNG ${totalPoints} điểm.
- Giá trị "form" và "level" phải khớp CHÍNH XÁC một trong các chuỗi liệt kê ở trên.
- Mỗi dòng 1 chủ đề, 1 mức độ, 1 dạng câu, yêu cầu cần đạt viết sát nội dung môn học.`;

    const userPrompt = `Môn: ${subject}\nLớp: ${grade}\nThời gian: ${duration}\nTổng điểm: ${totalPoints}\nCác chủ đề/chương cần kiểm tra:\n${topics}${notes ? `\nYêu cầu thêm: ${notes}` : ''}`;

    const { result: matrix } = await withAiUsageContext(
      { userId, feature: 'chat-exam-plan', endpoint: '/api/exam-matrices/generate' },
      () =>
        completeWithRetry(
          {
            signal: req.signal,
            json: true,
            maxTokens: 3500,
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: userPrompt },
            ],
          },
          (text) => {
            const start = text.indexOf('{');
            const end = text.lastIndexOf('}');
            const parsed = JSON.parse(start >= 0 && end > start ? text.slice(start, end + 1) : text) as {
              title?: string;
              rows?: unknown[];
            };
            const rows = normalizeRows(Array.isArray(parsed.rows) ? parsed.rows : [], standard);
            const candidate: ExamMatrix = {
              title: String(parsed.title ?? defaultTitle).trim().slice(0, 180) || defaultTitle,
              subject,
              grade,
              rows,
            };
            const err = matrixError(candidate);
            if (err) throw new Error(err);
            return candidate;
          },
          { maxRetries: 1, hint: 'Trả JSON đúng schema gồm title và rows, tổng điểm khớp yêu cầu.' },
        ),
    );

    return NextResponse.json({ success: true, matrix });
  } catch (error) {
    return jsonError(error);
  }
}
