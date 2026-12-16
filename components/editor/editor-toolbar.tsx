'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  ChevronDown,
  Eraser,
  Image as ImageIcon,
  IndentDecrease,
  IndentIncrease,
  Italic,
  List,
  ListOrdered,
  Minus,
  MoreHorizontal,
  Redo2,
  Settings2,
  Sigma,
  SplitSquareHorizontal,
  SquarePen,
  Strikethrough,
  Subscript,
  Superscript,
  Table,
  Underline,
  Undo2,
} from 'lucide-react';
import { FORMAT_LABELS } from '@/lib/editor-model';
import { cn } from '@/lib/utils';
import { Dropdown } from '@/components/ui/dropdown';
import { ScrollHint } from './scroll-hint';

const toolBtn =
  'flex h-7 min-w-[26px] items-center justify-center gap-1 rounded-md px-1 text-[12px] text-ink-2 outline-none transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-35 [&_svg]:size-[15px]';

function Sep() {
  return <span aria-hidden className="mx-0.5 h-4 w-px shrink-0 bg-line" />;
}

function ToolButton({
  label,
  onClick,
  children,
  className,
  disabled,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(toolBtn, className)}
    >
      {children}
    </button>
  );
}

function normalizeLegacyFontNodes(surface: HTMLElement | null) {
  if (!surface) return;
  const FONT_SIZE_PX: Record<string, string> = {
    '1': '10px',
    '2': '12px',
    '3': '14px',
    '4': '15.33px',
    '5': '18px',
    '6': '24px',
    '7': '32px',
  };
  for (const fontEl of Array.from(surface.querySelectorAll('font'))) {
    const span = document.createElement('span');
    const color = fontEl.getAttribute('color');
    const face = fontEl.getAttribute('face');
    const size = fontEl.getAttribute('size');
    if (color) span.style.color = color;
    if (face) span.style.fontFamily = face;
    if (size && FONT_SIZE_PX[size]) span.style.fontSize = FONT_SIZE_PX[size];
    while (fontEl.firstChild) span.appendChild(fontEl.firstChild);
    fontEl.replaceWith(span);
  }
}

function activeTableCell(): {
  cell: HTMLTableCellElement;
  row: HTMLTableRowElement;
  table: HTMLTableElement;
} | null {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return null;
  let node: Node | null = sel.getRangeAt(0).startContainer;
  while (node && node.nodeType !== Node.ELEMENT_NODE) node = node.parentNode;
  const el = node as HTMLElement | null;
  const cell = el?.closest?.('td, th') as HTMLTableCellElement | null;
  const row = cell?.closest?.('tr') as HTMLTableRowElement | null;
  const table = row?.closest?.('table') as HTMLTableElement | null;
  return cell && row && table ? { cell, row, table } : null;
}

function mutateActiveTable(op: 'add-row' | 'del-row' | 'add-col' | 'del-col') {
  const ctx = activeTableCell();
  if (!ctx) return;
  const { cell, row, table } = ctx;
  const colIndex = cell.cellIndex;
  const surface = document.getElementById('doc-surface');
  if (op === 'add-row') {
    const nextRow = table.insertRow(row.rowIndex + 1);
    for (let i = 0; i < row.cells.length; i += 1) {
      const td = nextRow.insertCell();
      td.innerHTML = '&nbsp;';
    }
  } else if (op === 'del-row') {
    if (table.rows.length > 1) table.deleteRow(row.rowIndex);
    else table.remove();
  } else if (op === 'add-col') {
    for (const r of Array.from(table.rows)) {
      const td = r.insertCell(Math.min(colIndex + 1, r.cells.length));
      td.innerHTML = '&nbsp;';
    }
  } else if (op === 'del-col') {
    if (row.cells.length <= 1) table.remove();
    else {
      for (const r of Array.from(table.rows)) {
        if (colIndex < r.cells.length) r.deleteCell(colIndex);
      }
    }
  }
  surface?.dispatchEvent(new Event('input', { bubbles: true }));
}

