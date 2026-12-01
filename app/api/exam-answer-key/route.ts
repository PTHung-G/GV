/**
 * Answer key — POST /api/exam-answer-key
 *
 * Original shape (js/2-_e50duc2fl9.pretty.js, module 577509):
 *   requestAnswerKey({ title, content }) ->
 *     { codes: [{ code, questions: [{ label, answer }] }], model }
 *
 * `codes` always has at least one entry so callers can read `codes[0]`.
 */
import { NextRequest, NextResponse } from 'next/server';
import { parseFragment, type DefaultTreeAdapterMap } from 'parse5';
import { completeWithRetry, providerKind } from '@/lib/server/model';
import { assertSufficientCredits, withAiUsageContext } from '@/lib/server/credits';
import { errorBody, newRequestId, type AnswerKeyChatContext } from '@/lib/server/chat-exam-types';
import { ownedConversationHistory } from '@/lib/server/conversations';
import { buildLibraryContextNotes } from '@/lib/server/file-library';
import { requireUser } from '@/lib/server/auth';
import { HttpError, jsonError } from '@/lib/server/http';
import { examContentHash } from '@/lib/exam-revision';
import { compactHtmlForAi } from '@/lib/html-sanitize';
import { getAgentSkill } from '@/lib/server/agent-skills';
import {
  ANSWER_KEY_VERSION,
  formatTfStatements,
  normalizeShortValue,
  parsePoints,
  parseTfStatements,
  type AnswerKeyQuestion,
} from '@/lib/grading/rubric';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const SYSTEM = `Bạn là giáo viên chấm đề người Việt Nam theo chuẩn GDPT 2018 / THPT 2025.

Nhận một đề thi và trả về đáp án cho tất cả 4 dạng câu hỏi có thể xuất hiện:
1. "mc": Trắc nghiệm 4 lựa chọn A, B, C, D. "answer" là đúng 1 chữ cái A/B/C/D. Không có "steps".
2. "tf": Trắc nghiệm Đúng/Sai gồm 4 ý a, b, c, d. "answer" viết 4 ký tự Đ/S liền nhau, ví dụ "ĐSĐS" (tương ứng a=Đúng, b=Sai, c=Đúng, d=Sai). Mặc định "points":"1,0" nếu thuộc PHẦN II hoặc đề nêu điểm.
3. "short": Trắc nghiệm trả lời ngắn. "answer" là giá trị số/chuỗi ngắn gọn (dùng dấu phẩy thập phân, tối đa 4 ký tự nếu theo phiếu THPT 2025, ví dụ "-2,5" hoặc "1250").
4. "essay": Tự luận (hoặc Bài n.). "answer" là kết quả cuối, kèm mảng "steps": [{"text":"...","points":"..."}] sao cho tổng điểm các bước đúng bằng "points" (nếu đề nêu điểm).

Quy tắc đánh số & thang điểm:
- "label" giữ nguyên nhãn câu trong đề (ví dụ "Câu 1"). Nếu đề chia nhiều PHẦN mà mỗi phần đánh lại từ Câu 1, BẮT BUỘC thêm "sectionNo" (1, 2, 3...) và "displayNo" (số câu trong phần đó).
- LUÔN LUÔN điền "points" cho MỌI câu bằng dấu phẩy thập phân kiểu Việt Nam (0,25 / 0,5 / 1,0 / 1,5 / 2,0): nếu từng câu không ghi điểm riêng nhưng tiêu đề PHẦN có tổng điểm (ví dụ "PHẦN I ... (3,0 điểm)" gồm 6 câu -> mỗi câu "0,5"), hãy chia đều tổng điểm phần đó; nếu cả đề không ghi điểm thì phân bổ hợp lý sao cho tổng toàn đề bằng 10,0 điểm.
- Với câu "essay", tổng điểm các phần tử trong "steps" PHẢI bằng đúng "points" của câu đó.

Chỉ trả JSON một dòng:
{"questions":[{"type":"mc","label":"Câu 1","answer":"B","points":"0,25","sectionNo":1,"displayNo":1},{"type":"tf","label":"Câu 1","answer":"ĐSĐS","points":"1,0","sectionNo":2,"displayNo":1},{"type":"short","label":"Câu 1","answer":"12,5","points":"0,5","sectionNo":3,"displayNo":1},{"type":"essay","label":"Câu 1","answer":"$x=2$","points":"2,0","sectionNo":4,"displayNo":1,"steps":[{"text":"Biến đổi đúng","points":"2,0"}]}]}
Không giải thích gì thêm ngoài JSON.`;

type Step = { text: string; points?: string };
type Question = AnswerKeyQuestion;

function stripTags(html: string): string {
  return html
    .replace(/<span\b[^>]*data-latex="([^"]*)"[^>]*>[\s\S]*?<\/span>/gi, ' $1 ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

