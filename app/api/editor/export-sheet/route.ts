import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { readJson, HttpError, jsonError } from '@/lib/server/http';
import { validateAuthRequest } from '@/lib/server/auth-input';
import { buildSheetTemplate, renderSheetHtml } from '@/lib/grading/sheet-template';
import type { Rubric, RubricQuestion } from '@/lib/grading/rubric';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type SheetCounts = {
  mc?: unknown;
  tf?: unknown;
  short?: unknown;
  essay?: unknown;
};

function clampInt(val: unknown, min: number, max: number): number | null {
  if (val === undefined || val === null || val === '') return 0;
  const n = Number(val);
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}

export async function POST(request: Request) {
  try {
    await requireUser();
    validateAuthRequest(request);
    const body = await readJson<{ title?: unknown; numbers?: unknown; counts?: SheetCounts }>(request);
    if (typeof body.title !== 'string' || !body.title.trim() || body.title.length > 300) {
      throw new HttpError(400, 'Thiếu tiêu đề phiếu hợp lệ.', 'invalid_sheet');
    }

    let rubric: Rubric;
    if (body.counts && typeof body.counts === 'object') {
      const mc = clampInt(body.counts.mc, 0, 60);
      const tf = clampInt(body.counts.tf, 0, 16);
      const short = clampInt(body.counts.short, 0, 20);
      if (mc === null || tf === null || short === null || mc + tf + short < 1) {
        throw new HttpError(
          400,
          'Phiếu tô OMR chỉ gồm các phần trắc nghiệm (tối đa 60 câu A–D, 16 Đúng/Sai, 20 Trả lời ngắn).',
          'invalid_sheet',
        );
      }
      const questions: RubricQuestion[] = [];
      let no = 1;
      for (let i = 1; i <= mc; i += 1, no += 1) {
        questions.push({ no, sectionNo: 1, displayNo: i, type: 'mc', points: 0.25, answer: 'A' });
      }
      for (let i = 1; i <= tf; i += 1, no += 1) {
        questions.push({
          no,
          sectionNo: 2,
          displayNo: i,
          type: 'tf',
          points: 1,
          statements: { a: true, b: false, c: true, d: false },
        });
      }
      for (let i = 1; i <= short; i += 1, no += 1) {
        questions.push({ no, sectionNo: 3, displayNo: i, type: 'short', points: 0.5, answer: '0' });
      }
      const totalPoints = questions.reduce((s, q) => s + q.points, 0);
      rubric = { version: 1, totalPoints, questions };
      const options = {
        title: body.title.trim(),
        schoolName: '',
        note: 'Phiếu tô trắc nghiệm chuẩn GDPT 2018 / THPT 2025. Dùng bút chì tô kín ô tròn tương ứng.',
      };
      buildSheetTemplate(rubric, options);
      const html = await renderSheetHtml(rubric, options);
      return NextResponse.json({ html }, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (
      !Array.isArray(body.numbers) ||
      body.numbers.length < 1 ||
      body.numbers.length > 60 ||
      body.numbers.some((n) => !Number.isInteger(n) || n < 1 || n > 999) ||
      new Set(body.numbers).size !== body.numbers.length
    ) {
      throw new HttpError(400, 'Phiếu cần từ 1 đến 60 câu A–D, số câu không được trùng.', 'invalid_sheet');
    }
    rubric = {
      version: 1,
      totalPoints: body.numbers.length,
      questions: body.numbers.map((no) => ({ no, type: 'mc', points: 1, answer: 'A' })),
    };
    const options = {
      title: body.title.trim(),
      schoolName: '',
      note: 'Phiếu in độc lập, chưa liên kết đợt chấm. Dùng bút chì tô kín một ô A–D ở mỗi câu.',
    };
    const template = buildSheetTemplate(rubric, options);
    if (template.bubbles.length !== body.numbers.length * 4) {
      throw new HttpError(400, 'Số câu vượt khả năng bố trí phiếu.', 'invalid_sheet');
    }
    const html = await renderSheetHtml(rubric, options);
    return NextResponse.json({ html }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
