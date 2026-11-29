'use client';

import { useMemo, useRef, useState } from 'react';
import { BookOpen, FileSpreadsheet, FileUp, Image as ImageIcon, Loader2, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

type QualityCheck = {
  score: number;
  label: string;
  hint: string;
};

export function evaluatePromptQuality(raw: string): QualityCheck {
  const text = raw.trim().toLowerCase();
  if (!text) {
    return {
      score: 0,
      label: 'Chưa có mô tả',
      hint: 'Nhập môn học, khối lớp, thời lượng hoặc dạng câu hỏi để AI soạn sát ma trận nhất.',
    };
  }
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const hasSubject =
    /toán|văn|ngữ văn|anh|tiếng anh|english|lý|vật lý|vật lí|physics|hóa|hoá|chemistry|sinh|biology|sử|lịch sử|history|địa|geography|gdcd|gdktpl|tin học|khoa học|khtn|công nghệ|môn\s+\S+|học phần|kinh tế|luật|lập trình|giải tích|xác suất|tài chính|marketing|y khoa|kỹ thuật|quản trị|kế toán|ielts|toeic|python|java|c\+\+|sql/.test(
      text,
    );
  const hasGrade =
    /lớp\s*\d+|grade\s*\d+|thpt|thcs|tiểu học|khối\s*\d+|tuyển sinh|vào\s*10|đại học|cao đẳng|tín chỉ|năm\s*[1-5]|chứng chỉ|sinh viên|học viên/.test(
      text,
    );
  const hasScale = /\d+\s*(câu|bài|phút|p\b|min|điểm|questions?|items?)/.test(text);
  const hasStructure =
    /trắc nghiệm|tự luận|đúng.?sai|trả lời ngắn|thpt\s*2025|4 phần|giữa kì|giữa kỳ|cuối kì|cuối kỳ|15 phút|45 phút|90 phút|kết thúc học phần|vận dụng|ma trận|chương|chủ đề|hội thoại|giao tiếp|đọc hiểu|ngữ pháp|từ vựng|reading|writing|listening|grammar|vocabulary|multiple choice/.test(
      text,
    );
  const hasRichDetail = wordCount >= 18 || text.length >= 90;

  const matchedCriteria = [hasSubject, hasGrade, hasScale, hasStructure].filter(Boolean).length;
  const score = Math.min(4, matchedCriteria + (hasRichDetail && matchedCriteria < 4 ? 1 : 0));

  if (score <= 1 && wordCount < 10) {
    return {
      score: 1,
      label: 'Mô tả còn ngắn',
      hint: 'Gợi ý thêm môn / học phần, khối lớp và số câu hỏi để đề sát yêu cầu nhất.',
    };
  }
  if (score <= 2) {
    return {
      score: 2,
      label: 'Khá rõ ràng',
      hint: 'Có thể bổ sung thời gian làm bài, số câu hoặc cấu trúc đề nếu cần.',
    };
  }
  if (score === 3) {
    return {
      score: 3,
      label: 'Tốt',
      hint: 'Đủ thông tin cốt lõi để AI dựng khung đề hoàn chỉnh.',
    };
  }
  return {
    score: 4,
    label: 'Rất chi tiết',
    hint: 'Đầy đủ môn, khối lớp, quy mô và định dạng — sẵn sàng tạo đề chuẩn.',
  };
}

const QUICK_TAGS = [
  { label: '+ Chuẩn 4 phần THPT 2025', append: 'theo chuẩn 4 phần THPT 2025' },
  { label: '+ 45 phút', append: 'thời gian 45 phút' },
  { label: '+ 90 phút', append: 'thời gian 90 phút' },
  { label: '+ Kèm đáp án & barem', append: 'kèm đáp án và thang điểm chi tiết' },
];

const THPT_2025_TEMPLATE =
  '<div class="doc-header"><div class="doc-header-col"><p>SỞ GIÁO DỤC VÀ ĐÀO TẠO …</p><p><b>TRƯỜNG THPT …</b></p><p><i>ĐỀ CHÍNH THỨC</i></p></div><div class="doc-header-col"><p><b>ĐỀ KIỂM TRA ĐỊNH KỲ NĂM HỌC 2025 – 2026</b></p><p><b>Môn: TOÁN – Lớp 12</b></p><p><i>Thời gian làm bài: 90 phút, không kể thời gian phát đề</i></p></div></div><p><b>Họ và tên thí sinh:</b> ............................................ <b>Số báo danh:</b> .............. <span class="doc-boxed"><b>Mã đề: 101</b></span></p><h3>PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn</h3><p><i>Thí sinh trả lời từ Câu 1 đến Câu 12. Mỗi câu hỏi thí sinh chỉ chọn một phương án.</i></p><p class="doc-question"><b>Câu 1.</b> Nội dung câu hỏi trắc nghiệm…</p><div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> Phương án A.</p></div><div class="doc-grid-cell"><p><b>B.</b> Phương án B.</p></div><div class="doc-grid-cell"><p><b>C.</b> Phương án C.</p></div><div class="doc-grid-cell"><p><b>D.</b> Phương án D.</p></div></div><h3>PHẦN II. Câu trắc nghiệm đúng sai</h3><p><i>Trong mỗi ý <b>a), b), c), d)</b> ở mỗi câu, thí sinh chọn đúng hoặc sai.</i></p><p class="doc-question"><b>Câu 1.</b> Xét tính đúng sai của các mệnh đề sau:</p><div class="doc-tf-list"><p>a) Mệnh đề a.</p><p>b) Mệnh đề b.</p><p>c) Mệnh đề c.</p><p>d) Mệnh đề d.</p></div><h3>PHẦN III. Câu trắc nghiệm trả lời ngắn</h3><p class="doc-question"><b>Câu 1.</b> Nhập câu hỏi trả lời ngắn…</p><h3>PHẦN IV. Tự luận</h3><p class="doc-question"><b>Câu 1 (2,0 điểm).</b> Nhập câu hỏi tự luận…</p><p style="text-align:center"><b>—————— HẾT ——————</b></p>';

export function EmptyDocPromptCard({
  onSubmitPrompt,
  onOpenBank,
  onOpenOcr,
  onImportDocxFile,
  onApplyTemplate,
  onDismiss,
}: {
  onSubmitPrompt: (prompt: string) => void;
  onOpenBank: () => void;
  onOpenOcr: () => void;
  onImportDocxFile?: (file: File) => Promise<void>;
  onApplyTemplate: (html: string) => void;
  onDismiss: () => void;
}) {
  const [prompt, setPrompt] = useState('');
  const [importingDocx, setImportingDocx] = useState(false);
  const [importError, setImportError] = useState('');
  const docxInputRef = useRef<HTMLInputElement>(null);
  const quality = useMemo(() => evaluatePromptQuality(prompt), [prompt]);

  const appendTag = (snippet: string) => {
    setPrompt((prev) => {
      const clean = prev.trim();
      if (!clean) return `Đề kiểm tra ${snippet}`;
      if (clean.toLowerCase().includes(snippet.toLowerCase())) return prev;
      return `${clean}, ${snippet}`;
    });
  };

  return (
    <div
      data-empty-doc-prompt=""
      className="no-print absolute inset-x-6 top-20 z-10 mx-auto max-w-[580px] sm:inset-x-12"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="rounded-lg border border-line-strong bg-surface p-5 shadow-[var(--shadow-md)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-md bg-accent-soft text-accent">
              <Sparkles className="size-4" aria-hidden />
            </span>
            <div>
              <h2 className="text-[14.5px] font-semibold text-ink">Khởi tạo đề thi nhanh</h2>
              <p className="text-[12px] text-ink-3">
                Mô tả yêu cầu để AI dựng đề trên trang giấy hoặc bắt đầu từ đề sẵn có.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-md px-2 py-1 text-[12px] font-medium text-ink-3 hover:bg-surface-3 hover:text-ink"
          >
            Bỏ qua &amp; gõ ngay
          </button>
        </div>

        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={3}
          aria-label="Mô tả đề cần soạn"
          placeholder="VD: Đề kiểm tra giữa kì I Toán 12 (90 phút, 4 phần THPT 2025) hoặc Đề thi kết thúc học phần Kinh tế vi mô 60 phút gồm 20 câu trắc nghiệm và 2 câu tự luận..."
          className="mt-3.5 w-full resize-none rounded-md border border-line-strong bg-surface-2 px-3 py-2.5 text-[13.5px] leading-relaxed text-ink outline-none transition-colors placeholder:text-ink-4 focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/15"
        />

        {/* Prompt Quality Meter */}
        <div className="mt-2.5 flex items-center gap-2.5" data-prompt-quality={quality.score}>
          <div className="flex flex-1 gap-1" aria-hidden>
            {[1, 2, 3, 4].map((step) => (
              <span
                key={step}
                className={cn(
                  'h-1 flex-1 rounded-full transition-colors',
                  quality.score >= step
                    ? quality.score >= 3
                      ? 'bg-ok'
                      : quality.score === 2
                        ? 'bg-accent'
                        : 'bg-warn'
                    : 'bg-surface-3',
                )}
              />
            ))}
          </div>
          <span className="shrink-0 text-[11.5px] font-medium text-ink-2">{quality.label}</span>
        </div>
        <p className="mt-1 text-[11.5px] text-ink-3">{quality.hint}</p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {QUICK_TAGS.map((tag) => (
            <button
              key={tag.label}
              type="button"
              onClick={() => appendTag(tag.append)}
              className="rounded-md border border-line bg-surface-2 px-2 py-1 text-[11.5px] font-medium text-ink-2 transition-colors hover:border-line-strong hover:bg-surface-3 hover:text-ink"
            >
              {tag.label}
            </button>
          ))}
        </div>

        {/* Jenni-style Import from Word (.docx) banner */}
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
          </div>
          <button
            type="button"
            aria-label="Tạo đề từ mô tả"
            disabled={!prompt.trim()}
            onClick={() => {
              if (!prompt.trim()) return;
              onSubmitPrompt(prompt.trim());
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-45"
          >
            <Sparkles className="size-3.5" aria-hidden /> Tạo đề với AI
          </button>
        </div>
      </div>
    </div>
  );
}
