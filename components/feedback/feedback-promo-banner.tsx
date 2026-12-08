'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  Bug,
  CheckCircle2,
  Coins,
  Gift,
  Lightbulb,
  Loader2,
  Lock,
  MessageSquareHeart,
  Pencil,
  Send,
  Star,
  X,
} from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { useAuth } from '@/lib/auth-context';
import { basePath } from '@/lib/api-url';
import { cn } from '@/lib/utils';

type FeedbackCategory = 'survey' | 'improvement' | 'bug';

type FeedbackItem = {
  id: string;
  category: FeedbackCategory;
  rating: number;
  favoriteFeature: string;
  improvementNote: string;
  detail: string;
  pagePath: string;
  status: 'pending' | 'reviewed';
  creditsAwarded: number;
  adminReply: string;
  reviewedAt: string | null;
  createdAt: string;
};

const PARTS_META: Array<{
  id: FeedbackCategory;
  step: number;
  label: string;
  reward: number;
}> = [
  { id: 'survey', step: 1, label: 'Khảo sát trải nghiệm', reward: 500 },
  { id: 'improvement', step: 2, label: 'Đề xuất cải thiện', reward: 150 },
  { id: 'bug', step: 3, label: 'Báo lỗi / Bug', reward: 350 },
];

const FEATURE_OPTIONS = [
  'Soạn đề AI',
  'Kho câu hỏi 35.000+ câu',
  'Thư viện tài liệu (RAG)',
  'Vẽ hình & Tạo ảnh AI',
  'Chấm bài AI Vision',
  'Bộ mã đề & OMR',
];

