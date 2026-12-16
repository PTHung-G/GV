'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  FileText,
  FileUp,
  Layers,
  Loader2,
  Plus,
  ScanLine,
  Sparkles,
  Table2,
  Users,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useDocs } from '@/lib/docs-store';
import { basePath } from '@/lib/api-url';
import { importDocxFile } from '@/lib/docx-import';
import { SUBJECTS } from '@/lib/site';
import { cn, relativeTime } from '@/lib/utils';
import { AppFrame } from '@/components/shell/app-frame';
import { ShellHeader } from '@/components/shell/app-shell';
import type { SessionSummary } from '@/lib/grading-client';

type ReleaseLite = {
  id: string;
  title: string;
  className: string | null;
  createdAt: string;
  variantCount: number;
};

const HUB_SUBJECT_SUGGESTIONS: string[] = [
  ...SUBJECTS.filter((s) => s.id !== 'khac').map((s) => s.label),
  'Giải tích / Toán cao cấp',
  'Kinh tế vi mô',
  'Lập trình / CNTT',
  'Xác suất thống kê',
  'Luyện thi IELTS / TOEIC',
  'Luật / Quản trị kinh doanh',
];

type LevelOption = { value: string; label: string; grade: number | null; promptLabel: string };

const LEVEL_OPTIONS: LevelOption[] = [
  { value: '', label: 'Mọi cấp học', grade: null, promptLabel: '' },
  ...Array.from({ length: 12 }, (_, idx) => {
    const g = idx + 1;
    return { value: String(g), label: `Lớp ${g}`, grade: g, promptLabel: `lớp ${g}` };
  }),
  { value: 'dai-hoc', label: 'Đại học / Cao đẳng', grade: null, promptLabel: 'bậc Đại học / Cao đẳng' },
  { value: 'chung-chi', label: 'Chứng chỉ / Đào tạo', grade: null, promptLabel: 'trình độ chuyên môn / chứng chỉ' },
];

type QuickPreset = {
  label: string;
  buildPrompt: (subjectLabel: string, levelLabel: string) => string;
};

const QUICK_PROMPTS: QuickPreset[] = [
  {
    label: 'Đề chuẩn THPT 2025',
    buildPrompt: (sub, level) => {
      const target = `${sub ? `môn ${sub}` : 'môn Toán'} ${level || 'lớp 12'}`;
      return `Soạn đề luyện tập theo cấu trúc tốt nghiệp THPT 2025 ${target} thời gian 90 phút (12 câu TN nhiều lựa chọn, 4 câu Đúng/Sai, 6 câu Trả lời ngắn) kèm đáp án và lời giải chi tiết.`;
    },
  },
  {
    label: 'Kiểm tra 45–60 phút + Barem',
    buildPrompt: (sub, level) => {
      const target = `${sub ? `môn ${sub}` : 'môn học'} ${level}`.trim();
      return `Soạn đề kiểm tra định kì 60 phút ${target} gồm phần trắc nghiệm (5 điểm) và tự luận phân hoá (5 điểm), kèm đáp án và hướng dẫn chấm từng ý.`;
    },
  },
  {
    label: 'Trắc nghiệm 20 câu',
    buildPrompt: (sub, level) => {
      const target = `${sub ? `môn ${sub}` : 'học phần'} ${level}`.trim();
      return `Soạn đề trắc nghiệm nhanh ${target} gồm 20 câu nhiều lựa chọn từ cơ bản đến vận dụng, kèm bảng đáp án chuẩn và giải thích ngắn.`;
    },
  },
  {
    label: 'Thi kết thúc học phần / Tự luận',
    buildPrompt: (sub, level) => {
      const target = `${sub ? `học phần ${sub}` : 'học phần'} ${level || 'bậc Đại học / Cao đẳng'}`.trim();
      return `Soạn đề thi kết thúc ${target} thời gian 90 phút gồm 4 câu tự luận phân hoá kèm đáp án mẫu và thang điểm chi tiết theo từng ý.`;
    },
  },
];

type QuickModule = {
  href: string;
  title: string;
  subtitle: string;
  unit: string;
  Icon: typeof FileText;
  tone: string;
};

