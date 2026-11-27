'use client';

import { AlertTriangle, CheckCircle2, Hash, Info, Sparkles } from 'lucide-react';
import type { ExamReviewReport } from '@/lib/exam-review';
import { cn } from '@/lib/utils';

export function ExamReviewPopover({
  report,
  onJumpToBlock,
  onRenumberAll,
  onAskAiReview,
  onClose,
}: {
  report: ExamReviewReport;
  onJumpToBlock: (blockIndex: number) => void;
  onRenumberAll: () => void;
  onAskAiReview: () => void;
  onClose: () => void;
}) {
  const warnCount = report.issues.filter((i) => i.severity === 'warn').length;

  return (
    <div
      data-exam-review-popover=""
      className="space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
        <div>
          <h3 className="text-[13px] font-semibold text-ink">Soát lỗi &amp; cấu trúc đề</h3>
          <p className="text-[11.5px] text-ink-3">
            Nhận diện {report.questionCount} câu hỏi
            {report.totalExplicitPoints !== null
              ? ` · Tổng điểm ghi rõ: ${String(report.totalExplicitPoints).replace('.', ',')}đ`
              : ''}
          </p>
        </div>
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-[11px] font-semibold',
            warnCount > 0 ? 'bg-warn-soft text-warn' : 'bg-ok-soft text-ok',
          )}
        >
          {warnCount > 0 ? `${warnCount} cần xem` : 'Chuẩn'}
        </span>
      </div>

      {report.issues.length === 0 ? (
        <div className="flex items-start gap-2.5 rounded-md bg-ok-soft p-3 text-ok">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div className="text-[12px] leading-relaxed">
            <p className="font-semibold">Đề thi đạt chuẩn hình thức</p>
            <p className="opacity-90">
              Thứ tự câu liên tục, đủ phương án lựa chọn, cú pháp công thức hợp lệ và đã đồng bộ
              bảng đáp án.
            </p>
          </div>
        </div>
      ) : (
        <ul className="max-h-[260px] space-y-1.5 overflow-y-auto pr-0.5">
          {report.issues.map((issue) => (
            <li
              key={issue.id}
              className="rounded-md border border-line bg-surface-2 p-2 transition-colors hover:border-line-strong"
            >
              <button
                type="button"
                onClick={() => {
                  if (typeof issue.blockIndex === 'number') {
                    onJumpToBlock(issue.blockIndex);
                    onClose();
                  }
                }}
                className="flex w-full items-start gap-2 text-left"
              >
                {issue.severity === 'warn' ? (
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warn" aria-hidden />
                ) : (
                  <Info className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-semibold text-ink">{issue.title}</span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-ink-3">
                    {issue.detail}
                  </span>
                </span>
              </button>
              {issue.canAutoRenumber ? (
                <div className="mt-1.5 pl-5">
                  <button
                    type="button"
                    onClick={() => {
                      onRenumberAll();
                      onClose();
                    }}
                    className="inline-flex h-6 items-center gap-1 rounded-sm bg-accent-soft px-2 text-[11px] font-semibold text-accent hover:bg-accent hover:text-white"
                  >
                    <Hash className="size-3" /> Đánh lại số Câu 1..N ngay
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center justify-between gap-1.5 border-t border-line pt-2">
        <button
          type="button"
          onClick={() => {
            onRenumberAll();
            onClose();
          }}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-surface px-2 text-[11.5px] font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"
        >
          <Hash className="size-3.5 text-ink-3" /> Chuẩn hóa số câu
        </button>
        <button
          type="button"
          onClick={() => {
            onAskAiReview();
            onClose();
          }}
          className="inline-flex h-7 items-center gap-1 rounded-md bg-accent-soft px-2.5 text-[11.5px] font-semibold text-accent hover:bg-accent hover:text-white"
        >
          <Sparkles className="size-3.5" /> AI rà soát chuyên môn
        </button>
      </div>
    </div>
  );
}
