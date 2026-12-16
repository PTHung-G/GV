'use client';

import { basePath } from '@/lib/api-url';

/**
 * Real screenshot of the 3-pane authoring workspace captured from the live app
 * with a real Toán 9 exam, KaTeX math rendering, outline, and AI assistant.
 */
export function ProductWindow() {
  return (
    <figure
      role="img"
      aria-label="Ảnh chụp thực tế trình soạn đề 3 cột: mục lục bên trái, trang A4 với công thức toán ở giữa và trợ lý AI bên phải"
      className="w-full"
    >
      <div className="overflow-hidden rounded-lg border border-line-strong bg-surface shadow-[var(--shadow-lg)]">
        {/* Clean browser chrome */}
        <div className="flex h-9 items-center gap-2 border-b border-line bg-surface-2 px-3.5">
          <span className="flex items-center gap-1.5" aria-hidden>
            <span className="size-2.5 rounded-full bg-danger/70" />
            <span className="size-2.5 rounded-full bg-warn/70" />
            <span className="size-2.5 rounded-full bg-ok/70" />
          </span>
          <span className="mx-auto rounded-sm border border-line bg-surface px-3 py-0.5 text-[11px] text-ink-3">
            Trình soạn đề A4 · Hỗ trợ giáo viên
          </span>
          <span className="w-10" aria-hidden />
        </div>

        {/* Real high-DPI screenshot */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={basePath('/landing/hero-editor.png')}
          alt="Giao diện thực tế trình soạn đề thi 3 cột với đề Toán 9 chuẩn công thức"
          width={2880}
          height={1800}
          fetchPriority="high"
          className="block h-auto w-full object-cover object-top"
        />
      </div>
    </figure>
  );
}