const QUICK_MODULES: QuickModule[] = [
  {
    href: '/my-exams',
    title: 'Đề thi của tôi',
    subtitle: 'Xem và quản lý đề đã lưu',
    unit: 'đề',
    Icon: FileText,
    tone: 'bg-accent-soft text-accent',
  },
  {
    href: '/chuyen-doi',
    title: 'Chuyển PDF / Ảnh',
    subtitle: 'OCR PDF sang đề chỉnh sửa',
    unit: '',
    Icon: FileUp,
    tone: 'bg-accent-soft text-accent',
  },
  {
    href: '/ma-tran',
    title: 'Ma trận đề thi',
    subtitle: 'Chuẩn CV 7991 & bản đặc tả',
    unit: '',
    Icon: Table2,
    tone: 'bg-surface-3 text-ink',
  },
  {
    href: '/question-bank',
    title: 'Kho câu hỏi',
    subtitle: 'Tự đồng bộ & ghép đề nhanh',
    unit: 'câu',
    Icon: BookOpen,
    tone: 'bg-surface-3 text-ink',
  },
  {
    href: '/exam-releases',
    title: 'Bộ mã đề & OMR',
    subtitle: 'Trộn tối đa 30 mã & phiếu tô',
    unit: 'bộ',
    Icon: Layers,
    tone: 'bg-accent-soft text-accent',
  },
  {
    href: '/grading',
    title: 'Chấm bài thi',
    subtitle: 'Quét phiếu & duyệt điểm AI',
    unit: 'đợt',
    Icon: ClipboardCheck,
    tone: 'bg-ok-soft text-ok',
  },
];

function deriveExamTitleFromPrompt(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Đề thi mới';
  const stripped = cleaned.replace(/^(hãy\s+)?(soạn|tạo|viết|làm)\s+(giúp\s+(tôi|mình)\s+)?/i, '');
  const capitalized = stripped.charAt(0).toUpperCase() + stripped.slice(1);
  return capitalized.length > 56 ? `${capitalized.slice(0, 55).trimEnd()}…` : capitalized;
}

