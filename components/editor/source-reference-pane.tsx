'use client';

import { useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  RotateCw,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export type ReferenceSourcePage = {
  id: string;
  name: string;
  dataUrl: string;
};

export function SourceReferencePane({
  pages,
  onAddFiles,
  onRemovePage,
  onOcrCurrentPage,
  onClose,
}: {
  pages: ReferenceSourcePage[];
  onAddFiles: (files: File[]) => void;
  onRemovePage: (id: string) => void;
  onOcrCurrentPage?: (page: ReferenceSourcePage) => void;
  onClose: () => void;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [scale, setScale] = useState(100);
  const [rotation, setRotation] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const safeIdx = pages.length ? Math.min(activeIndex, pages.length - 1) : 0;
  const current = pages[safeIdx] ?? null;

  return (
    <aside
      data-source-reference-pane=""
      aria-label="Đối chiếu tài liệu gốc"
      className="no-print flex h-full w-[332px] shrink-0 flex-col border-r border-line bg-surface-2 max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:z-40 max-lg:w-[min(90vw,360px)] max-lg:shadow-[var(--shadow-lg)]"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const list = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = '';
          if (list.length) onAddFiles(list);
        }}
      />

      {/* Header aligned h-12 with editor header */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface px-3">
        <div className="min-w-0">
          <h2 className="truncate text-[13.5px] font-semibold text-ink">Đối chiếu đề gốc</h2>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Thêm ảnh đề gốc / ma trận"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-surface-2 px-2 text-[11.5px] font-medium text-ink-2 hover:bg-surface-3 hover:text-ink"
          >
            <ImagePlus className="size-3.5 text-accent" /> Thêm ảnh
          </button>
          <button
            type="button"
            aria-label="Đóng đối chiếu tài liệu gốc"
            onClick={onClose}
            className="grid size-7 place-items-center rounded-md text-ink-3 hover:bg-surface-3 hover:text-ink"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      {/* Controls bar */}
      {current ? (
        <div className="flex h-10 shrink-0 items-center justify-between gap-1 border-b border-line bg-surface px-2.5 text-[11.5px]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={pages.length <= 1}
              aria-label="Trang trước"
              onClick={() => setActiveIndex((i) => (i - 1 + pages.length) % pages.length)}
              className="grid size-6 place-items-center rounded-sm text-ink-2 hover:bg-surface-2 disabled:opacity-35"
            >
              <ChevronLeft className="size-3.5" />
            </button>
            <span className="font-medium text-ink-2">
              {safeIdx + 1}/{pages.length}
            </span>
            <button
              type="button"
              disabled={pages.length <= 1}
              aria-label="Trang sau"
              onClick={() => setActiveIndex((i) => (i + 1) % pages.length)}
              className="grid size-6 place-items-center rounded-sm text-ink-2 hover:bg-surface-2 disabled:opacity-35"
            >
              <ChevronRight className="size-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              aria-label="Thu nhỏ ảnh gốc"
              onClick={() => setScale((s) => Math.max(50, s - 25))}
              className="grid size-6 place-items-center rounded-sm text-ink-2 hover:bg-surface-2"
            >
              <ZoomOut className="size-3.5" />
            </button>
            <span className="min-w-9 text-center font-mono text-[11px] text-ink-3">{scale}%</span>
            <button
              type="button"
              aria-label="Phóng to ảnh gốc"
              onClick={() => setScale((s) => Math.min(250, s + 25))}
              className="grid size-6 place-items-center rounded-sm text-ink-2 hover:bg-surface-2"
            >
              <ZoomIn className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label="Xoay ảnh 90 độ"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="grid size-6 place-items-center rounded-sm text-ink-2 hover:bg-surface-2"
            >
              <RotateCw className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label="Xoá trang ảnh này"
              onClick={() => onRemovePage(current.id)}
              className="grid size-6 place-items-center rounded-sm text-danger hover:bg-danger-soft"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Viewport */}
      <div
        tabIndex={0}
        onPaste={(e) => {
          const imgs = Array.from(e.clipboardData?.files ?? []).filter((f) =>
            f.type.startsWith('image/'),
          );
          if (imgs.length) {
            e.preventDefault();
            onAddFiles(imgs);
          }
        }}
        className="min-h-0 flex-1 overflow-auto p-3 outline-none"
      >
        {!current ? (
          <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-line-strong bg-surface p-5 text-center">
            <ImagePlus className="size-6 text-ink-4" aria-hidden />
            <p className="mt-2.5 text-[13px] font-medium text-ink">
              Mở song song ảnh đề gốc hoặc ma trận đặc tả
            </p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-ink-3">
              Dán ảnh trực tiếp (<kbd className="font-mono">Ctrl+V</kbd>) hoặc tải tệp lên để vừa
              nhìn bản gốc vừa soạn và kiểm tra công thức bên phải.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-3.5 inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-[12px] font-semibold text-white hover:bg-accent-hover"
            >
              Chọn ảnh đối chiếu
            </button>
          </div>
        ) : (
          <div className="flex min-h-full items-start justify-center overflow-auto">
            <img
              src={current.dataUrl}
              alt={current.name}
              style={{
                width: `${scale}%`,
                maxWidth: 'none',
                transform: `rotate(${rotation}deg)`,
                transformOrigin: 'center center',
              }}
              className="rounded-md border border-line bg-surface shadow-[var(--shadow-xs)] transition-transform"
            />
          </div>
        )}
      </div>

      {current && onOcrCurrentPage ? (
        <div className="shrink-0 border-t border-line bg-surface p-2.5">
          <button
            type="button"
            onClick={() => onOcrCurrentPage(current)}
            className="flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-accent-soft text-[12px] font-semibold text-accent transition-colors hover:bg-accent hover:text-white"
          >
            <Sparkles className="size-3.5" /> Trích xuất câu hỏi từ trang ảnh này (OCR)
          </button>
        </div>
      ) : null}
    </aside>
  );
}
