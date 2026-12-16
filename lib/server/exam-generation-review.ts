import { parseFragment, type DefaultTreeAdapterMap } from 'parse5';
import type { ExamDraft } from '@/lib/exam-markdown';
import { compactHtmlForAi, sanitizeExamHtml } from '@/lib/html-sanitize';
import { materializeGeneration } from '@/lib/structured-exam';
import { runAgentHarness } from './agent-harness';
import { getAgentSkill } from './agent-skills';
import type { ReasoningLevel } from './chat-exam-types';
import { createExamScoreReview, type ExamScoreInput } from './exam-scoring';

type Node = DefaultTreeAdapterMap['childNode'];

function blockRoot(html: string) {
  return parseFragment(html, { sourceCodeLocationInfo: true }).childNodes.find((node) => 'tagName' in node);
}

function plainText(node: Node): string {
  if ('value' in node) return node.value;
  return 'childNodes' in node ? node.childNodes.map(plainText).join('') : '';
}

function inspectDraft(draft: ExamDraft): string[] {
  const findings: string[] = [];
  for (const block of draft.blocks) {
    const root = blockRoot(block.html);
    if (!root || !('tagName' in root) || root.tagName === 'figure') continue;
    const text = plainText(root).trim();
    const math = text.match(/(?<!\\)\${1,2}/g) ?? [];
    if (math.filter((token) => token === '$').length % 2 || math.filter((token) => token === '$$').length % 2) {
      findings.push(`[${block.key}] Công thức LaTeX còn dấu $ chưa đóng.`);
    }
    if (/^(?:Đáp án|Lời giải|Hướng dẫn chấm)\s*[:：]/iu.test(text)) {
      findings.push(`[${block.key}] Có lời giải hoặc đáp án lẫn trong đề học sinh.`);
    }
    if (!root.attrs.some((attr) => attr.name === 'class' && attr.value.split(/\s+/).includes('doc-grid'))) continue;
    const cells = root.childNodes.filter((node) => 'attrs' in node && node.attrs.some((attr) => attr.name === 'class' && attr.value.split(/\s+/).includes('doc-grid-cell')));
    const options = cells.map((cell) => /^([A-D])[.):]\s*([\s\S]+)$/u.exec(plainText(cell).trim()));
    if (options.length !== 4 || options.some((option, index) => option?.[1] !== 'ABCD'[index])) {
      findings.push(`[${block.key}] Lưới trắc nghiệm phải có đủ nội dung A, B, C, D đúng thứ tự.`);
      continue;
    }
    const bodies = options.map((option) => option![2].replace(/\s+/g, ' ').trim());
    if (new Set(bodies).size !== bodies.length) findings.push(`[${block.key}] Có phương án trắc nghiệm trùng nội dung.`);
  }
  return findings;
}

function assertDraft(draft: ExamDraft) {
  let nextId = 0;
  materializeGeneration(draft, () => `review-${++nextId}`);
}

