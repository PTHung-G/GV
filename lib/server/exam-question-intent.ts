import { parseFragment, type DefaultTreeAdapterMap } from 'parse5';
import type { ExamDraft } from '@/lib/exam-markdown';

const NAMED_REQUEST = /^(?:(?:hãy|nhờ bạn)\s+)?(?:(tạo|soạn|viết|thêm|bổ sung)|(sửa|chỉnh sửa|đổi|thay|cập nhật))\s+(?:(?:cho|giúp)\s+(?:tôi|mình|em)\s+)?(?:thêm\s+)?(?:câu(?:\s+(?:hỏi|số))?|question)\s+(\d{1,4})(?=\s|[.,:!?]|$)/iu;
const QUESTION_NUMBER = /^(?:Câu|Bài|Question)\s+(?:số\s+)?(\d+)(?=\s|[.):：–—-]|$)/iu;

export class NumberedAppendFormatError extends Error {}

export function namedQuestionRequest(prompt: string) {
  const text = prompt.trim();
  const match = NAMED_REQUEST.exec(text);
  if (!match) return null;
  const number = Number(match[3]);
  if (number < 1 || /^\s*(?:,|và|đến)\s*(?:câu\s+)?\d/iu.test(text.slice(match[0].length))) return null;
  return { number, create: Boolean(match[1]) };
}

function blockText(node: DefaultTreeAdapterMap['childNode']): string {
  if ('value' in node) return node.value;
  return 'childNodes' in node ? node.childNodes.map(blockText).join('') : '';
}

export function numberedAppendTarget(prompt: string, currentHtml: string): number | undefined {
  const requested = namedQuestionRequest(prompt);
  if (!requested?.create || !currentHtml.trim() || /(?:ở|vào|của|sang)\s+(?:phần|part|section)\s+(?:[IVXLC\d]+|[A-Z])\b/iu.test(prompt)) return;
  const numbers = parseFragment(currentHtml).childNodes.flatMap((node) => {
    if (!('tagName' in node)) return [];
    const label = QUESTION_NUMBER.exec(blockText(node).trim());
    return label ? [Number(label[1])] : [];
  });
  if (numbers.length && requested.number === Math.max(...numbers) + 1) return requested.number;
}

export function prepareNumberedAppend(draft: ExamDraft, number: number): ExamDraft {
  const label = `Câu ${number}`;
  const matching = draft.questions.filter((question) => Number(QUESTION_NUMBER.exec(question.label.trim())?.[1]) === number);
  const question = draft.questions.length === 1 ? draft.questions[0] : matching.length === 1 ? matching[0] : undefined;
  if (!question) throw new NumberedAppendFormatError(`Bản nháp nhận diện được ${draft.questions.length} câu và không có đúng một câu có nhãn ${label}.`);
  const leadKey = question.bodyKeys[0];
  const leadLabel = /^(\s*(?:<[^>]+>\s*)*)(Câu|Bài|Question)(?:\s|&nbsp;)+(?:số(?:\s|&nbsp;)+)?\d+(?=\s|[.):：–—-]|<|$)/iu;
  const draftLead = draft.blocks.find(({ key }) => key === leadKey);
  if (!draftLead || !leadLabel.test(draftLead.html)) throw new NumberedAppendFormatError(`Không nhận diện được đầu câu. Hãy bắt đầu câu mới bằng **${label}.**`);
  const leadWord = leadLabel.exec(draftLead.html)?.[2];
  const resolvedLabel = leadWord && /^question$/i.test(leadWord) ? `Question ${number}` : label;
  const retained = new Set([...question.bodyKeys, ...question.contextKeys]);
  const dropped = new Set<string>();
  const blocks = draft.blocks.flatMap((block) => {
    if (block.key === leadKey) return [{ ...block, html: block.html.replace(leadLabel, `$1${resolvedLabel}`) }];
    if (draft.questions.length > 1 && !retained.has(block.key)) return [];
    const text = block.html.replace(/<[^>]+>/g, '').trim();
    if ((!retained.has(block.key) && /^\s*<(?:h[1-6]\b|div\b[^>]*\bdoc-header\b)/iu.test(block.html)) ||
      /^(?:Thời gian làm bài\s*:|[-–—−_=\s]*(?:HẾT|(?:THE\s+)?END)[-–—−_=\s]*$)/iu.test(text)) {
      dropped.add(block.key);
      return [];
    }
    return [block];
  });
  return { blocks, questions: [{
    ...question,
    label: resolvedLabel,
    bodyKeys: question.bodyKeys.filter((key) => !dropped.has(key)),
    contextKeys: question.contextKeys.filter((key) => !dropped.has(key)),
  }] };
}