export function FeedbackPromoBanner() {
  const pathname = usePathname() || '/';
  const { user, openDialog } = useAuth();
  const [dismissed, setDismissed] = useState(false);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'form' | 'history'>('form');

  // 3-part selection toggles (for editable / unsubmitted parts)
  const [includeSurvey, setIncludeSurvey] = useState(true);
  const [includeImprovement, setIncludeImprovement] = useState(true);
  const [includeBug, setIncludeBug] = useState(false);

  // Part 1: Survey (500 cr)
  const [rating, setRating] = useState(5);
  const [favoriteFeature, setFavoriteFeature] = useState('Soạn đề AI');
  const [surveyComment, setSurveyComment] = useState('');

  // Part 2: Improvement (150 cr)
  const [improvementNote, setImprovementNote] = useState('');

  // Part 3: Bug report (350 cr)
  const [bugDetail, setBugDetail] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedCredits, setSubmittedCredits] = useState(0);
  const [submittedOk, setSubmittedOk] = useState(false);

  // Saved feedback items (1 per category)
  const [history, setHistory] = useState<FeedbackItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem('sdt.feedbackBannerDismissed') === '1') {
        setDismissed(true);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const loadHistory = useCallback(async () => {
    if (!user) {
      setHistory([]);
      return;
    }
    setLoadingHistory(true);
    try {
      const res = await fetch(basePath('/api/feedback'), { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { items?: FeedbackItem[] };
      if (Array.isArray(data.items)) {
        setHistory(data.items);
      }
    } catch {
      /* ignore */
    } finally {
      setLoadingHistory(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      void loadHistory();
    } else {
      setHistory([]);
    }
  }, [user, loadHistory]);

  // Sync form fields with existing pending items whenever modal opens or history refreshes
  useEffect(() => {
    if (!open) return;
    const byCat = new Map(history.map((item) => [item.category, item]));
    const s = byCat.get('survey');
    const imp = byCat.get('improvement');
    const b = byCat.get('bug');

    if (s) {
      setRating(s.rating || 5);
      setFavoriteFeature(s.favoriteFeature || 'Soạn đề AI');
      setSurveyComment(s.detail || '');
      setIncludeSurvey(s.status === 'pending');
    } else {
      setIncludeSurvey(true);
    }

    if (imp) {
      setImprovementNote(imp.improvementNote || '');
      setIncludeImprovement(imp.status === 'pending');
    } else {
      setIncludeImprovement(true);
    }

    if (b) {
      setBugDetail(b.detail || '');
      setIncludeBug(b.status === 'pending');
    } else {
      setIncludeBug(false);
    }
  }, [open, history]);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ tab?: 'form' | 'history' }>).detail;
      setSubmittedOk(false);
      setError('');
      if (detail?.tab === 'history' || detail?.tab === 'form') {
        setTab(detail.tab);
      }
      setOpen(true);
    };
    window.addEventListener('sdt:open-feedback', handler);
    return () => window.removeEventListener('sdt:open-feedback', handler);
  }, []);

  const byCategory = useMemo(() => {
    const map: Record<FeedbackCategory, FeedbackItem | undefined> = {
      survey: undefined,
      improvement: undefined,
      bug: undefined,
    };
    for (const item of history) {
      if (!map[item.category]) map[item.category] = item;
    }
    return map;
  }, [history]);

  const progress = useMemo(() => {
    let totalAwarded = 0;
    let reviewedCount = 0;
    for (const part of PARTS_META) {
      const item = byCategory[part.id];
      if (item?.status === 'reviewed') {
        reviewedCount += 1;
        totalAwarded += item.creditsAwarded;
      }
    }
    return {
      reviewedCount,
      allReviewed: reviewedCount === PARTS_META.length,
      totalAwarded: Math.min(totalAwarded, 1000),
    };
  }, [byCategory]);

  const surveyLocked = byCategory.survey?.status === 'reviewed';
  const improvementLocked = byCategory.improvement?.status === 'reviewed';
  const bugLocked = byCategory.bug?.status === 'reviewed';

  const estimatedThisSubmit =
    (!surveyLocked && includeSurvey ? 500 : 0) +
    (!improvementLocked && includeImprovement ? 150 : 0) +
    (!bugLocked && includeBug ? 350 : 0);

  const handleOpen = () => {
    if (!user) {
      openDialog('Đăng nhập để làm khảo sát và nhận cộng dồn tới 1.000 Credit AI');
      return;
    }
    setSubmittedOk(false);
    setError('');
    setTab(progress.allReviewed ? 'history' : 'form');
    setOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openDialog('Đăng nhập để làm khảo sát và nhận cộng dồn tới 1.000 Credit AI');
      return;
    }

    const parts: Array<{
      category: FeedbackCategory;
      rating: number;
      favoriteFeature: string;
      improvementNote: string;
      detail: string;
      pagePath: string;
    }> = [];

    if (!surveyLocked && includeSurvey) {
      parts.push({
        category: 'survey',
        rating,
        favoriteFeature,
        improvementNote: '',
        detail: surveyComment.trim(),
        pagePath: pathname,
      });
    }
    if (!improvementLocked && includeImprovement) {
      if (!improvementNote.trim()) {
        setError(
          'Bạn đã chọn Phần 2 (Đề xuất cải thiện +150 cr) — vui lòng nhập nội dung đề xuất hoặc bỏ chọn phần này.',
        );
        return;
      }
      parts.push({
        category: 'improvement',
        rating,
        favoriteFeature,
        improvementNote: improvementNote.trim(),
        detail: '',
        pagePath: pathname,
      });
    }
    if (!bugLocked && includeBug) {
      if (!bugDetail.trim()) {
        setError(
          'Bạn đã chọn Phần 3 (Báo lỗi +350 cr) — vui lòng mô tả lỗi gặp phải hoặc bỏ chọn phần này.',
        );
        return;
      }
      parts.push({
        category: 'bug',
        rating,
        favoriteFeature,
        improvementNote: '',
        detail: bugDetail.trim(),
        pagePath: pathname,
      });
    }

    if (parts.length === 0) {
      setError('Vui lòng chọn ít nhất 1 phần chưa duyệt để gửi hoặc cập nhật.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(basePath('/api/feedback'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ parts, pagePath: pathname }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        throw new Error(data?.error ?? 'Không gửi được khảo sát lúc này.');
      }
      setSubmittedCredits(estimatedThisSubmit);
      setSubmittedOk(true);
      void loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không gửi được khảo sát.');
    } finally {
      setSubmitting(false);
    }
  };

  const isEditorPage = pathname.startsWith('/doc/');
  if (pathname === '/games/join') return null;
  // Only show the promo banner after usage when signed-in user's credits drop below 300
  const shouldShowBanner =
    Boolean(user) &&
    (user?.credits ?? 0) < 300 &&
    !progress.allReviewed &&
    !dismissed &&
    !isEditorPage;

  return (
    <>
      {shouldShowBanner && (
        <div className="no-print relative z-40 shrink-0 border-b border-accent/20 bg-gradient-to-r from-accent/10 via-accent-soft to-amber-500/10 px-3 py-1.5 text-ink">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1 pr-6 text-center text-[12px] sm:text-[12.5px]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Gift className="size-3.5 shrink-0 text-accent" aria-hidden />
              <span>
                Credit AI còn dưới 300! Làm khảo sát để nhận lên tới{' '}
                <strong className="font-semibold text-accent">1.000 Credit AI</strong>!
              </span>
            </span>
            <button
              type="button"
              onClick={handleOpen}
              className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-accent px-2.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-accent-hover"
            >
              <MessageSquareHeart className="size-3" aria-hidden />
              Làm khảo sát ngay
            </button>
          </div>
          <button
            type="button"
            aria-label="Ẩn thông báo khảo sát"
            onClick={() => {
              setDismissed(true);
              try {
                window.sessionStorage.setItem('sdt.feedbackBannerDismissed', '1');
              } catch {
                /* ignore */
              }
            }}
            className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded text-ink-3 hover:bg-surface/70 hover:text-ink"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        className="max-w-2xl"
        labelledBy="feedback-dialog-title"
      >
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                <Coins className="size-3" /> Mỗi phần gửi 1 lần · Cộng dồn tối đa 1.000 Credit AI
              </div>
              <h2 id="feedback-dialog-title" className="mt-1.5 text-[17px] font-semibold text-ink">
                Khảo sát &amp; Góp ý phát triển nền tảng
              </h2>
              <p className="text-[12.5px] text-ink-3">
                Bạn có thể chỉnh sửa phần chưa duyệt; sau khi Admin duyệt, phần đó sẽ được khóa và lưu lại để bạn xem bất cứ lúc nào.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md p-1 text-ink-3 hover:bg-surface-2 hover:text-ink"
              aria-label="Đóng"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* 3-part progress bar */}
          <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-line bg-surface-2/60 p-2">
            {PARTS_META.map((part) => {
              const item = byCategory[part.id];
              const reviewed = item?.status === 'reviewed';
              const pending = item?.status === 'pending';
              return (
                <div
                  key={part.id}
                  className={cn(
                    'rounded-md border px-2 py-1.5 text-[11.5px]',
                    reviewed
                      ? 'border-emerald-300 bg-emerald-50/70 text-emerald-900'
                      : pending
                        ? 'border-amber-300 bg-amber-50/70 text-amber-900'
                        : 'border-line bg-surface text-ink-2',
                  )}
                >
                  <div className="flex items-center justify-between gap-1 font-semibold">
                    <span className="truncate">
                      {part.step}. {part.label}
                    </span>
                    <span className="shrink-0 text-accent">+{part.reward}</span>
                  </div>
                  <p className="mt-0.5 text-[10.5px] opacity-80">
                    {reviewed
                      ? `Đã duyệt (+${item.creditsAwarded} cr)`
                      : pending
                        ? 'Đã gửi · Có thể sửa'
                        : 'Chưa làm'}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="flex gap-1 rounded-lg bg-surface-2 p-1 text-[12.5px]">
            <button
              type="button"
              onClick={() => setTab('form')}
              className={cn(
                'flex-1 rounded-md py-1.5 font-medium transition-colors',
                tab === 'form' ? 'bg-surface text-ink shadow-xs' : 'text-ink-3 hover:text-ink',
              )}
            >
              Làm / Sửa khảo sát 3 phần
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={cn(
                'flex-1 rounded-md py-1.5 font-medium transition-colors',
                tab === 'history' ? 'bg-surface text-ink shadow-xs' : 'text-ink-3 hover:text-ink',
              )}
            >
              Bản đã lưu ({history.length}/3) · {progress.totalAwarded}/1.000 cr
            </button>
          </div>

          {tab === 'form' ? (
            submittedOk ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 p-5 text-center space-y-2">
                <CheckCircle2 className="mx-auto size-8 text-emerald-600" />
                <p className="text-[15px] font-semibold text-emerald-900">
                  Đã lưu khảo sát của bạn!
                </p>
                <p className="text-[12.5px] text-emerald-800">
                  Admin sẽ xem xét, phản hồi và cộng thưởng (dự kiến <strong>+{submittedCredits} Credit</strong>). Trong lúc chờ duyệt, bạn vẫn có thể mở lại để chỉnh sửa; toàn bộ góp ý luôn được lưu trong mục Tài khoản.
                </p>
                <div className="pt-2 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedOk(false);
                      setTab('history');
                    }}
                    className="h-8 rounded-md bg-emerald-600 px-3 text-[12.5px] font-medium text-white hover:bg-emerald-700"
                  >
                    Xem bản đã lưu &amp; phản hồi
                  </button>
                </div>
              </div>
            ) : progress.allReviewed ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-center space-y-2">
                <Lock className="mx-auto size-6 text-emerald-600" />
                <p className="text-[14px] font-semibold text-emerald-900">
                  Bạn đã hoàn thành và được duyệt cả 3 phần khảo sát!
                </p>
                <p className="text-[12.5px] text-emerald-800">
                  Các phần đã duyệt được khóa cố định. Bạn có thể xem lại nội dung đã gửi và phản hồi từ Admin ở tab <strong>Bản đã lưu</strong> hoặc trong trang <strong>Tài khoản &amp; Credit</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('history')}
                  className="mt-1 h-8 rounded-md bg-emerald-600 px-3 text-[12.5px] font-medium text-white hover:bg-emerald-700"
                >
                  Xem lại khảo sát đã lưu
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="max-h-[58vh] space-y-3 overflow-y-auto pr-1">
                {/* PART 1: Khảo sát trải nghiệm (500 credit) */}
                <div
                  className={cn(
                    'rounded-lg border p-3 transition-colors',
                    surveyLocked
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : includeSurvey
                        ? 'border-accent/40 bg-accent-soft/15'
                        : 'border-line bg-surface-2/40 opacity-75',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-semibold text-ink">
                      {!surveyLocked ? (
                        <input
                          type="checkbox"
                          checked={includeSurvey}
                          onChange={(e) => setIncludeSurvey(e.target.checked)}
                          className="size-4 accent-accent"
                        />
                      ) : (
                        <Lock className="size-3.5 text-emerald-600" />
                      )}
                      1. Khảo sát trải nghiệm
                      {byCategory.survey?.status === 'pending' && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10.5px] font-medium text-amber-800">
                          <Pencil className="size-2.5" /> Đang sửa bản chờ duyệt
                        </span>
                      )}
                    </label>
                    <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">
                      {surveyLocked
                        ? `Đã duyệt (+${byCategory.survey?.creditsAwarded ?? 0} cr)`
                        : '+500 Credit'}
                    </span>
                  </div>

                  {surveyLocked ? (
                    <div className="mt-2 space-y-1 border-t border-emerald-200/70 pt-2 text-[12px] text-ink-2">
                      <p>
                        <strong>Đánh giá:</strong> {byCategory.survey?.rating}★ ·{' '}
                        <strong>Hay dùng:</strong> {byCategory.survey?.favoriteFeature}
                      </p>
                      {byCategory.survey?.detail && <p>{byCategory.survey.detail}</p>}
                    </div>
                  ) : (
                    includeSurvey && (
                      <div className="mt-2.5 space-y-2.5 border-t border-line/60 pt-2.5">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="block text-[11.5px] font-medium text-ink-2">
                              Mức độ hài lòng tổng thể
                            </label>
                            <div className="mt-1 flex items-center gap-1">
                              {[1, 2, 3, 4, 5].map((s) => (
                                <button
                                  key={s}
                                  type="button"
                                  onClick={() => setRating(s)}
                                  aria-label={`${s} sao`}
                                  className="p-0.5 transition-transform hover:scale-110"
                                >
                                  <Star
                                    className={cn(
                                      'size-5',
                                      s <= rating ? 'fill-amber-400 text-amber-400' : 'text-ink-4',
                                    )}
                                  />
                                </button>
                              ))}
                              <span className="ml-1 text-[12px] text-ink-3">{rating}/5</span>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11.5px] font-medium text-ink-2">
                              Tính năng bạn thấy hữu ích nhất
                            </label>
                            <select
                              value={favoriteFeature}
                              onChange={(e) => setFavoriteFeature(e.target.value)}
                              className="mt-1 h-8 w-full rounded-md border border-line bg-surface px-2 text-[12.5px] text-ink outline-none focus:border-accent"
                            >
                              {FEATURE_OPTIONS.map((f) => (
                                <option key={f} value={f}>
                                  {f}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11.5px] font-medium text-ink-2">
                            Cảm nhận nhanh về trải nghiệm (không bắt buộc)
                          </label>
                          <input
                            type="text"
                            value={surveyComment}
                            onChange={(e) => setSurveyComment(e.target.value)}
                            placeholder="VD: Giao diện dễ dùng, soạn đề Toán rất nhanh..."
                            className="mt-1 h-8 w-full rounded-md border border-line bg-surface px-2.5 text-[12.5px] text-ink outline-none focus:border-accent"
                          />
                        </div>
                      </div>
                    )
                  )}
                </div>

                {/* PART 2: Đề xuất cải thiện (150 credit) */}
                <div
                  className={cn(
                    'rounded-lg border p-3 transition-colors',
                    improvementLocked
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : includeImprovement
                        ? 'border-accent/40 bg-accent-soft/15'
                        : 'border-line bg-surface-2/40 opacity-75',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-semibold text-ink">
                      {!improvementLocked ? (
                        <input
                          type="checkbox"
                          checked={includeImprovement}
                          onChange={(e) => setIncludeImprovement(e.target.checked)}
                          className="size-4 accent-accent"
                        />
                      ) : (
                        <Lock className="size-3.5 text-emerald-600" />
                      )}
                      <Lightbulb className="size-3.5 text-amber-500" />
                      2. Đề xuất cải thiện
                      {byCategory.improvement?.status === 'pending' && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10.5px] font-medium text-amber-800">
                          <Pencil className="size-2.5" /> Đang sửa bản chờ duyệt
                        </span>
                      )}
                    </label>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                      {improvementLocked
                        ? `Đã duyệt (+${byCategory.improvement?.creditsAwarded ?? 0} cr)`
                        : '+150 Credit'}
                    </span>
                  </div>

                  {improvementLocked ? (
                    <p className="mt-2 border-t border-emerald-200/70 pt-2 text-[12px] text-ink-2">
                      {byCategory.improvement?.improvementNote || byCategory.improvement?.detail}
                    </p>
                  ) : (
                    includeImprovement && (
                      <div className="mt-2 border-t border-line/60 pt-2">
                        <textarea
                          rows={2}
                          value={improvementNote}
                          onChange={(e) => setImprovementNote(e.target.value)}
                          placeholder="Bạn muốn web bổ sung tính năng gì hoặc tối ưu điểm nào? (VD: Thêm mẫu đề môn Lý, xuất PDF nhanh hơn...)"
                          className="w-full resize-none rounded-md border border-line bg-surface p-2 text-[12.5px] text-ink outline-none focus:border-accent"
                        />
                      </div>
                    )
                  )}
                </div>

                {/* PART 3: Báo lỗi / Bug (350 credit) */}
                <div
                  className={cn(
                    'rounded-lg border p-3 transition-colors',
                    bugLocked
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : includeBug
                        ? 'border-accent/40 bg-accent-soft/15'
                        : 'border-line bg-surface-2/40 opacity-85',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-semibold text-ink">
                      {!bugLocked ? (
                        <input
                          type="checkbox"
                          checked={includeBug}
                          onChange={(e) => setIncludeBug(e.target.checked)}
                          className="size-4 accent-accent"
                        />
                      ) : (
                        <Lock className="size-3.5 text-emerald-600" />
                      )}
                      <Bug className="size-3.5 text-rose-500" />
                      3. Báo lỗi / Bug gặp phải
                      {byCategory.bug?.status === 'pending' && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10.5px] font-medium text-amber-800">
                          <Pencil className="size-2.5" /> Đang sửa bản chờ duyệt
                        </span>
                      )}
                    </label>
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                      {bugLocked
                        ? `Đã duyệt (+${byCategory.bug?.creditsAwarded ?? 0} cr)`
                        : '+350 Credit'}
                    </span>
                  </div>

                  {bugLocked ? (
                    <p className="mt-2 border-t border-emerald-200/70 pt-2 text-[12px] text-ink-2">
                      {byCategory.bug?.detail || byCategory.bug?.improvementNote}
                    </p>
                  ) : (
                    includeBug && (
                      <div className="mt-2 border-t border-line/60 pt-2">
                        <textarea
                          rows={2}
                          value={bugDetail}
                          onChange={(e) => setBugDetail(e.target.value)}
                          placeholder="Mô tả lỗi bạn gặp phải và các bước tái hiện (ở trang nào, bấm nút gì bị lỗi...)"
                          className="w-full resize-none rounded-md border border-line bg-surface p-2 text-[12.5px] text-ink outline-none focus:border-accent"
                        />
                      </div>
                    )
                  )}
                </div>

                {error && (
                  <p className="rounded bg-danger-soft px-2.5 py-1.5 text-[12px] text-danger">
                    {error}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
                  <div className="text-[12px] text-ink-2">
                    Mức thưởng dự kiến lượt này:{' '}
                    <strong className="font-semibold text-accent">+{estimatedThisSubmit} Credit</strong>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="h-8 rounded-md px-3 text-[12.5px] font-medium text-ink-3 hover:bg-surface-2"
                    >
                      Đóng
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || estimatedThisSubmit === 0}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[12.5px] font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
                    >
                      {submitting ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
                      Lưu &amp; gửi (+{estimatedThisSubmit} cr)
                    </button>
                  </div>
                </div>
              </form>
            )
          ) : (
            <div className="max-h-[55vh] space-y-2.5 overflow-y-auto pr-1">
              {loadingHistory ? (
                <div className="flex justify-center py-6 text-[12.5px] text-ink-3">
                  <Loader2 className="mr-1.5 size-4 animate-spin" /> Đang tải...
                </div>
              ) : !history.length ? (
                <p className="py-8 text-center text-[12.5px] text-ink-3">
                  Bạn chưa gửi góp ý nào. Hoàn thành 3 phần để nhận cộng dồn tới 1.000 Credit nhé!
                </p>
              ) : (
                history.map((item) => {
                  const meta = PARTS_META.find((p) => p.id === item.category);
                  return (
                    <div key={item.id} className="rounded-md border border-line bg-surface-2/60 p-3 text-[12.5px]">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-semibold text-ink">
                          {meta ? `${meta.step}. ${meta.label}` : item.category}
                          {item.category === 'survey' ? ` · ${item.rating}★ (${item.favoriteFeature})` : ''}
                        </span>
                        {item.status === 'reviewed' ? (
                          <span className="inline-flex items-center gap-1 rounded bg-ok-soft px-2 py-0.5 text-[11px] font-semibold text-ok">
                            <Lock className="size-3" />
                            Đã duyệt {item.creditsAwarded > 0 ? `(+${item.creditsAwarded} cr)` : '(0 cr)'}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setTab('form')}
                            className="inline-flex items-center gap-1 rounded bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn hover:opacity-80"
                          >
                            <Pencil className="size-3" /> Chờ duyệt · Sửa
                          </button>
                        )}
                      </div>
                      {item.improvementNote && (
                        <p className="mt-1 font-medium text-ink-2">{item.improvementNote}</p>
                      )}
                      {item.detail && <p className="mt-0.5 text-ink-3">{item.detail}</p>}
                      {item.adminReply && (
                        <div className="mt-2 rounded border border-accent/25 bg-accent-soft/50 p-2 text-[12px] text-ink">
                          <strong className="text-accent">Phản hồi từ Admin: </strong>
                          {item.adminReply}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </Dialog>
    </>
  );
}
