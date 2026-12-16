'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Bookmark, Copy, LayoutGrid, List, Search } from 'lucide-react';
import type { CommunityExam } from '@/lib/community-exams';
import { basePath } from '@/lib/api-url';
import { useAuth } from '@/lib/auth-context';
import { GRADES, SUBJECTS, subjectLabel } from '@/lib/site';
import { cn } from '@/lib/utils';
import { ExamPaperPreview } from './exam-paper-preview';

const PAGE_SIZE = 24;

function SubjectPill({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-8.5 shrink-0 items-center gap-1.5 rounded-md border px-3 text-[13px] font-medium whitespace-nowrap transition-colors',
        active
          ? 'border-accent bg-accent text-white'
          : 'border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink',
      )}
    >
      <span>{label}</span>
      <span
        aria-hidden
        className={cn(
          'rounded-sm px-1 text-[11px] tabular-nums',
          active ? 'bg-white/20 text-white' : 'bg-surface-3 text-ink-3',
        )}
      >
        {count}
      </span>
    </button>
  );
}

function GradeFilter({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <select
      aria-label="Lọc theo lớp"
      className="h-11 w-[156px] shrink-0 border-line-strong px-3 text-[15px] font-medium shadow-xs"
      value={value ?? ''}
      onChange={event => onChange(event.target.value ? Number(event.target.value) : null)}
    >
      <option value="">Mọi lớp</option>
      {GRADES.map(grade => <option key={grade} value={grade}>Lớp {grade}</option>)}
    </select>
  );
}