export function EditorToolbar({
  onInsert,
  onPageBreak,
  onOpenFigure,
  onOpenMathVisual,
  onUndo,
  onRedo,
  canUndo = true,
  canRedo = true,
  onInsertInlineMath,
  onInsertDisplayMath,
  onUploadImage,
  onOpenQuickBank,
  canvasMode = 'a4',
  onCanvasModeChange,
  referenceOpen = false,
  onToggleReference,
  onOpenSettings,
  onExportPdf,
}: {
  onInsert: (snippet: string) => void;
  onPageBreak: () => void;
  onOpenFigure: () => void;
  onOpenMathVisual?: (mode: 'graph' | 'bbt' | 'solid3d') => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onInsertInlineMath?: () => void;
  onInsertDisplayMath?: () => void;
  onUploadImage?: () => void;
  onOpenQuickBank?: () => void;
  canvasMode?: 'a4' | 'focus';
  onCanvasModeChange?: (mode: 'a4' | 'focus') => void;
  referenceOpen?: boolean;
  onToggleReference?: () => void;
  onOpenSettings?: () => void;
  onExportPdf?: () => void;
}) {
  const [format, setFormat] = useState<string>('Văn bản thường');
  const savedRangeRef = useRef<Range | null>(null);

  const captureSelection = () => {
    const surface = document.getElementById('doc-surface');
    const sel = window.getSelection();
    if (surface && sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      if (surface.contains(range.commonAncestorContainer)) {
        savedRangeRef.current = range.cloneRange();
      }
    }
  };

  const exec = (cmd: string, value?: string) => {
    const surface = document.getElementById('doc-surface');
    const sel = window.getSelection();
    const hasLiveSurfaceSelection =
      Boolean(surface && sel && sel.rangeCount > 0 && surface.contains(sel.getRangeAt(0).commonAncestorContainer));
    surface?.focus();
    if (
      surface &&
      sel &&
      !hasLiveSurfaceSelection &&
      savedRangeRef.current &&
      surface.contains(savedRangeRef.current.commonAncestorContainer)
    ) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
    document.execCommand(cmd, false, value);
    normalizeLegacyFontNodes(surface);
    surface?.dispatchEvent(new Event('input', { bubbles: true }));
    captureSelection();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'p') {
        e.preventDefault();
        onExportPdf?.();
        return;
      }
      const surface = document.getElementById('doc-surface');
      if (!surface || !surface.contains(e.target as Node)) return;
      if (k === 'b') {
        e.preventDefault();
        exec('bold');
      } else if (k === 'i') {
        e.preventDefault();
        exec('italic');
      } else if (k === 'u') {
        e.preventDefault();
        exec('underline');
      } else if (k === 'z' && !e.shiftKey) {
        if (onUndo) {
          e.preventDefault();
          onUndo();
        }
      } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
        if (onRedo) {
          e.preventDefault();
          onRedo();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onPageBreak();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onPageBreak, onUndo, onRedo, onExportPdf]);

  return (
    <div
      role="toolbar"
      aria-label="Công cụ soạn thảo"
      aria-orientation="horizontal"
      className="no-print relative z-20 flex h-10 shrink-0 items-center gap-1 border-b border-line bg-surface px-2"
    >
      <ScrollHint className="flex h-full min-w-0 flex-1 basis-0 flex-nowrap items-center overflow-hidden [&[data-scrollable=true]>div]:[mask-image:linear-gradient(to_right,black_90%,transparent_100%)]">
        <div className="scrollbar-none flex h-full min-w-0 flex-1 flex-nowrap items-center overflow-x-auto overflow-y-hidden [&::-webkit-scrollbar]:hidden">
          <div className="flex w-[max-content] shrink-0 flex-nowrap items-center gap-x-0.5">
            <ToolButton
              label="Hoàn tác (Ctrl+Z)"
              disabled={!canUndo}
              onClick={() => (onUndo ? onUndo() : exec('undo'))}
            >
              <Undo2 />
            </ToolButton>
            <ToolButton
              label="Làm lại (Ctrl+Y)"
              disabled={!canRedo}
              onClick={() => (onRedo ? onRedo() : exec('redo'))}
            >
              <Redo2 />
            </ToolButton>

            <Sep />

            <MenuButton
              label="Kiểu đoạn"
              value={format}
              onBeforeOpen={captureSelection}
              items={FORMAT_LABELS.map((label) => ({
                label,
                run: () => {
                  setFormat(label);
                  const tag = label.endsWith('1')
                    ? 'H1'
                    : label.endsWith('2')
                      ? 'H2'
                      : label.endsWith('3')
                        ? 'H3'
                        : 'P';
                  exec('formatBlock', `<${tag}>`);
                },
              }))}
            />

            <Sep />

            <ToolButton label="Đậm (Ctrl+B)" onClick={() => exec('bold')}>
              <Bold />
            </ToolButton>
            <ToolButton label="Nghiêng (Ctrl+I)" onClick={() => exec('italic')}>
              <Italic />
            </ToolButton>
            <ToolButton label="Gạch chân (Ctrl+U)" onClick={() => exec('underline')}>
              <Underline />
            </ToolButton>

            <Sep />

            {onOpenQuickBank ? (
              <ToolButton label="Chèn nhanh từ kho (@)" onClick={onOpenQuickBank} className="px-1.5">
                <span className="font-mono text-[13px] font-semibold text-accent">@</span>
                <span className="text-[12px] font-medium text-ink-2">Kho</span>
              </ToolButton>
            ) : null}

            <Sep />

            <ToolButton label="Chèn hình & Đồ thị" onClick={onOpenFigure}>
              <ImageIcon />
            </ToolButton>

            <TableMenu onInsert={onInsert} onOpenMathVisual={onOpenMathVisual} />

            <ToolButton
              label="Công thức trong dòng ($...$)"
              onClick={() => (onInsertInlineMath ? onInsertInlineMath() : onInsert('$x$'))}
              className="px-1.5 font-mono text-[12px] font-semibold tracking-tight"
            >
              <span>(x)</span>
            </ToolButton>

            <ToolButton
              label="Công thức căn giữa ($$...$$)"
              onClick={() => (onInsertDisplayMath ? onInsertDisplayMath() : onInsert('$$x$$'))}
            >
              <Sigma />
            </ToolButton>

            <MoreFormattingMenu
              onInsert={onInsert}
              exec={exec}
              onPageBreak={onPageBreak}
              onBeforeOpen={captureSelection}
            />
          </div>
        </div>
      </ScrollHint>

      {/* Reference, settings and canvas mode */}
      <div className="ml-1.5 flex shrink-0 flex-nowrap items-center justify-end gap-1">
        {onToggleReference ? (
          <ToolButton
            label="Đối chiếu tài liệu gốc"
            onClick={onToggleReference}
            className={cn(referenceOpen && 'bg-accent-soft text-accent')}
          >
            <SplitSquareHorizontal />
          </ToolButton>
        ) : null}

        {onOpenSettings ? (
          <ToolButton label="Thiết lập đề thi" onClick={onOpenSettings}>
            <Settings2 />
          </ToolButton>
        ) : null}
        {onCanvasModeChange ? (
          <div
            role="group"
            aria-label="Chế độ trang soạn thảo"
            className="hidden items-center rounded-md bg-surface-2 p-0.5 sm:inline-flex"
          >
            {(
              [
                { id: 'a4', label: 'A4' },
                { id: 'focus', label: 'Tập trung' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={canvasMode === m.id}
                data-canvas-toggle={m.id}
                onClick={() => onCanvasModeChange(m.id)}
                className={cn(
                  'h-6 rounded-sm px-1.5 text-[11px] font-medium transition-colors',
                  canvasMode === m.id
                    ? 'bg-surface text-ink shadow-[var(--shadow-xs)]'
                    : 'text-ink-3 hover:text-ink',
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
        ) : null}

      </div>
    </div>
  );
}

/* Colours written into the document itself (not the interface): they must stay
   literal so the exported file keeps them. */
const DOC_RED = '#c4342d';
const DOC_HIGHLIGHT = '#fdecc8';

function MenuButton({
  label,
  value,
  items,
  onBeforeOpen,
}: {
  label: string;
  value: string;
  items: Array<{ label: string; run: () => void; style?: React.CSSProperties }>;
  onBeforeOpen?: () => void;
}) {
  return (
    <Dropdown
      align="start"
      className="min-w-[172px]"
      trigger={({ toggle }) => (
        <button
          type="button"
          aria-label={label}
          onMouseDown={() => onBeforeOpen?.()}
          onClick={toggle}
          className="flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[12.5px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
        >
          <span className="font-serif text-[13px] font-semibold text-ink-3" aria-hidden>
            T
          </span>
          <span className="max-w-[76px] truncate">{value}</span>
          <ChevronDown className="size-3.5 opacity-60" aria-hidden />
        </button>
      )}
    >
      {(close) => (
        <div>
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              style={item.style}
              onClick={() => {
                item.run();
                close();
              }}
              className="flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-[13px] hover:bg-surface-3"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </Dropdown>
  );
}

function TableMenu({
  onInsert,
  onOpenMathVisual,
}: {
  onInsert: (snippet: string) => void;
  onOpenMathVisual?: (mode: 'graph' | 'bbt' | 'solid3d') => void;
}) {
  return (
    <Dropdown
      align="start"
      className="w-[208px]"
      trigger={({ toggle }) => (
        <button
          type="button"
          aria-label="Chèn và chỉnh bảng"
          title="Chèn và chỉnh bảng"
          onClick={toggle}
          className={toolBtn}
        >
          <Table />
        </button>
      )}
    >
      {(close) => (
        <div className="space-y-1 text-[12.5px]">
          <button
            type="button"
            onClick={() => {
              onInsert(
                '<table><tbody><tr><th>Cột 1</th><th>Cột 2</th></tr><tr><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table><p><br></p>',
              );
              close();
            }}
            className="flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-ink hover:bg-surface-3"
          >
            Chèn bảng 2 × 2
          </button>
          <button
            type="button"
            onClick={() => {
              onInsert(
                '<table><tbody><tr><th>Cột 1</th><th>Cột 2</th><th>Cột 3</th></tr><tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table><p><br></p>',
              );
              close();
            }}
            className="flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-ink hover:bg-surface-3"
          >
            Chèn bảng 3 × 3
          </button>
          <button
            type="button"
            onClick={() => {
              close();
              if (onOpenMathVisual) {
                onOpenMathVisual('bbt');
              } else {
                onInsert(
                  '<table><tbody><tr><th>$x$</th><td>$-\\infty$</td><td>&nbsp;</td><td>$+\\infty$</td></tr><tr><th>$y&apos;$</th><td>&nbsp;</td><td>$0$</td><td>&nbsp;</td></tr><tr><th>$y$</th><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table><p><br></p>',
                );
              }
            }}
            className="flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-ink hover:bg-surface-3"
          >
            Dựng bảng biến thiên (SVG)
          </button>
          <div className="my-1 border-t border-line pt-1">
            <p className="px-2 pb-1 text-[10.5px] font-semibold tracking-wide text-ink-4 uppercase">
              Dòng kẻ chấm tự luận
            </p>
            <div className="grid grid-cols-3 gap-1 px-1">
              {[4, 8, 12].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    const lines = Array.from({ length: n }, () => '<div class="doc-dotted-line">&nbsp;</div>').join('');
                    onInsert(`<div class="doc-dotted-lines" data-lines="${n}">${lines}</div><p><br></p>`);
                    close();
                  }}
                  className="rounded-sm bg-surface-2 px-2 py-1 text-center text-[11.5px] text-ink-2 hover:bg-surface-3 hover:text-ink"
                >
                  {n} dòng
                </button>
              ))}
            </div>
          </div>
          <div className="my-1 border-t border-line pt-1">
            <p className="px-2 pb-1 text-[10.5px] font-semibold tracking-wide text-ink-4 uppercase">
              Tại ô đang chọn
            </p>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => {
                  mutateActiveTable('add-row');
                  close();
                }}
                className="rounded-sm px-2 py-1 text-left text-[12px] text-ink-2 hover:bg-surface-3"
              >
                + Thêm dòng
              </button>
              <button
                type="button"
                onClick={() => {
                  mutateActiveTable('add-col');
                  close();
                }}
                className="rounded-sm px-2 py-1 text-left text-[12px] text-ink-2 hover:bg-surface-3"
              >
                + Thêm cột
              </button>
              <button
                type="button"
                onClick={() => {
                  mutateActiveTable('del-row');
                  close();
                }}
                className="rounded-sm px-2 py-1 text-left text-[12px] text-danger hover:bg-danger-soft"
              >
                − Xoá dòng
              </button>
              <button
                type="button"
                onClick={() => {
                  mutateActiveTable('del-col');
                  close();
                }}
                className="rounded-sm px-2 py-1 text-left text-[12px] text-danger hover:bg-danger-soft"
              >
                − Xoá cột
              </button>
            </div>
          </div>
        </div>
      )}
    </Dropdown>
  );
}

const IPA_SYMBOLS = [
  'ɪ', 'iː', 'ʊ', 'uː', 'ə', 'ɜː', 'ɔː', 'æ', 'ʌ', 'ɑː',
  'ɒ', 'θ', 'ð', 'ʃ', 'ʒ', 'tʃ', 'dʒ', 'ŋ', 'ˈ', 'ˌ',
];

function MoreFormattingMenu({
  onInsert,
  exec,
  onPageBreak,
  onBeforeOpen,
}: {
  onInsert: (snippet: string) => void;
  exec: (cmd: string, value?: string) => void;
  onPageBreak: () => void;
  onBeforeOpen?: () => void;
}) {
  const iconActions = [
    { label: 'Chỉ số trên (x²)', icon: Superscript, run: () => exec('superscript') },
    { label: 'Chỉ số dưới (x₂)', icon: Subscript, run: () => exec('subscript') },
    { label: 'Gạch ngang', icon: Strikethrough, run: () => exec('strikeThrough') },
    { label: 'Xoá định dạng', icon: Eraser, run: () => exec('removeFormat') },
    { label: 'Căn trái', icon: AlignLeft, run: () => exec('justifyLeft') },
    { label: 'Căn giữa', icon: AlignCenter, run: () => exec('justifyCenter') },
    { label: 'Căn phải', icon: AlignRight, run: () => exec('justifyRight') },
    { label: 'Căn đều hai bên', icon: AlignJustify, run: () => exec('justifyFull') },
    { label: 'Danh sách đánh số', icon: ListOrdered, run: () => exec('insertOrderedList') },
    { label: 'Danh sách dấu đầu dòng', icon: List, run: () => exec('insertUnorderedList') },
    { label: 'Giảm thụt lề', icon: IndentDecrease, run: () => exec('outdent') },
    { label: 'Tăng thụt lề', icon: IndentIncrease, run: () => exec('indent') },
  ];

  return (
    <Dropdown
      align="start"
      className="w-[244px]"
      trigger={({ toggle }) => (
        <button
          type="button"
          aria-label="Thêm công cụ"
          title="Định dạng nâng cao & chèn khác"
          onMouseDown={() => onBeforeOpen?.()}
          onClick={toggle}
          className={toolBtn}
        >
          <MoreHorizontal />
        </button>
      )}
    >
      {(close) => (
        <div className="space-y-2">
          <div className="grid grid-cols-4 gap-1">
            {iconActions.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  aria-label={item.label}
                  title={item.label}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    item.run();
                    close();
                  }}
                  className="flex size-8 items-center justify-center rounded-md text-ink-2 hover:bg-surface-3 hover:text-ink [&_svg]:size-[16px]"
                >
                  <Icon />
                </button>
              );
            })}
          </div>

          {/* Compact Text Color & Highlight Swatches */}
          <div className="flex items-center justify-between gap-2 border-t border-line pt-2 text-[11.5px] text-ink-3">
            <div className="flex items-center gap-1">
              <span>Chữ:</span>
              <button
                type="button"
                title="Màu chữ mặc định (Đen)"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  exec('foreColor', 'black');
                  close();
                }}
                className="grid size-6 place-items-center rounded-sm border border-line bg-surface font-serif text-[12px] font-bold text-ink hover:bg-surface-2"
              >
                A
              </button>
              <button
                type="button"
                title="Màu chữ đỏ nhấn"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  exec('foreColor', DOC_RED);
                  close();
                }}
                style={{ color: DOC_RED }}
                className="grid size-6 place-items-center rounded-sm border border-line bg-surface font-serif text-[12px] font-bold hover:bg-surface-2"
              >
                A
              </button>
            </div>
            <div className="flex items-center gap-1">
              <span>Tô:</span>
              <button
                type="button"
                title="Tô sáng vàng nhạt"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  exec('hiliteColor', DOC_HIGHLIGHT);
                  close();
                }}
                style={{ backgroundColor: DOC_HIGHLIGHT }}
                className="size-6 rounded-sm border border-line hover:opacity-85"
              />
              <button
                type="button"
                title="Bỏ tô sáng"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  exec('hiliteColor', 'transparent');
                  close();
                }}
                className="grid size-6 place-items-center rounded-sm border border-line bg-surface text-[11px] text-ink-3 hover:bg-surface-2 hover:text-ink"
              >
                ×
              </button>
            </div>
          </div>

          <div className="border-t border-line pt-1.5">
            <p className="mb-1 text-[11px] font-medium text-ink-3">Phiên âm IPA (Tiếng Anh)</p>
            <div className="grid grid-cols-10 gap-0.5">
              {IPA_SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  title={`Chèn ký hiệu IPA ${sym}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onInsert(sym)}
                  className="grid h-6 place-items-center rounded-sm text-[11.5px] text-ink-2 hover:bg-surface-3 hover:text-ink"
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-0.5 border-t border-line pt-1.5 text-[12.5px]">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onInsert('<span class="doc-boxed">Đề chính thức</span>');
                close();
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
            >
              <SquarePen className="size-3.5" /> Chữ đóng khung (Mã đề / Đề chính thức)
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onPageBreak();
                close();
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
            >
              <Minus className="size-3.5" /> Ngắt sang trang A4 mới
            </button>
          </div>
        </div>
      )}
    </Dropdown>
  );
}
