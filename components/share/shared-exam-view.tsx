'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CopyPlus,
  Eye,
  FileCheck2,
  FileText,
  Loader2,
  MessageSquare,
  Send,
  UserRound,
} from 'lucide-react';
import { SiteHeader } from '@/components/site-header';
import { Button } from '@/components/ui/button';
import { basePath } from '@/lib/api-url';
import { useAuth } from '@/lib/auth-context';
import { useDocs } from '@/lib/docs-store';
import { sanitizeExamHtml } from '@/lib/html-sanitize';
import { subjectLabel } from '@/lib/site';
import { cn } from '@/lib/utils';

type ShareComment = {
  id: string;
  authorName: string;
  questionRef: string;
  body: string;
  createdAt: string;
};

type SharedExamPayload = {
  token: string;
  title: string;
  subject: string;
  grade: number | null;
  authorName: string;
  allowClone: boolean;
  includeAnswerKey: boolean;
  views: number;
  updatedAt: string;
  content: string;
  answerKeyContent: string | null;
  comments: ShareComment[];
};

export function SharedExamView({ token }: { token: string }) {
  const router = useRouter();
  const { user, openDialog } = useAuth();
  const { refresh } = useDocs();
  const [data, setData] = useState<SharedExamPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'exam' | 'key'>('exam');
  const [cloning, setCloning] = useState(false);

  // Colleague comment form
  const [authorName, setAuthorName] = useState('');
  const [questionRef, setQuestionRef] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [commentError, setCommentError] = useState('');

  useEffect(() => {
    if (user?.name && !authorName) setAuthorName(user.name);
  }, [user?.name, authorName]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetch(basePath(`/api/share/${encodeURIComponent(token)}`), { cache: 'no-store' })
      .then(async (res) => {
        const json = (await res.json()) as { share?: SharedExamPayload; error?: string };
        if (!res.ok || !json.share) {
          throw new Error(json.error || 'Liên kết chia sẻ không tồn tại hoặc đã bị thu hồi.');
        }
        if (active) setData(json.share);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Không tải được đề thi.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const renderedExamHtml = useMemo(
    () => (data?.content ? sanitizeExamHtml(data.content, { renderMath: true }) : ''),
    [data?.content],
  );

  const renderedKeyHtml = useMemo(
    () => (data?.answerKeyContent ? sanitizeExamHtml(data.answerKeyContent, { renderMath: true }) : ''),
    [data?.answerKeyContent],
  );

  const handleClone = async () => {
    if (!user) {
      openDialog('Đăng nhập để nhân bản đề này về kho của bạn');
      return;
    }
    setCloning(true);
    try {
      const res = await fetch(basePath(`/api/share/${encodeURIComponent(token)}/clone`), {
        method: 'POST',
      });
      const json = (await res.json()) as { docId?: string; error?: string };
      if (!res.ok || !json.docId) {
        throw new Error(json.error || 'Không nhân bản được đề thi.');
      }
      await refresh();
      router.push(`/doc/${json.docId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không nhân bản được đề thi.');
      setCloning(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim() || postingComment) return;
    setPostingComment(true);
    setCommentError('');
    try {
      const res = await fetch(basePath(`/api/share/${encodeURIComponent(token)}/comments`), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          authorName: authorName.trim(),
          questionRef: questionRef.trim(),
          body: commentBody.trim(),
        }),
      });
      const json = (await res.json()) as { comment?: ShareComment; error?: string };
      if (!res.ok || !json.comment) {
        throw new Error(json.error || 'Không gửi được góp ý.');
      }
      setData((prev) =>
        prev ? { ...prev, comments: [...prev.comments, json.comment!] } : prev,
      );
      setQuestionRef('');
      setCommentBody('');
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Không gửi được góp ý.');
    } finally {
      setPostingComment(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-2 text-ink">
      <SiteHeader />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="size-6 animate-spin text-accent" />
          </div>
        ) : error || !data ? (
          <div className="mx-auto max-w-md rounded-xl border border-line bg-surface p-8 text-center">
            <h1 className="text-lg font-semibold text-ink">Không mở được liên kết chia sẻ</h1>
            <p className="mt-2 text-sm text-ink-3">{error || 'Đề thi không tồn tại.'}</p>
            <Link
              href="/exams"
              className="mt-4 inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hover"
            >
              Xem kho đề cộng đồng
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Top Banner */}
            <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface p-4 sm:p-5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
                  <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-semibold text-accent">
                    Chia sẻ Tổ chuyên môn
                  </span>
                  {subjectLabel(data.subject) ? (
                    <span className="rounded bg-surface-2 px-2 py-0.5 font-medium text-ink-2">
                      {subjectLabel(data.subject)}
                    </span>
                  ) : null}
                  {data.grade ? (
                    <span className="rounded bg-surface-2 px-2 py-0.5 font-medium text-ink-2">
                      Lớp {data.grade}
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1">
                    <UserRound className="size-3.5" /> {data.authorName || 'Giáo viên'}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Eye className="size-3.5" /> {data.views} lượt xem
                  </span>
                </div>
                <h1 className="mt-1.5 text-lg font-semibold text-ink sm:text-xl">{data.title}</h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {data.includeAnswerKey && data.answerKeyContent ? (
                  <div className="flex rounded-lg border border-line bg-surface-2 p-0.5 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => setActiveTab('exam')}
                      className={cn(
                        'inline-flex h-8 items-center gap-1.5 rounded-md px-3 transition-colors',
                        activeTab === 'exam' ? 'bg-surface font-semibold text-ink shadow-xs' : 'text-ink-3 hover:text-ink',
                      )}
                    >
                      <FileText className="size-3.5 text-accent" /> Đề thi
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('key')}
                      className={cn(
                        'inline-flex h-8 items-center gap-1.5 rounded-md px-3 transition-colors',
                        activeTab === 'key' ? 'bg-surface font-semibold text-ink shadow-xs' : 'text-ink-3 hover:text-ink',
                      )}
                    >
                      <FileCheck2 className="size-3.5 text-ok" /> Đáp án &amp; Barem
                    </button>
                  </div>
                ) : null}

                {data.allowClone ? (
                  <Button variant="blue" size="sm" disabled={cloning} onClick={() => void handleClone()}>
                    {cloning ? <Loader2 className="size-4 animate-spin" /> : <CopyPlus className="size-4" />}
                    Nhân bản về kho đề của tôi
                  </Button>
                ) : null}
              </div>
            </header>

            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
              {/* Crisp A4 Exam Sheet */}
              <article className="overflow-x-auto rounded-xl border border-line bg-white p-6 text-slate-900 shadow-xs sm:p-10">
                <div
                  className="doc-surface mx-auto max-w-[720px] font-serif text-[15px] leading-relaxed [&_figure]:my-4 [&_figure_img]:mx-auto [&_figure_svg]:mx-auto [&_h1]:mb-3 [&_h1]:text-center [&_h1]:text-xl [&_h1]:font-bold [&_h3]:mt-5 [&_h3]:mb-2 [&_h3]:font-bold [&_p]:mb-2 [&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-300 [&_td]:px-2.5 [&_td]:py-1.5 [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-50 [&_th]:px-2.5 [&_th]:py-1.5 [&_.doc-grid]:my-2 [&_.doc-grid]:grid [&_.doc-grid]:grid-cols-2 [&_.doc-grid]:gap-2 [&_.doc-header]:mb-4 [&_.doc-header]:grid [&_.doc-header]:grid-cols-2 [&_.doc-header]:gap-4 [&_.doc-header]:text-center"
                  dangerouslySetInnerHTML={{
                    __html: activeTab === 'key' && renderedKeyHtml ? renderedKeyHtml : renderedExamHtml,
                  }}
                />
              </article>

              {/* Colleague Review Comments Panel */}
              <aside className="rounded-xl border border-line bg-surface p-4">
                <h2 className="flex items-center gap-1.5 text-[14px] font-semibold text-ink">
                  <MessageSquare className="size-4 text-accent" />
                  Góp ý phản biện ({data.comments.length})
                </h2>
                <p className="mt-1 text-xs text-ink-3">
                  Gắn số câu (VD: Câu 5) để tác giả chỉnh sửa nhanh trước khi chốt in.
                </p>

                <ul className="mt-3 max-h-[380px] space-y-2.5 overflow-y-auto pr-0.5">
                  {data.comments.length === 0 ? (
                    <li className="rounded-lg border border-dashed border-line bg-surface-2 px-3 py-5 text-center text-xs text-ink-4">
                      Chưa có góp ý nào cho đề thi này.
                    </li>
                  ) : (
                    data.comments.map((c) => (
                      <li key={c.id} className="rounded-lg border border-line/80 bg-surface-2/60 p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-ink">{c.authorName}</span>
                          {c.questionRef ? (
                            <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[10.5px] font-semibold text-accent">
                              {c.questionRef}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1.5 leading-relaxed whitespace-pre-wrap text-ink-2">{c.body}</p>
                        <p className="mt-1 text-[10.5px] text-ink-4">
                          {new Date(c.createdAt).toLocaleString('vi-VN', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </li>
                    ))
                  )}
                </ul>

                <form onSubmit={(e) => void handlePostComment(e)} className="mt-4 space-y-2 border-t border-line pt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      required
                      placeholder="Tên thầy/cô *"
                      aria-label="Tên người góp ý"
                      className="h-8.5 rounded-md border border-line bg-surface px-2.5 text-xs text-ink outline-none focus:border-accent"
                    />
                    <input
                      value={questionRef}
                      onChange={(e) => setQuestionRef(e.target.value)}
                      placeholder="VD: Câu 5 / Chung"
                      aria-label="Câu hỏi liên quan"
                      className="h-8.5 rounded-md border border-line bg-surface px-2.5 text-xs text-ink outline-none focus:border-accent"
                    />
                  </div>
                  <textarea
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    required
                    rows={3}
                    placeholder="Nhập nhận xét về độ khó, số liệu, công thức hoặc đáp án…"
                    aria-label="Nội dung góp ý"
                    className="w-full resize-none rounded-md border border-line bg-surface p-2.5 text-xs text-ink outline-none focus:border-accent"
                  />
                  {commentError ? (
                    <p role="alert" className="text-xs text-danger">
                      {commentError}
                    </p>
                  ) : null}
                  <Button
                    variant="blue"
                    size="sm"
                    type="submit"
                    disabled={postingComment || !commentBody.trim() || !authorName.trim()}
                    className="w-full"
                  >
                    {postingComment ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
                    Gửi góp ý
                  </Button>
                </form>
              </aside>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
