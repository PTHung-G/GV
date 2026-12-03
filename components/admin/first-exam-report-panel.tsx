'use client';

import { useEffect, useState } from 'react';
import { basePath } from '@/lib/api-url';
import {
  FIRST_EXAM_REPORT_DEFAULT_DAYS,
  FIRST_EXAM_REPORT_WINDOWS,
  type FirstExamReport,
  type FirstExamReportDays,
} from '@/lib/admin/first-exam-report';

const MILESTONES: ReadonlyArray<[keyof FirstExamReport['milestones'], string]> = [
  ['editor_opened', 'Đã mở trình soạn đề'],
  ['request_submitted', 'Đã gửi yêu cầu tạo đề AI'],
  ['draft_ready', 'Đã có bản nháp AI'],
  ['draft_applied', 'Đã áp dụng bản nháp'],
  ['exam_downloaded', 'Đã tải đề'],
];

const dateTime = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
});
const countFormat = new Intl.NumberFormat('vi-VN');
const percentFormat = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 1 });

type ReportState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; report: FirstExamReport };

export function FirstExamReportPanel({ refreshKey }: { refreshKey: number }) {
  const [days, setDays] = useState<FirstExamReportDays>(FIRST_EXAM_REPORT_DEFAULT_DAYS);
  const [state, setState] = useState<ReportState>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    async function load() {
      try {
        const response = await fetch(basePath(`/api/admin/first-exam?days=${days}`), {
          cache: 'no-store', signal: controller.signal,
        });
        if (!response.ok) {
          const body = await response.json().catch(() => null) as { error?: string } | null;
          throw new Error(body?.error ?? 'Không tải được báo cáo đề thi đầu tiên.');
        }
        const report = await response.json() as FirstExamReport;
        if (!controller.signal.aborted) setState({ status: 'success', report });
      } catch (error) {
        if (!controller.signal.aborted) {
          setState({ status: 'error', message: error instanceof Error ? error.message : 'Không tải được báo cáo.' });
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [days, refreshKey]);

  return (
    <section className="space-y-4 rounded-lg border border-line bg-surface p-5" aria-labelledby="first-exam-report-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="first-exam-report-title" className="text-[18px] font-semibold text-ink">Đề thi đầu tiên</h2>
          <p className="mt-1 text-[13px] text-ink-2">
            Chỉ tính tài khoản giáo viên đăng ký trong khoảng đã chọn và từ khi bắt đầu theo dõi.
          </p>
        </div>
        <label className="flex items-center gap-2 text-[13px] font-medium text-ink-2">
          Khoảng đăng ký
          <select
            value={days}
            onChange={(event) => setDays(Number(event.target.value) as FirstExamReportDays)}
            className="h-9 rounded-md border border-line bg-surface px-2 text-ink"
          >
            {FIRST_EXAM_REPORT_WINDOWS.map((window) => <option key={window} value={window}>{window} ngày</option>)}
          </select>
        </label>
      </div>
      {state.status === 'loading' ? (
        <p role="status" className="text-[13px] text-ink-3">Đang tải báo cáo…</p>
      ) : state.status === 'error' ? (
        <p role="alert" className="rounded-md bg-danger-soft p-3 text-[13px] text-danger">{state.message}</p>
      ) : (
        <ReportDetails report={state.report} />
      )}
    </section>
  );
}

function ReportDetails({ report }: { report: FirstExamReport }) {
  const { milestones, requestsWithoutDraft, teacherSignups } = report;
  return (
    <>
      <p className="text-[13px] text-ink-3">
        Từ {dateTime.format(new Date(report.cohortStartedAt))} đến {dateTime.format(new Date(report.asOf))}
        {' '}(giờ Việt Nam) · Bắt đầu theo dõi: {dateTime.format(new Date(report.instrumentationStartedAt))}
      </p>
      <p className="text-[14px] font-medium text-ink">
        Giáo viên đăng ký: <strong className="tabular-nums">{countFormat.format(teacherSignups)}</strong>
      </p>
      {!teacherSignups && <p className="text-[13px] text-ink-3">Không có giáo viên đăng ký trong khoảng này.</p>}
      <table className="w-full text-left text-[13px]">
        <thead className="border-b border-line text-ink-3">
          <tr>
            <th scope="col" className="py-2 pr-2 font-medium">Mốc</th>
            <th scope="col" className="py-2 pr-2 text-right font-medium">Số giáo viên</th>
            <th scope="col" className="py-2 text-right font-medium">Tỷ lệ trong nhóm</th>
          </tr>
        </thead>
        <tbody>
          {MILESTONES.map(([stage, label]) => (
            <tr key={stage} className="border-b border-line">
              <th scope="row" className="py-2 pr-2 font-medium text-ink-2">{label}</th>
              <td className="py-2 pr-2 text-right tabular-nums text-ink">{countFormat.format(milestones[stage])}</td>
              <td className="py-2 text-right tabular-nums text-ink">
                {teacherSignups ? percentFormat.format(milestones[stage] / teacherSignups) : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-[13px] text-ink-3">
        Mỗi mốc được tính độc lập trên cùng nhóm đăng ký. Giáo viên có thể tải đề mà không dùng AI.
      </p>
      <div className="rounded-md border border-line bg-surface-2 p-3">
        <h3 className="text-[14px] font-semibold text-ink">Đã gửi yêu cầu nhưng chưa ghi nhận bản nháp</h3>
        <ul className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-ink-2">
          <li>Dưới {requestsWithoutDraft.staleAfterHours} giờ: <strong>{countFormat.format(requestsWithoutDraft.pending)}</strong></li>
          <li>Từ {requestsWithoutDraft.staleAfterHours} giờ trở lên: <strong>{countFormat.format(requestsWithoutDraft.stale)}</strong></li>
        </ul>
        <p className="mt-1 text-[12px] text-ink-3">Thời gian tính từ yêu cầu đầu tiên, không phải trạng thái xử lý của AI.</p>
      </div>
    </>
  );
}
