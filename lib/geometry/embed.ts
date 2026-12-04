/**
 * Replaces the assistant's figure placeholders with real drawings.
 *
 * The model is not asked to produce lines and coordinates — it writes
 * `<figure data-figure-spec='{…}'>` and stops there. This module solves the
 * spec, renders it through TeX, and swaps in the SVG. A spec that cannot exist
 * becomes a visible note instead of a wrong figure.
 */
import { FigureError, solve, type FigureSpec } from '@/lib/geometry/spec';
import { sceneToSvg } from '@/lib/geometry/svg';
import { tikzDocument } from '@/lib/geometry/tikz';
import { renderUniversalFigure, type UniversalFigureSpec } from '@/lib/geometry/universal-figure';
import { LatexUnavailableError, compileTikz, figurePrefix, namespaceSvgIds } from '@/lib/server/latex';
import { generateExamImage } from '@/lib/server/image-gen';
import { resolveGeneratedImageSrc } from '@/lib/generated-image';

const MAX_FIGURES = 10;
const MAX_AI_IMAGES = 4;

const PLACEHOLDER =
  /<figure\b[^>]*?data-figure(?:-spec)?\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>[\s\S]*?<\/figure>/gi;

export type EmbedResult = { html: string; warnings: string[] };

export async function embedFigures(
  html: string,
  onProgress?: (done: number, total: number) => void,
  opts?: { ownerId?: string },
): Promise<EmbedResult> {
  const matches = [...html.matchAll(PLACEHOLDER)];
  if (!matches.length) return { html, warnings: [] };

  const warnings: string[] = [];
  const replacements: Array<{ from: string; to: string }> = [];

  const usable = matches.slice(0, MAX_FIGURES);
  if (matches.length > MAX_FIGURES) {
    warnings.push(`Đề có ${matches.length} hình, chỉ dựng ${MAX_FIGURES} hình đầu.`);
  }

  let drawn = 0;
  let aiImageDrawn = 0;
  for (const match of usable) {
    onProgress?.(drawn, usable.length);
    const raw = (match[1] ?? match[2] ?? '').trim();
    const whole = match[0];
    const blockMatch = /\bdata-sdt-block=(?:"([^"]+)"|'([^']+)')/i.exec(whole);
    const blockId = blockMatch?.[1] ?? blockMatch?.[2];
    const blockAttr = blockId ? ` data-sdt-block="${escapeHtml(blockId)}"` : '';
    let spec: FigureSpec;
    try {
      spec = JSON.parse(decodeEntities(raw)) as FigureSpec;
    } catch {
      warnings.push('Một hình bị bỏ qua vì mô tả không đọc được.');
      replacements.push({ from: whole, to: failedFigure('Không đọc được mô tả hình.', blockAttr) });
      continue;
    }

    try {
      const kind = (spec as { kind?: string }).kind;
      if (kind === 'ai_image') {
        aiImageDrawn += 1;
        if (aiImageDrawn > MAX_AI_IMAGES) {
          warnings.push(`Đề vượt giới hạn ${MAX_AI_IMAGES} ảnh minh họa AI; ảnh bổ sung không được dựng.`);
          replacements.push({ from: whole, to: failedFigure(`Vượt giới hạn ${MAX_AI_IMAGES} ảnh AI mỗi đề.`, blockAttr) });
          continue;
        }
        const aiSpec = spec as unknown as {
          prompt?: string;
          style?: string | null;
          caption?: string;
        };
        const img = await generateExamImage({
          ownerId: opts?.ownerId ?? 'system',
          prompt: String(aiSpec.prompt ?? ''),
          style: aiSpec.style ?? null,
        });
        const capText = typeof aiSpec.caption === 'string' ? aiSpec.caption : '';
        const capHtml = capText ? `<figcaption>${escapeHtml(capText)}</figcaption>` : '';
        replacements.push({
          from: whole,
          to: `<figure class="doc-figure"${blockAttr} contenteditable="false" data-rendered="true"><img src="${escapeHtml(resolveGeneratedImageSrc(img.url))}" alt="${escapeHtml(capText || 'Hình minh họa AI')}" style="width:65%;max-width:100%;height:auto;" />${capHtml}</figure>`,
        });
        drawn += 1;
        continue;
      }

      let rawSvg: string;
      if (
        kind === 'script' ||
        kind === 'chemistry' ||
        kind === 'chart' ||
        kind === 'mermaid' ||
        kind === 'svg' ||
        typeof (spec as { svg?: unknown }).svg === 'string'
      ) {
        const normalized =
          kind === 'script' || kind === 'chemistry' || kind === 'chart' || kind === 'mermaid' || kind === 'svg'
            ? (spec as unknown as UniversalFigureSpec)
            : ({ kind: 'svg', svg: (spec as { svg?: string }).svg } as UniversalFigureSpec);
        rawSvg = await renderUniversalFigure(normalized);
      } else {
        const scene = solve({ ...spec, params: spec.params ?? {} });
        try {
          rawSvg = await compileTikz(tikzDocument(scene));
        } catch {
          // Fall back to the deterministic TypeScript SVG renderer whenever TikZ/LaTeX is unavailable or fails.
          rawSvg = sceneToSvg(scene);
        }
      }
      const svg = namespaceSvgIds(rawSvg, figurePrefix());
      const caption = spec.caption ? `<figcaption>${escapeHtml(spec.caption)}</figcaption>` : '';
      const specAttr = escapeHtml(JSON.stringify(spec));
      replacements.push({
        from: whole,
        to: `<figure class="doc-figure"${blockAttr} contenteditable="false" data-figure="${specAttr}">${svg}${caption}</figure>`,
      });
    } catch (err) {
      console.error('[embedFigures] error:', err);
      const message =
        err instanceof FigureError
          ? err.message
          : `Không dựng được hình này (${err instanceof Error ? err.message : 'lỗi dựng SVG'}).`;
      warnings.push(message);
      replacements.push({ from: whole, to: failedFigure(message, blockAttr) });
    }
    drawn += 1;
    onProgress?.(drawn, usable.length);
  }

  let out = html;
  for (const { from, to } of replacements) {
    out = out.replace(from, to);
  }
  return { html: out, warnings };
}

function failedFigure(message: string, blockAttr = ''): string {
  return `<figure class="doc-figure"${blockAttr} data-figure-error="">[Hình vẽ: ${escapeHtml(message)}]</figure>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** The model may escape quotes inside a single-quoted attribute. */
function decodeEntities(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}