export async function reviewGeneratedExam(input: {
  draft: ExamDraft;
  request: string;
  reasoning: ReasoningLevel;
  offline: boolean;
  signal: AbortSignal;
  timeoutMs?: number;
  scoring?: ExamScoreInput;
  onProgress: (message: string) => void;
}): Promise<{ draft: ExamDraft; issues: string[] }> {
  let draft = input.draft;
  assertDraft(draft);
  let findings = inspectDraft(draft);
  const scoring = input.scoring ? createExamScoreReview(draft, input.scoring) : undefined;
  const pointEdits = scoring?.supportedEdits(draft) ?? [];
  if (pointEdits.length) {
    try {
      const candidate = scoring!.apply(draft, pointEdits);
      assertDraft(candidate);
      draft = candidate;
    } catch {
      // Leave the original batch intact and report the remaining discrepancies.
    }
  }
  const scoreFindings = () => scoring?.inspect(draft).issues ?? [];
  if (input.offline || (input.reasoning === 'fast' && findings.length === 0 && scoreFindings().length === 0)) {
    return { draft, issues: [...scoreFindings(), ...findings] };
  }

  input.onProgress('Đang rà bản nháp theo yêu cầu và kiểm tra chuyên môn…');
  const snapshot = draft.blocks.map(({ key, html }) => `[${key}] ${compactHtmlForAi(html)}`).join('\n');
  const excerptLimit = 48_000;
  const excerptIssue = snapshot.length > excerptLimit ? ['Bản nháp dài, AI chỉ rà nội dung trong phạm vi trích đoạn. Vui lòng kiểm tra các phần còn lại.'] : [];
  const timeout = input.timeoutMs === undefined ? undefined : AbortSignal.timeout(input.timeoutMs);
  const reviewSignal = timeout ? AbortSignal.any([input.signal, timeout]) : input.signal;
  let reviewIssues: string[];
  try {
    const reviewed = await runAgentHarness<{ issues: string[] }>({
      rolePrompt: `Bạn là người rà soát đề thi độc lập sau khi khâu soạn đã tạo bản nháp.
Đối chiếu yêu cầu và tài liệu với bản nháp. Kiểm tra dữ kiện, đáp án đúng, tính khả thi của bài, số lượng/loại câu và mức độ được yêu cầu. Kiểm tra cả câu có thể có hai đáp án đúng dù chữ khác nhau.
Chỉ can thiệp khi thấy lỗi cụ thể. Dùng replace_exam_blocks để chỉnh đúng các khối cần thiết. Sau mỗi lần sửa, đọc nội dung đã lưu và kết quả kiểm tra trả về trước khi quyết định sửa tiếp hay kết thúc.
Khi có đối chiếu điểm, dùng set_exam_points để sửa điểm đã xác định từ bản đặc tả. Gộp các câu và tiêu đề phần liên quan để kiểm tra tổng của cả nhóm. Giữ nguyên nhãn, đề bài và hình. Với điểm chưa xác định được từ bản đặc tả, nêu cụ thể câu cần xác nhận, không tự chia lại điểm.
Giữ số câu, tiêu đề phần và các câu đã đúng. Không ghi đáp án vào đề học sinh. Nếu cần thêm/xóa câu hoặc sửa hình mà công cụ không làm được, hoặc lỗi còn tồn tại, ghi rõ câu/phần bị ảnh hưởng vào issues khi kết thúc.
Viết lưu ý cho giáo viên theo tên phần và số câu. Không đưa tên công cụ hoặc mã khối vào lưu ý.
Trả {"issues":[]} khi nội dung đã kiểm tra đạt yêu cầu. Đừng báo lỗi chỉ vì thiếu barem trong đề học sinh.
${getAgentSkill('exam_qa_linter')?.instructions ?? ''}`,
      goal: [
        `Yêu cầu và ngữ liệu:\n${input.request.slice(0, 36_000)}`,
        `Bản nháp có ${draft.questions.length} câu. Mỗi khối có mã trong ngoặc vuông:\n${snapshot.slice(0, excerptLimit)}`,
        `Kiểm tra tự động trước khi rà:\n${findings.slice(0, 12).join('\n') || 'Chưa thấy lỗi định dạng thuộc phạm vi kiểm tra tự động.'}`,
        ...(scoring ? [
          `Đối chiếu điểm hiện tại:\n${scoreFindings().slice(0, 16).join('\n') || 'Không còn chênh lệch phát hiện được.'}`,
          `Các mức điểm có nguồn rõ cần sửa (mã khối, điểm): ${JSON.stringify(scoring.supportedEdits(draft))}`,
        ] : []),
      ].join('\n\n'),
      finalSchemaDescription: '{"issues":["Lỗi cụ thể còn lại, nếu có"]}',
      includeBuiltinTools: [],
      maxSteps: input.reasoning === 'deep' ? 4 : 3,
      reasoning: input.reasoning,
      maxTokens: 5000,
      signal: reviewSignal,
      tools: [{
        name: 'replace_exam_blocks',
        description: 'Sửa nội dung bên trong các khối có sẵn và kiểm tra lại bản nháp. Giữ thẻ bọc, mã khối và số câu. Không sửa khối chứa hình.',
        argsSchema: '{"edits":[{"key":"mã khối", "innerHtml":"nội dung HTML thay thế bên trong khối"}]}',
        run: async ({ edits }, { signal }) => {
          signal?.throwIfAborted();
          if (!Array.isArray(edits) || !edits.length || edits.length > 8) throw new Error('Gửi từ 1 đến 8 khối cần sửa.');
          input.onProgress('Đang sửa các khối được phát hiện có lỗi…');
          const changes = new Map<string, string>();
          for (const edit of edits) {
            const key = edit?.key;
            const innerHtml = edit?.innerHtml;
            const block = draft.blocks.find((entry) => entry.key === key);
            if (!block || changes.has(key) || typeof innerHtml !== 'string' || !innerHtml.trim() || innerHtml.length > 8000) {
              throw new Error('Mã khối hoặc nội dung thay thế không hợp lệ.');
            }
            if (/<(?:img|figure|svg)\b/i.test(block.html) || /<(?:img|figure|svg)\b/i.test(innerHtml)) throw new Error(`Khối ${key} có hình và không thể sửa bằng công cụ này.`);
            const root = blockRoot(block.html);
            const location = root?.sourceCodeLocation;
            if (!root || !location?.startTag || !location.endTag) throw new Error(`Khối ${key} không có nội dung sửa được.`);
            const candidateHtml = sanitizeExamHtml(
              block.html.slice(0, location.startTag.endOffset) + innerHtml + block.html.slice(location.endTag.startOffset),
              { renderMath: false },
            );
            const revisedRoot = blockRoot(candidateHtml);
            const firstQuestion = /^\s*(?:Câu|Bài|Question)\s+\d+/iu;
            if (!revisedRoot || firstQuestion.exec(plainText(root))?.[0]?.trim() !== firstQuestion.exec(plainText(revisedRoot))?.[0]?.trim()) {
              throw new Error(`Khối ${key} phải giữ số câu ban đầu.`);
            }
            if (candidateHtml !== block.html) changes.set(key, candidateHtml);
          }
          if (!changes.size) throw new Error('Bản sửa chưa thay đổi nội dung.');
          const candidate = { ...draft, blocks: draft.blocks.map((block) => ({ ...block, html: changes.get(block.key) ?? block.html })) };
          if (scoring) {
            const before = scoring.inspect(draft);
            const after = scoring.inspect(candidate);
            if (before.slots.length !== after.slots.length || before.slots.some((slot, i) =>
              slot.key !== after.slots[i]?.key || slot.points !== after.slots[i]?.points ||
              before.known.get(slot.key)?.current !== after.known.get(slot.key)?.current)) {
              throw new Error('Dùng set_exam_points để sửa điểm trên đề.');
            }
            const newIssues = after.issues.filter(issue => !before.issues.includes(issue));
            if (newIssues.length) return { ok: false, issues: newIssues.slice(0, 10) };
          }
          assertDraft(candidate);
          const nextFindings = inspectDraft(candidate);
          const regressions = nextFindings.filter((issue) => !findings.includes(issue));
          input.onProgress('Đang kiểm tra lại bản sửa…');
          if (regressions.length) return { ok: false, issues: regressions.slice(0, 10) };
          draft = candidate;
          findings = nextFindings;
          return {
            ok: true,
            updated: [...changes].map(([key, html]) => ({ key, html: html.slice(0, 350) })),
            remainingIssues: findings.slice(0, 8),
          };
        },
      }, ...(scoring ? [{
        name: 'set_exam_points',
        description: 'Chỉ cập nhật điểm đã xác định trong bản đặc tả. Gộp các thay đổi liên quan để kiểm tra tổng điểm trước khi lưu.',
        argsSchema: '{"edits":[{"key":"mã khối tiêu đề phần hoặc khối mở đầu câu","points":1.5}]}',
        run: async ({ edits }: Record<string, unknown>) => {
          input.onProgress('Đang đối chiếu điểm từng câu và kiểm tra lại tổng điểm…');
          const candidate = scoring.apply(draft, edits);
          assertDraft(candidate);
          draft = candidate;
          return { ok: true, remainingIssues: scoreFindings().slice(0, 16) };
        },
      }] : [])],
      validateFinal(value) {
        const issues = value && typeof value === 'object' && 'issues' in value ? value.issues : undefined;
        if (!Array.isArray(issues) || issues.some((issue) => typeof issue !== 'string' || !issue.trim())) {
          throw new Error('Trả mảng issues gồm các lỗi cụ thể còn lại hoặc mảng rỗng.');
        }
        return { issues: issues.slice(0, 8).map((issue: string) => issue.trim().slice(0, 350)) };
      },
    });
    reviewIssues = reviewed.result.issues;
  } catch {
    input.signal.throwIfAborted();
    reviewIssues = [timeout?.aborted
      ? 'AI đã hết thời gian rà soát. Vui lòng kiểm tra bản nháp trước khi đưa vào đề.'
      : 'AI chưa xác nhận được bản nháp sau vòng rà soát. Vui lòng xem lại trước khi đưa vào đề.'];
  }

  return { draft, issues: [...new Set([...scoreFindings(), ...findings.slice(0, 12), ...reviewIssues, ...excerptIssue])] };
}
