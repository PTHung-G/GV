import { parseFragment, type DefaultTreeAdapterMap } from 'parse5';
import { examContentHash } from './exam-revision';
import { serializeOuter } from 'parse5';

type Slot = {
  sectionNo: number;
  displayNo: number;
  points?: number;
  signature?: string;
  excerpt?: string;
  sectionTitle?: string;
  choiceList?: boolean;
  images?: string[];
  sublabels?: string[];
  parts?: { id: string; points?: number }[];
  subpoints?: Record<string, number>;
};
type Section = { no: number; points?: number; perQuestion?: number };
export type ScorePlan = {
  questions: Slot[];
  sections: Section[];
  total?: number;
};

const amount = /(\d+(?:[.,]\d+)?)\s*(?:điểm|đ|points?|marks?)(?!\p{L})/iu;
const scoreAnnotation =
  /^\s*[.:)–-]?\s*[(\[]\s*(\d+(?:[.,]\d+)?)\s*(?:điểm|đ|points?|marks?)\s*[)\]]/iu;
const englishRate =
  /(?:each|every)\s+(?:question|item)(?:\s+(?:is|worth|carries|has))*(?:\s*[:=–-])?\s*(\d+(?:[.,]\d+)?)\s*(?:points?|marks?)/iu;
const totalLabel =
  /(?:total\s+(?:marks?|points?|score)|(?:maximum|max\.?)\s+(?:marks?|points?|score)|tổng\s*(?:số\s*)?điểm(?:\s+(?:toàn\s+)?(?:bài|đề))?|thang\s*điểm)\s*[:=–-]?\s*(\d+(?:[.,]\d+)?)/iu;

export function sourceLines(
  html: string,
  withMedia = false,
  media?: Map<string, string[]>,
) {
  if (!/<[a-z][\w-]*(?:\s|>|\/)/i.test(html))
    return html
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  const lines: string[] = [];
  let line = '';
  function flush() {
    const value = line.replace(/\s+/g, ' ').trim();
    if (value) lines.push(value);
    line = '';
  }
  function visit(node: DefaultTreeAdapterMap['node']) {
    if ('value' in node) {
      line += node.value;
      return;
    }
    if (!('childNodes' in node)) return;
    const tag = 'tagName' in node ? node.tagName : '';
    if (['img', 'figure', 'svg', 'math'].includes(tag) && 'tagName' in node) {
      if (withMedia) {
        const attr = (el: typeof node, name: string) =>
          el.attrs.find((a) => a.name === name)?.value ?? '';
        const descriptions: string[] = [];
        const images: string[] = [];
        const describe = (el: typeof node) => {
          if (el.tagName === 'img' && attr(el, 'src'))
            images.push(attr(el, 'src'));
          for (const name of [
            'alt',
            'aria-label',
            'data-figure',
            'data-figure-spec',
          ]) {
            const value = attr(el, name);
            if (value) descriptions.push(value.slice(0, 1500));
          }
          if (['title', 'desc', 'figcaption', 'text'].includes(el.tagName)) {
            const words = el.childNodes
              .flatMap((c) => ('value' in c ? [c.value] : []))
              .join(' ');
            if (words.trim()) descriptions.push(words);
          }
          el.childNodes.forEach((c) => {
            if ('tagName' in c) describe(c);
          });
        };
        describe(node);
        const hash = examContentHash(serializeOuter(node));
        if (images.length) media?.set(hash, images);
        line +=
          ' [Hình ' +
          hash +
          ': ' +
          (descriptions.join(' ').slice(0, 2000) || 'chưa có mô tả') +
          '] ';
      }
      return;
    }
    if (['script', 'style'].includes(tag)) return;
    if (withMedia && 'attrs' in node) {
      const latex = node.attrs.find((a) => a.name === 'data-latex')?.value;
      if (latex) line += ' ' + latex + ' ';
    }
    const block =
      /^(br|p|div|h[1-6]|li|td|th|section|article|blockquote)$/.test(tag);
    if (block) flush();
    node.childNodes.forEach(visit);
    if (block) flush();
  }
  visit(parseFragment(html));
  flush();
  return lines;
}