type AstNode = DefaultTreeAdapterMap['node'];

function astNodeText(node: AstNode): string {
  if (node.nodeName === '#text') return (node as DefaultTreeAdapterMap['textNode']).value;
  if ('childNodes' in node && Array.isArray(node.childNodes)) {
    return node.childNodes.map(astNodeText).join('');
  }
  return '';
}

/** Counts real top-level question blocks (`Câu N.` / `Bài N.`), ignoring inline mentions in instructions. */
function countTopLevelQuestions(content: string): number {
  const ast = parseFragment(content);
  let count = 0;
  for (const node of ast.childNodes) {
    if (!('tagName' in node)) continue;
    if (!/^(p|h[1-6]|div)$/.test(node.tagName)) continue;
    const plain = astNodeText(node).replace(/\s+/g, ' ').trim();
    if (/^(?:Câu|Bài)\s+\d+(?:\s*\([^)]*\))?\s*[.:)]/iu.test(plain)) {
      count += 1;
    }
  }
  return count;
}

function buildOfflineDraftKey(content: string): Question[] {
  const blocks = content.match(/<(?:p|h[1-6]|div)\b[^>]*>[\s\S]*?<\/(?:p|h[1-6]|div)>/gi) ?? [];
  let sectionNo = 0;
  let currentType: 'mc' | 'tf' | 'short' | 'essay' | null = null;
  const out: Question[] = [];

  for (let i = 0; i < blocks.length; i += 1) {
    const plain = stripTags(blocks[i]);
    if (!plain) continue;
    if (/^(?:PHẦN|Phần|SECTION)\s+/u.test(plain)) {
      sectionNo += 1;
      if (/đúng\s*\/?\s*sai|trắc nghiệm đúng sai/iu.test(plain)) currentType = 'tf';
      else if (/trả lời ngắn/iu.test(plain)) currentType = 'short';
      else if (/tự luận/iu.test(plain)) currentType = 'essay';
      else if (/trắc nghiệm/iu.test(plain)) currentType = 'mc';
      continue;
    }
    const qMatch = /^(?:Câu|Bài)\s+(\d+)(?:\s*\((\d+(?:[.,]\d+)?)\s*điểm\))?\s*[.:)]/iu.exec(plain);
    if (!qMatch) continue;
    const displayNo = Number(qMatch[1]);
    const pts = qMatch[2]?.replace('.', ',');
    const lookahead = stripTags(blocks.slice(i, i + 4).join(' '));
    const looksMc = /\bA\.\s/.test(lookahead) && /\bB\.\s/.test(lookahead);
    const looksTf = /\ba\)\s/.test(lookahead) && /\bb\)\s/.test(lookahead);
    const kind = looksTf ? 'tf' : looksMc ? 'mc' : currentType ?? 'essay';
    const meta = sectionNo > 0 ? { sectionNo, displayNo } : {};

    if (kind === 'tf') {
      out.push({ type: 'tf', label: `Câu ${displayNo}`, answer: 'ĐSĐS', points: pts ?? '1,0', ...meta });
    } else if (kind === 'mc') {
      out.push({ type: 'mc', label: `Câu ${displayNo}`, answer: 'A', points: pts ?? '0,5', ...meta });
    } else if (kind === 'short') {
      out.push({ type: 'short', label: `Câu ${displayNo}`, answer: '0', points: pts ?? '0,5', ...meta });
    } else {
      const essayPts = pts ?? '1,5';
      out.push({
        type: 'essay',
        label: `Câu ${displayNo}`,
        answer: 'Xem hướng dẫn chấm',
        points: essayPts,
        steps: [{ text: 'Trình bày đúng phương pháp và kết quả', points: essayPts }],
        ...meta,
      });
    }
  }
  return out;
}

