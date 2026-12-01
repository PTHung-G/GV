import type { DefaultTreeAdapterMap } from 'parse5';

type Node = DefaultTreeAdapterMap['childNode'];
type Text = DefaultTreeAdapterMap['textNode'];

// Inline markup can divide a visible phrase. New lines, cells and embedded
// objects separate editable text and must never be swallowed by a replacement.
const boundaries = new Set('address article aside blockquote br caption dd div dl dt figcaption figure footer h1 h2 h3 h4 h5 h6 header hr li main ol p pre section table td th ul'.split(' '));
const objects = new Set(['img', 'math', 'svg', 'script', 'style', 'template', 'iframe', 'video', 'audio', 'canvas']);

function textRuns(root: Node) {
  const runs: Text[][] = [];
  let run: Text[] = [];
  function flush() {
    if (run.length) runs.push(run);
    run = [];
  }
  function visit(node: Node) {
    if ('value' in node) {
      if (node.value) run.push(node);
      return;
    }
    if (!('tagName' in node)) return;
    if (objects.has(node.tagName) || node.attrs.some(a => a.name === 'hidden' || (a.name === 'contenteditable' && a.value === 'false'))) {
      flush();
      return;
    }
    const boundary = boundaries.has(node.tagName);
    if (boundary) flush();
    node.childNodes.forEach(visit);
    if (boundary) flush();
  }
  visit(root);
  flush();
  return runs;
}

export function canvasText(root: Node) {
  return textRuns(root).map(run => run.map(node => node.value).join('')).join('\n');
}

const spaces = /[\t\n\f\r \u00a0]+/g;

function textOffsets(raw: string) {
  const offsets = [0];
  for (const match of raw.matchAll(/[\t\n\f\r \u00a0]+|[^\t\n\f\r \u00a0]/g)) {
    offsets.push(match.index + match[0].length);
  }
  return offsets;
}

export function replaceCanvasText(root: Node, find: string, replacement: string, occurrence?: unknown) {
  if (occurrence !== undefined && (typeof occurrence !== 'number' || !Number.isSafeInteger(occurrence) || occurrence < 1)) {
    throw new Error('occurrence phải là số thứ tự từ 1.');
  }
  const needle = find.replace(spaces, ' ');
  if (!needle) throw new Error('Cần nhập văn bản muốn tìm.');
  let count = 0;
  let chosen: { nodes: Text[]; raw: string; start: number; end: number } | undefined;
  const examples: string[] = [];
  const runs = textRuns(root);
  for (const nodes of runs) {
    const raw = nodes.map(node => node.value).join('');
    const normalized = raw.replace(spaces, ' ');
    let index = normalized.indexOf(needle);
    if (index < 0) continue;
    // Map normalized offsets back to the original UTF-16 DOM offsets, including
    // all the source characters represented by a collapsed space.
    const offsets = textOffsets(raw);
    while (index >= 0) {
      count++;
      const end = index + needle.length;
      if (count === (occurrence ?? 1)) chosen = { nodes, raw, start: offsets[index], end: offsets[end] };
      if (examples.length < 5) examples.push(`#${count} «${normalized.slice(Math.max(0, index - 28), Math.min(end, index + 60) + 28)}»`);
      index = normalized.indexOf(needle, end);
    }
  }
  if (!count) {
    const preview = runs.map(nodes => nodes.map(node => node.value).join('')).join(' | ').replace(spaces, ' ').slice(0, 240);
    throw new Error(`Tìm thấy 0 vị trí cho «${find.slice(0, 80)}». Văn bản hiện có: «${preview}». Đọc lại khối hoặc chọn khối khác.`);
  }
  if (!chosen || (occurrence === undefined && count !== 1)) {
    throw new Error(`Tìm thấy ${count} vị trí. Chọn occurrence từ 1 đến ${count} hoặc thêm ngữ cảnh vào find. ${examples.join(' · ')}`);
  }
  // Only touch the differing substring so unchanged characters keep their marks.
  const { raw, nodes } = chosen;
  let { start, end } = chosen;
  const original = raw.slice(start, end);
  if (original === replacement) return;
  let insert = replacement;
  const normalizedReplacement = replacement.replace(spaces, ' ');
  if (normalizedReplacement !== needle) {
    let prefix = 0;
    let suffix = 0;
    const shortest = Math.min(needle.length, normalizedReplacement.length);
    while (prefix < shortest && needle[prefix] === normalizedReplacement[prefix]) prefix++;
    while (suffix < shortest - prefix && needle.at(-1 - suffix) === normalizedReplacement.at(-1 - suffix)) suffix++;
    const sourceOffsets = textOffsets(original);
    const replacementOffsets = textOffsets(replacement);
    end = start + sourceOffsets[needle.length - suffix];
    start += sourceOffsets[prefix];
    insert = replacement.slice(replacementOffsets[prefix], replacementOffsets[normalizedReplacement.length - suffix]);
  }
  let offset = 0;
  let inserted = false;
  for (const node of nodes) {
    const next = offset + node.value.length;
    const coversText = next > start && offset < end;
    const insertHere = !inserted && start === end && offset <= start && (next > start || (next === start && start > chosen.start));
    if (coversText || insertHere) {
      node.value = node.value.slice(0, Math.max(0, start - offset)) + (inserted ? '' : insert) + node.value.slice(Math.max(0, end - offset));
      inserted = true;
    }
    offset = next;
  }
}
