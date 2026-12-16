'use client';

import { useState } from 'react';
import { Check, FileText, Layout, Sparkles, Type, X } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import {
  buildExamHeaderHtml,
  MARGIN_PRESETS,
  type DocFontChoice,
  type DocLeadingChoice,
  type DocMarginsMm,
  type DocSettings,
  type DocSizeChoice,
} from '@/lib/doc-settings';
import { cn } from '@/lib/utils';

export function DocSettingsDialog({
  open,
  settings,
  onChange,
  onSaveAsDefault,
  onApplyExamHeader,
  onClose,
}: {
  open: boolean;
  settings: DocSettings;
  onChange: (next: DocSettings) => void;
  onSaveAsDefault?: (next: DocSettings) => Promise<void> | void;
  onApplyExamHeader: (headerHtml: string) => void;
  onClose: () => void;
}) {
  const [savedDefault, setSavedDefault] = useState(false);
  const patch = (partial: Partial<DocSettings>) => onChange({ ...settings, ...partial });
  const patchMargin = (key: keyof DocMarginsMm, raw: string) => {
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    patch({ margins: { ...settings.margins, [key]: Math.max(8, Math.min(40, Math.round(n))) } });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      labelledBy="doc-settings-title"
      className="max-w-xl p-0"
    >
      <div data-doc-settings-dialog="" className="flex max-h-[88dvh] flex-col">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div>
            <h2 id="doc-settings-title" className="text-[15.5px] font-semibold text-ink">
              Thiết lập đề thi &amp; ngữ cảnh AI
            </h2>
            <p className="text-[12px] text-ink-3">
              Đồng bộ giữa màn hình soạn thảo, file PDF và Word (.docx). Tự lưu theo tài khoản khi đăng nhập.
            </p>
          </div>
          <button
            type="button"
            aria-label="Đóng thiết lập đề"
            onClick={onClose}
            className="grid size-7 place-items-center rounded-md text-ink-3 hover:bg-surface-3 hover:text-ink"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-5 py-4">
          {/* 1. Typography */}
          <section className="space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-[12px] font-semibold tracking-wide text-ink-3 uppercase">
              <Type className="size-3.5 text-accent" /> Phông chữ &amp; mật độ dòng
            </h3>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'times', label: 'Times New Roman', hint: 'Chuẩn in ấn Bộ GD' },
                  { id: 'serif', label: 'Georgia Serif', hint: 'Học thuật dịu mắt' },
                  { id: 'sans', label: 'Inter / Arial', hint: 'Hiện đại rõ nét' },
                ] as Array<{ id: DocFontChoice; label: string; hint: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  data-font-choice={f.id}
                  aria-pressed={settings.font === f.id}
                  onClick={() => patch({ font: f.id })}
                  className={cn(
                    'rounded-md border p-2 text-left transition-colors',
                    settings.font === f.id
                      ? 'border-accent bg-accent-soft/50 text-ink'
                      : 'border-line bg-surface-2 text-ink-2 hover:border-line-strong',
                  )}
                >
                  <span className="block text-[12.5px] font-semibold">{f.label}</span>
                  <span className="block text-[10.5px] text-ink-3">{f.hint}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <span className="mb-1 block text-[11.5px] font-medium text-ink-3">Cỡ chữ (in Word/PDF)</span>
                <div className="flex rounded-md bg-surface-2 p-0.5">
                  {(
                    [
                      { id: '14', label: '11pt' },
                      { id: '15', label: '12pt' },
                      { id: '16.5', label: '13pt' },
                    ] as Array<{ id: DocSizeChoice; label: string }>
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => patch({ fontSize: s.id })}
                      className={cn(
                        'h-7 flex-1 rounded-sm text-[11.5px] font-medium transition-colors',
                        settings.fontSize === s.id
                          ? 'bg-surface text-ink shadow-[var(--shadow-xs)]'
                          : 'text-ink-3 hover:text-ink',
                      )}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-1 block text-[11.5px] font-medium text-ink-3">Giãn dòng</span>
                <div className="flex rounded-md bg-surface-2 p-0.5">
                  {(
                    [
                      { id: '1.55', label: 'Khít' },
                      { id: '1.7', label: 'Chuẩn' },
                      { id: '1.9', label: 'Thoáng' },
                    ] as Array<{ id: DocLeadingChoice; label: string }>
                  ).map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => patch({ lineHeight: l.id })}
                      className={cn(
                        'h-7 flex-1 rounded-sm text-[11.5px] font-medium transition-colors',
                        settings.lineHeight === l.id
                          ? 'bg-surface text-ink shadow-[var(--shadow-xs)]'
                          : 'text-ink-3 hover:text-ink',
                      )}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* 2. Page Layout, Margins, Page Numbers & Watermark */}
          <section className="space-y-2.5 border-t border-line pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-[12px] font-semibold tracking-wide text-ink-3 uppercase">
                <Layout className="size-3.5 text-accent" /> Trang A4, lề &amp; dấu trang
              </h3>
              <div className="flex flex-wrap gap-1">
                {MARGIN_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => patch({ margins: { ...preset.margins } })}
                    className="rounded border border-line bg-surface-2 px-2 py-0.5 text-[11px] text-ink-2 hover:border-line-strong hover:text-ink"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2 text-[12px]">
              <div>
                <span className="text-[11px] text-ink-3">Hướng giấy</span>
                <select
                  value={settings.orientation}
                  onChange={(e) =>
                    patch({ orientation: e.target.value === 'landscape' ? 'landscape' : 'portrait' })
                  }
                  className="mt-0.5 h-8 w-full rounded-md border border-line bg-surface-2 px-2 text-[12px] text-ink outline-none focus:border-accent"
                >
                  <option value="portrait">Dọc</option>
                  <option value="landscape">Ngang</option>
                </select>
              </div>
              {(
                [
                  ['top', 'Trên (mm)'],
                  ['bottom', 'Dưới (mm)'],
                  ['left', 'Trái (mm)'],
                  ['right', 'Phải (mm)'],
                ] as Array<[keyof DocMarginsMm, string]>
              ).map(([key, label]) => (
                <label key={key} className="block">
                  <span className="text-[11px] text-ink-3">{label}</span>
                  <input
                    type="number"
                    min={8}
                    max={40}
                    value={settings.margins[key]}
                    onChange={(e) => patchMargin(key, e.target.value)}
                    className="mt-0.5 h-8 w-full rounded-md border border-line bg-surface-2 px-2 text-ink outline-none focus:border-accent focus:bg-surface"
                  />
                </label>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-0.5 text-[12px]">
              <label className="block">
                <span className="text-[11px] text-ink-3">Tiền tố chân trang (tuỳ chọn)</span>
                <input
                  value={settings.footerPrefix}
                  onChange={(e) => patch({ footerPrefix: e.target.value })}
                  placeholder="VD: Mã đề 101"
                  className="mt-0.5 h-8 w-full rounded-md border border-line bg-surface-2 px-2.5 text-ink outline-none focus:border-accent focus:bg-surface"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-ink-3">Watermark chìm (tuỳ chọn)</span>
                <input
                  value={settings.watermark}
                  onChange={(e) => patch({ watermark: e.target.value })}
                  placeholder="VD: DỰ THẢO / TÊN TRƯỜNG"
                  className="mt-0.5 h-8 w-full rounded-md border border-line bg-surface-2 px-2.5 text-ink outline-none focus:border-accent focus:bg-surface"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-4 pt-0.5 text-[12px] text-ink-2">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={settings.showPageNumbers}
                  onChange={(e) => patch({ showPageNumbers: e.target.checked })}
                  className="size-3.5 accent-accent"
                />
                <span>Đánh số trang (Trang 1 / 4) khi xuất PDF &amp; Word</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={settings.showRuler}
                  onChange={(e) => patch({ showRuler: e.target.checked })}
                  className="size-3.5 accent-accent"
                />
                <span>Hiện thước kẻ ngang A4 (cm)</span>
              </label>
            </div>
          </section>

          {/* 3. Two-Column Official Exam Header Builder */}
          <section className="space-y-2.5 border-t border-line pt-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-[12px] font-semibold tracking-wide text-ink-3 uppercase">
                <FileText className="size-3.5 text-accent" /> Khung tiêu đề 2 cột đầu trang
              </h3>
              <button
                type="button"
                onClick={() => {
                  onApplyExamHeader(buildExamHeaderHtml(settings));
                  onClose();
                }}
                className="rounded-md bg-accent px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-accent-hover"
              >
                Chèn / Cập nhật đầu đề
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[12px]">
              <label className="block">
                <span className="text-[11px] text-ink-3">Cơ quan quản lý (cột trái trên)</span>
                <input
                  value={settings.headerOrg}
                  onChange={(e) => patch({ headerOrg: e.target.value })}
                  className="mt-0.5 h-8 w-full rounded-md border border-line bg-surface-2 px-2.5 text-ink outline-none focus:border-accent focus:bg-surface"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-ink-3">Tên kỳ thi (cột phải trên)</span>
                <input
                  value={settings.headerExamName}
                  onChange={(e) => patch({ headerExamName: e.target.value })}
                  className="mt-0.5 h-8 w-full rounded-md border border-line bg-surface-2 px-2.5 text-ink outline-none focus:border-accent focus:bg-surface"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-ink-3">Tên trường / Khoa / Tổ chuyên môn</span>
                <input
                  value={settings.headerSchool}
                  onChange={(e) => patch({ headerSchool: e.target.value })}
                  className="mt-0.5 h-8 w-full rounded-md border border-line bg-surface-2 px-2.5 text-ink outline-none focus:border-accent focus:bg-surface"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-ink-3">Môn / Học phần &amp; Khối lớp</span>
                <input
                  value={settings.headerSubject}
                  onChange={(e) => patch({ headerSubject: e.target.value })}
                  className="mt-0.5 h-8 w-full rounded-md border border-line bg-surface-2 px-2.5 text-ink outline-none focus:border-accent focus:bg-surface"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-ink-3">Thời gian làm bài</span>
                <input
                  value={settings.headerDuration}
                  onChange={(e) => patch({ headerDuration: e.target.value })}
                  className="mt-0.5 h-8 w-full rounded-md border border-line bg-surface-2 px-2.5 text-ink outline-none focus:border-accent focus:bg-surface"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-ink-3">Mã đề (đóng khung)</span>
                <input
                  value={settings.headerCode}
                  onChange={(e) => patch({ headerCode: e.target.value })}
                  placeholder="VD: 101"
                  className="mt-0.5 h-8 w-full rounded-md border border-line bg-surface-2 px-2.5 text-ink outline-none focus:border-accent focus:bg-surface"
                />
              </label>
            </div>
          </section>

          {/* 4. Custom AI Context Instructions */}
          <section className="space-y-1.5 border-t border-line pt-4">
            <h3 className="flex items-center gap-1.5 text-[12px] font-semibold tracking-wide text-ink-3 uppercase">
              <Sparkles className="size-3.5 text-accent" /> Quy ước cố định cho AI trong đề này
            </h3>
            <p className="text-[11.5px] text-ink-3">
              Áp dụng khi sửa câu hỏi bằng AI (`Ctrl+J`) và khi dùng Trợ lý AI.
            </p>
            <textarea
              rows={2}
              value={settings.aiInstructions}
              onChange={(e) => patch({ aiInstructions: e.target.value })}
              aria-label="Quy ước cố định cho AI"
              placeholder="VD: Đề Toán 12 mức Vận dụng, dùng dấu phẩy thập phân kiểu Việt Nam (1,5), luôn kèm điều kiện xác định…"
              className="w-full resize-none rounded-md border border-line bg-surface-2 px-3 py-2 text-[12.5px] text-ink outline-none focus:border-accent focus:bg-surface"
            />
          </section>
        </div>

        <div className="flex items-center justify-between border-t border-line px-5 py-3">
          {onSaveAsDefault ? (
            <button
              type="button"
              onClick={() => {
                void onSaveAsDefault(settings);
                setSavedDefault(true);
                setTimeout(() => setSavedDefault(false), 2200);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface-2 px-3 text-[12px] font-medium text-ink-2 hover:border-line-strong hover:text-ink"
            >
              {savedDefault ? <Check className="size-3.5 text-emerald-600" /> : null}
              <span>{savedDefault ? 'Đã lưu mặc định' : 'Lưu làm mặc định cho đề mới'}</span>
            </button>
          ) : (
            <div />
          )}
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded-md bg-accent px-4 text-[12.5px] font-semibold text-white hover:bg-accent-hover"
          >
            Hoàn tất
          </button>
        </div>
      </div>
    </Dialog>
  );
}
