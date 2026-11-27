import { PRINT_SHARED_CSS, sanitizeExamHtml } from '@/lib/html-sanitize';
import { escapeHtml } from '@/lib/math';

export function sanitizeReleaseHtml(html: string): string {
  return sanitizeExamHtml(html);
}

export { escapeHtml };

export function releaseArtifact(title: string, code: string, releaseId: string, content: string): string {
  const safeContent = sanitizeReleaseHtml(content);
  const alreadyHasCode = /mã\s*đề/i.test(safeContent);
  const codeBadge = alreadyHasCode
    ? ''
    : `<div class="release-code">Mã đề: <b>${escapeHtml(code)}</b></div>`;
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${escapeHtml(title)} — Mã đề ${escapeHtml(code)}</title><style>${PRINT_SHARED_CSS}.release-code{text-align:right;font:11pt 'Times New Roman',Times,serif;margin-bottom:6px}</style></head><body data-release-id="${escapeHtml(releaseId)}" data-exam-code="${escapeHtml(code)}">${codeBadge}${safeContent}</body></html>`;
}