function ExamCard({ exam, view }: { exam: CommunityExam; view: 'grid' | 'list' }) {
  if (view === 'list') {
    return (
      <Link
        href={`/exams/${exam.slug}`}
        className="flex items-center gap-4 rounded-md border border-line bg-surface p-3 transition-colors hover:border-ink-2"
      >
        <div className="w-[74px] shrink-0 overflow-hidden rounded-sm border border-line">
          <div className="aspect-[208/263]">
            <ExamPaperPreview lines={exam.preview} scale={0.093} />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-medium text-ink">{exam.title}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1">
            <span className="rounded-md bg-surface-3 px-2 py-[3px] text-xs font-medium text-ink">
              {subjectLabel(exam.subject)}
            </span>
            {exam.grade > 0 ? (
              <span className="rounded-md bg-surface-3 px-2 py-[3px] text-xs font-medium text-ink">
                Lớp {exam.grade}
              </span>
            ) : null}
            <span className="rounded-md bg-accent-soft px-2 py-[3px] text-xs font-medium text-accent tabular-nums">
              {exam.questionCount} câu{exam.durationMinutes ? ` · ${exam.durationMinutes}p` : ''}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 pr-1 text-xs text-ink-2">
          <span className="size-[18px] rounded-full" style={{ backgroundColor: exam.authorColor }} aria-hidden />
          <span className="max-w-[120px] truncate">{exam.author}</span>
          <span className="flex items-center gap-0.5" title="Lượt sử dụng đề">
            <Copy className="size-3" aria-hidden />
            {exam.copies}
          </span>
        </div>
      </Link>
    );
  }

  return (
    <Link
      href={`/exams/${exam.slug}`}
      className="flex w-full min-w-0 flex-col overflow-hidden rounded-sm border border-line-strong bg-surface text-left transition-colors hover:border-ink-2 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink-2"
    >
      <div className="aspect-[208/263] w-full shrink-0">
        <ExamPaperPreview lines={exam.preview} />
      </div>
      <div className="min-w-0 border-t border-line pt-4 pr-2 pb-3.5 pl-4 max-[519px]:pt-3 max-[519px]:pb-2.5 max-[519px]:pl-3">
        <p
          className="ml-0.5 line-clamp-2 h-9 pr-1 text-sm leading-[18px] font-medium text-ink"
          title={exam.title}
        >
          {exam.title}
        </p>
        <div className="mt-2 flex h-[22px] items-center gap-1 overflow-hidden">
          <span
            className="min-w-0 truncate rounded-md bg-surface-3 px-2 py-[3px] text-xs font-medium text-ink"
            title={subjectLabel(exam.subject)}
          >
            {subjectLabel(exam.subject)}
          </span>
          {exam.grade > 0 ? (
            <span className="shrink-0 rounded-md bg-surface-3 px-2 py-[3px] text-xs font-medium text-ink">
              Lớp {exam.grade}
            </span>
          ) : null}
          <span className="ml-auto shrink-0 text-[11px] font-medium text-ink-3 tabular-nums">
            {exam.questionCount} câu
          </span>
        </div>
        <div className="mt-2.5 flex h-[18px] items-center gap-1.5 pr-2 text-xs text-ink-2">
          <span
            className="grid size-[18px] shrink-0 place-items-center overflow-hidden rounded-full text-[9px] font-semibold text-white"
            style={{ backgroundColor: exam.authorColor }}
            aria-hidden
          >
            {exam.author.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1 truncate">{exam.author}</span>
          <span className="flex shrink-0 items-center gap-0.5" title="Lượt sử dụng đề">
            <Copy className="size-3" aria-hidden />
            {exam.copies}
          </span>
        </div>
      </div>
    </Link>
  );
}

export function ExamsBrowser({
  exams,
  initialSubject = null,
  initialGrade = null,
}: {
  exams: CommunityExam[];
  initialSubject?: string | null;
  initialGrade?: number | null;
}) {
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState<string | null>(initialSubject);
  const [grade, setGrade] = useState<number | null>(initialGrade);
  const [savedOnly, setSavedOnly] = useState(false);
  const [savedSlugs, setSavedSlugs] = useState<Set<string>>(new Set());
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [limit, setLimit] = useState(PAGE_SIZE);

  useEffect(() => {
    const readLocalBookmarks = () => {
      try {
        const raw = JSON.parse(window.localStorage.getItem('sdt.communityBookmarks.v1') ?? '[]');
        return new Set(Array.isArray(raw) ? raw.filter((s): s is string => typeof s === 'string') : []);
      } catch {
        return new Set<string>();
      }
    };
    const localSet = readLocalBookmarks();
    if (!user) {
      setSavedSlugs(localSet);
      if (localSet.size === 0) setSavedOnly(false);
      return;
    }
    setSavedSlugs(localSet);
    let cancelled = false;
    fetch(basePath('/api/community-exams/bookmarks'), { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { slugs?: unknown } | null) => {
        if (cancelled || !data || !Array.isArray(data.slugs)) return;
        setSavedSlugs(new Set(data.slugs.filter((s): s is string => typeof s === 'string')));
      })
      .catch(() => {
        /* ignore network errors */
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const savedCount = useMemo(
    () => (savedSlugs.size === 0 ? 0 : exams.filter((e) => savedSlugs.has(e.slug)).length),
    [exams, savedSlugs],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exams.filter((e) => {
      if (savedOnly && !savedSlugs.has(e.slug)) return false;
      if (subject && e.subject !== subject) return false;
      if (grade && e.grade !== grade) return false;
      if (q && !`${e.title} ${subjectLabel(e.subject)} lớp ${e.grade}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [exams, query, subject, grade, savedOnly, savedSlugs]);

  const subjectCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of exams) {
      map.set(e.subject, (map.get(e.subject) ?? 0) + 1);
    }
    return map;
  }, [exams]);

  const visible = filtered.slice(0, limit);

  return (
    <>
      <div role="search" className="mt-7 flex flex-wrap items-center gap-2.5">
        <label className="relative min-w-[220px] flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-ink-3"
            aria-hidden
          />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE_SIZE);
            }}
            className="flex h-11 w-full rounded-md border border-line-strong bg-surface pr-3 pl-10 text-[15px] text-ink shadow-xs outline-none transition-colors placeholder:text-ink-4 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/15"
            placeholder="Tìm đề theo tên hoặc nội dung"
            aria-label="Tìm đề thi"
          />
        </label>
        <GradeFilter
          value={grade}
          onChange={(v) => {
            setGrade(v);
            setLimit(PAGE_SIZE);
          }}
        />
        <div role="group" aria-label="Cách xem" className="flex h-11 items-center rounded-md border border-line-strong bg-surface p-1">
          <button
            type="button"
            aria-label="Dạng lưới"
            aria-pressed={view === 'grid'}
            onClick={() => setView('grid')}
            className={cn(
              'flex size-8 items-center justify-center rounded-sm transition-colors hover:text-ink',
              view === 'grid' ? 'bg-surface-3 text-ink' : 'text-ink-3',
            )}
          >
            <LayoutGrid className="size-[18px]" />
          </button>
          <button
            type="button"
            aria-label="Dạng danh sách"
            aria-pressed={view === 'list'}
            onClick={() => setView('list')}
            className={cn(
              'flex size-8 items-center justify-center rounded-sm transition-colors hover:text-ink',
              view === 'list' ? 'bg-surface-3 text-ink' : 'text-ink-3',
            )}
          >
            <List className="size-[18px]" />
          </button>
        </div>
      </div>

      <div
        role="group"
        aria-label="Lọc theo môn học"
        className="mt-3 flex flex-nowrap gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:pb-0"
      >
        <SubjectPill
          active={subject === null && !savedOnly}
          label="Tất cả môn"
          count={exams.length}
          onClick={() => {
            setSubject(null);
            setSavedOnly(false);
            setLimit(PAGE_SIZE);
          }}
        />
        {user || savedCount > 0 ? (
          <button
            type="button"
            aria-label="Đề đã lưu"
            aria-pressed={savedOnly}
            onClick={() => {
              setSavedOnly((v) => !v);
              setLimit(PAGE_SIZE);
            }}
            className={cn(
              'inline-flex h-8.5 shrink-0 items-center gap-1.5 rounded-md border px-3 text-[13px] font-medium whitespace-nowrap transition-colors',
              savedOnly
                ? 'border-accent bg-accent text-white'
                : 'border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink',
            )}
          >
            <Bookmark className={cn('size-3.5', savedOnly && 'fill-current')} aria-hidden />
            <span>Đã lưu</span>
            <span
              aria-hidden
              className={cn(
                'rounded-sm px-1 text-[11px] tabular-nums',
                savedOnly ? 'bg-white/20 text-white' : 'bg-surface-3 text-ink-3',
              )}
            >
              {savedCount}
            </span>
          </button>
        ) : null}
        {(initialSubject
          ? SUBJECTS.filter((s) => (subjectCounts.get(s.id) ?? 0) > 0 || s.id === initialSubject)
          : SUBJECTS
        ).map((s) => (
          <SubjectPill
            key={s.id}
            active={subject === s.id}
            label={s.label}
            count={subjectCounts.get(s.id) ?? 0}
            onClick={() => {
              setSubject(s.id);
              setLimit(PAGE_SIZE);
            }}
          />
        ))}
      </div>

      <div className="mt-6 mb-4 flex min-h-6 items-center justify-between gap-3 border-b border-line pb-3">
        <p className="text-sm font-semibold text-ink" aria-live="polite">
          {filtered.length} đề
        </p>
        {(subject !== null || grade !== null || savedOnly || query.trim() !== '') && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSubject(null);
              setGrade(null);
              setSavedOnly(false);
              setLimit(PAGE_SIZE);
            }}
            className="text-xs font-medium text-accent hover:underline"
          >
            Xoá bộ lọc
          </button>
        )}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-md border border-dashed border-line-strong bg-surface-2 py-16 text-center">
          <p className="text-[15px] font-medium text-ink">Không tìm thấy đề phù hợp</p>
          <p className="mt-1 text-[14px] text-ink-3">Thử bỏ bộ lọc môn hoặc lớp, hoặc tìm bằng từ khoá khác.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSubject(null);
              setGrade(null);
              setSavedOnly(false);
              setLimit(PAGE_SIZE);
            }}
            className="mt-4 h-9 rounded-md border border-line-strong bg-surface px-3.5 text-[13px] font-medium text-ink hover:bg-surface-3"
          >
            Hiện tất cả {exams.length} đề
          </button>
        </div>
      ) : (
        <div
          className={cn(
            view === 'grid'
              ? 'grid grid-cols-1 gap-3 min-[520px]:grid-cols-[repeat(auto-fill,210px)] min-[520px]:gap-5'
              : 'flex flex-col gap-2',
          )}
        >
          {visible.map((exam) => (
            <ExamCard key={exam.slug} exam={exam} view={view} />
          ))}
        </div>
      )}

      {filtered.length > limit && (
        <div className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={() => setLimit((l) => l + PAGE_SIZE)}
            className="h-10 rounded-md border border-line-strong bg-surface px-4 text-[14px] font-medium text-ink transition-colors hover:bg-surface-2"
          >
            Xem thêm đề ({filtered.length - limit} đề còn lại)
          </button>
        </div>
      )}
    </>
  );
}
