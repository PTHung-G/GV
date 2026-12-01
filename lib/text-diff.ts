/**
 * Formula-safe token-level LCS diff.
 * Treats inline and display LaTeX expressions as atomic tokens.
 */

import { renderMathInHtml } from './math';

const ATOMIC_TOKEN_RE = /(\$\$[\s\S]+?\$\$|\$[^$\n]+\$|\s+|[^\s$]+)/g;

export function tokenizeMathAware(text: string): string[] {
  return text.match(ATOMIC_TOKEN_RE) ?? [];
}

function escapeHtml(raw: string): string {
  return raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function htmlToPlainWithLatex(html: string): string {
  if (typeof window === 'undefined') return html.replace(/<[^>]+>/g, ' ');
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  for (const el of Array.from(tpl.content.querySelectorAll<HTMLElement>('span.doc-math'))) {
    if (el.dataset.latex) el.outerHTML = el.dataset.latex;
  }
  for (const br of Array.from(tpl.content.querySelectorAll('br'))) {
    br.replaceWith('\n');
  }
  for (const blk of Array.from(tpl.content.querySelectorAll('p, div, tr, li, h1, h2, h3'))) {
    blk.insertAdjacentText('afterend', '\n');
  }
  return (tpl.content.textContent ?? '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n/g, '\n').trim();
}

/**
 * Computes a clean visual HTML diff (with rendered KaTeX!) between `beforeHtml` and `afterHtml`.
 */
export function buildVisualDiffHtml(beforeHtml: string, afterHtml: string): {
  html: string;
  addedCount: number;
  removedCount: number;
} {
  const aTokens = tokenizeMathAware(htmlToPlainWithLatex(beforeHtml)).slice(0, 350);
  const bTokens = tokenizeMathAware(htmlToPlainWithLatex(afterHtml)).slice(0, 350);

  const m = aTokens.length;
  const n = bTokens.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (aTokens[i] === bTokens[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  type Op = { kind: 'same' | 'del' | 'add'; text: string };
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  let addedCount = 0;
  let removedCount = 0;

  while (i < m && j < n) {
    if (aTokens[i] === bTokens[j]) {
      ops.push({ kind: 'same', text: aTokens[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      if (aTokens[i].trim()) removedCount += 1;
      ops.push({ kind: 'del', text: aTokens[i] });
      i += 1;
    } else {
      if (bTokens[j].trim()) addedCount += 1;
      ops.push({ kind: 'add', text: bTokens[j] });
      j += 1;
    }
  }
  while (i < m) {
    if (aTokens[i].trim()) removedCount += 1;
    ops.push({ kind: 'del', text: aTokens[i] });
    i += 1;
  }
  while (j < n) {
    if (bTokens[j].trim()) addedCount += 1;
    ops.push({ kind: 'add', text: bTokens[j] });
    j += 1;
  }

  // Coalesce adjacent ops of the same kind for clean spans
  const merged: Op[] = [];
  for (const op of ops) {
    const prev = merged[merged.length - 1];
    if (prev && prev.kind === op.kind) {
      prev.text += op.text;
    } else {
      merged.push({ ...op });
    }
  }

  const rawHtml = merged
    .map((seg) => {
      const escaped = escapeHtml(seg.text).replace(/\n/g, '<br/>');
      if (seg.kind === 'del') {
        return `<del class="rounded-sm bg-danger-soft px-1 text-danger line-through">${escaped}</del>`;
      }
      if (seg.kind === 'add') {
        return `<ins class="rounded-sm bg-ok-soft px-1 font-medium text-ok no-underline">${escaped}</ins>`;
      }
      return escaped;
    })
    .join('');

  return {
    html: renderMathInHtml(rawHtml),
    addedCount,
    removedCount,
  };
}
