'use client';

/**
 * The score table and the end of the grading workflow.
 *
 * Clearly distinguishes provisional marks from confirmed ones, provides batch
 * confirmation, class summary KPIs, session finalization, and faithful CSV export.
 */
import { useEffect, useMemo, useState } from 'react';
import { Check, CheckCheck, ChevronDown, ChevronUp, Copy, Download, FileSpreadsheet, Loader2, Lock, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { toCsv, type ScoreStatistics } from '@/lib/grading/scores';
import { classifyScoreRank, downloadMultiSheetXlsx, type XlsxCell, type XlsxSheetInput } from '@/lib/roster';
import {
  formatMark,
  gradingApi,
  GradingApiError,
  STATUS_LABELS,
  type SessionDetail,
  type SubmissionSummary,
} from '@/lib/grading-client';

type ScoreFilter = 'all' | 'unverified' | 'needs-review' | 'low' | 'incomplete';
type ScoreSort = 'default' | 'score-desc' | 'score-asc' | 'name-asc' | 'code-asc';

export function ScoresTab({
  session,
  submissions,
  locked = false,
  onRefresh,
}: {
  session: SessionDetail;
  submissions: SubmissionSummary[];
  locked?: boolean;
  onRefresh: () => void;
}) {
  const [busy, setBusy] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [canForce, setCanForce] = useState(false);
  const [reasonModal, setReasonModal] = useState<{ mode: 'force' | 'reopen'; reason: string } | null>(null);
  const [roster, setRoster] = useState<Array<{ id: string; code: string | null; name: string }>>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ScoreFilter>('all');
  const [sort, setSort] = useState<ScoreSort>('default');
  const [showMissing, setShowMissing] = useState(false);

  useEffect(() => {
    if (!session.classId) {
      setRoster([]);
      return;
    }
    let active = true;
    gradingApi
      .get<{ students: Array<{ id: string; code: string | null; name: string }> }>(
        `/api/classes?classId=${encodeURIComponent(session.classId)}`,
      )
      .then((d) => {
        if (active) setRoster(d.students ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [session.classId]);

  async function assignStudent(
    submissionId: string,
    identity: { studentId?: string | null; studentName?: string | null; studentCode?: string | null },
  ) {
    setBusy(submissionId);
    setError('');
    try {
      await gradingApi.patch(`/api/grading/submissions/${submissionId}`, { identity });
      onRefresh();
    } catch (err) {
      setError(err instanceof GradingApiError ? err.message : 'Không cập nhật được tên học sinh.');
    } finally {
      setBusy('');
    }
  }

  const showMc = session.mode !== 'essay-only';
  const showEssay = session.mode !== 'mc-only';

  const confirmableIds = useMemo(
    () =>
      submissions
        .filter((s) => s.status !== 'confirmed' && s.totalScore !== null && s.identityStatus === 'verified')
        .map((s) => s.id),
    [submissions],
  );

  const unverifiedWithScoreCount = useMemo(
    () =>
      submissions.filter(
        (s) => s.status !== 'confirmed' && s.totalScore !== null && s.identityStatus !== 'verified',
      ).length,
    [submissions],
  );

  const missingStudents = useMemo(() => {
    if (roster.length === 0) return [];
    const seenIds = new Set(submissions.map((s) => s.studentId).filter((v): v is string => Boolean(v)));
    const seenCodes = new Set(
      submissions.map((s) => s.studentCode?.trim().toLowerCase()).filter((v): v is string => Boolean(v)),
    );
    return roster.filter((st) => {
      if (seenIds.has(st.id)) return false;
      if (st.code && seenCodes.has(st.code.trim().toLowerCase())) return false;
      return true;
    });
  }, [roster, submissions]);

  const totalScale = session.totalPoints > 0 ? session.totalPoints : 10;

  const visibleSubmissions = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('vi');
    const filtered = submissions.filter((s) => {
      if (filter === 'unverified' && s.identityStatus === 'verified') return false;
      if (filter === 'needs-review' && s.status !== 'needs-review') return false;
      if (filter === 'low' && (s.totalScore === null || s.totalScore * 2 >= totalScale)) return false;
      if (filter === 'incomplete' && s.totalScore !== null) return false;
      if (term) {
        const hay = `${s.studentName ?? ''} ${s.studentCode ?? ''} ${s.label ?? ''}`.toLocaleLowerCase('vi');
        if (!hay.includes(term)) return false;
      }
      return true;
    });
    if (sort === 'default') return filtered;
    const copy = [...filtered];
    copy.sort((a, b) => {
      if (sort === 'score-desc') return (b.totalScore ?? -1) - (a.totalScore ?? -1);
      if (sort === 'score-asc') return (a.totalScore ?? Infinity) - (b.totalScore ?? Infinity);
      if (sort === 'code-asc') return (a.studentCode ?? '').localeCompare(b.studentCode ?? '', 'vi', { numeric: true });
      return (a.studentName || a.label || '').localeCompare(b.studentName || b.label || '', 'vi');
    });
    return copy;
  }, [submissions, filter, sort, query, totalScale]);

  const summary = useMemo(() => {
    const validScores = submissions
      .map((s) => s.totalScore)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const confirmed = submissions.filter((s) => s.status === 'confirmed').length;
    if (validScores.length === 0) {
      return { count: submissions.length, confirmed, avg: null, max: null, min: null };
    }
    const sum = validScores.reduce((a, b) => a + b, 0);
    return {
      count: submissions.length,
      confirmed,
      avg: Math.round((sum / validScores.length) * 100) / 100,
      max: Math.max(...validScores),
      min: Math.min(...validScores),
    };
  }, [submissions]);

  function exportCsv() {
    const csv = toCsv(
      submissions.map((submission) => ({
        code: submission.studentCode,
        name: submission.studentName || submission.label || 'Chưa gán tên',
        mc: submission.mcScore,
        essay: submission.essayScore,
        total: submission.totalScore,
        status: STATUS_LABELS[submission.status] ?? submission.status,
        note:
          submission.identityStatus === 'verified'
            ? null
            : submission.identityStatus === 'suggested'
              ? 'Tên do máy đọc, chưa xác nhận'
              : 'Chưa gán tên',
      })),
      { includeSections: showMc && showEssay },
    );

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bang-diem-${session.title.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function exportXlsx() {
    setBusy('xlsx');
    setError('');
    try {
      const includeSections = showMc && showEssay;
      const header: XlsxCell[] = includeSections
        ? ['STT', 'SBD', 'Họ và tên', 'Trắc nghiệm', 'Tự luận', 'Tổng điểm', 'Xếp loại', 'Trạng thái', 'Ghi chú']
        : ['STT', 'SBD', 'Họ và tên', 'Tổng điểm', 'Xếp loại', 'Trạng thái', 'Ghi chú'];

      const scoreRows: XlsxCell[][] = [
        header,
        ...submissions.map((submission, index): XlsxCell[] => {
          const name = submission.studentName || submission.label || 'Chưa gán tên';
          const rank = classifyScoreRank(submission.totalScore, session.totalPoints);
          const status = STATUS_LABELS[submission.status] ?? submission.status;
          const note =
            submission.identityStatus === 'verified'
              ? ''
              : submission.identityStatus === 'suggested'
                ? 'Tên do máy đọc, chưa xác nhận'
                : 'Chưa gán tên';
          return includeSections
            ? [
                index + 1,
                submission.studentCode ?? '',
                name,
                submission.mcScore ?? '',
                submission.essayScore ?? '',
                submission.totalScore ?? '',
                rank,
                status,
                note,
              ]
            : [
                index + 1,
                submission.studentCode ?? '',
                name,
                submission.totalScore ?? '',
                rank,
                status,
                note,
              ];
        }),
      ];

      const sheets: XlsxSheetInput[] = [
        {
          name: 'BangDiem',
          rows: scoreRows,
          colWidths: includeSections ? [6, 14, 28, 14, 14, 14, 12, 16, 26] : [6, 14, 28, 14, 12, 16, 26],
        },
      ];

      const objQuestions = session.rubric.questions.filter(
        (q) => q.type === 'mc' || q.type === 'tf' || q.type === 'short',
      );
      if (objQuestions.length > 0) {
        const review = await gradingApi
          .get<{ mc: Array<{ submissionId: string; questionNo: number; picked: string | null }> }>(
            `/api/grading/sessions/${session.id}/review`,
          )
          .catch(() => null);
        if (review) {
          const map = new Map(review.mc.map((r) => [`${r.submissionId}:${r.questionNo}`, r.picked ?? '']));
          const detailRows: XlsxCell[][] = [
            ['STT', 'SBD', 'Họ và tên', ...objQuestions.map((q) => `Câu ${q.displayNo ?? q.no}`)],
            [
              '',
              '',
              'Đáp án chuẩn',
              ...objQuestions.map((q) =>
                q.type === 'mc'
                  ? q.answer
                  : q.type === 'short'
                    ? q.answer
                    : q.type === 'tf'
                      ? `${q.statements.a ? 'Đ' : 'S'}${q.statements.b ? 'Đ' : 'S'}${q.statements.c ? 'Đ' : 'S'}${q.statements.d ? 'Đ' : 'S'}`
                      : '',
              ),
            ],
            ...submissions.map((sub, idx): XlsxCell[] => [
              idx + 1,
              sub.studentCode ?? '',
              sub.studentName || sub.label || 'Chưa gán tên',
              ...objQuestions.map((q) => map.get(`${sub.id}:${q.no}`) ?? ''),
            ]),
          ];
          sheets.push({
            name: 'ChiTietTungCau',
            rows: detailRows,
            colWidths: [6, 14, 28, ...objQuestions.map(() => 9)],
          });
        }
      }

      const statsRes = await gradingApi
        .get<{ stats: ScoreStatistics }>(`/api/grading/sessions/${session.id}/stats`)
        .catch(() => null);
      const st = statsRes?.stats;
      const statsRows: XlsxCell[][] = [
        ['Chỉ số', 'Giá trị'],
        ['Tên đợt chấm', session.title],
        ['Lớp', session.className ?? ''],
        ['Thang điểm', totalScale],
        ['Số bài đã nhận', submissions.length],
        ['Số bài đã duyệt', summary.confirmed],
        ['Số bài có điểm', st?.count ?? summary.count],
        ['Điểm trung bình', st?.average ?? summary.avg ?? ''],
        ['Trung vị', st?.median ?? ''],
        ['Độ lệch chuẩn', st?.stdDev ?? ''],
        ['Cao nhất', st?.highest ?? summary.max ?? ''],
        ['Thấp nhất', st?.lowest ?? summary.min ?? ''],
        ['Tỉ lệ đạt (%)', st?.passRate ?? ''],
        ['Giỏi (>= 80%)', st?.ranks?.gioi ?? ''],
        ['Khá (65%–<80%)', st?.ranks?.kha ?? ''],
        ['Đạt (50%–<65%)', st?.ranks?.dat ?? ''],
        ['Chưa đạt (< 50%)', st?.ranks?.chuaDat ?? ''],
      ];
      sheets.push({ name: 'ThongKe', rows: statsRows, colWidths: [24, 28] });

      const safeSlug =
        session.title
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/đ/g, 'd')
          .replace(/Đ/g, 'D')
          .replace(/[^a-zA-Z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .toLowerCase() || 'bang-diem';

      downloadMultiSheetXlsx({ sheets, filename: `bang-diem-${safeSlug}.xlsx` });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xuất được tệp Excel.');
    } finally {
      setBusy('');
    }
  }

  function copyParentReport(submission: SubmissionSummary) {
    const name = submission.studentName || submission.label || 'Học sinh';
    const scale = session.totalPoints > 0 ? session.totalPoints : 10;
    const rank = classifyScoreRank(submission.totalScore, scale);
    const parts = [
      `Thông báo kết quả bài kiểm tra: ${session.title}${session.className ? ` (Lớp ${session.className})` : ''}`,
      `• Học sinh: ${name}${submission.studentCode ? ` (SBD: ${submission.studentCode})` : ''}`,
      ...(showMc && submission.mcScore !== null ? [`• Điểm Trắc nghiệm: ${formatMark(submission.mcScore)}`] : []),
      ...(showEssay && submission.essayScore !== null ? [`• Điểm Tự luận: ${formatMark(submission.essayScore)}`] : []),
      `• Tổng điểm: ${formatMark(submission.totalScore)} / ${formatMark(scale)}${rank ? ` — Xếp loại: ${rank}` : ''}`,
    ];
    void navigator.clipboard?.writeText(parts.join('\n'));
    setCopiedId(submission.id);
    window.setTimeout(() => setCopiedId((prev) => (prev === submission.id ? null : prev)), 1800);
  }

  async function finalize(force: boolean, reason?: string) {
    if (force && !reason?.trim()) {
      setReasonModal({ mode: 'force', reason: '' });
      return;
    }
    setCanForce(false);
    setBusy('finalize');
    setError('');
    setNotice('');
    try {
      await gradingApi.post(`/api/grading/sessions/${session.id}/finalize`, { force, reason: reason?.trim() });
      setNotice('Đã chốt đợt chấm.');
      onRefresh();
    } catch (err) {
      if (err instanceof GradingApiError && err.code === 'outstanding_submissions') {
        setCanForce(true);
        setError(err.message);
      } else {
        setError(err instanceof GradingApiError ? err.message : 'Không chốt được đợt chấm.');
      }
    } finally {
      setBusy('');
    }
  }

  async function confirmOne(submissionId: string) {
    setBusy(submissionId);
    setError('');
    try {
      await gradingApi.patch(`/api/grading/submissions/${submissionId}`, { confirm: true });
      onRefresh();
    } catch (err) {
      setError(err instanceof GradingApiError ? err.message : 'Không xác nhận được bài.');
    } finally {
      setBusy('');
    }
  }

  async function confirmAllPending() {
    if (confirmableIds.length === 0) return;
    setBusy('confirm-all');
    setError('');
    setNotice('');
    try {
      const results = await Promise.allSettled(
        confirmableIds.map((id) => gradingApi.patch(`/api/grading/submissions/${id}`, { confirm: true })),
      );
      const okCount = results.filter((r) => r.status === 'fulfilled').length;
      const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
      if (okCount > 0) setNotice(`Đã duyệt ${okCount}/${confirmableIds.length} bài đã xác nhận tên.`);
      if (failed.length > 0) {
        const firstReason =
          failed[0].reason instanceof GradingApiError
            ? failed[0].reason.message
            : 'Có bài còn cờ cần kiểm tra.';
        setError(`Không duyệt được ${failed.length} bài (${firstReason}).`);
      }
      onRefresh();
    } finally {
      setBusy('');
    }
  }

  const finalised = locked || session.status !== 'active';

  return (
    <div>
      {submissions.length > 0 ? (
        <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {[
            ['Đã nhận', `${summary.count} bài`],
            ['Đã duyệt', `${summary.confirmed}/${summary.count}`],
            ['Điểm TB', formatMark(summary.avg)],
            ['Cao nhất', formatMark(summary.max)],
            ['Thấp nhất', formatMark(summary.min)],
          ].map(([label, val]) => (
            <div key={label} className="rounded-lg border border-line bg-surface px-3 py-2">
              <p className="text-[11px] font-medium text-ink-3">{label}</p>
              <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink">{val}</p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => void exportXlsx()} disabled={submissions.length === 0 || busy === 'xlsx'}>
          {busy === 'xlsx' ? <Loader2 className="size-4 animate-spin" /> : <FileSpreadsheet className="size-4 text-ok" />}
          Xuất Excel (.xlsx)
        </Button>

        <Button variant="outline" onClick={exportCsv} disabled={submissions.length === 0}>
          <Download className="size-4" />
          Xuất CSV
        </Button>

        {!finalised && confirmableIds.length > 1 ? (
          <Button
            variant="outline"
            onClick={() => void confirmAllPending()}
            disabled={!!busy}
          >
            {busy === 'confirm-all' ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCheck className="size-4 text-ok" />
            )}
            Duyệt tất cả ({confirmableIds.length})
          </Button>
        ) : null}

        {finalised ? (
          <span className="inline-flex items-center gap-1.5 rounded-sm bg-ok-soft px-2.5 py-1 text-[12.5px] font-medium text-ok">
            <Lock className="size-3.5" />
            {session.status === 'archived' ? 'Đã lưu trữ' : 'Đã chốt'}
          </span>
        ) : (
          <Button variant="blue" onClick={() => void finalize(false)} disabled={busy === 'finalize'}>
            {busy === 'finalize' ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
            Chốt đợt chấm
          </Button>
        )}

        {session.status === 'finalized' ? (
          <Button variant="outline" disabled={!!busy} onClick={() => setReasonModal({ mode: 'reopen', reason: '' })}>
            Mở lại có ghi lịch sử
          </Button>
        ) : null}
      </div>

      {error ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-[13px] text-warn">
          <span>{error}</span>
          {canForce ? (
            <button
              type="button"
              onClick={() => void finalize(true)}
              className="font-semibold underline underline-offset-2 hover:text-warn"
            >
              Chốt với ngoại lệ
            </button>
          ) : null}
        </div>
      ) : null}

      {notice ? (
        <div className="mt-3 rounded-md border border-ok/30 bg-ok-soft px-3 py-2 text-[13px] text-ok">
          {notice}
        </div>
      ) : null}

      {!finalised && unverifiedWithScoreCount > 0 ? (
        <p className="mt-2.5 text-[12px] text-warn">
          Có {unverifiedWithScoreCount} bài đã có điểm nhưng chưa xác nhận tên/SBD — cần gán học sinh trước khi duyệt hàng loạt.
        </p>
      ) : null}

      {missingStudents.length > 0 ? (
        <div className="mt-3 rounded-lg border border-warn-line bg-warn-soft/60 px-3.5 py-2.5 text-[12.5px]">
          <button
            type="button"
            onClick={() => setShowMissing((v) => !v)}
            className="flex w-full items-center justify-between gap-2 text-left font-medium text-warn"
          >
            <span>Học sinh chưa nộp bài ({missingStudents.length}/{roster.length})</span>
            {showMissing ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </button>
          {showMissing ? (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {missingStudents.map((st) => (
                <li
                  key={st.id}
                  className="rounded-sm border border-line bg-surface px-2 py-0.5 text-[12px] text-ink-2"
                >
                  {st.code ? <span className="mr-1 font-mono text-[11px] text-ink-4">{st.code}</span> : null}
                  {st.name}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {submissions.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="flex h-8 w-full items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 sm:w-56">
            <Search className="size-3.5 shrink-0 text-ink-4" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên, SBD…"
              aria-label="Tìm học sinh trong bảng điểm"
              className="min-w-0 flex-1 bg-transparent text-[12.5px] text-ink outline-none placeholder:text-ink-4"
            />
          </div>
          <select
            aria-label="Lọc bảng điểm"
            value={filter}
            onChange={(e) => setFilter(e.target.value as ScoreFilter)}
            className="h-8 rounded-md border border-line bg-surface px-2 text-[12px] text-ink"
          >
            <option value="all">Tất cả ({submissions.length})</option>
            <option value="unverified">Chưa khớp SBD / tên</option>
            <option value="needs-review">Cần duyệt</option>
            <option value="low">Điểm thấp (&lt; 50%)</option>
            <option value="incomplete">Chưa có điểm</option>
          </select>
          <select
            aria-label="Sắp xếp bảng điểm"
            value={sort}
            onChange={(e) => setSort(e.target.value as ScoreSort)}
            className="h-8 rounded-md border border-line bg-surface px-2 text-[12px] text-ink"
          >
            <option value="default">Thứ tự nhận bài</option>
            <option value="score-desc">Điểm cao → thấp</option>
            <option value="score-asc">Điểm thấp → cao</option>
            <option value="code-asc">SBD tăng dần</option>
            <option value="name-asc">Tên A → Z</option>
          </select>
        </div>
      ) : null}

      {submissions.length === 0 ? (
        <p className="py-12 text-center text-[13.5px] text-ink-4">Chưa có bài nào.</p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="bg-surface-2 text-ink-2">
                <th className="border-b border-line px-3 py-2 text-left font-medium">Học sinh</th>
                {showMc ? <th className="border-b border-line px-3 py-2 text-right font-medium">Trắc nghiệm</th> : null}
                {showEssay ? <th className="border-b border-line px-3 py-2 text-right font-medium">Tự luận</th> : null}
                <th className="border-b border-line px-3 py-2 text-right font-medium">Tổng</th>
                <th className="border-b border-line px-3 py-2 text-left font-medium">Xếp loại</th>
                <th className="border-b border-line px-3 py-2 text-left font-medium">Trạng thái</th>
                <th className="border-b border-line px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {visibleSubmissions.map((submission) => {
                const provisional = submission.status !== 'confirmed';
                const rank = classifyScoreRank(submission.totalScore, session.totalPoints);
                return (
                  <tr key={submission.id} className="hover:bg-surface-2">
                    <td className="border-b border-surface-3 px-3 py-2">
                      <span className="font-medium text-ink">{submission.studentName || submission.label}</span>
                      {submission.studentCode ? (
                        <span className="ml-1.5 font-mono text-[11.5px] text-ink-4">{submission.studentCode}</span>
                      ) : null}
                      {submission.identityStatus === 'suggested' ? (
                        <span className="ml-1.5 text-[11px] text-warn">
                          (tên chưa xác nhận)
                          {submission.studentName ? (
                            <button
                              type="button"
                              onClick={() =>
                                void assignStudent(submission.id, {
                                  studentName: submission.studentName,
                                  studentCode: submission.studentCode,
                                })
                              }
                              className="ml-1 font-medium underline"
                            >
                              Xác nhận
                            </button>
                          ) : null}
                        </span>
                      ) : null}
                      {roster.length > 0 && submission.identityStatus !== 'verified' ? (
                        <select
                          aria-label={`Gán tên cho ${submission.label}`}
                          value={submission.studentId ?? ''}
                          disabled={finalised || busy === submission.id}
                          onChange={(e) => {
                            const studentId = e.target.value;
                            if (studentId) void assignStudent(submission.id, { studentId });
                          }}
                          className="ml-2 h-6 rounded-sm border border-line bg-surface-2 px-1.5 text-[11px] text-ink"
                        >
                          <option value="">Chọn học sinh…</option>
                          {roster.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.code ? `${st.code} · ` : ''}
                              {st.name}
                            </option>
                          ))}
                        </select>
                      ) : null}
                    </td>
                    {showMc ? (
                      <td className="border-b border-surface-3 px-3 py-2 text-right tabular-nums">
                        {formatMark(submission.mcScore)}
                      </td>
                    ) : null}
                    {showEssay ? (
                      <td className="border-b border-surface-3 px-3 py-2 text-right tabular-nums">
                        {formatMark(submission.essayScore)}
                      </td>
                    ) : null}
                    <td className="border-b border-surface-3 px-3 py-2 text-right font-semibold tabular-nums">
                      {formatMark(submission.totalScore)}
                      {provisional && submission.totalScore !== null ? (
                        <span className="ml-1 text-[11px] font-normal text-warn">dự kiến</span>
                      ) : null}
                    </td>
                    <td className="border-b border-surface-3 px-3 py-2 text-[12px]">
                      {rank ? (
                        <span
                          className={
                            rank === 'Giỏi'
                              ? 'rounded-sm bg-ok-soft px-1.5 py-0.5 font-medium text-ok'
                              : rank === 'Khá'
                                ? 'rounded-sm bg-accent-soft px-1.5 py-0.5 font-medium text-accent'
                                : rank === 'Chưa đạt'
                                  ? 'rounded-sm bg-danger-soft px-1.5 py-0.5 font-medium text-danger'
                                  : 'rounded-sm bg-surface-2 px-1.5 py-0.5 text-ink-2'
                          }
                        >
                          {rank}
                        </span>
                      ) : (
                        <span className="text-ink-4">—</span>
                      )}
                    </td>
                    <td className="border-b border-surface-3 px-3 py-2">
                      <span
                        className={
                          submission.status === 'confirmed'
                            ? 'font-medium text-ok'
                            : submission.status === 'needs-review'
                              ? 'font-medium text-warn'
                              : 'text-ink-3'
                        }
                      >
                        {STATUS_LABELS[submission.status] ?? submission.status}
                      </span>
                    </td>
                    <td className="border-b border-surface-3 px-3 py-2 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        {submission.totalScore !== null ? (
                          <button
                            type="button"
                            onClick={() => copyParentReport(submission)}
                            title="Sao chép phiếu báo điểm gửi phụ huynh / Zalo"
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-surface px-2 text-[11.5px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
                          >
                            {copiedId === submission.id ? (
                              <>
                                <Check className="size-3 text-ok" /> Đã chép
                              </>
                            ) : (
                              <>
                                <Copy className="size-3" /> Báo điểm
                              </>
                            )}
                          </button>
                        ) : null}
                        {!finalised && submission.status !== 'confirmed' && submission.totalScore !== null ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void confirmOne(submission.id)}
                            disabled={finalised || busy === submission.id}
                          >
                            {busy === submission.id ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Check className="size-3.5" />
                            )}
                            Duyệt
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {visibleSubmissions.length === 0 ? (
                <tr>
                  <td colSpan={4 + (showMc ? 1 : 0) + (showEssay ? 1 : 0)} className="px-3 py-8 text-center text-[13px] text-ink-4">
                    Không có học sinh nào khớp bộ lọc hiện tại.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-2 text-[12px] text-ink-4">
        Điểm “dự kiến” chưa được giáo viên duyệt. Tệp CSV xuất đúng những gì hiển thị trên bảng này.
      </p>

      {reasonModal ? (
        <Dialog
          open
          onClose={() => setReasonModal(null)}
          labelledBy="scores-reason-title"
          className="max-w-md p-5"
        >
          <h2 id="scores-reason-title" className="text-base font-semibold text-ink">
            {reasonModal.mode === 'force' ? 'Lý do chốt với ngoại lệ' : 'Lý do mở lại đợt chấm'}
          </h2>
          <p className="mt-1 text-xs text-ink-3">
            Nội dung này sẽ được lưu vĩnh viễn vào lịch sử kiểm toán của đợt chấm.
          </p>
          <Input
            autoFocus
            value={reasonModal.reason}
            onChange={(e) => setReasonModal({ ...reasonModal, reason: e.target.value })}
            placeholder="Nhập lý do…"
            className="mt-3"
          />
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setReasonModal(null)}>
              Huỷ
            </Button>
            <Button
              variant="blue"
              size="sm"
              disabled={!reasonModal.reason.trim() || !!busy}
              onClick={() => {
                const current = reasonModal;
                setReasonModal(null);
                if (current.mode === 'force') {
                  void finalize(true, current.reason);
                } else {
                  setBusy('reopen');
                  void gradingApi
                    .post(`/api/grading/sessions/${session.id}/reopen`, { reason: current.reason.trim() })
                    .then(() => onRefresh())
                    .catch((err) => setError(err instanceof Error ? err.message : 'Không mở lại được đợt chấm.'))
                    .finally(() => setBusy(''));
                }
              }}
            >
              Xác nhận
            </Button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
