import { parseFragment, type DefaultTreeAdapterMap } from 'parse5';

const NON_CONTENT = new Set(['script', 'style', 'template']);
const EDITABLE_OBJECTS = new Set(['svg', 'math', 'table', 'hr', 'canvas', 'video', 'audio']);

export function hasEditableCanvasContent(html: string | undefined): boolean {
  if (typeof html !== 'string' || !html.trim()) return false;
  const nodes: DefaultTreeAdapterMap['childNode'][] = [...parseFragment(html).childNodes];
  while (nodes.length) {
    const node = nodes.pop()!;
    if ('value' in node && /[^\s\u200b-\u200d\ufeff]/u.test(node.value)) return true;
    if (!('tagName' in node) || NON_CONTENT.has(node.tagName) || node.attrs.some(attr => attr.name === 'hidden')) continue;
    if (EDITABLE_OBJECTS.has(node.tagName) || (node.tagName === 'img' && node.attrs.some(attr => attr.name === 'src' && attr.value))) return true;
    for (const child of node.childNodes) nodes.push(child);
  }
  return false;
}
