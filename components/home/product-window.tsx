'use client';

/**
 * The product, drawn rather than described.
 *
 * Showcases the Jenni-inspired minimalist authoring workspace: clean title bar,
 * Autocomplete switch, document outline, crisp A4 exam surface with inline
 * AI ghost-text suggestion ("Accept Tab / →"), and contextual "Sửa với AI" chip.
 */

const OUTLINE = [
  { level: 1, text: 'PHẦN I. TRẮC NGHIỆM' },
  { level: 2, text: 'Câu 1. Khảo sát hàm số' },
  { level: 2, text: 'Câu 2. Đạo hàm & cực trị' },
  { level: 1, text: 'PHẦN II. ĐÚNG / SAI' },
  { level: 2, text: 'Câu 3. Tính đơn điệu' },
];

export function ProductWindow() {
  return (
    <figure
      role="img"
      aria-label="Cửa sổ trình soạn đề: khung tên đề, dải công cụ, mục lục bên trái, gợi ý AI trực tiếp trên trang A4"
      className="w-full"
    >
      <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-[var(--shadow-md)]">
        {/* Title bar */}
        <div className="flex h-9 items-center gap-2 border-b border-line bg-surface-2 px-3">
          <span className="flex items-center gap-1" aria-hidden>
            <span className="size-2 rounded-full bg-danger/70" />
            <span className="size-2 rounded-full bg-warn/70" />
            <span className="size-2 rounded-full bg-ok/70" />
          </span>
          <span className="ml-1 truncate text-[12px] font-medium text-ink">
            Đề kiểm tra Toán 12 · Chuẩn THPT 2025
          </span>
          <span className="ml-auto hidden shrink-0 items-center gap-1.5 rounded-sm bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent sm:flex">
            ✦ Gợi ý AI: Bật
          </span>
        </div>

        {/* Tool strip */}
        <div className="flex h-8 items-center gap-1 overflow-hidden border-b border-line px-2 whitespace-nowrap" aria-hidden>
          {['Trang A4', '100%', 'B', 'I', 'U', '∑', '@ Kho nhanh'].map((label, i) => (
            <span
              key={label}
              className={
                i === 0
                  ? 'shrink-0 rounded-sm bg-surface-3 px-1.5 py-0.5 text-[10px] font-medium text-ink'
                  : i === 6
                    ? 'shrink-0 rounded-sm border border-line px-1.5 py-0.5 text-[10px] font-medium text-accent'
                    : 'grid h-5 min-w-5 shrink-0 place-items-center rounded-sm px-1 text-[10.5px] font-medium text-ink-2'
              }
            >
              {label}
            </span>
          ))}
          <span className="ml-auto shrink-0 rounded-sm bg-surface-3 px-1.5 py-0.5 text-[10px] text-ink-3">
            2 trang
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[112px_minmax(0,1fr)]">
          {/* Outline */}
          <div className="hidden border-r border-line bg-surface-2 p-2.5 sm:block">
            <p className="text-[9.5px] font-semibold tracking-[0.08em] text-ink-4 uppercase">
              Mục lục
            </p>
            <ul className="mt-2 space-y-1">
              {OUTLINE.map((item) => (
                <li
                  key={item.text}
                  className={
                    item.level === 1
                      ? 'truncate text-[9.5px] font-semibold text-ink-2'
                      : 'truncate pl-2 text-[9.5px] text-ink-4'
                  }
                >
                  {item.text}
                </li>
              ))}
            </ul>
          </div>

          {/* A4 page with inline AI ghost text & contextual pill */}
          <div className="relative bg-surface-3 p-3">
            <div className="doc-page mx-auto w-full max-w-[440px] rounded-sm bg-surface px-4 py-4 shadow-[var(--shadow-xs)] sm:px-6 sm:py-5">
              <p className="text-center text-[11px] font-bold tracking-tight">
                ĐỀ KIỂM TRA ĐỊNH KÌ · TOÁN 12
              </p>
              <p className="mt-0.5 text-center text-[9.5px] text-ink-3">Thời gian làm bài: 90 phút</p>

              <p className="mt-2.5 text-[10px] font-bold">PHẦN I. TRẮC NGHIỆM</p>
              <p className="mt-1 text-[10px] leading-relaxed">
                <b>Câu 1.</b> Cho hàm số y = x³ − 3x + 2. Khoảng đồng biến của hàm số là{' '}
                <span className="rounded-sm bg-accent-soft px-1 py-0.5 font-sans text-[9px] font-semibold text-accent">
                  ✦ Sửa với AI
                </span>
              </p>
              <p className="text-[9.5px] leading-relaxed">
                A. (−1; 1). &nbsp;&nbsp; B. (−∞; −1) và (1; +∞). &nbsp;&nbsp; C. (0; +∞). &nbsp;&nbsp; D. ℝ.
              </p>

              <div className="mt-2.5 text-[10px] leading-relaxed">
                <b>Câu 2.</b> Tiếp tuyến của đồ thị hàm số tại điểm x₀ = 2{' '}
                <span className="inline-block rounded-sm bg-accent px-1 py-0.5 font-sans text-[8.5px] font-semibold text-white">
                  AI gợi ý
                </span>{' '}
                <span className="text-ink-4">
                  có phương trình y = 9x − 14. (Mức độ Thông hiểu)
                </span>
              </div>

              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2 py-1 font-sans text-[9.5px] shadow-[var(--shadow-sm)]">
                <span className="rounded-full bg-accent px-2 py-0.5 font-semibold text-white">
                  Chấp nhận →
                </span>
                <span className="text-ink-3">Tab</span>
                <span className="text-ink-4">·</span>
                <span className="text-ink-2">Đổi gợi ý</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}