export function readScorePlan(
  html: string,
  captureContent = false,
  collectImages = false,
): ScorePlan {
  const plan: ScorePlan = { questions: [], sections: [] };
  let section: Section = { no: 0 };
  let nextSection = 0;
  let current: Slot | undefined;
  let afterSectionHeading = false;
  let sectionTitle = '';
  const media = collectImages ? new Map<string, string[]>() : undefined;
  let range: [number, number] | undefined;
  let body: string[] = [];
  let shared: string[] = [];
  function finishQuestion() {
    if (captureContent && current) {
      const inRange =
        !range ||
        (current.displayNo >= range[0] && current.displayNo <= range[1]);
      current.excerpt = [...(inRange ? shared : []), ...body].join('\n');
      if (media)
        current.images = [
          ...new Set(
            Array.from(
              current.excerpt.matchAll(/\[Hình (v1-\d+-[a-f0-9]+):/g),
            ).flatMap((m) => media.get(m[1]) ?? []),
          ),
        ];
      current.signature = examContentHash(
        sectionTitle + '\n' + current.excerpt,
      );
      current.choiceList =
        body.some((l) => /^A[.)]\s/u.test(l)) &&
        body.some((l) => /(?:^|\s)B[.)]\s/u.test(l));
    }
    body = [];
  }
  for (const line of sourceLines(html, captureContent, media)) {
    const interval =
      /(?:questions?|(?:các\s+)?câu)\s*(\d+)\s*(?:[-–—]|to|through|đến|tới)\s*(?:(?:question|câu)\s*)?(\d+)(?!\d)/iu.exec(
        line,
      );
    const numberedQuestion = /^(?:question|câu|bài)\s*\d+\s*[.:)]/iu.test(line);
    const materialStart =
      /^(?:(?:reading\s+)?(?:passage|text|extract|document|article|đoạn\s+(?:văn|trích)|văn\s+bản|ngữ\s+liệu)\s+(?:[a-z]|\d+|[ivxlcdm]+)(?=[\s.:)–-]|$)|read\s+(?:the\s+|this\s+|passage\s+)|(?:đọc|xét|dựa\s+vào)\s+(?:đoạn|ngữ liệu|văn bản|bảng|hình))/iu.test(
        line,
      );
    if (
      !/^(?:phần|part|section)\s+(?:[ivxlcdm]+|\d+|[a-z])(?=[\s.:)–-]|$)/iu.test(
        line,
      ) &&
      !numberedQuestion &&
      (materialStart || interval)
    ) {
      if (current) {
        finishQuestion();
        current = undefined;
        shared = [];
        range = undefined;
      }
      if (interval) range = [Number(interval[1]), Number(interval[2])];
      if (captureContent) shared.push(line);
      continue;
    }
    if (afterSectionHeading) {
      afterSectionHeading = false;
      const separateTotal =
        /^\(?\s*(\d+(?:[.,]\d+)?)\s*(?:điểm|đ|points?|marks?)\s*\)?$/iu.exec(
          line,
        );
      if (separateTotal) {
        section.points = Number(separateTotal[1].replace(',', '.'));
        continue;
      }
    }
    if (
      /^(?:(?:phần|section|part)\s+(?:[ivxlcdm]+|\d+|[a-z])(?=[\s.:)–-]|$)|phần\s+(?:trắc\s+nghiệm|tự\s+luận|đọc\s+hiểu|làm\s+văn|viết|nghe|nói|trả\s+lời\s+ngắn|đúng\s*\/?\s*sai|kiến\s+thức\s+ngôn\s+ngữ)\b)/iu.test(
        line,
      )
    ) {
      finishQuestion();
      current = undefined;
      sectionTitle = line;
      range = undefined;
      shared = [];
      afterSectionHeading = true;
      section = { no: ++nextSection };
      plan.sections.push(section);
      const header = line
        .replace(englishRate, '')
        .replace(
          /(?:mỗi\s+câu[^;,)]{0,40}?\d+(?:[.,]\d+)?\s*(?:điểm|đ|points?|marks?)|\d+(?:[.,]\d+)?\s*(?:điểm|đ|points?|marks?)\s*\/\s*câu)/giu,
          '',
        );
      const points = amount.exec(header)?.[1] ?? totalLabel.exec(header)?.[1];
      if (points) section.points = Number(points.replace(',', '.'));
    } else {
      const question = /^(?:câu|bài|question)\s*(\d+)(?=[\s.:)(\[–-]|$)/iu.exec(
        line,
      );
      if (question) {
        const tail = line.slice(question[0].length);
        // Avoid interpreting instructions such as "Câu 1 đến câu 4..." as a question.
        if (!/^\s*(?:[.:)(\[–-]|$)/u.test(tail)) continue;
        const pts =
          scoreAnnotation.exec(tail)?.[1] ??
          /[\[(]\s*(\d+(?:[.,]\d+)?)\s*(?:điểm|đ|points?|marks?)\s*[\])]\s*$/iu.exec(
            tail,
          )?.[1];
        finishQuestion();
        if (captureContent) body.push(line);
        current = {
          ...(captureContent ? { sectionTitle } : {}),
          sectionNo: section.no,
          displayNo: Number(question[1]),
          points: pts ? Number(pts.replace(',', '.')) : undefined,
        };
        plan.questions.push(current);
        continue;
      }
      if (captureContent) {
        if (current) body.push(line);
        else shared.push(line);
      }
      const sub =
        /^\s*(?:ý\s+)?(?:\(([a-z]|\d+|[ivx]+)\)|([a-z]|\d+|[ivx]+)[.)])\s*/u.exec(
          line,
        );
      if (sub && current) {
        const id = sub[1] ?? sub[2];
        (current.sublabels ??= []).push(id);
        const rest = line.slice(sub[0].length);
        const pts =
          scoreAnnotation.exec(rest)?.[1] ??
          /\[\s*(\d+(?:[.,]\d+)?)\s*(?:điểm|đ|points?|marks?)\s*\]\s*$/iu.exec(
            rest,
          )?.[1] ??
          /\(\s*(\d+(?:[.,]\d+)?)\s*(?:điểm|đ|points?|marks?)\s*\)\s*$/iu.exec(
            rest,
          )?.[1];
        (current.parts ??= []).push({
          id,
          points: pts ? Number(pts.replace(',', '.')) : undefined,
        });
        if (pts) (current.subpoints ??= {})[id] = Number(pts.replace(',', '.'));
      }
      const sectionTotal =
        /^(?:section\s+(?:total|score)|subtotal|total\s+(?:for|of)\s+(?:this\s+)?(?:section|part)|tổng(?:\s+số)?\s+điểm\s+(?:của\s+)?phần)(?:\s+(?:[ivxlcdm]+|\d+|này))?\s*[:=–-]?\s*(\d+(?:[.,]\d+)?)/iu.exec(
          line,
        );
      if (sectionTotal && section.no)
        section.points = Number(sectionTotal[1].replace(',', '.'));
      else {
        const explicitTotal =
          totalLabel.exec(line) ??
          /^total\s*[:=–-]\s*(\d+(?:[.,]\d+)?)\s*(?:marks?|points?)/iu.exec(
            line,
          ) ??
          /^tổng(?:\s+(?:toàn\s+bài|toàn\s+đề|cộng))?\s*[:=–-]\s*(\d+(?:[.,]\d+)?)\s*điểm/iu.exec(
            line,
          );
        if (explicitTotal)
          plan.total = Number(explicitTotal[1].replace(',', '.'));
      }
    }
    const each =
      /mỗi\s+câu(?:\s+(?:đúng|được|trắc nghiệm))*\s*[:=–-]?\s*(\d+(?:[.,]\d+)?)\s*(?:điểm|đ|points?|marks?)/iu.exec(
        line,
      );
    const perQuestion =
      each?.[1] ??
      englishRate.exec(line)?.[1] ??
      /(\d+(?:[.,]\d+)?)\s*(?:điểm|đ|points?|marks?)\s*\/\s*câu/iu.exec(
        line,
      )?.[1];
    if (perQuestion) {
      section.perQuestion = Number(perQuestion.replace(',', '.'));
      if (!section.no && !plan.sections.includes(section))
        plan.sections.push(section);
    }
  }
  finishQuestion();
  for (const slot of plan.questions)
    slot.points ??= plan.sections.find(
      (s) => s.no === slot.sectionNo,
    )?.perQuestion;
  return plan;
}

export const slotKey = (s: Slot) => `${s.sectionNo}:${s.displayNo}`;