export async function POST(req: NextRequest) {
  const requestId = newRequestId();
  let user;
  try {
    user = await requireUser();
    await assertSufficientCredits(user.id, 'answer-key', '/api/exam-answer-key');
  } catch (error) {
    return jsonError(error);
  }

  let body: { exam?: { title?: string; content?: string }; chatContext?: AnswerKeyChatContext };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      errorBody(400, 'Dữ liệu gửi lên không hợp lệ.', 'invalid_json', requestId),
      { status: 400 },
    );
  }

  const content = typeof body?.exam?.content === 'string' ? body.exam.content : '';
  if (!content.trim()) {
    return NextResponse.json(
      errorBody(400, 'Chưa có nội dung đề.', 'empty_exam', requestId),
      { status: 400 },
    );
  }

  const compacted = compactHtmlForAi(content);
  if (compacted.length > 45000) {
    return NextResponse.json(errorBody(413, 'Đề vượt quá 45.000 ký tự. Chưa gửi phần nào cho AI; hãy rút gọn hoặc nhập barem thủ công.', 'exam_too_long', requestId), { status: 413 });
  }

  try {
    const chat = body.chatContext;
    if (chat !== undefined && (!chat || typeof chat.conversationId !== 'string' || typeof chat.turnId !== 'string' ||
      typeof chat.prompt !== 'string' || !chat.prompt.trim() || chat.prompt.length > 24000)) {
      throw new HttpError(400, 'Ngữ cảnh lượt chat chưa hợp lệ.', 'invalid_turn');
    }
    const history = chat ? await ownedConversationHistory(user.id, chat.conversationId, chat.turnId) : [];
    if (providerKind() === 'offline') {
      const offlineQuestions = buildOfflineDraftKey(content);
      if (!offlineQuestions.length) {
        return NextResponse.json(errorBody(422, 'Không nhận diện được câu hỏi nào trong đề.', 'no_questions', requestId), { status: 422 });
      }
      return NextResponse.json({
        version: ANSWER_KEY_VERSION,
        sourceContentHash: examContentHash(content),
        warnings: ['Chế độ offline: hệ thống tạo khung đáp án mẫu từ đề, thầy cô kiểm tra và chỉnh lại đáp án đúng trước khi chốt.'],
        codes: [{ code: '', questions: offlineQuestions }],
        model: 'offline-deterministic',
      });
    }

    const expectedCount = countTopLevelQuestions(content);
    const notes = Array.isArray(chat?.contextNotes)
      ? chat.contextNotes.filter((note) => typeof note === 'string' && note.trim()).slice(0, 8).map((note) => note.slice(0, 4000))
      : [];
    const libraryNotes = chat ? await buildLibraryContextNotes(user.id, chat.libraryFileIds, chat.prompt, 6) : [];
    const userPrompt = [
      `Đề: ${typeof body.exam?.title === 'string' ? body.exam.title.slice(0, 500) : '(không tên)'}\n\n${compacted}`,
      ...(chat ? [`Yêu cầu của giáo viên trong lượt chat này: ${chat.prompt}`] : []),
      ...[...notes, ...libraryNotes].map((note) => `Ngữ liệu và ghi chú tham khảo:\n${note}`),
    ].join('\n\n');
    const { result: questions, model } = await withAiUsageContext(
      { userId: user.id, feature: 'answer-key', endpoint: '/api/exam-answer-key', meta: { expectedCount } },
      () =>
        completeWithRetry(
      {
        maxTokens: 6000,
        reasoning: chat?.reasoning === 'balanced' || chat?.reasoning === 'deep' ? chat.reasoning : 'fast',
        json: true,
        messages: [
          { role: 'system', content: `${SYSTEM}\n\n${getAgentSkill('answer_key_extractor')?.instructions ?? ''}${chat ? '\nÁp dụng các yêu cầu về cách giải và thang điểm đã chốt trong hội thoại cho đúng các câu của đề đang mở.' : ''}` },
          ...history,
          { role: 'user', content: userPrompt },
        ],
      },
      (text) => {
        const parsed = parseQuestions(text);
        if (!parsed.length) {
          throw new Error('Mảng questions trống hoặc không đọc được JSON đáp án.');
        }
        const keys = parsed.map(
          (q, idx) => `${q.sectionNo ?? 0}:${q.displayNo ?? (/(\d+)/.exec(q.label)?.[1] ?? idx + 1)}`,
        );
        if (new Set(keys).size !== keys.length) {
          throw new Error('Đáp án bị trùng số câu trong cùng một phần.');
        }
        if (expectedCount > 0 && parsed.length < expectedCount) {
          throw new Error(`Thiếu đáp án: đề có ${expectedCount} câu nhưng mới trả ${parsed.length} câu.`);
        }
        return parsed;
      },
      {
        maxRetries: 2,
        hint: `Phải trả đủ ${expectedCount || 'tất cả'} câu hỏi theo đúng sectionNo và displayNo, không trùng và không bỏ sót câu nào.`,
      },
    ),
    );
    // Ensure every question has explicit points so OMR & rubric builders can grade immediately.
    const ensured = questions.map((q): Question => {
      if (q.points && (parsePoints(q.points) ?? 0) > 0) {
        if (q.type === 'essay' && (!q.steps?.length || q.steps.some((s) => !s.points))) {
          return { ...q, steps: [{ text: q.steps?.[0]?.text || 'Trình bày đúng phương pháp và kết quả', points: q.points }] };
        }
        return q;
      }
      const fallbackPts = q.type === 'tf' ? '1,0' : q.type === 'essay' ? '1,5' : '0,5';
      if (q.type === 'essay') {
        return {
          ...q,
          points: fallbackPts,
          steps: [{ text: q.steps?.[0]?.text || 'Trình bày đúng phương pháp và kết quả', points: fallbackPts }],
        };
      }
      return { ...q, points: fallbackPts };
    });
    return NextResponse.json({
      version: ANSWER_KEY_VERSION,
      sourceContentHash: examContentHash(content),
      warnings: ['Bản nháp AI: đối chiếu đủ câu, đáp án và điểm trước khi xác nhận.'],
      codes: [{ code: '', questions: ensured }],
      model,
    });
  } catch (err) {
    if (err instanceof HttpError) return jsonError(err);
    const message = err instanceof Error ? err.message : 'Không tạo được đáp án.';
    return NextResponse.json(errorBody(502, message, 'answer_key_failed', requestId), {
      status: 502,
    });
  }
}

