'use client';

import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  Globe2,
  Link2,
  Loader2,
  MessageSquare,
  Share2,
  Trash2,
} from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { basePath } from '@/lib/api-url';
import { GRADES, SUBJECTS } from '@/lib/site';
import { useAuth } from '@/lib/auth-context';

type ShareComment = {
  id: string;
  authorName: string;
  questionRef: string;
  body: string;
  createdAt: string;
};

type ShareState = {
  token: string;
  allowClone: boolean;
  includeAnswerKey: boolean;
  views: number;
  createdAt: string;
  comments: ShareComment[];
};

export function ShareDialog({
  open,
  onClose,
  docId,
  docTitle,
  hasAnswerKey,
}: {
  open: boolean;
  onClose: () => void;
  docId: string;
  docTitle: string;
  hasAnswerKey: boolean;
}) {
  const { user, openDialog } = useAuth();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [share, setShare] = useState<ShareState | null>(null);
  const [allowClone, setAllowClone] = useState(true);
  const [includeAnswerKey, setIncludeAnswerKey] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [pubSubject, setPubSubject] = useState('toan');
  const [pubGrade, setPubGrade] = useState(9);
  const [pubDuration, setPubDuration] = useState(45);
  const [pubStandard, setPubStandard] = useState('CV 7991');
  const [pubBusy, setPubBusy] = useState(false);
  const [pubStatus, setPubStatus] = useState<{ status: string; slug: string } | null>(null);
  const [pubError, setPubError] = useState('');

  const publishToCommunity = async () => {
    if (!user) return;
    setPubBusy(true);
    setPubError('');
    try {
      const res = await fetch(basePath('/api/community-exams'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          docId,
          title: docTitle,
          subject: pubSubject,
          grade: pubGrade,
          durationMinutes: pubDuration,
          examStandard: pubStandard,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        submission?: { status: string; slug: string };
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.submission) {
        throw new Error(data.message || data.error || 'Không gửi được đề lên kho cộng đồng.');
      }
      setPubStatus(data.submission);
    } catch (err) {
      setPubError(err instanceof Error ? err.message : 'Không gửi được đề.');
    } finally {
      setPubBusy(false);
    }
  };

  useEffect(() => {
    if (!open || !user) return;
    let active = true;
    setLoading(true);
    setError('');
    fetch(basePath(`/api/documents/${encodeURIComponent(docId)}/share`), { cache: 'no-store' })
      .then((r) => r.json())
      .then((d: { share?: ShareState | null; error?: string }) => {
        if (!active) return;
        if (d.share) {
          setShare(d.share);
          setAllowClone(d.share.allowClone);
          setIncludeAnswerKey(d.share.includeAnswerKey);
        } else {
          setShare(null);
          setAllowClone(true);
          setIncludeAnswerKey(false);
        }
      })
      .catch(() => {
        if (active) setError('Không tải được trạng thái chia sẻ.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, user, docId]);

  const shareUrl =
    share && typeof window !== 'undefined'
      ? `${window.location.origin}${basePath(`/share/${share.token}`)}`
      : '';

  const createOrUpdateShare = async (nextAllowClone = allowClone, nextIncludeKey = includeAnswerKey) => {
    if (!user) {
      openDialog('Đăng nhập để tạo link chia sẻ đề cho Tổ chuyên môn');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await fetch(basePath(`/api/documents/${encodeURIComponent(docId)}/share`), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ allowClone: nextAllowClone, includeAnswerKey: nextIncludeKey }),
      });
      const data = (await res.json()) as { share?: ShareState; error?: string };
      if (!res.ok || !data.share) {
        throw new Error(data.error || 'Không tạo được liên kết chia sẻ.');
      }
      setShare(data.share);
      setAllowClone(data.share.allowClone);
      setIncludeAnswerKey(data.share.includeAnswerKey);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được cài đặt chia sẻ.');
    } finally {
      setSaving(false);
    }
  };

  const revokeShare = async () => {
    setSaving(true);
    setError('');
    try {
      const res = await fetch(basePath(`/api/documents/${encodeURIComponent(docId)}/share`), {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Không thu hồi được liên kết.');
      setShare(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    } finally {
      setSaving(false);
    }
  };

  const copyLink = () => {
    if (!shareUrl) return;
    void navigator.clipboard?.writeText(shareUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Dialog open={open} onClose={onClose} labelledBy="share-dialog-title" className="max-w-lg p-5">
      <div className="flex items-start gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">
          <Share2 className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="share-dialog-title" className="text-[15.5px] font-semibold text-ink">
            Chia sẻ nội bộ Tổ chuyên môn
          </h2>
          <p className="mt-0.5 truncate text-xs text-ink-3">{docTitle}</p>
        </div>
      </div>

      {!user ? (
        <div className="mt-4 rounded-lg border border-line bg-surface-2 p-4 text-center">
          <p className="text-sm text-ink-2">
            Đăng nhập để tạo link chia sẻ riêng tư cho đồng nghiệp xem góp ý hoặc nhân bản đề.
          </p>
          <Button
            variant="blue"
            size="sm"
            className="mt-3"
            onClick={() => openDialog('Đăng nhập để chia sẻ đề')}
          >
            Đăng nhập ngay
          </Button>
        </div>
      ) : loading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="size-5 animate-spin text-ink-4" />
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {error ? (
            <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-xs text-danger">
              {error}
            </p>
          ) : null}

          <div className="space-y-2 rounded-lg border border-line bg-surface-2/60 p-3 text-[13px]">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <div>
                <p className="font-medium text-ink">Cho phép đồng nghiệp nhân bản về kho</p>
                <p className="text-[11.5px] text-ink-3">Giáo viên khác có thể sao chép đề để chỉnh sửa riêng.</p>
              </div>
              <input
                type="checkbox"
                checked={allowClone}
                disabled={saving}
                onChange={(e) => {
                  const next = e.target.checked;
                  setAllowClone(next);
                  if (share) void createOrUpdateShare(next, includeAnswerKey);
                }}
                className="size-4 accent-accent"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-line/70 pt-2">
              <div>
                <p className="font-medium text-ink">Chia sẻ kèm tab Đáp án &amp; Barem</p>
                <p className="text-[11.5px] text-ink-3">
                  {hasAnswerKey
                    ? 'Chỉ bật khi gửi cho đồng nghiệp / tổ trưởng duyệt đáp án.'
                    : 'Đề này chưa có đáp án riêng — nếu tạo sau sẽ tự hiển thị khi bật.'}
                </p>
              </div>
              <input
                type="checkbox"
                checked={includeAnswerKey}
                disabled={saving}
                onChange={(e) => {
                  const next = e.target.checked;
                  setIncludeAnswerKey(next);
                  if (share) void createOrUpdateShare(allowClone, next);
                }}
                className="size-4 accent-accent"
              />
            </label>
          </div>

          {!share ? (
            <Button
              variant="blue"
              className="w-full"
              disabled={saving}
              onClick={() => void createOrUpdateShare(allowClone, includeAnswerKey)}
            >
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}
              Tạo liên kết chia sẻ riêng
            </Button>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="mb-1 flex items-center justify-between text-xs font-medium text-ink-2">
                  <span>Liên kết chia sẻ đang hoạt động</span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-ink-4">
                    <Eye className="size-3" /> {share.views} lượt xem
                  </span>
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    readOnly
                    value={shareUrl}
                    aria-label="Liên kết chia sẻ đề thi"
                    onFocus={(e) => e.currentTarget.select()}
                    className="h-9 min-w-0 flex-1 rounded-md border border-line bg-surface-2 px-2.5 text-xs text-ink outline-none"
                  />
                  <Button variant="blue" size="sm" onClick={copyLink}>
                    {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    {copied ? 'Đã chép' : 'Sao chép'}
                  </Button>
                </div>
              </div>

              {/* Colleague review comments */}
              <div className="rounded-lg border border-line bg-surface p-3">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <MessageSquare className="size-3.5 text-accent" />
                    Góp ý từ đồng nghiệp ({share.comments.length})
                  </p>
                </div>
                {share.comments.length === 0 ? (
                  <p className="mt-2 text-xs text-ink-4">
                    Chưa có góp ý nào. Khi đồng nghiệp mở link và phản biện từng câu, nội dung sẽ hiện ở đây.
                  </p>
                ) : (
                  <ul className="mt-2 max-h-44 space-y-2 overflow-y-auto pr-1">
                    {share.comments.map((c) => (
                      <li key={c.id} className="rounded-md bg-surface-2 px-2.5 py-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-ink">{c.authorName}</span>
                          {c.questionRef ? (
                            <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[10.5px] font-semibold text-accent">
                              {c.questionRef}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-ink-2">{c.body}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void revokeShare()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-danger hover:underline disabled:opacity-50"
                >
                  <Trash2 className="size-3.5" /> Thu hồi liên kết
                </button>
                <Button variant="ghost" size="sm" onClick={onClose}>
                  Đóng
                </Button>
              </div>
            </div>
          )}

          {/* Community library self-publish */}
          <div className="mt-4 rounded-lg border border-line bg-surface-2/50 p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <Globe2 className="size-3.5 text-accent" />
              Đóng góp vào Kho đề cộng đồng (/exams)
            </p>
            <p className="mt-0.5 text-[11.5px] text-ink-3">
              Chia sẻ đề công khai cho giáo viên cả nước (đáp án tự động tách riêng; đề chờ quản trị viên duyệt trước khi hiển thị).
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4 text-[11.5px]">
              <select
                value={pubSubject}
                onChange={(e) => setPubSubject(e.target.value)}
                aria-label="Môn học"
                className="h-8 rounded-md border border-line bg-surface px-2 text-ink"
              >
                {SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
              <select
                value={pubGrade}
                onChange={(e) => setPubGrade(Number(e.target.value))}
                aria-label="Khối lớp"
                className="h-8 rounded-md border border-line bg-surface px-2 text-ink"
              >
                {GRADES.map((g) => (
                  <option key={g} value={g}>Lớp {g}</option>
                ))}
              </select>
              <input
                type="number"
                min={5}
                max={240}
                value={pubDuration}
                onChange={(e) => setPubDuration(Number(e.target.value) || 45)}
                aria-label="Thời gian (phút)"
                className="h-8 rounded-md border border-line bg-surface px-2 text-ink"
              />
              <input
                value={pubStandard}
                onChange={(e) => setPubStandard(e.target.value)}
                placeholder="CV 7991"
                aria-label="Chuẩn đề"
                className="h-8 rounded-md border border-line bg-surface px-2 text-ink"
              />
            </div>
            {pubError ? <p className="mt-1.5 text-[11.5px] text-danger">{pubError}</p> : null}
            {pubStatus ? (
              <p className="mt-2 text-[12px] font-medium text-emerald-700">
                {pubStatus.status === 'approved'
                  ? `Đã đăng công khai tại /exams/${pubStatus.slug}`
                  : 'Đã gửi duyệt thành công! Đề sẽ hiển thị công khai sau khi được phê duyệt.'}
              </p>
            ) : (
              <div className="mt-2 flex justify-end">
                <Button size="sm" variant="outline" disabled={pubBusy} onClick={() => void publishToCommunity()}>
                  {pubBusy ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : <Globe2 className="mr-1 size-3.5" />}
                  Gửi duyệt đăng cộng đồng
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}
