/**
 * Converts exam HTML (with LaTeX `$...$` / `$$...$$` or `.doc-math`) into clean
 * compilable Vietnamese LaTeX (`.tex`) and Markdown (`.md`) files.
 */
import { parseFragment, type DefaultTreeAdapterMap } from 'parse5';
import { splitMath } from './math';

type ChildNode = DefaultTreeAdapterMap['childNode'];
type Element = DefaultTreeAdapterMap['element'];

function isElement(n: ChildNode): n is Element {
  return 'tagName' in n;
}

function attrOf(el: Element, name: string): string {
  return el.attrs?.find((a) => a.name.toLowerCase() === name.toLowerCase())?.value ?? '';
}

function classesOf(el: Element): Set<string> {
  return new Set(attrOf(el, 'class').split(/\s+/).filter(Boolean));
}

function rawText(node: ChildNode): string {
  if (node.nodeName === '#text' && 'value' in node) return node.value;
  if ('childNodes' in node && Array.isArray(node.childNodes)) {
    return node.childNodes.map(rawText).join('');
  }
  return '';
}

function findAnnotation(el: Element): string {
  for (const c of el.childNodes ?? []) {
    if (!isElement(c)) continue;
    if (c.tagName.toLowerCase() === 'annotation') return rawText(c).trim();
    const nested = findAnnotation(c);
    if (nested) return nested;
  }
  return '';
}

