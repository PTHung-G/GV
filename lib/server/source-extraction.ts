import { escapeHtml } from '@/lib/math';
import { getUserLibraryFileDetail } from './file-library';

const COPY_REQUEST = /^(?:(?:hãy|vui lòng|nhờ bạn|bạn hãy)\s+)?(?:(?:chỉ\s+)?(?:giữ(?:\s+lại)?|lấy|trích(?:\s+xuất|\s+ra)?|chép(?:\s+lại)?|sao chép)|tách(?:\s+riêng)?)(?=\s|$)/iu;
const NUMBERED_SCOPE = /^(?:(?:phần|mục)\s+[ivxlcdm\d]+[.):–—-]\s*)?(chương|chủ đề|bài)\s+(?:số\s+)?(\d+|[ivxlcdm]+)(?=\s|[.):–—-]|$)/iu;
const SCOPE_REFERENCE = /\b(chương|chủ đề|bài)\s+(?:số\s+)?(\d+|[ivxlcdm]+)(?=\s|[.,;):–—-]|$)/giu;
const SECTION_PREFIX = /^(?:(?:(?:phần|mục)\s+)?[ivxlcdm\d]+(?:\s*[.):–—-]\s*|\s+)|(?:phần|mục)\s+)/iu;
const QUESTION_LEAD = /^câu(?:\s+hỏi)?\s+(\d+)\s*[.):–—-]/iu;
const MISSING_VISUAL = /(?:hình\s+(?:vẽ|bên|minh họa|dưới|trên|sau|\d)|(?:bảng|đồ thị|biểu đồ|sơ đồ)\s+(?:bên|dưới|trên|sau|cho sẵn|\d)|dựa vào hình)/iu;
const sections = [
  { id: 'mc', pattern: /^(?:câu hỏi\s+|bài tập\s+)?trắc nghiệm(?:\s+(?:khách quan|nhiều lựa chọn|chọn một đáp án))?$/iu, request: /\btrắc nghiệm\b/iu },
  { id: 'written', pattern: /^(?:câu hỏi\s+|bài tập\s+)?tự luận$/iu, request: /\btự luận\b/iu },
  { id: 'theory', pattern: /^(?:tóm tắt\s+|kiến thức\s+)?lý thuyết$/iu, request: /\blý thuyết\b/iu },
  { id: 'examples', pattern: /^ví dụ(?:\s+minh họa)?$/iu, request: /\bví dụ(?=\s|[.,;:]|$)/iu },
  { id: 'exercises', pattern: /^bài tập(?:\s+(?:vận dụng|luyện tập))?$/iu, request: /\bbài tập\b/iu },
] as const;
type Section = typeof sections[number]['id'];
type Scope = { kind: string; number: string };

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const SOURCE_EXTRACTION_PLAN_PREFIX = 'Trích nguyên văn từ tài liệu đã chọn:\n';
const CHOOSE_FILE = 'Hãy đính kèm tài liệu vào lượt chat (Đính kèm → Tài liệu đã lưu), rồi gửi lại yêu cầu trích.';
const CHOOSE_SECTION = 'Hãy ghi rõ mục cần lấy theo tiêu đề trong tài liệu, chẳng hạn “Trắc nghiệm của Bài 1”, hoặc dán đoạn cần lấy trực tiếp vào đề.';

export function isSourceExtractionRequest(prompt: string): boolean {
  const text = prompt.normalize('NFC').trim();
  return COPY_REQUEST.test(text) &&
    /(?:trắc nghiệm|tự luận|lý thuyết|ví dụ|bài tập|tệp|tài liệu|pdf|nguyên văn|đoạn|câu hỏi|(?:phần|mục)\s)/iu.test(text) &&
    !/(?:^|[,;]\s*|\bvà\s+)(?:soạn|viết|tạo)\s+(?:lại|mới|(?:một\s+)?đề)/iu.test(text);
}

function scopeOf(match: RegExpMatchArray): Scope {
  return { kind: match[1].toLowerCase(), number: match[2].toLowerCase().replace(/^0+(?=\d)/, '') };
}

function sectionHeading(line: string): Section | undefined {
  const title = line.replace(SECTION_PREFIX, '').replace(/\s*(?:\(\d+\s+câu\))?\s*[:.]?\s*$/iu, '');
  return sections.find(section => section.pattern.test(title))?.id;
}

function boundary(line: string): boolean {
  return Boolean(sectionHeading(line) || /^(?:[-–—\s]*hết[-–—\s]*$|(?:đáp án|lời giải|hướng dẫn chấm|ví dụ)(?=\s|[.:–—-]|$))/iu.test(line) ||
    /^(?:phần|mục)\s+[ivxlcdm\d]+(?:\s*[.):–—-]\s*|\s+)/iu.test(line));
}

