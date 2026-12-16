import type { ExamDoc } from "@/lib/docs-store";
import { examContentHash } from "@/lib/exam-revision";
import { splitEmbeddedAnswerKey } from "@/lib/exam-answer-split";
import { parseAnswerKeyHtml } from "@/lib/grading/answer-key-html";
import type { BankState } from "@/lib/question-bank/types";
import { questionHtml } from "@/lib/question-bank/validation";
import { isQuestionLeadBlock, isSectionBlock } from "@/lib/question-unit";
import { validFigure, type Question } from "./activity";
import { sanitizeExamHtml } from "@/lib/html-sanitize";
import { resolveGeneratedImageSrc } from "@/lib/generated-image";

function fragment(html: string) {
  const detached = document.implementation.createHTMLDocument("");
  const template = detached.createElement("template");
  template.innerHTML = html;
  const root = detached.createElement("div");
  root.append(template.content);
  return root;
}
function plain(root: HTMLElement) {
  const copy = root.cloneNode(true) as HTMLElement;
  copy
    .querySelectorAll("svg,img,canvas,script,style")
    .forEach((node) => node.remove());
  copy.querySelectorAll("[data-latex],.katex").forEach((node) => {
    const math =
      node.getAttribute("data-latex") ||
      node.querySelector("annotation")?.textContent;
    if (math) node.replaceWith("\\(" + math + "\\)");
  });
  copy.querySelectorAll("br").forEach((n) => n.replaceWith("\n"));
  copy.querySelectorAll("tr,p,li,div").forEach((n) => n.append("\n"));
  return (copy.textContent || "")
    .replace(/[^\S\n]+/g, " ")
    .replace(/\n\s*\n/g, "\n")
    .trim();
}
function question(html: string, answer = ""): Question {
  const root = fragment(html);
  const figures = Array.from(root.querySelectorAll("svg,img,canvas"))
    .filter((el) => !el.closest(".katex,.doc-math"))
    .map((el) => {
      const alt = (
        el.getAttribute("alt") ||
        el.closest("figure")?.querySelector("figcaption")?.textContent ||
        "Hình minh họa"
      ).slice(0, 180);
      let src = resolveGeneratedImageSrc(
        (el.getAttribute("src") || "").replace(/\s/g, ""),
      );
      if (el.tagName.toLowerCase() === "svg") {
        el.setAttribute("xmlns", "http://www.w3.org/2000/svg");
        const svg = sanitizeExamHtml(el.outerHTML, { renderMath: false });
        const bytes = new TextEncoder().encode(svg);
        if (bytes.length > 550000 || !svg.startsWith("<svg"))
          throw Error("Hình SVG không đọc được");
        src =
          "data:image/svg+xml;base64," +
          btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
      }
      if (src.startsWith(location.origin + "/"))
        src = src.slice(location.origin.length);
      if (!validFigure(src)) throw Error("Hình minh họa không khả dụng");
      return { src, alt };
    });
  let choices = Array.from(root.querySelectorAll(".doc-grid-cell")).map(
    (el) => {
      const text = plain(el as HTMLElement).replace(/^[A-F][.)]\s*/, "");
      el.remove();
      return text;
    },
  );
  let prompt = plain(root).replace(
    /^(?:Câu|Bài|Question)\s+\d+\s*[.:)]?\s*/iu,
    "",
  );
  if (!choices.length) {
    const parts = prompt.split(/\n(?=[A-F][.)]\s)/);
    if (
      parts.length >= 3 &&
      parts
        .slice(1)
        .every((part, i) => part.startsWith(String.fromCharCode(65 + i)))
    ) {
      prompt = parts[0];
      choices = parts.slice(1).map((p) => p.slice(2).trim());
    }
  }
  if (
    !figures.length &&
    /(?:hình (?:vẽ|bên|dưới|trên|số|\d)|figure \d|diagram below)/iu.test(prompt)
  )
    throw Error("Câu hỏi tham chiếu đến hình chưa có trong nguồn");
  if (figures.length > 4) throw Error("Một câu hỗ trợ tối đa 4 hình");
  return { prompt, choices, answer, ...(figures.length ? { figures } : {}) };
}
export type SourceItem = {
  name: string;
  question?: Question;
  issue?: string;
  index?: number;
};
function sourceItem(
  name: string,
  html: string,
  answer?: string,
  explanation?: string,
): SourceItem {
  try {
    const q = {
      ...question(html, answer),
      label: name.slice(0, 120),
      ...(explanation ? { explanation: explanation.slice(0, 1200) } : {}),
    };
    return q.prompt &&
      q.prompt.length <= 2400 &&
      q.answer.length <= 600 &&
      q.choices.length <= 6 &&
      q.choices.every((c) => c && c.length <= 400)
      ? { name, question: q }
      : { name, issue: "Nội dung vượt độ dài hoặc thiếu câu dẫn" };
  } catch (error) {
    return {
      name,
      issue: error instanceof Error ? error.message : "Không đọc được câu hỏi",
    };
  }
}
export function examItems(doc: ExamDoc, key?: ExamDoc): SourceItem[] {
  const split = splitEmbeddedAnswerKey(doc.content);
  const blocks = Array.from(
    fragment(split.cleanExamHtml).children,
  ) as HTMLElement[];
  const groups: {
    label: string;
    html: string;
    section: number;
    index: number;
  }[] = [];
  let section = 1,
    seenQuestions = false;
  const sections = new Map<HTMLElement, number>();
  for (const el of blocks) {
    if (isQuestionLeadBlock(el)) seenQuestions = true;
    if (
      seenQuestions &&
      /^\s*(?:(?:PHẦN|Phần)\s+[IVXLC\d]+|(?:PART|Part|SECTION|Section)\s+(?:[IVXLC\d]+|[A-Z])(?=[.:–—-]|\s|$)|[IVXLC]+\.\s)/u.test(el.textContent || "") &&
      isSectionBlock(el)
    ) {
      section++;
      seenQuestions = false;
    }
    sections.set(el, section);
  }
  if (doc.structure) {
    const byId = new Map(
      blocks.map((el) => [el.getAttribute("data-sdt-block"), el]),
    );
    for (const q of doc.structure.questions) {
      const ids = new Set([...q.contextBlockIds, ...q.bodyBlockIds]);
      if ([...ids].some((id) => !byId.has(id))) {
        groups.push({ label: q.label, html: "", section: 0, index: -1 });
        continue;
      }
      const lead = byId.get(q.bodyBlockIds[0])!;
      groups.push({
        label: q.label,
        index: blocks.indexOf(lead),
        section: sections.get(lead) ?? 1,
        html: blocks
          .filter((el) => ids.has(el.getAttribute("data-sdt-block") || ""))
          .map((el) => el.outerHTML)
          .join(""),
      });
    }
  } else {
    let current: (typeof groups)[number] | null = null;
    let context = "";
    for (const [index, el] of blocks.entries()) {
      if (isSectionBlock(el)) {
        current = null;
        context = "";
        continue;
      }
      if (
        /^\s*(?:đọc (?:đoạn|văn bản)|dựa vào|cho thông tin|read the passage)/iu.test(
          el.textContent || "",
        ) &&
        !isQuestionLeadBlock(el)
      ) {
        current = null;
        context = el.outerHTML;
        continue;
      }
      if (isQuestionLeadBlock(el)) {
        current = {
          label:
            el.textContent?.match(/^(?:Câu|Bài|Question)\s+\d+/iu)?.[0] || "Câu hỏi",
          html: context,
          index,
          section: sections.get(el) ?? 1,
        };
        groups.push(current);
      }
      if (current) current.html += el.outerHTML;
      else if (context) context += el.outerHTML;
    }
  }
  const keys =
    key &&
    (!key.sourceContentHash ||
      key.sourceContentHash === examContentHash(doc.content) ||
      key.sourceContentHash === examContentHash(split.cleanExamHtml))
      ? key.answerKeyQuestions?.length
        ? key.answerKeyQuestions
        : parseAnswerKeyHtml(key.content)
      : split.hasEmbeddedKey
        ? parseAnswerKeyHtml(split.extractedKeyHtml)
        : undefined;
  const numberOf = (raw: string) =>
    Number(
      raw.match(/(?:Câu|Bài|Question)\s*(\d+)/iu)?.[1] ??
        raw.match(/^\s*(\d+)/u)?.[1],
    );
  return groups.map((g) => {
    const number = numberOf(g.label);
    const sameNumber = groups.filter((item) => numberOf(item.label) === number);
    const matched = keys?.filter(
      (k) =>
        (k.displayNo ?? numberOf(k.label)) === number &&
        (k.sectionNo ? k.sectionNo === g.section : sameNumber.length === 1),
    );
    const key = matched?.length === 1 ? matched[0] : undefined;
    return {
      ...sourceItem(
        sameNumber.length > 1 ? `Phần ${g.section} · ${g.label}` : g.label,
        g.html,
        key?.answer,
        key?.steps?.map((s) => s.text).join("\n"),
      ),
      index: g.index,
    };
  });
}
export function bankItems(bank: BankState): SourceItem[] {
  const sources = new Map(bank.sources.map((s) => [s.id, s]));
  return bank.questions.map((q) => {
    const s = sources.get(q.sourceId);
    return s
      ? sourceItem(q.label, q.customHtml || questionHtml(s, q), q.answer || "")
      : { name: q.label };
  });
}