export function FeatureHall() {
  const router = useRouter();
  const { user, ready, openDialog } = useAuth();
  const { docs, create, openNew } = useDocs();

  const [prompt, setPrompt] = useState('');
  const [subject, setSubject] = useState('');
  const [levelValue, setLevelValue] = useState('');
  const [importingDocx, setImportingDocx] = useState(false);
  const [docxError, setDocxError] = useState('');
  const docxInputRef = useRef<HTMLInputElement>(null);
  const promptInputRef = useRef<HTMLTextAreaElement>(null);

  const [classCount, setClassCount] = useState<number | null>(null);
  const [bankCount, setBankCount] = useState<number | null>(null);
  const [releases, setReleases] = useState<ReleaseLite[]>([]);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);

  const exams = useMemo(
    () =>
      docs
        .filter((doc) => doc.kind !== 'answer-key')
        .slice()
        .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)),
    [docs],
  );

  const answerKeyParentIds = useMemo(() => {
    const set = new Set<string>();
    for (const d of docs) {
      if (d.kind === 'answer-key' && d.parentId) set.add(d.parentId);
    }
    return set;
  }, [docs]);

  useEffect(() => {
    if (!user) {
      setClassCount(null);
      setBankCount(null);
      setReleases([]);
      setSessions([]);
      return;
    }
    let active = true;
    void Promise.all([
      fetch(basePath('/api/classes'), { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(basePath('/api/exam-releases'), { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(basePath('/api/grading/sessions'), { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(basePath('/api/question-bank?count=1'), { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]).then(([cls, rel, ses, bnk]) => {
      if (!active) return;
      setClassCount(Array.isArray(cls?.classes) ? cls.classes.length : 0);
      setReleases(Array.isArray(rel?.releases) ? (rel.releases as ReleaseLite[]) : []);
      setSessions(Array.isArray(ses?.sessions) ? (ses.sessions as SessionSummary[]) : []);
      setBankCount(
        typeof bnk?.count === 'number'
          ? bnk.count
          : Array.isArray(bnk?.bank?.questions)
            ? bnk.bank.questions.length
            : 0,
      );
    });
    return () => {
      active = false;
    };
  }, [user]);

  const recentExams = useMemo(() => exams.slice(0, 5), [exams]);

  const pendingReviews = useMemo(
    () => sessions.reduce((sum, s) => sum + s.needsReviewCount, 0),
    [sessions],
  );

  const prioritizedSessions = useMemo(
    () =>
      sessions
        .slice()
        .sort((a, b) => {
          if ((b.needsReviewCount > 0) !== (a.needsReviewCount > 0)) {
            return b.needsReviewCount > 0 ? 1 : -1;
          }
          return a.createdAt < b.createdAt ? 1 : -1;
        })
        .slice(0, 3),
    [sessions],
  );

  const selectedLevel = useMemo(
    () => LEVEL_OPTIONS.find((opt) => opt.value === levelValue) ?? LEVEL_OPTIONS[0]!,
    [levelValue],
  );

  function resolveSubjectValue(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    const matched = SUBJECTS.find((s) => s.label.toLowerCase() === trimmed.toLowerCase());
    return matched ? matched.id : trimmed;
  }

  function handleStartWithAi() {
    const trimmed = prompt.trim();
    if (!user) {
      openDialog('Đăng nhập để soạn đề với trợ lý AI');
      return;
    }
    const storedSubject = resolveSubjectValue(subject);
    const gradeNum = selectedLevel.grade;
    if (!trimmed) {
      if (storedSubject || gradeNum) {
        const id = create({
          title: 'Đề thi mới',
          content: '',
          ...(storedSubject ? { subject: storedSubject } : {}),
          ...(gradeNum ? { grade: gradeNum } : {}),
        });
        router.push(`/doc/${id}`);
      } else {
        openNew();
      }
      return;
    }
    const contextParts: string[] = [];
    if (subject.trim() && !trimmed.toLowerCase().includes(subject.trim().toLowerCase())) {
      contextParts.push(`Môn/Học phần: ${subject.trim()}`);
    }
    if (
      selectedLevel.promptLabel &&
      !trimmed.toLowerCase().includes(selectedLevel.promptLabel.toLowerCase())
    ) {
      contextParts.push(selectedLevel.promptLabel);
    }
    const fullPrompt = contextParts.length ? `${trimmed} (${contextParts.join(', ')})` : trimmed;
    const id = create({
      title: deriveExamTitleFromPrompt(trimmed),
      content: '',
      ...(storedSubject ? { subject: storedSubject } : {}),
      ...(gradeNum ? { grade: gradeNum } : {}),
    });
    router.push(`/doc/${id}?initialPrompt=${encodeURIComponent(fullPrompt)}`);
  }

  async function handleDocxFile(file: File) {
    if (!user) {
      openDialog('Đăng nhập để nhập đề từ Word (.docx)');
      return;
    }
    setImportingDocx(true);
    setDocxError('');
    try {
      const imported = await importDocxFile(file);
      if (imported.warnings?.length) {
        try {
          window.sessionStorage.setItem('sdt.importWarnings', JSON.stringify(imported.warnings));
        } catch {
          /* ignore */
        }
      }
      const id = create({ title: imported.title, content: imported.html, subject: '' });
      router.push(`/doc/${id}`);
    } catch (err) {
      setDocxError(err instanceof Error ? err.message : 'Không đọc được tệp .docx.');
      setImportingDocx(false);
    }
  }

  const firstAttentionSession = prioritizedSessions.find((s) => s.needsReviewCount > 0) ?? null;

  const aside = (
    <div className="space-y-3 p-3">
      {user && pendingReviews > 0 && firstAttentionSession ? (
        <section className="rounded-md border border-warn-line bg-warn-soft p-3.5">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.08em] text-warn uppercase">
            <AlertCircle className="size-3.5" aria-hidden /> Cần duyệt điểm
          </p>
          <p className="mt-1.5 text-[13px] leading-snug font-semibold text-ink">
            Có {pendingReviews} bài làm máy đọc chưa chắc đang chờ thầy/cô xác nhận.
          </p>
          <Link
            href={`/grading/${firstAttentionSession.id}`}
            className="mt-2.5 inline-flex h-7.5 w-full items-center justify-center gap-1.5 rounded-md bg-accent px-3 text-[12px] font-semibold text-white transition-colors hover:bg-accent-hover"
          >
            Duyệt ngay
            <ArrowRight className="size-3.5" />
          </Link>
        </section>
      ) : null}

      <section className="rounded-md border border-line bg-surface p-3.5">
        <p className="text-[11px] font-semibold tracking-[0.1em] text-ink-4 uppercase">
          Không gian của bạn
        </p>
        <div className="mt-2.5 divide-y divide-surface-3 text-[12.5px]">
          {[
            { label: 'Đề thi của tôi', value: user ? exams.length : '—', href: '/my-exams' },
            { label: 'Kho câu hỏi', value: user ? (bankCount ?? '—') : '—', href: '/question-bank' },
            { label: 'Bộ mã đề đã chốt', value: user ? releases.length : '—', href: '/exam-releases' },
            { label: 'Đợt chấm bài', value: user ? sessions.length : '—', href: '/grading' },
            { label: 'Quản lý lớp & SBD', value: user ? (classCount ?? '—') : '—', href: '/classes' },
          ].map((row) => (
            <Link
              key={row.href}
              href={row.href}
              className="flex items-center justify-between py-2 text-ink-2 transition-colors hover:text-ink"
            >
              <span>{row.label}</span>
              <span className="font-semibold tabular-nums text-ink">{row.value}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="rounded-md border border-line bg-surface p-3.5">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.1em] text-ink-4 uppercase">
          <Sparkles className="size-3.5 text-accent" aria-hidden /> Phím tắt hữu ích
        </p>
        <ul className="mt-2.5 space-y-2 text-[12px] leading-relaxed text-ink-3">
          <li>
            Gõ <kbd className="rounded-sm border border-line bg-surface-2 px-1 py-0.5 font-mono text-[10.5px] text-ink">/</kbd> đầu dòng trên trang A4 để chèn nhanh câu hỏi, công thức hoặc gọi AI.
          </li>
          <li>
            Nhấn <kbd className="rounded-sm border border-line bg-surface-2 px-1 py-0.5 font-mono text-[10.5px] text-ink">Ctrl+K</kbd> để tìm đề hoặc mở bảng lệnh nhanh.
          </li>
          <li>
            Khi bấm <strong className="font-medium text-ink">Xuất đề</strong> hoặc chốt bộ mã đề, các câu hỏi sẽ tự động đồng bộ vào <strong className="font-medium text-ink">Kho câu hỏi</strong>.
          </li>
        </ul>
      </section>
    </div>
  );

  return (
    <AppFrame aside={aside} asideTitle="Bảng điều khiển" asideIcon={<Sparkles className="size-4" />}>
      <ShellHeader
        title="Tổng quan"
        subtitle={user ? (user.name?.trim() || user.email) : 'Chưa đăng nhập'}
      />

      <input
        ref={docxInputRef}
        type="file"
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void handleDocxFile(file);
        }}
      />

      <div className="min-h-0 flex-1 overflow-y-auto bg-surface-2">
        <div className="mx-auto w-full max-w-5xl px-5 py-5 sm:px-6">
          {/* Compact Workspace Greeting & Action Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-[20px] leading-tight font-semibold tracking-tight text-ink">
                Soạn đề và chấm bài
              </h1>
              <p className="mt-0.5 text-[13px] text-ink-3">
                {ready && user ? (
                  <>
                    Xin chào <span className="font-medium text-ink-2">{user.name?.trim() || user.email}</span>
                    {' · '}
                    <span className="tabular-nums">{exams.length} đề thi</span>
                    {bankCount !== null ? ` · ${bankCount} câu trong kho` : ''}
                    {classCount !== null ? ` · ${classCount} lớp học` : ''}
                  </>
                ) : (
                  'Bắt đầu đề mới với AI trên giấy A4 hoặc tiếp tục ngay đợt chấm đang dang dở.'
                )}
              </p>
            </div>

            {ready && user ? (
              <div className="flex flex-wrap items-center gap-2">
                {recentExams[0] ? (
                  <Link
                    href={`/doc/${recentExams[0].id}`}
                    className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-md bg-accent px-3 text-[13px] font-semibold text-white hover:bg-accent-hover sm:max-w-xs"
                  >
                    <span className="truncate">Tiếp tục soạn {recentExams[0].title}</span>
                    <ArrowRight className="size-3.5 shrink-0" aria-hidden />
                  </Link>
                ) : null}
                {pendingReviews > 0 && firstAttentionSession ? (
                  <Link
                    href={`/grading/${firstAttentionSession.id}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-warn-line bg-warn-soft px-2.5 text-[12px] font-semibold text-warn transition-colors hover:bg-surface"
                  >
                    <AlertCircle className="size-3.5" aria-hidden />
                    <span>{pendingReviews} bài cần duyệt</span>
                    <ArrowRight className="size-3" aria-hidden />
                  </Link>
                ) : null}
                <Link
                  href="/classes"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[12.5px] font-medium text-ink-2 shadow-[var(--shadow-xs)] transition-colors hover:border-line-strong hover:text-ink"
                >
                  <Users className="size-3.5 text-ink-3" aria-hidden />
                  Lớp học ({classCount ?? '…'})
                </Link>
              </div>
            ) : null}
          </div>

          {/* 0. Two Flagship Pillars Side-by-Side: Soạn đề thi & Chấm bài thi */}
          <section className="mt-4 grid gap-3 md:grid-cols-2" aria-label="Hai tính năng chính">
            <div className="flex flex-col justify-between gap-3 rounded-lg border border-accent/30 bg-surface p-4 shadow-[var(--shadow-xs)]">
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent-soft text-accent">
                  <Sparkles className="size-4.5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="text-[15px] font-semibold text-ink">Soạn đề thi</h2>
                    {user ? (
                      <span className="rounded-sm bg-accent-soft px-1.5 py-0.5 text-[10.5px] font-semibold text-accent tabular-nums">
                        {exams.length} đề
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-ink-3">
                    Soạn trực tiếp trên trang A4 với AI, ma trận CV 7991, OCR PDF, vẽ hình SVG và trộn tới 30 mã đề.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => (user ? openNew() : openDialog('Đăng nhập để soạn đề mới'))}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-[12.5px] font-semibold text-white transition-colors hover:bg-accent-hover"
                >
                  <FilePlus2 className="size-3.5" aria-hidden /> Tạo đề mới
                </button>
                <Link
                  href="/my-exams"
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-line bg-surface-2 px-3 text-[12.5px] font-medium text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
                >
                  Đề của tôi <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-lg border border-ok/30 bg-surface p-4 shadow-[var(--shadow-xs)]">
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-md bg-ok-soft text-ok">
                  <ScanLine className="size-4.5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="text-[15px] font-semibold text-ink">Chấm bài thi</h2>
                    {user ? (
                      <span className="rounded-sm bg-ok-soft px-1.5 py-0.5 text-[10.5px] font-semibold text-ok tabular-nums">
                        {sessions.length} đợt
                      </span>
                    ) : null}
                    {user && pendingReviews > 0 ? (
                      <span className="rounded-sm bg-warn-soft px-1.5 py-0.5 text-[10.5px] font-semibold text-warn tabular-nums">
                        {pendingReviews} cần duyệt
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-ink-3">
                    Quét phiếu OMR bằng điện thoại hoặc tải PDF nhiều trang, chấm gợi ý tự luận AI và xuất bảng điểm Excel.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {user ? (
                  <Link
                    href="/grading/new"
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-ok px-3 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90"
                  >
                    <Plus className="size-3.5" aria-hidden /> Tạo đợt chấm
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => openDialog('Đăng nhập để tạo đợt chấm bài')}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-ok px-3 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90"
                  >
                    <Plus className="size-3.5" aria-hidden /> Tạo đợt chấm
                  </button>
                )}
                <Link
                  href="/grading"
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-line bg-surface-2 px-3 text-[12.5px] font-medium text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
                >
                  Danh sách đợt chấm <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>
            </div>
          </section>

          {/* 1. Multi-Subject AI Exam Composer with Integrated Footer Bar */}
          <section className="mt-4 overflow-hidden rounded-lg border border-line-strong bg-surface shadow-[var(--shadow-sm)] transition-colors focus-within:border-accent">
            <div className="px-4 pt-3.5 pb-3">
              <label htmlFor="hub-ai-composer" className="sr-only">
                Mô tả đề thi cần soạn
              </label>
              <textarea
                ref={promptInputRef}
                id="hub-ai-composer"
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    handleStartWithAi();
                  }
                }}
                rows={2}
                placeholder="Mô tả đề bạn muốn soạn (VD: Đề kiểm tra 45 phút Toán 9, Tiếng Anh 12, hoặc Đề thi học phần Kinh tế vi mô bậc Đại học kèm đáp án)…"
                className="w-full resize-none bg-transparent text-[14px] leading-relaxed text-ink outline-none placeholder:text-ink-4"
              />

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <input
                  aria-label="Môn học hoặc học phần"
                  list="hub-subject-options"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Môn / Học phần…"
                  className="h-7 w-36 rounded-md border border-line bg-surface-2 px-2 text-[11.5px] font-medium text-ink outline-none transition-colors placeholder:text-ink-4 hover:border-line-strong focus:border-accent focus:bg-surface"
                />
                <datalist id="hub-subject-options">
                  {HUB_SUBJECT_SUGGESTIONS.map((label) => (
                    <option key={label} value={label} />
                  ))}
                </datalist>
                <select
                  aria-label="Chọn cấp học hoặc khối lớp"
                  value={levelValue}
                  onChange={(e) => setLevelValue(e.target.value)}
                  className="h-7 rounded-md border border-line bg-surface-2 px-2 text-[11.5px] font-medium text-ink-2 outline-none transition-colors hover:border-line-strong focus:border-accent"
                >
                  {LEVEL_OPTIONS.map((opt) => (
                    <option key={opt.value || 'all'} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <span className="mx-0.5 hidden h-4 w-px bg-line sm:inline-block" aria-hidden />

                {QUICK_PROMPTS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setPrompt(preset.buildPrompt(subject.trim(), selectedLevel.promptLabel));
                      promptInputRef.current?.focus();
                    }}
                    className="rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-[11.5px] font-medium text-ink-2 transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>

              {docxError ? (
                <p className="mt-2 text-[12px] text-danger">{docxError}</p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-2 px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => (user ? openNew() : openDialog('Đăng nhập để tạo đề mới'))}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[12.5px] font-medium text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
                >
                  <FilePlus2 className="size-3.5 text-ink-3" aria-hidden />
                  Trang trắng A4
                </button>
                <button
                  type="button"
                  disabled={importingDocx}
                  onClick={() => {
                    if (!user) {
                      openDialog('Đăng nhập để nhập đề từ Word (.docx)');
                      return;
                    }
                    docxInputRef.current?.click();
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[12.5px] font-medium text-ink-2 transition-colors hover:border-line-strong hover:text-ink disabled:opacity-50"
                >
                  {importingDocx ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <FileUp className="size-3.5 text-ink-3" aria-hidden />
                  )}
                  Nhập Word (.docx)
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="hidden text-[11.5px] text-ink-4 md:inline">
                  Nhấn <kbd className="rounded-sm border border-line bg-surface px-1 py-0.5 font-mono text-[10.5px] text-ink-2">Enter</kbd> để bắt đầu
                </span>
                <button
                  type="button"
                  onClick={handleStartWithAi}
                  className={cn(
                    'inline-flex min-h-9 items-center gap-1.5 rounded-md px-3.5 text-[12.5px] font-semibold transition-colors',
                    recentExams.length && !prompt.trim()
                      ? 'border border-line-strong bg-surface text-ink hover:bg-surface-2'
                      : 'bg-accent text-white hover:bg-accent-hover',
                  )}
                >
                  <Sparkles className="size-3.5" aria-hidden />
                  {prompt.trim() ? 'Soạn đề với AI' : recentExams.length ? 'Soạn đề mới' : 'Soạn đề đầu tiên'}
                  <ArrowRight className="size-3.5" aria-hidden />
                </button>
              </div>
            </div>
          </section>

          {/* 2. Balanced 6-Card Live KPI & Quick-Module Strip */}
          <section className="mt-4" aria-label="Lối tắt chức năng">
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
              {QUICK_MODULES.map(({ href, title, subtitle, unit, Icon, tone }) => {
                const numericCount = !user
                  ? null
                  : href === '/my-exams'
                    ? exams.length
                    : href === '/question-bank'
                      ? bankCount
                      : href === '/exam-releases'
                        ? releases.length
                        : sessions.length;

                const hasGradingAlert = href === '/grading' && user && pendingReviews > 0;

                const content = (
                  <>
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className={cn('grid size-7 shrink-0 place-items-center rounded-md', tone)}>
                        <Icon className="size-3.5" aria-hidden />
                      </span>
                      <div className="flex items-center gap-1.5">
                        {hasGradingAlert ? (
                          <span className="rounded-sm bg-warn-soft px-1.5 py-0.5 text-[10.5px] font-semibold text-warn tabular-nums">
                            {pendingReviews} chờ
                          </span>
                        ) : null}
                        {user && unit ? (
                          <span className="text-[12px] font-semibold text-ink tabular-nums">
                            {numericCount === null ? '—' : `${numericCount} ${unit}`}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-2 min-w-0">
                      <span className="flex items-center gap-1 text-[13.5px] font-semibold text-ink">
                        <span className="truncate">{title}</span>
                        <ArrowRight
                          aria-hidden
                          className="size-3 shrink-0 -translate-x-0.5 text-ink-4 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100"
                        />
                      </span>
                      <span className="mt-0.5 block truncate text-[11.5px] text-ink-3">{subtitle}</span>
                    </div>
                  </>
                );

                const cardClass =
                  'group flex flex-col items-start rounded-lg border border-line bg-surface p-3 text-left shadow-[var(--shadow-xs)] transition-all hover:border-line-strong hover:shadow-[var(--shadow-sm)]';

                return user ? (
                  <Link key={href} href={href} className={cardClass}>
                    {content}
                  </Link>
                ) : (
                  <button
                    key={href}
                    type="button"
                    onClick={() => openDialog(`Đăng nhập để dùng ${title.toLowerCase()}`)}
                    className={cardClass}
                  >
                    {content}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Above-the-Fold 2-Column Workspace Continuity */}
          {!ready ? (
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              {[0, 1].map((i) => (
                <div key={i} className="h-44 animate-pulse rounded-lg border border-line bg-surface" />
              ))}
            </div>
          ) : user ? (
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              {/* Left: Recent Exams */}
              <section className="flex flex-col rounded-lg border border-line bg-surface p-4 shadow-[var(--shadow-xs)]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[14px] font-semibold text-ink">Đề đang soạn gần đây</h2>
                    <span className="rounded-full bg-surface-3 px-1.5 py-0.5 text-[11px] font-medium text-ink-3 tabular-nums">
                      {exams.length}
                    </span>
                  </div>
                  <Link href="/my-exams" className="text-[12px] font-medium text-accent hover:underline">
                    Xem tất cả →
                  </Link>
                </div>

                {recentExams.length === 0 ? (
                  <div className="my-auto py-8 text-center">
                    <p className="text-[13px] text-ink-3">Chưa có đề nào trong tài khoản của bạn.</p>
                  </div>
                ) : (
                  <ul className="mt-2.5 divide-y divide-surface-3">
                    {recentExams.map((doc) => {
                      const hasKey = answerKeyParentIds.has(doc.id);
                      const hasBody = doc.content.trim().length > 0 && doc.contentStatus !== 'preview';
                      return (
                        <li key={doc.id} className="flex items-center gap-2 py-2 first:pt-0 last:pb-0">
                          <Link
                            href={`/doc/${doc.id}`}
                            className="group -mx-1.5 flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-1.5 py-1 transition-colors hover:bg-surface-2"
                          >
                            <FileText className="size-4 shrink-0 text-ink-4 group-hover:text-accent" aria-hidden />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13px] font-medium text-ink group-hover:text-accent">
                                {doc.title}
                              </span>
                              <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-4">
                                <span>{relativeTime(doc.updatedAt)}</span>
                                <span>·</span>
                                {hasKey ? (
                                  <span className="inline-flex items-center gap-1 rounded-sm bg-ok-soft px-1.5 py-0.5 text-[10.5px] font-medium text-ok">
                                    <CheckCircle2 className="size-2.5" /> Đã có barem
                                  </span>
                                ) : (
                                  <span className="rounded-sm bg-surface-3 px-1.5 py-0.5 text-[10.5px] text-ink-3">
                                    Chưa có barem
                                  </span>
                                )}
                              </span>
                            </span>
                          </Link>
                          {hasBody ? (
                            <Link
                              href={`/grading/new?examId=${encodeURIComponent(doc.id)}`}
                              title="Tạo đợt chấm từ đề này"
                              className="shrink-0 rounded-md border border-line bg-surface-2 px-2 py-1 text-[11.5px] font-medium text-ink-2 transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
                            >
                              Chấm bài
                            </Link>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* Right: Active Grading & Releases */}
              <section className="flex flex-col rounded-lg border border-line bg-surface p-4 shadow-[var(--shadow-xs)]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[14px] font-semibold text-ink">Chấm bài &amp; Bộ mã đề</h2>
                    {sessions.length > 0 ? (
                      <span className="rounded-full bg-surface-3 px-1.5 py-0.5 text-[11px] font-medium text-ink-3 tabular-nums">
                        {sessions.length}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Link
                      href="/grading/new"
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline"
                    >
                      <Plus className="size-3.5" /> Đợt mới
                    </Link>
                    <Link href="/grading" className="text-[12px] font-medium text-ink-3 hover:text-ink">
                      Tất cả →
                    </Link>
                  </div>
                </div>

                {prioritizedSessions.length === 0 && releases.length === 0 ? (
                  <div className="my-auto py-8 text-center">
                    <p className="text-[13px] text-ink-3">Chưa có đợt chấm hoặc bộ mã đề nào.</p>
                    <Link
                      href="/grading/new"
                      className="mt-2.5 inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-surface-2 px-3 text-[12.5px] font-medium text-ink hover:bg-surface-3"
                    >
                      <Plus className="size-3.5" /> Tạo đợt chấm mới
                    </Link>
                  </div>
                ) : (
                  <div className="mt-3 space-y-2">
                    {prioritizedSessions.map((session) => {
                      const total = Math.max(session.studentCount, session.submissionCount);
                      const pct = total > 0 ? Math.round((session.confirmedCount / total) * 100) : 0;
                      return (
                        <Link
                          key={session.id}
                          href={`/grading/${session.id}`}
                          className="block rounded-md border border-line bg-surface-2 px-3 py-2.5 transition-colors hover:border-line-strong hover:bg-surface"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[13px] font-medium text-ink">{session.title}</span>
                            {session.needsReviewCount > 0 ? (
                              <span className="shrink-0 rounded-sm bg-warn-soft px-1.5 py-0.5 text-[11px] font-semibold text-warn">
                                {session.needsReviewCount} cần duyệt
                              </span>
                            ) : session.status === 'finalized' ? (
                              <span className="shrink-0 rounded-sm bg-ok-soft px-1.5 py-0.5 text-[11px] font-medium text-ok">
                                Đã chốt
                              </span>
                            ) : (
                              <span className="shrink-0 text-[11px] font-medium tabular-nums text-ink-3">{pct}%</span>
                            )}
                          </div>
                          <div className="mt-1.5 flex items-center justify-between text-[11.5px] text-ink-4">
                            <span>
                              {session.submissionCount} bài nhận · {session.confirmedCount} đã duyệt
                              {session.className ? ` · Lớp ${session.className}` : ''}
                            </span>
                            <span className="font-medium text-ink-3 tabular-nums">{session.totalPoints}đ</span>
                          </div>
                          {total > 0 ? (
                            <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surface-3">
                              <div
                                className={cn(
                                  'h-full rounded-full transition-all',
                                  session.status === 'finalized' ? 'bg-ok' : 'bg-accent',
                                )}
                                style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                              />
                            </div>
                          ) : null}
                        </Link>
                      );
                    })}

                    {releases.slice(0, prioritizedSessions.length === 0 ? 3 : 1).map((rel) => (
                      <Link
                        key={rel.id}
                        href={`/exam-releases/${rel.id}`}
                        className="flex items-center justify-between gap-2 rounded-md border border-line bg-surface-2 px-3 py-2 transition-colors hover:border-line-strong hover:bg-surface"
                      >
                        <span className="min-w-0 truncate text-[12.5px] font-medium text-ink">
                          Bộ đề: {rel.title}
                        </span>
                        <span className="shrink-0 rounded-sm bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                          {rel.variantCount} mã OMR
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface p-3.5 shadow-[var(--shadow-xs)]">
              <p className="text-[13px] text-ink-2">
                Đăng nhập để lưu đề thi vào tài khoản, quản lý lớp học và quét chấm bài.
              </p>
              <button
                type="button"
                onClick={() => openDialog()}
                className="ml-auto inline-flex h-8 items-center gap-2 rounded-md bg-accent px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-accent-hover"
              >
                Đăng nhập
              </button>
            </div>
          )}

          {!ready ? (
            <p className="mt-4 flex items-center gap-2 text-[12.5px] text-ink-4">
              <Loader2 className="size-3.5 animate-spin" aria-hidden /> Đang kiểm tra đăng nhập…
            </p>
          ) : null}
        </div>
      </div>
    </AppFrame>
  );
}
