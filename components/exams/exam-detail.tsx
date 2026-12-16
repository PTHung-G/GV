'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Bookmark, ChevronDown, Copy, Download, Loader2, Pencil, Share2 } from 'lucide-react';
import type { CommunityExam } from '@/lib/community-exams';
import { subjectLabel } from '@/lib/site';
import { basePath } from '@/lib/api-url';
import { useAuth } from '@/lib/auth-context';
import { useDocs } from '@/lib/docs-store';
import { downloadDocx, safeDocxFilename } from '@/lib/docx-export';
import { downloadTextFile, exportExamToLatex } from '@/lib/exam-text-export';
import { exportPrintHtml } from '@/lib/editor-export';
import { downloadPdf } from '@/lib/pdf-download';
import { sanitize } from '@/lib/editor-model';
import { renderMathInHtml } from '@/lib/math';
import { examContentHash } from '@/lib/exam-revision';
import { Dropdown } from '@/components/ui/dropdown';
import { ExamsShell } from './exams-shell';

export function ExamDetail({ exam }: { exam: CommunityExam }) {
  const { user, dialogOpen, openDialog } = useAuth();
  const { create, ready } = useDocs();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const pendingCopy = useRef(false);
  const [copied, setCopied] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [dlBusy, setDlBusy] = useState(false);
  const [dlError, setDlError] = useState('');

  useEffect(() => {
    let active = true;
    const localKey = 'sdt.communityBookmarks.v1';
    try {
      const saved = JSON.parse(window.localStorage.getItem(localKey) ?? '[]');
      if (Array.isArray(saved) && saved.includes(exam.slug)) setBookmarked(true);
    } catch {
      /* ignore */
    }
    if (user) {
      fetch(basePath('/api/community-exams/bookmarks'), { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { slugs?: string[] } | null) => {
          if (active && Array.isArray(d?.slugs)) {
            setBookmarked(d.slugs.includes(exam.slug));
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [exam.slug, user]);

  const toggleBookmark = async () => {
    const localKey = 'sdt.communityBookmarks.v1';
    if (user) {
      try {
        const res = await fetch(basePath('/api/community-exams/bookmarks'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ slug: exam.slug }),
        });
        if (res.ok) {
          const data = (await res.json()) as { bookmarked: boolean };
          setBookmarked(data.bookmarked);
          return;
        }
      } catch {
        /* fallback */
      }
    }
    setBookmarked((prev) => {
      const next = !prev;
      try {
        const cur = JSON.parse(window.localStorage.getItem(localKey) ?? '[]');
        const set = new Set<string>(Array.isArray(cur) ? cur : []);
        if (next) set.add(exam.slug);
        else set.delete(exam.slug);
        window.localStorage.setItem(localKey, JSON.stringify([...set]));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const renderedHtml = useMemo(
    () => (exam.content ? renderMathInHtml(sanitize(exam.content)) : ''),
    [exam.content],
  );

  const copyToEditor = useCallback(() => {
    setBusy(true);
    const fullContent = sanitize(
      exam.content ??
        exam.preview
          .map((line, i) => (i === 0 ? `<h1>${escapeHtml(line)}</h1>` : `<p>${escapeHtml(line)}</p>`))
          .join('\n'),
    );
    const id = create({
      title: exam.title,
      subject: exam.subject,
      grade: exam.grade > 0 ? exam.grade : null,
      sourceId: exam.slug,
      contentStatus: exam.content ? 'complete' : 'preview',
      authorName: exam.author,
      content: fullContent,
    });
    if (exam.content && exam.answerKeyContent) {
      create({
        title: `Đáp án — ${exam.title}`,
        subject: exam.subject,
        grade: exam.grade > 0 ? exam.grade : null,
        kind: 'answer-key',
        parentId: id,
        content: exam.answerKeyContent,
        sourceContentHash: examContentHash(fullContent),
        answerKeyQuestions: exam.answerKeyQuestions,
      });
    }
    router.push(`/doc/${id}`);
  }, [create, exam, router]);

  useEffect(() => {
    if (!pendingCopy.current || dialogOpen) return;
    if (!user) {
      pendingCopy.current = false;
    } else if (ready) {
      pendingCopy.current = false;
      copyToEditor();
    }
  }, [copyToEditor, dialogOpen, ready, user]);

  const handleCopy = () => {
    if (user) {
      if (ready) copyToEditor();
      return;
    }
    pendingCopy.current = true;
    openDialog('Đăng nhập hoặc đăng ký để sao đề vào trình soạn');
  };

  const share = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  };

  const content = (
    <div className="mx-auto w-full max-w-(--page-max) px-(--gutter) py-8 sm:py-10">
      <Link href="/exams" className="no-print inline-flex items-center gap-1.5 text-[14px] text-ink-3 hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden />
        Đề thi cộng đồng
      </Link>

      <div className="no-print mt-5 flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0 max-w-3xl">
          <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight">{exam.title}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
            <Link
              href={`/exams/mon/${exam.subject}`}
              className="rounded-md bg-surface-3 px-2 py-[3px] text-xs font-medium text-ink hover:bg-accent-soft hover:text-accent"
            >
              {subjectLabel(exam.subject)}
            </Link>
            {exam.grade > 0 ? (
              <Link
                href={`/exams/mon/${exam.subject}/lop-${exam.grade}`}
                className="rounded-md bg-surface-3 px-2 py-[3px] text-xs font-medium text-ink hover:bg-accent-soft hover:text-accent"
              >
                Lớp {exam.grade}
              </Link>
            ) : null}
            <span className="rounded-md bg-accent-soft px-2 py-[3px] text-xs font-medium text-accent tabular-nums">
              {exam.questionCount} câu{exam.durationMinutes ? ` · ${exam.durationMinutes} phút` : ''}
            </span>
            {exam.examStandard ? (
              <span className="rounded-md bg-surface-3 px-2 py-[3px] text-xs font-medium text-ink-2">
                {exam.examStandard}
              </span>
            ) : null}
            <span className="ml-1 flex items-center gap-1.5">
              <span
                className="grid size-[18px] place-items-center rounded-full text-[9px] font-semibold text-white"
                style={{ backgroundColor: exam.authorColor }}
                aria-hidden
              >
                {exam.author.slice(0, 1).toUpperCase()}
              </span>
              {exam.author}
            </span>
            <span className="flex items-center gap-1">
              <Copy className="size-3.5" aria-hidden />
              {exam.copies} lượt sử dụng
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void toggleBookmark()}
            aria-pressed={bookmarked}
            className={`inline-flex h-10 items-center gap-1.5 rounded-md border px-3 text-[13.5px] font-medium transition-colors ${
              bookmarked
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-line-strong bg-surface text-ink hover:bg-surface-2'
            }`}
          >
            <Bookmark className={`size-4 ${bookmarked ? 'fill-current' : ''}`} aria-hidden />
            {bookmarked ? 'Đã lưu' : 'Lưu đề'}
          </button>
          <button
            type="button"
            onClick={share}
            className="inline-flex h-10 items-center gap-2 rounded-md border border-line-strong bg-surface px-3.5 text-[14px] font-medium text-ink hover:bg-surface-2"
          >
            <Share2 className="size-4" aria-hidden />
            {copied ? 'Đã sao liên kết' : 'Chia sẻ'}
          </button>
          <Dropdown
            align="end"
            className="w-60 p-1"
            trigger={({ toggle }) => (
              <button
                type="button"
                disabled={dlBusy}
                onClick={toggle}
                className="inline-flex h-10 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3.5 text-[14px] font-medium text-ink hover:bg-surface-2 disabled:opacity-50"
              >
                {dlBusy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" aria-hidden />}
                <span>Tải xuống</span>
                <ChevronDown className="size-3.5 text-ink-3" />
              </button>
            )}
          >
            {(close) => {
              const rawHtml =
                exam.content ??
                exam.preview.map((l, i) => (i === 0 ? `<h1>${escapeHtml(l)}</h1>` : `<p>${escapeHtml(l)}</p>`)).join('\n');
              const base = safeDocxFilename(exam.title).replace(/\.docx$/i, '');
              return (
                <div className="space-y-0.5 text-[12.5px]">
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      setDlError('');
                      setDlBusy(true);
                      void downloadDocx({ title: exam.title, html: rawHtml, showPageNumbers: true })
                        .catch((err) =>
                          setDlError(err instanceof Error ? err.message : 'Không tải được tệp Word.'),
                        )
                        .finally(() => setDlBusy(false));
                    }}
                    className="flex w-full items-center justify-between rounded-sm px-2.5 py-1.5 text-left text-ink hover:bg-surface-2"
                  >
                    <span>Word (.docx · Equation)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      setDlError('');
                      setDlBusy(true);
                      void downloadDocx({
                        title: exam.title,
                        filename: `${base}-mathtype-tex.docx`,
                        html: rawHtml,
                        showPageNumbers: true,
                        mathMode: 'latex',
                      })
                        .catch((err) =>
                          setDlError(err instanceof Error ? err.message : 'Không tải được tệp Word.'),
                        )
                        .finally(() => setDlBusy(false));
                    }}
                    className="flex w-full items-center justify-between rounded-sm px-2.5 py-1.5 text-left text-ink hover:bg-surface-2"
                  >
                    <span>Word cho MathType ($LaTeX$)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      setDlError('');
                      setDlBusy(true);
                      void downloadPdf({
                        title: exam.title,
                        html: exportPrintHtml(exam.title, rawHtml),
                        showPageNumbers: true,
                      })
                        .catch((err) =>
                          setDlError(err instanceof Error ? err.message : 'Không tải được tệp PDF.'),
                        )
                        .finally(() => setDlBusy(false));
                    }}
                    className="flex w-full items-center justify-between rounded-sm px-2.5 py-1.5 text-left text-ink hover:bg-surface-2"
                  >
                    <span>Tải PDF (.pdf)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      downloadTextFile(exportExamToLatex(exam.title, rawHtml), `${base}.tex`);
                    }}
                    className="flex w-full items-center justify-between rounded-sm px-2.5 py-1.5 text-left text-ink hover:bg-surface-2"
                  >
                    <span>LaTeX (.tex)</span>
                  </button>
                </div>
              );
            }}
          </Dropdown>
          <button
            type="button"
            onClick={handleCopy}
            disabled={busy || Boolean(user && !ready)}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-accent px-4 text-[14px] font-semibold text-white hover:bg-accent-hover disabled:opacity-70"
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Pencil className="size-4" aria-hidden />}
            Sao về trình soạn
          </button>
        </div>
      </div>

      {dlError ? (
        <p role="alert" className="no-print mt-4 rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
          {dlError}
        </p>
      ) : null}
      {!exam.content ? (
        <p className="no-print mt-5 border-l-2 border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn">
          Chỉ có bản xem trước, chưa có toàn bộ câu hỏi và đáp án. Bản sao cần được bổ sung, xác nhận đầy đủ trước khi dùng để chấm bài.
        </p>
      ) : null}
      <div className="doc-page-paper mt-8 rounded-sm border border-line p-8 shadow-[var(--shadow-sm)] sm:p-12">
        {renderedHtml ? (
          <article
            className="doc-page mx-auto max-w-[720px] text-[15.5px] leading-[1.75]"
            dangerouslySetInnerHTML={{ __html: renderedHtml }}
          />
        ) : (
          <article className="doc-page mx-auto max-w-[720px] text-[15.5px] leading-[1.75]">
            {exam.preview.map((line, i) => {
              const isTitle = i === 0;
              const isHead = !isTitle && (i < 3 || /^PHẦN|^HƯỚNG DẪN|^ĐÁP ÁN/.test(line));
              return (
                <p
                  key={`${i}-${line.slice(0, 10)}`}
                  className={
                    isTitle
                      ? 'mb-4 text-center text-[1.3em] font-bold'
                      : isHead
                        ? 'mb-1 text-center'
                        : 'mb-2 pl-1 text-left'
                  }
                >
                  {line}
                </p>
              );
            })}
          </article>
        )}
      </div>
    </div>
  );

  return <ExamsShell subtitle={exam.title}>{content}</ExamsShell>;
}

function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