function escapeLatexText(text: string): string {
  return text
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

function escapeTexWithMath(text: string): string {
  if (!text.includes('$')) return escapeLatexText(text);
  return splitMath(text)
    .map((seg) => (seg.type === 'text' ? escapeLatexText(seg.value) : seg.display ? `$$${seg.latex}$$` : `$${seg.latex}$`))
    .join('');
}

function inlineToLatex(nodes: ChildNode[]): string {
  let out = '';
  for (const n of nodes) {
    if (n.nodeName === '#text' && 'value' in n) {
      out += escapeTexWithMath(n.value.replace(/\u00a0/g, ' '));
      continue;
    }
    if (!isElement(n)) continue;
    const tag = n.tagName.toLowerCase();
    const cls = classesOf(n);
    if (cls.has('katex-html') || cls.has('doc-watermark')) continue;
    if (tag === 'br') {
      out += ' \\\\\n';
      continue;
    }
    if (cls.has('doc-math') || cls.has('katex') || tag === 'math') {
      const tex = attrOf(n, 'data-latex').trim() || findAnnotation(n) || rawText(n).trim();
      const disp = cls.has('doc-math-display') || cls.has('katex-display');
      if (tex) out += disp ? `\n\\[\n${tex}\n\\]\n` : `$${tex}$`;
      continue;
    }
    const inner = inlineToLatex(n.childNodes ?? []);
    if (cls.has('doc-boxed')) out += `\\fbox{\\textbf{${inner}}}`;
    else if (tag === 'b' || tag === 'strong') out += `\\textbf{${inner}}`;
    else if (tag === 'i' || tag === 'em') out += `\\textit{${inner}}`;
    else if (tag === 'u') out += `\\underline{${inner}}`;
    else if (tag === 'sup') out += `\\textsuperscript{${inner}}`;
    else if (tag === 'sub') out += `\\textsubscript{${inner}}`;
    else out += inner;
  }
  return out;
}

function blocksToLatex(nodes: ChildNode[]): string {
  const parts: string[] = [];
  for (const n of nodes) {
    if (!isElement(n)) continue;
    const tag = n.tagName.toLowerCase();
    const cls = classesOf(n);
    if (cls.has('doc-watermark')) continue;

    if (cls.has('doc-header')) {
      const cols = (n.childNodes ?? []).filter((c): c is Element => isElement(c) && classesOf(c).has('doc-header-col'));
      const left = cols[0] ? (cols[0].childNodes ?? []).filter(isElement).map((p) => inlineToLatex(p.childNodes ?? [])).join(' \\\\ ') : '';
      const right = cols[1] ? (cols[1].childNodes ?? []).filter(isElement).map((p) => inlineToLatex(p.childNodes ?? [])).join(' \\\\ ') : '';
      parts.push(`\\noindent\\begin{tabular}{@{}p{0.44\\textwidth}p{0.52\\textwidth}@{}}\n\\centering ${left} & \\centering\\arraybackslash ${right}\n\\end{tabular}\n\\medskip`);
      continue;
    }

    if (cls.has('doc-grid')) {
      const cells = (n.childNodes ?? []).filter(isElement);
      const cols = Math.min(4, Math.max(1, Number(attrOf(n, 'data-columns')) || (cells.length >= 4 ? 2 : 1)));
      const spec = Array.from({ length: cols }, () => `p{${(0.96 / cols).toFixed(2)}\\textwidth}`).join('');
      const rows: string[] = [];
      for (let i = 0; i < cells.length; i += cols) {
        const slice = cells.slice(i, i + cols).map((c) => inlineToLatex(c.childNodes ?? []).trim());
        while (slice.length < cols) slice.push('');
        rows.push(slice.join(' & '));
      }
      parts.push(`\\noindent\\begin{tabular}{@${spec}@{}}\n${rows.join(' \\\\\n')}\n\\end{tabular}`);
      continue;
    }

    if (cls.has('doc-dotted-lines')) {
      const count = Math.max(1, (n.childNodes ?? []).filter(isElement).length || 4);
      parts.push(Array.from({ length: count }, () => '\\noindent\\dotfill\\\\[0.4em]').join('\n'));
      continue;
    }

    if (cls.has('page-break') || n.attrs?.some((a) => a.name === 'data-page-break')) {
      parts.push('\\newpage');
      continue;
    }

    if (tag === 'figure' || tag === 'svg' || tag === 'img') {
      const cap = (n.childNodes ?? []).find((c): c is Element => isElement(c) && c.tagName.toLowerCase() === 'figcaption');
      const label = cap ? escapeLatexText(rawText(cap).trim()) : 'Chèn hình minh họa tại đây';
      parts.push(`% [Hình vẽ: ${label}]\n\\begin{center}\\fbox{\\textit{${label}}}\\end{center}`);
      continue;
    }

    if (tag === 'table') {
      const trs: Element[] = [];
      const walk = (el: Element) => {
        for (const c of el.childNodes ?? []) {
          if (!isElement(c)) continue;
          if (c.tagName.toLowerCase() === 'tr') trs.push(c);
          else walk(c);
        }
      };
      walk(n);
      const colCount = Math.max(1, ...trs.map((r) => (r.childNodes ?? []).filter(isElement).length));
      const spec = `|${Array.from({ length: colCount }, () => 'l|').join('')}`;
      const rows = trs.map((r) => {
        const cs = (r.childNodes ?? []).filter(isElement).map((c) => inlineToLatex(c.childNodes ?? []).trim());
        while (cs.length < colCount) cs.push('');
        return `${cs.join(' & ')} \\\\ \\hline`;
      });
      parts.push(`\\begin{center}\n\\begin{tabular}{${spec}}\n\\hline\n${rows.join('\n')}\n\\end{tabular}\n\\end{center}`);
      continue;
    }

    if (tag === 'h1') {
      parts.push(`\\begin{center}\\textbf{\\large ${inlineToLatex(n.childNodes ?? []).trim()}}\\end{center}`);
    } else if (tag === 'h2' || tag === 'h3') {
      parts.push(`\\section*{${inlineToLatex(n.childNodes ?? []).trim()}}`);
    } else if (tag === 'ul' || tag === 'ol') {
      const env = tag === 'ol' ? 'enumerate' : 'itemize';
      const items = (n.childNodes ?? [])
        .filter((c): c is Element => isElement(c) && c.tagName.toLowerCase() === 'li')
        .map((li) => `  \\item ${inlineToLatex(li.childNodes ?? []).trim()}`);
      parts.push(`\\begin{${env}}\n${items.join('\n')}\n\\end{${env}}`);
    } else if (tag === 'p' || tag === 'div' || tag === 'blockquote') {
      const hasBlocks = (n.childNodes ?? []).some(
        (c) => isElement(c) && ['p', 'div', 'h1', 'h2', 'h3', 'table', 'figure', 'ul', 'ol'].includes(c.tagName.toLowerCase()),
      );
      if (tag !== 'p' && hasBlocks) {
        parts.push(blocksToLatex(n.childNodes ?? []));
      } else {
        const line = inlineToLatex(n.childNodes ?? []).trim();
        if (line) parts.push(tag === 'blockquote' ? `\\begin{quote}${line}\\end{quote}` : `\\noindent ${line}`);
      }
    }
  }
  return parts.filter(Boolean).join('\n\n');
}

export function exportExamToLatex(title: string, html: string): string {
  const frag = parseFragment(html || '');
  const body = blocksToLatex(frag.childNodes ?? []);
  return `% ${title.replace(/\r?\n/g, ' ')}
\\documentclass[12pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[vietnamese]{babel}
\\usepackage[top=20mm,bottom=20mm,left=20mm,right=15mm]{geometry}
\\usepackage{amsmath,amssymb,amsfonts,array}
\\usepackage[version=4]{mhchem}
\\usepackage{fancyhdr}
\\pagestyle{fancy}
\\fancyhf{}
\\renewcommand{\\headrulewidth}{0pt}
\\cfoot{Trang \\thepage}

\\begin{document}
${body}
\\end{document}
`;
}

function inlineToMarkdown(nodes: ChildNode[]): string {
  let out = '';
  for (const n of nodes) {
    if (n.nodeName === '#text' && 'value' in n) {
      out += n.value.replace(/\u00a0/g, ' ');
      continue;
    }
    if (!isElement(n)) continue;
    const tag = n.tagName.toLowerCase();
    const cls = classesOf(n);
    if (cls.has('katex-html') || cls.has('doc-watermark')) continue;
    if (tag === 'br') {
      out += '  \n';
      continue;
    }
    if (cls.has('doc-math') || cls.has('katex') || tag === 'math') {
      const tex = attrOf(n, 'data-latex').trim() || findAnnotation(n) || rawText(n).trim();
      const disp = cls.has('doc-math-display') || cls.has('katex-display');
      if (tex) out += disp ? `\n\n$$\n${tex}\n$$\n\n` : `$${tex}$`;
      continue;
    }
    const inner = inlineToMarkdown(n.childNodes ?? []);
    if (tag === 'b' || tag === 'strong') out += `**${inner}**`;
    else if (tag === 'i' || tag === 'em') out += `*${inner}*`;
    else if (tag === 's' || tag === 'del') out += `~~${inner}~~`;
    else out += inner;
  }
  return out;
}

function blocksToMarkdown(nodes: ChildNode[]): string {
  const parts: string[] = [];
  for (const n of nodes) {
    if (!isElement(n)) continue;
    const tag = n.tagName.toLowerCase();
    const cls = classesOf(n);
    if (cls.has('doc-watermark')) continue;

    if (cls.has('doc-dotted-lines')) {
      const count = Math.max(1, (n.childNodes ?? []).filter(isElement).length || 4);
      parts.push(Array.from({ length: count }, () => '........................................................................').join('  \n'));
      continue;
    }
    if (cls.has('page-break') || n.attrs?.some((a) => a.name === 'data-page-break')) {
      parts.push('---');
      continue;
    }
    if (cls.has('doc-grid')) {
      const cells = (n.childNodes ?? []).filter(isElement).map((c) => inlineToMarkdown(c.childNodes ?? []).trim());
      parts.push(cells.join('    '));
      continue;
    }
    if (tag === 'figure' || tag === 'svg' || tag === 'img') {
      const cap = (n.childNodes ?? []).find((c): c is Element => isElement(c) && c.tagName.toLowerCase() === 'figcaption');
      const label = cap ? rawText(cap).trim() : 'Hình minh họa';
      parts.push(`*[${label}]*`);
      continue;
    }
    if (tag === 'table') {
      const trs: Element[] = [];
      const walk = (el: Element) => {
        for (const c of el.childNodes ?? []) {
          if (!isElement(c)) continue;
          if (c.tagName.toLowerCase() === 'tr') trs.push(c);
          else walk(c);
        }
      };
      walk(n);
      if (trs.length) {
        const matrix = trs.map((r) =>
          (r.childNodes ?? []).filter(isElement).map((c) => inlineToMarkdown(c.childNodes ?? []).trim().replace(/\|/g, '\\|')),
        );
        const cols = Math.max(1, ...matrix.map((r) => r.length));
        const pad = (r: string[]) => {
          while (r.length < cols) r.push('');
          return `| ${r.join(' | ')} |`;
        };
        parts.push([pad(matrix[0]), `| ${Array.from({ length: cols }, () => '---').join(' | ')} |`, ...matrix.slice(1).map(pad)].join('\n'));
      }
      continue;
    }
    if (tag === 'h1') parts.push(`# ${inlineToMarkdown(n.childNodes ?? []).trim()}`);
    else if (tag === 'h2') parts.push(`## ${inlineToMarkdown(n.childNodes ?? []).trim()}`);
    else if (tag === 'h3') parts.push(`### ${inlineToMarkdown(n.childNodes ?? []).trim()}`);
    else if (tag === 'ul' || tag === 'ol') {
      const items = (n.childNodes ?? [])
        .filter((c): c is Element => isElement(c) && c.tagName.toLowerCase() === 'li')
        .map((li, i) => `${tag === 'ol' ? `${i + 1}.` : '-'} ${inlineToMarkdown(li.childNodes ?? []).trim()}`);
      parts.push(items.join('\n'));
    } else if (tag === 'p' || tag === 'div' || tag === 'blockquote') {
      const hasBlocks = (n.childNodes ?? []).some(
        (c) => isElement(c) && ['p', 'div', 'h1', 'h2', 'h3', 'table', 'figure', 'ul', 'ol'].includes(c.tagName.toLowerCase()),
      );
      if (tag !== 'p' && hasBlocks) parts.push(blocksToMarkdown(n.childNodes ?? []));
      else {
        const line = inlineToMarkdown(n.childNodes ?? []).trim();
        if (line) parts.push(tag === 'blockquote' ? `> ${line}` : line);
      }
    }
  }
  return parts.filter(Boolean).join('\n\n');
}

export function exportExamToMarkdown(title: string, html: string): string {
  const frag = parseFragment(html || '');
  const body = blocksToMarkdown(frag.childNodes ?? []);
  return body.startsWith('# ') ? body : `# ${title}\n\n${body}\n`;
}

export function downloadTextFile(content: string, filename: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