function locateSection(text: string, prompt: string): { heading: string; body: string[] } | undefined {
  const requested = prompt.normalize('NFC').split(/;|(?:,?\s+(?:bỏ|loại bỏ|không lấy|không cần))\s+/iu, 1)[0];
  if (/\bcâu(?:\s+(?:số|hỏi))?\s+\d|\b\d+\s+câu\b|(?:nhưng|đồng thời)\s+(?:đổi|sửa|thêm|viết)/iu.test(requested)) return;
  const matches = [...requested.matchAll(SCOPE_REFERENCE)];
  if (matches.length > 1 || /(?:chương|chủ đề|bài)\s+\d+\s*(?:[-–—]|đến\b|và\b)\s*\d/iu.test(requested)) return;
  const target = matches[0] ? scopeOf(matches[0]) : undefined;
  const kinds = sections.filter(section => section.request.test(requested));
  const specific = kinds.filter(section => section.id !== 'exercises');
  const desired = specific.length ? specific : kinds;
  if (desired.length !== 1) return;
  const kind = desired[0].id;

  const lines = text.normalize('NFC').split(/\r?\n/u).map(line => line.trim());
  const scopes = lines.flatMap((line, index) => {
    const match = NUMBERED_SCOPE.exec(line);
    return match ? [{ ...scopeOf(match), index }] : [];
  });
  const located = target ? scopes.filter(scope => scope.kind === target.kind && scope.number === target.number) : [];
  if (target && located.length !== 1) return;
  const start = located[0]?.index ?? -1;
  const end = target
    ? scopes.find(scope => scope.index > start && (scope.kind === target.kind || scope.kind === 'chương' ||
      (target.kind === 'bài' && scope.kind === 'chủ đề')))?.index ?? lines.length
    : lines.length;
  const headings = lines.slice(start + 1, end).flatMap((line, index) =>
    sectionHeading(line) === kind ? [start + 1 + index] : []);
  if (headings.length !== 1) return;
  const headingIndex = headings[0];
  let stop = headingIndex + 1;
  while (stop < end && !boundary(lines[stop]) && !NUMBERED_SCOPE.test(lines[stop])) stop++;
  if (stop === lines.length && text.length >= 349_998) return;
  const body = lines.slice(headingIndex + 1, stop).filter(Boolean);
  if (!body.length) return;

  if (kind === 'mc') {
    const questions = body.flatMap((line, index) => {
      const match = QUESTION_LEAD.exec(line);
      return match ? [{ index, number: Number(match[1]) }] : [];
    });
    if (!questions.length || !questions.every(({ index, number }, i) => {
      if (i && number !== questions[i - 1].number + 1) return false;
      const block = body.slice(index, questions[i + 1]?.index).join('\n');
      return [...block.matchAll(/(?<!\S)([A-D])[.)：:]\s*\S/gu)].map(match => match[1]).join('') === 'ABCD';
    })) return;
  }
  return { heading: lines[headingIndex], body };
}

export async function extractLibrarySection(ownerId: string, fileIds: unknown, prompt: string) {
  const selected = Array.isArray(fileIds) ? [...new Set(fileIds)] : [];
  if (!selected.length) return { reply: 'Đề đang mở còn trống. ' + CHOOSE_FILE };
  if (selected.length !== 1) return { reply: 'Hãy chọn đúng một tài liệu đính kèm để mình xác định nguồn cần trích.' };
  const id = selected[0];
  if (typeof id !== 'string' || !uuid.test(id)) return { reply: CHOOSE_FILE };
  const file = await getUserLibraryFileDetail(ownerId, id);
  if (!file?.fullText.trim()) return { reply: 'Không đọc được văn bản từ tệp đã chọn. Hãy chọn PDF có thể bôi đen chữ hoặc mở tệp và dán đoạn cần lấy trực tiếp vào đề.' };
  const result = locateSection(file.fullText, prompt);
  if (!result) return { reply: 'Mình chưa xác định được đầy đủ mục cần trích trong tệp. ' + CHOOSE_SECTION };
  const content = result.body.join('\n');
  if (MISSING_VISUAL.test(content) || /[\uFFFD\uE000-\uF8FF]|\(cid:\d+\)/u.test(content)) {
    return { reply: 'Mục này có hình, bảng hoặc ký tự mà lớp văn bản chưa thể hiện đầy đủ. Hãy sao chép nội dung và chèn hình từ trang gốc trực tiếp vào đề để giữ đủ dữ kiện.' };
  }
  if (content.length > 24_000) return { reply: 'Mục này quá dài cho một bản nháp. Hãy chọn mục nhỏ hơn hoặc chia tài liệu rồi trích từng phần.' };
  return {
    reply: 'Đã trích phần yêu cầu từ tài liệu đã chọn. Bạn có thể xem trước và đối chiếu với tệp gốc trước khi đưa vào đề.',
    html: '<h3>' + escapeHtml(result.heading) + '</h3>\n' + result.body.map(line => '<p>' + escapeHtml(line) + '</p>').join('\n'),
  };
}
