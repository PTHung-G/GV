import type { AnswerKeyQuestion } from './grading/rubric';
import {
  fontSizePtForChoice,
  normalizeDocSettings,
  printFontStackForChoice,
  type DocSettings,
} from './doc-settings';
import { examContentHash } from './exam-revision';
import { PRINT_SHARED_CSS, sanitizeExamHtml } from './html-sanitize';
import { escapeHtml } from './math';

export type ExportSnapshot = {
  sourceExamId?: string;
  title: string;
  content: string;
  subject?: string;
  capturedAt?: string;
  docSettings?: DocSettings;
  answerKey?: { content: string; sourceContentHash?: string; answerKeyQuestions?: AnswerKeyQuestion[] };
};

export type PrintHtmlOptions = {
  settings?: Partial<DocSettings>;
  watermark?: string;
};

export function exportKeyStatus(snapshot: ExportSnapshot): 'missing' | 'unverified' | 'stale' | 'current' {
  if (!snapshot.answerKey) return 'missing';
  if (!snapshot.answerKey.sourceContentHash) return 'unverified';
  return snapshot.answerKey.sourceContentHash === examContentHash(snapshot.content) ? 'current' : 'stale';
}

/** Only single A–D answers are recognized: true/false and essays must never become MC silently. */
export function exportMcNumbers(questions: AnswerKeyQuestion[]): number[] {
  const numbers = questions.flatMap((q, index) => {
    if (q.type === 'essay' || q.steps?.length || !/^[A-D]$/i.test(q.answer.trim())) return [];
    return [Number(/\d+/.exec(q.label)?.[0] ?? index + 1)];
  });
  if (numbers.some(n => !Number.isInteger(n) || n < 1 || n > 999) || new Set(numbers).size !== numbers.length) return [];
  return numbers;
}

/** Strict isomorphic allowlist: no scripts, event handlers, frames, active URLs or raw CSS. */
export function safeExportHtml(content: string): string {
  const origin = typeof location !== 'undefined' ? location.origin : undefined;
  return sanitizeExamHtml(content, { origin });
}

function buildSettingsOverrideCss(settings: DocSettings): string {
  const { top, right, bottom, left } = settings.margins;
  const pageSize = settings.orientation === 'landscape' ? 'A4 landscape' : 'A4 portrait';
  const screenWidth = settings.orientation === 'landscape' ? '297mm' : '210mm';
  const fontFamily = printFontStackForChoice(settings.font);
  const fontPt = fontSizePtForChoice(settings.fontSize);
  const lineHeight = settings.lineHeight;
  const safeBottom = settings.showPageNumbers ? Math.max(bottom, 15) : bottom;
  return [
    `@page{size:${pageSize};margin:${top}mm ${right}mm ${safeBottom}mm ${left}mm}`,
    `body{font-family:${fontFamily};font-size:${fontPt}pt;line-height:${lineHeight}}`,
    `@media screen{body{max-width:${screenWidth};padding:${top}mm ${right}mm ${safeBottom}mm ${left}mm}}`,
  ].join('');
}

export function exportPrintHtml(title: string, content: string, options: PrintHtmlOptions = {}): string {
  const settings = options.settings ? normalizeDocSettings(options.settings) : null;
  const overrideCss = settings ? buildSettingsOverrideCss(settings) : '';
  const watermarkText = (options.watermark ?? settings?.watermark ?? '').trim();
  const watermarkHtml = watermarkText
    ? `<div class="doc-watermark" aria-hidden="true"><span>${escapeHtml(watermarkText)}</span></div>`
    : '';
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>
${PRINT_SHARED_CSS}${overrideCss}
</style></head><body>${watermarkHtml}${safeExportHtml(content)}</body></html>`;
}