/** Reads `{"questions":[...]}`; tolerates a bare array, markdown fences, and all 4 GDPT 2018 types. */
function parseQuestions(text: string): Question[] {
  const cleaned = text.replace(/```[a-z]*\n?/gi, '').trim();
  const candidates = [cleaned];
  const objStart = cleaned.indexOf('{');
  const objEnd = cleaned.lastIndexOf('}');
  if (objStart >= 0 && objEnd > objStart) candidates.push(cleaned.slice(objStart, objEnd + 1));

  for (const raw of candidates) {
    try {
      const parsed = JSON.parse(raw) as { questions?: unknown } | unknown[];
      const list = Array.isArray(parsed) ? parsed : parsed.questions;
      if (!Array.isArray(list)) continue;
      const result = list
        .map((item): Question | null => {
          if (!item || typeof item !== 'object') return null;
          const q = item as {
            type?: unknown;
            label?: unknown;
            answer?: unknown;
            statements?: unknown;
            points?: unknown;
            steps?: unknown;
            sectionNo?: unknown;
            displayNo?: unknown;
          };
          if (typeof q.label !== 'string') return null;
          const label = q.label.trim().replace(/[.:)]+$/, '').trim();
          if (!/^(?:(?:Câu|Bài)\s*)?\d+$/i.test(label)) return null;
          if (q.steps != null && !Array.isArray(q.steps)) return null;
          if (q.points != null && (parsePoints(q.points) ?? 0) <= 0) return null;

          const sectionNo = Number.isInteger(Number(q.sectionNo)) && Number(q.sectionNo) > 0 ? Number(q.sectionNo) : undefined;
          const displayNo = Number.isInteger(Number(q.displayNo)) && Number(q.displayNo) > 0 ? Number(q.displayNo) : undefined;
          const meta = { ...(sectionNo ? { sectionNo } : {}), ...(displayNo ? { displayNo } : {}) };
          const points = q.points == null ? undefined : String(q.points).trim();

          const steps = Array.isArray(q.steps)
            ? q.steps
                .map((s) => {
                  const step = s as { text?: unknown; points?: unknown };
                  const textVal = String(step.text ?? '').trim();
                  if (!textVal) return null;
                  const pts = step.points == null ? undefined : String(step.points).trim();
                  return pts ? { text: textVal, points: pts } : { text: textVal };
                })
                .filter((s): s is Step => s !== null)
            : [];
          if (Array.isArray(q.steps) && steps.length !== q.steps.length) return null;

          if (q.type === 'tf') {
            const st = parseTfStatements(q.statements ?? q.answer);
            if (!st) return null;
            return {
              type: 'tf',
              label,
              answer: formatTfStatements(st),
              statements: st,
              ...(points ? { points } : {}),
              ...meta,
            };
          }

          const answer = typeof q.answer === 'string' ? q.answer.trim() : String(q.answer ?? '').trim();
          if (!answer) return null;

          if (q.type === 'short') {
            const normalized = normalizeShortValue(answer);
            if (!normalized) return null;
            return { type: 'short', label, answer: normalized, ...(points ? { points } : {}), ...meta };
          }

          if (q.type !== 'essay' && !steps.length) {
            const st = parseTfStatements(q.statements ?? answer);
            if (st) {
              return { type: 'tf', label, answer: formatTfStatements(st), statements: st, ...(points ? { points } : {}), ...meta };
            }
            const letter = answer.toUpperCase();
            if (/^[A-D]$/.test(letter)) {
              return { ...(q.type === 'mc' ? { type: 'mc' as const } : {}), label, answer: letter, ...(points ? { points } : {}), ...meta };
            }
            return null;
          }

          if (q.points != null && steps.length && steps.every((step) => step.points != null)) {
            const sum = steps.reduce((total, step) => total + (parsePoints(step.points) ?? 0), 0);
            if (Math.abs(sum - (parsePoints(q.points) ?? 0)) > 0.01) return null;
          }

          return { type: 'essay', label, answer, ...(points ? { points } : {}), steps, ...meta };
        })
        .filter((q): q is Question => q !== null);
      return result.length === list.length ? result : [];
    } catch {
      continue;
    }
  }
  return [];
}
