'use client';
import { useLayoutEffect, useState, type RefObject } from 'react';
import { AlertTriangle } from 'lucide-react';
import { readScorePlan } from '@/lib/exam-score-plan';
import { realSurfaceBlocks, resolveQuestionUnit } from '@/lib/question-unit';
import { slotLabel, type MatrixBinding } from '@/lib/exam-matrix';
import type { MatrixFinding } from '@/lib/matrix-audit';
import type { InlineAiTarget } from './inline-ai-menu';

function anchors(surface: HTMLElement) {
  let section = 0;
  const result: { key: string; section: number; n: number; el: HTMLElement }[] =
    [];
  for (const el of realSurfaceBlocks(surface)) {
    const text = (el.textContent ?? '').trim();
    if (
      /^(phần|part|section)\s+(?:[ivxlcdm]+|\d+|[a-z])(?=[\s.:)–-]|$)/iu.test(
        text,
      )
    ) {
      section++;
      continue;
    }
    const match = /^(?:câu|bài|question)\s*(\d+)\s*(?:[.:)(–-]|$)/iu.exec(text);
    if (match)
      result.push({
        key: section + ':' + match[1],
        section,
        n: Number(match[1]),
        el,
      });
  }
  return result;
}
export function matrixContextFor(
  surface: HTMLElement | null,
  lead: HTMLElement,
  html: string,
) {
  if (!surface) return;
  const pos = anchors(surface).find((i) => i.el === lead);
  if (!pos) return;
  const q = readScorePlan(html, true).questions.find(
    (q) => q.sectionNo === pos.section && q.displayNo === pos.n,
  );
  return q?.excerpt
    ? 'Ngữ liệu và câu hiện tại (chỉ thay câu được chọn):\n' +
        q.excerpt.slice(0, 6000)
    : undefined;
}
export function MatrixQuestionNotes({
  surfaceRef,
  html,
  binding,
  findings,
  onFix,
}: {
  surfaceRef: RefObject<HTMLDivElement | null>;
  html: string;
  binding: MatrixBinding;
  findings: MatrixFinding[];
  onFix: (target: InlineAiTarget) => void;
}) {
  const [notes, setNotes] = useState<
    {
      key: string;
      label: string;
      messages: string[];
      el: HTMLElement;
      top: number;
      left: number;
    }[]
  >([]);
  const [open, setOpen] = useState('');
  useLayoutEffect(() => {
    const surface = surfaceRef.current,
      sheet = surface?.parentElement;
    if (!surface || !sheet) return;
    let frame = 0;
    const measure = () => {
      const bounds = sheet.getBoundingClientRect(),
        scale = bounds.width / sheet.offsetWidth;
      const items = anchors(surface);
      setNotes(
        items.flatMap(({ el, key, section, n }) => {
          const label = slotLabel(section, n);
          const messages = findings
            .filter((f) => f.label === label)
            .map((f) => f.message);
          if (
            !messages.length ||
            items.filter((i) => i.key === key).length !== 1
          )
            return [];
          const rect = el.getBoundingClientRect();
          return [
            {
              el,
              key,
              label,
              messages,
              top: (rect.top - bounds.top) / scale,
              left: (rect.right - bounds.left) / scale + 2,
            },
          ];
        }),
      );
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const mo = new MutationObserver(schedule);
    mo.observe(surface, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    const ro = new ResizeObserver(schedule);
    ro.observe(surface);
    ro.observe(sheet);
    schedule();
    return () => {
      mo.disconnect();
      ro.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [html, binding, findings, surfaceRef]);
  return (
    <div className="no-print">
      {notes.map((note) => (
        <div
          className={open === note.key ? 'absolute z-30' : 'absolute z-20'}
          key={note.key}
          style={{ left: note.left, top: note.top }}
        >
          <button
            type="button"
            aria-label={'Đối chiếu ' + note.label}
            title={note.messages.join('\n')}
            aria-expanded={open === note.key}
            className="inline-flex items-center gap-0.5 rounded border border-warn-line bg-warn-soft px-1 py-0.5 text-[10px] font-semibold text-warn"
            onClick={() => setOpen(open === note.key ? '' : note.key)}
          >
            <AlertTriangle className="size-3" />
            {note.messages.join(' ').match(/lệch ([+−][\d.,]+)/u)?.[1] ??
              (note.messages.some((m) => m.includes('lệch đặc tả'))
                ? 'Lệch'
                : 'Soát')}
          </button>
          {open === note.key && (
            <aside className="absolute right-0 top-full z-30 w-72 rounded-lg border border-line bg-surface p-3 text-sm shadow-lg">
              <strong>{note.label}</strong>
              <ul className="my-2 space-y-1">
                {note.messages.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
              <button
                type="button"
                className="rounded-md bg-accent px-2 py-1 text-white"
                onClick={() => {
                  const surface = surfaceRef.current;
                  if (!surface?.contains(note.el)) return;
                  const unit = resolveQuestionUnit(surface, note.el),
                    rect = note.el.getBoundingClientRect();
                  const text = unit.blocks.map((b) => b.textContent).join('\n');
                  onFix({
                    html: unit.blocks.map((b) => b.outerHTML).join(''),
                    text,
                    wordCount: text.split(/\s+/).length,
                    top: Math.min(rect.top, window.innerHeight - 370),
                    left: Math.max(12, rect.right - 350),
                    blockEl: note.el,
                    unitBlocks: unit.blocks,
                    scopeLabel: note.label,
                    referenceText: matrixContextFor(surface, note.el, html),
                    initialInstruction:
                      'Sửa riêng ' +
                      note.label +
                      ' theo ma trận. Giữ nguyên ngữ liệu và hình minh họa dùng chung. ' +
                      note.messages.join(' '),
                  });
                  setOpen('');
                }}
              >
                Sửa theo ma trận
              </button>
            </aside>
          )}
        </div>
      ))}
    </div>
  );
}
