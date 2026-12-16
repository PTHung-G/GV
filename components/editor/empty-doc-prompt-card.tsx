'use client';

import { useRef, useState } from 'react';
import { BookOpen, FileSpreadsheet, FileUp, Image as ImageIcon, Loader2, Sparkles } from 'lucide-react';

const THPT_2025_TEMPLATE =
  '<div class="doc-header"><div class="doc-header-col"><p>SỞ GIÁO DỤC VÀ ĐÀO TẠO …</p><p><b>TRƯỜNG THPT …</b></p><p><i>ĐỀ CHÍNH THỨC</i></p></div><div class="doc-header-col"><p><b>ĐỀ KIỂM TRA ĐỊNH KỲ NĂM HỌC 2025 – 2026</b></p><p><b>Môn: TOÁN – Lớp 12</b></p><p><i>Thời gian làm bài: 90 phút, không kể thời gian phát đề</i></p></div></div><p><b>Họ và tên thí sinh:</b> ............................................ <b>Số báo danh:</b> .............. <span class="doc-boxed"><b>Mã đề: 101</b></span></p><h3>PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn</h3><p><i>Thí sinh trả lời từ Câu 1 đến Câu 12. Mỗi câu hỏi thí sinh chỉ chọn một phương án.</i></p><p class="doc-question"><b>Câu 1.</b> Nội dung câu hỏi trắc nghiệm…</p><div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> Phương án A.</p></div><div class="doc-grid-cell"><p><b>B.</b> Phương án B.</p></div><div class="doc-grid-cell"><p><b>C.</b> Phương án C.</p></div><div class="doc-grid-cell"><p><b>D.</b> Phương án D.</p></div></div><h3>PHẦN II. Câu trắc nghiệm đúng sai</h3><p><i>Trong mỗi ý <b>a), b), c), d)</b> ở mỗi câu, thí sinh chọn đúng hoặc sai.</i></p><p class="doc-question"><b>Câu 1.</b> Xét tính đúng sai của các mệnh đề sau:</p><div class="doc-tf-list"><p>a) Mệnh đề a.</p><p>b) Mệnh đề b.</p><p>c) Mệnh đề c.</p><p>d) Mệnh đề d.</p></div><h3>PHẦN III. Câu trắc nghiệm trả lời ngắn</h3><p class="doc-question"><b>Câu 1.</b> Nhập câu hỏi trả lời ngắn…</p><h3>PHẦN IV. Tự luận</h3><p class="doc-question"><b>Câu 1 (2,0 điểm).</b> Nhập câu hỏi tự luận…</p><p style="text-align:center"><b>—————— HẾT ——————</b></p>';

const ENGLISH_EXAM_TEMPLATE =
  '<div class="doc-header"><div class="doc-header-col"><p>SỞ GIÁO DỤC VÀ ĐÀO TẠO …</p><p><b>TRƯỜNG THCS/THPT …</b></p><p><i>ĐỀ CHÍNH THỨC</i></p></div><div class="doc-header-col"><p><b>ĐỀ KIỂM TRA ĐỊNH KỲ NĂM HỌC 2025 – 2026</b></p><p><b>Môn: TIẾNG ANH – Lớp …</b></p><p><i>Thời gian làm bài: 50 phút, không kể thời gian phát đề</i></p></div></div><p><b>Họ và tên thí sinh:</b> ............................................ <b>Số báo danh:</b> .............. <span class="doc-boxed"><b>Mã đề: 101</b></span></p><h3>PART A. PHONETICS (1,0 điểm)</h3><p><i>Mark the letter A, B, C, or D to indicate the word whose underlined part differs from the other three in pronunciation.</i></p><p class="doc-question"><b>Question 1.</b></p><div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> play<u>ed</u></p></div><div class="doc-grid-cell"><p><b>B.</b> watch<u>ed</u></p></div><div class="doc-grid-cell"><p><b>C.</b> clean<u>ed</u></p></div><div class="doc-grid-cell"><p><b>D.</b> stay<u>ed</u></p></div></div><h3>PART B. READING (2,0 điểm)</h3><p><i>Read the following passage and mark the letter A, B, C, or D to indicate the correct answer.</i></p><blockquote><p><b>[Insert reading passage here]</b></p></blockquote><p class="doc-question"><b>Question 2.</b> Question text</p><div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> Option A</p></div><div class="doc-grid-cell"><p><b>B.</b> Option B</p></div><div class="doc-grid-cell"><p><b>C.</b> Option C</p></div><div class="doc-grid-cell"><p><b>D.</b> Option D</p></div></div><p style="text-align:center"><b>—————— THE END ——————</b></p>';

export function EmptyDocPromptCard({
  onOpenAi,
  onOpenBank,
  onOpenOcr,
  onImportDocxFile,
  onApplyTemplate,
  onDismiss,
}: {
  onOpenAi?: () => void;
  onOpenBank: () => void;
  onOpenOcr: () => void;
  onImportDocxFile?: (file: File) => Promise<void>;
  onApplyTemplate: (html: string) => void;
  onDismiss: () => void;
}) {
  const [importingDocx, setImportingDocx] = useState(false);
  const [importError, setImportError] = useState('');
  const docxInputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="no-print pointer-events-none absolute inset-x-0 top-0 z-10 mx-auto w-full max-w-lg px-3 pt-4 sm:pt-10">
      <div data-empty-doc-prompt="" className="pointer-events-auto rounded-lg border border-line bg-surface p-4 shadow-[var(--shadow-sm)]">
        <h2 className="text-sm font-semibold text-ink">Bắt đầu đề mới</h2>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {onOpenAi ? (
            <button type="button" onClick={onOpenAi} className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-accent px-3 text-sm font-semibold text-white hover:bg-accent-hover">
              <Sparkles className="size-4" aria-hidden /> Soạn đề với AI
            </button>
          ) : null}
          <button type="button" onClick={onDismiss} className="min-h-11 rounded-md border border-line px-3 text-sm font-medium text-ink hover:bg-surface-2">
            Tự soạn trên trang trắng
          </button>
        </div>

        {onImportDocxFile ? (
          <div className="mt-3">
            <input
              ref={docxInputRef}
              type="file"
              accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setImportingDocx(true);
                setImportError('');
                void onImportDocxFile(file)
                  .catch((err) => {
                    setImportError(err instanceof Error ? err.message : 'Không đọc được tệp Word.');
                  })
                  .finally(() => setImportingDocx(false));
              }}
            />
            <button
              type="button"
              disabled={importingDocx}
              onClick={() => docxInputRef.current?.click()}
              className="flex w-full items-center justify-between gap-3 rounded-md border border-line bg-surface-2 px-3 py-2 text-left transition-colors hover:border-line-strong hover:bg-surface-3 disabled:opacity-50"
            >
              <span className="flex items-center gap-2.5">
                <span className="grid size-7 shrink-0 place-items-center rounded-md bg-accent-soft text-accent">
                  {importingDocx ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <FileUp className="size-3.5" aria-hidden />
                  )}
                </span>
                <span>
                  <span className="block text-[12.5px] font-semibold text-ink">
                    Nhập từ tệp Word (.docx)
                  </span>
                  <span className="block text-[11px] text-ink-3">
                    Giữ nguyên câu hỏi, bảng biểu, hình ảnh và công thức Equation Editor
                  </span>
                </span>
              </span>
              <span className="text-[12px] font-medium text-accent">Chọn tệp →</span>
            </button>
            {importError ? (
              <p role="alert" className="mt-1.5 text-[11.5px] text-danger">
                {importError}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenOcr}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[12px] font-medium text-ink-2 hover:bg-surface-3 hover:text-ink"
            >
              <ImageIcon className="size-3.5" aria-hidden /> Đọc từ ảnh
            </button>
            <button
              type="button"
              onClick={onOpenBank}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[12px] font-medium text-ink-2 hover:bg-surface-3 hover:text-ink"
            >
              <BookOpen className="size-3.5" aria-hidden /> Kho câu hỏi
            </button>
            <button
              type="button"
              onClick={() => onApplyTemplate(THPT_2025_TEMPLATE)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[12px] font-medium text-ink-2 hover:bg-surface-3 hover:text-ink"
            >
              <FileSpreadsheet className="size-3.5" aria-hidden /> Khung THPT 2025
            </button>
            <button
              type="button"
              onClick={() => onApplyTemplate(ENGLISH_EXAM_TEMPLATE)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[12px] font-medium text-ink-2 hover:bg-surface-3 hover:text-ink"
            >
              <FileSpreadsheet className="size-3.5" aria-hidden /> Khung Tiếng Anh
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
