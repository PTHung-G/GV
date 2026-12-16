'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ClipboardCheck,
  Copy,
  FileDown,
  FileSpreadsheet,
  FileText,
  FileUp,
  Folder,
  FolderPlus,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { downloadDocx } from '@/lib/docx-export';
import { importDocxFile } from '@/lib/docx-import';
import { loadDocSettings } from '@/lib/doc-settings';
import { escapeHtml } from '@/lib/math';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth-context';
import { useDocs, type ExamDoc } from '@/lib/docs-store';
import { gradingApi, type SessionSummary } from '@/lib/grading-client';
import { subjectLabel, SUBJECTS } from '@/lib/site';
import { examContentHash } from '@/lib/exam-revision';
import { cn, relativeTime } from '@/lib/utils';
import { Dropdown } from '@/components/ui/dropdown';
import { AppFrame } from '@/components/shell/app-frame';
import { ShellHeader } from '@/components/shell/app-shell';

const PINNED_STORAGE_KEY = 'sdt.pinnedDocs.v1';

const FOLDER_SUGGESTIONS = [
  'Giữa kỳ 1',
  'Cuối kỳ 1',
  'Giữa kỳ 2',
  'Cuối kỳ 2',
  'Ôn thi vào 10',
  'Ôn thi THPT',
];

const STARTER_THPT_2025_HTML =
  '<h1>ĐỀ KIỂM TRA ĐỊNH KÌ – MẪU CHUẨN THPT 2025</h1><p style="text-align:center"><b>Môn: Toán – Lớp 12</b> · Thời gian làm bài: 90 phút</p><h3>PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn</h3><p class="doc-question"><b>Câu 1.</b> Cho hàm số $y = x^3 - 3x + 2$. Giá trị cực đại của hàm số bằng</p><div class="doc-grid"><div class="doc-grid-cell"><p>A. 4.</p></div><div class="doc-grid-cell"><p>B. 0.</p></div><div class="doc-grid-cell"><p>C. 2.</p></div><div class="doc-grid-cell"><p>D. −1.</p></div></div><h3>PHẦN II. Câu trắc nghiệm đúng sai</h3><p class="doc-question"><b>Câu 1.</b> Cho hàm số $f(x) = \\dfrac{2x - 1}{x + 1}$. Xét tính đúng sai của các mệnh đề sau:</p><p>a) Tập xác định của hàm số là $D = \\mathbb{R} \\setminus \\{-1\\}$.</p><p>b) Đạo hàm $f\'(x) = \\dfrac{3}{(x + 1)^2} > 0$ với mọi $x \\ne -1$.</p><p>c) Đồ thị hàm số có tiệm cận ngang $y = -1$.</p><p>d) Giá trị lớn nhất của hàm số trên đoạn $[0; 2]$ bằng $1$.</p><h3>PHẦN III. Câu trắc nghiệm trả lời ngắn</h3><p class="doc-question"><b>Câu 1.</b> Tính tích phân $I = \\int_{0}^{1} (3x^2 + 2x)\\,dx$.</p><h3>PHẦN IV. Tự luận</h3><p class="doc-question"><b>Câu 1.</b> (2,0 điểm) Giải phương trình $\\log_2(x - 1) + \\log_2(x + 1) = 3$.</p>';

const CUSTOM_SUBJECT_SUGGESTIONS = [
  ...SUBJECTS.map((s) => s.label),
  'Giải tích / Toán cao cấp',
  'Xác suất thống kê',
  'Kinh tế vi mô',
  'Lập trình / Khoa học máy tính',
  'Luyện thi IELTS / TOEIC',
  'Quản trị kinh doanh',
];

type SortOrder = 'updated-desc' | 'updated-asc' | 'title-asc';

function countExamQuestionsQuick(html: string): number {
  if (!html) return 0;
  const plain = html.replace(/<[^>]+>/g, '\n');
  const matches = plain.match(/(?:^|\n)\s*(?:Câu|Bài|Question)\s+\d+\b/gi);
  if (matches && matches.length > 0) return matches.length;
  return (html.match(/class="[^"]*\bdoc-question\b/gi) ?? []).length;
}

export function MyExams() {
  const { user, openDialog } = useAuth();
  const router = useRouter();
  const { docs, ready, create, update, duplicate, remove } = useDocs();
  const [query, setQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('updated-desc');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [customFolders, setCustomFolders] = useState<string[]>([]);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renamingFolder, setRenamingFolder] = useState<{ from: string; to: string } | null>(null);
  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState<string | null>(null);
  const [folderTarget, setFolderTarget] = useState<{ ids: string[]; label: string; folder: string } | null>(null);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; title: string } | null>(null);
  const [importingDocx, setImportingDocx] = useState(false);
  const [importError, setImportError] = useState('');
  const docxInputRef = useRef<HTMLInputElement>(null);
  const migratedPinsRef = useRef(false);

  // One-time migration of legacy browser-only localStorage pins into DB-synced `doc.pinned`.
  useEffect(() => {
    if (!ready || migratedPinsRef.current) return;
    migratedPinsRef.current = true;
    try {
      const raw = window.localStorage.getItem(PINNED_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      const legacyIds = parsed.filter((x): x is string => typeof x === 'string');
      let migratedAny = false;
      for (const id of legacyIds) {
        const match = docs.find((d) => d.id === id);
        if (match && !match.pinned) {
          update(id, { pinned: true });
          migratedAny = true;
        }
      }
      if (migratedAny || legacyIds.length > 0) {
        window.localStorage.removeItem(PINNED_STORAGE_KEY);
      }
    } catch {
      /* ignore storage errors */
    }
  }, [ready, docs, update]);

  const togglePin = (doc: ExamDoc) => {
    update(doc.id, { pinned: !doc.pinned });
  };

  const exams = useMemo(() => {
    return docs
      .filter((doc) => doc.kind !== 'answer-key')
      .slice()
      .sort((a, b) => {
        const pa = a.pinned ? 1 : 0;
        const pb = b.pinned ? 1 : 0;
        if (pa !== pb) return pb - pa;
        if (sortOrder === 'updated-asc') return a.updatedAt > b.updatedAt ? 1 : -1;
        if (sortOrder === 'title-asc') return a.title.localeCompare(b.title, 'vi');
        return a.updatedAt < b.updatedAt ? 1 : -1;
      });
  }, [docs, sortOrder]);

  const availableFolders = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of customFolders) {
      if (f.trim()) counts.set(f.trim(), 0);
    }
    let unfiledCount = 0;
    for (const d of exams) {
      const folder = (d.folder ?? '').trim();
      if (folder) {
        counts.set(folder, (counts.get(folder) ?? 0) + 1);
      } else {
        unfiledCount += 1;
      }
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi'));
    return { entries: sorted, unfiledCount };
  }, [exams, customFolders]);

  const dynamicFilters = useMemo(() => {
    const pinnedCount = exams.filter((d) => Boolean(d.pinned)).length;
    const subjectCounts = new Map<string, number>();
    let uncategorizedCount = 0;

    for (const d of exams) {
      const label = subjectLabel(d.subject);
      if (!label) {
        uncategorizedCount += 1;
      } else {
        subjectCounts.set(label, (subjectCounts.get(label) ?? 0) + 1);
      }
    }

    const pills: Array<{ id: string; label: string; count: number }> = [
      { id: 'all', label: 'Tất cả', count: exams.length },
    ];
    if (pinnedCount > 0) {
      pills.push({ id: 'pinned', label: '★ Đã ghim', count: pinnedCount });
    }
    const sortedSubjects = Array.from(subjectCounts.entries()).sort((a, b) => b[1] - a[1]);
    for (const [label, count] of sortedSubjects) {
      pills.push({ id: `subj:${label}`, label, count });
    }
    if (uncategorizedCount > 0 && sortedSubjects.length > 0) {
      pills.push({ id: 'uncategorized', label: 'Chưa gắn môn', count: uncategorizedCount });
    }
    return pills;
  }, [exams]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exams.filter((d) => {
      const label = subjectLabel(d.subject);
      const folder = (d.folder ?? '').trim();
      if (q && !`${d.title} ${label} ${folder}`.toLowerCase().includes(q)) return false;
      if (folderFilter === 'unfiled' && folder) return false;
      if (folderFilter.startsWith('folder:') && folder !== folderFilter.slice(7)) return false;
      if (subjectFilter === 'pinned') return Boolean(d.pinned);
      if (subjectFilter === 'uncategorized') return !label;
      if (subjectFilter.startsWith('subj:')) return label === subjectFilter.slice(5);
      return true;
    });
  }, [exams, query, subjectFilter, folderFilter]);

  const createFolder = () => {
    const trimmed = newFolderName.trim().slice(0, 120);
    if (!trimmed) return;
    setCustomFolders((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
    setFolderFilter(`folder:${trimmed}`);
    setNewFolderName('');
    setNewFolderOpen(false);
  };

  const activeFolderName = folderFilter.startsWith('folder:') ? folderFilter.slice(7) : null;

  const commitRenameFolder = () => {
    if (!renamingFolder) return;
    const from = renamingFolder.from;
    const to = renamingFolder.to.trim().slice(0, 120);
    setRenamingFolder(null);
    if (!to || to === from) return;
    for (const d of exams) {
      if ((d.folder ?? '').trim() === from) {
        update(d.id, { folder: to });
      }
    }
    setCustomFolders((prev) => Array.from(new Set(prev.map((f) => (f === from ? to : f)))));
    setFolderFilter(`folder:${to}`);
  };

  const deleteActiveFolder = (folderName: string) => {
    for (const d of exams) {
      if ((d.folder ?? '').trim() === folderName) {
        update(d.id, { folder: undefined });
      }
    }
    setCustomFolders((prev) => prev.filter((f) => f !== folderName));
    setConfirmDeleteFolder(null);
    setFolderFilter('all');
  };

  const openDocxPicker = () => {
    if (!user) {
      openDialog('Đăng nhập để nhập tệp Word (.docx)');
      return;
    }
    docxInputRef.current?.click();
  };

  const toggleChecked = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selected = exams.find((doc) => doc.id === selectedId) ?? null;

  const newDoc = () => {
    if (!user) {
      openDialog('Đăng nhập để soạn đề mới');
      return;
    }
    const id = create();
    router.push(`/doc/${id}`);
  };

  const createStarterSample = () => {
    if (!user) {
      openDialog('Đăng nhập để tạo đề mẫu');
      return;
    }
    const id = create({
      title: 'Đề mẫu Toán 12 chuẩn 4 phần THPT 2025',
      content: STARTER_THPT_2025_HTML,
      subject: 'toan',
      grade: 12,
    });
    router.push(`/doc/${id}`);
  };

  const handleDocxPicked = async (file: File) => {
    if (!user) {
      openDialog('Đăng nhập để nhập tệp Word (.docx)');
      return;
    }
    setImportingDocx(true);
    setImportError('');
    try {
      const imported = await importDocxFile(file);
      if (imported.warnings?.length) {
        try {
          window.sessionStorage.setItem('sdt.importWarnings', JSON.stringify(imported.warnings));
        } catch {
          /* ignore */
        }
      }
      const id = create({
        title: imported.title,
        content: imported.html,
        subject: '',
      });
      router.push(`/doc/${id}`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Không đọc được tệp Word (.docx).');
    } finally {
      setImportingDocx(false);
    }
  };

  const exportHtml = (id: string, title: string) => {
    const doc = docs.find((d) => d.id === id);
    if (!doc) return;
    const blob = new Blob(
      [
        `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>body{font-family:'Times New Roman',serif;width:21cm;margin:0;padding:2cm}</style></head><body>${doc.content}</body></html>`,
      ],
      { type: 'text/html' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[^\p{L}\p{N}\s-]/gu, '').trim() || 'de-thi'}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const aside = <DocDetails doc={selected} onClose={() => setSelectedId(null)} />;

  return (
    <AppFrame aside={aside} asideTitle="Thông tin đề" asideIcon={<FileText className="size-4" />}>
      <ShellHeader title="Đề thi của tôi" subtitle={`${exams.length} đề đã lưu`} />

      <input
        ref={docxInputRef}
        type="file"
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleDocxPicked(f);
        }}
      />

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-3 py-5 sm:px-6 sm:py-7">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[13.5px] text-ink-3">
                Quản lý đề gốc, trang đáp án và khởi tạo nhanh từ Word hoặc AI.
              </p>
              {!user ? (
                <p className="mt-1 text-[12.5px] text-ink-3">
                  Đăng nhập để đồng bộ kho đề vào tài khoản.
                </p>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={importingDocx}
                onClick={openDocxPicker}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[12.5px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-50"
              >
                {importingDocx ? (
                  <Loader2 className="size-3.5 animate-spin text-accent" />
                ) : (
                  <FileUp className="size-3.5 text-accent" />
                )}
                Nhập Word (.docx)
              </button>
              <button
                type="button"
                onClick={newDoc}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-accent-hover"
              >
                <Plus className="size-4" /> Đề mới
              </button>
            </div>
          </header>

          {importError ? (
            <p
              role="alert"
              className="mt-3 rounded-md bg-danger-soft px-3 py-2 text-[12.5px] text-danger"
            >
              {importError}
            </p>
          ) : null}

          {/* Search + Jenni Subject/Pin Filter Bar */}
          <div className="mt-5 space-y-2.5">
            <div role="search" className="flex flex-col gap-2 sm:flex-row">
              <label className="relative block flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-4"
                  aria-hidden
                />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Tìm đề của tôi"
                  placeholder="Tìm nhanh theo tên đề…"
                  className="h-9.5 w-full rounded-md border border-line bg-surface-2 pr-3 pl-9 text-[13.5px] outline-none transition-colors placeholder:text-ink-4 focus:border-accent focus:bg-surface"
                />
              </label>
              <select
                aria-label="Sắp xếp đề thi"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                className="h-9.5 shrink-0 rounded-md border border-line bg-surface-2 px-2.5 text-[12.5px] font-medium text-ink-2 outline-none focus:border-accent focus:bg-surface"
              >
                <option value="updated-desc">Mới sửa nhất</option>
                <option value="updated-asc">Cũ nhất</option>
                <option value="title-asc">Tên A → Z</option>
              </select>
            </div>

            {/* Folders / Exam Categories Bar */}
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Thư mục đề thi">
              <button
                type="button"
                aria-pressed={folderFilter === 'all'}
                onClick={() => setFolderFilter('all')}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition-colors',
                  folderFilter === 'all'
                    ? 'border-accent/40 bg-accent-soft text-accent'
                    : 'border-line bg-surface text-ink-3 hover:bg-surface-2 hover:text-ink',
                )}
              >
                <Folder className="size-3.5" aria-hidden />
                <span>Tất cả thư mục</span>
              </button>
              {availableFolders.entries.map(([folderName, count]) => {
                const active = folderFilter === `folder:${folderName}`;
                return (
                  <button
                    key={folderName}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFolderFilter(active ? 'all' : `folder:${folderName}`)}
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition-colors',
                      active
                        ? 'border-accent/40 bg-accent-soft text-accent'
                        : 'border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink',
                    )}
                  >
                    <Folder className="size-3.5" aria-hidden />
                    <span>{folderName}</span>
                    <span className="text-[10.5px] opacity-75 tabular-nums">{count}</span>
                  </button>
                );
              })}
              {availableFolders.entries.length > 0 && availableFolders.unfiledCount > 0 ? (
                <button
                  type="button"
                  aria-pressed={folderFilter === 'unfiled'}
                  onClick={() => setFolderFilter(folderFilter === 'unfiled' ? 'all' : 'unfiled')}
                  className={cn(
                    'inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[12px] font-medium transition-colors',
                    folderFilter === 'unfiled'
                      ? 'border-accent/40 bg-accent-soft text-accent'
                      : 'border-line bg-surface text-ink-3 hover:bg-surface-2 hover:text-ink',
                  )}
                >
                  <span>Chưa phân thư mục</span>
                  <span className="text-[10.5px] opacity-75 tabular-nums">
                    {availableFolders.unfiledCount}
                  </span>
                </button>
              ) : null}
              {newFolderOpen ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    createFolder();
                  }}
                  className="inline-flex items-center gap-1"
                >
                  <input
                    autoFocus
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    list="exam-folder-suggestions"
                    placeholder="VD: Giữa kỳ 1…"
                    aria-label="Tên thư mục mới"
                    className="h-7 w-36 rounded-md border border-accent bg-surface px-2 text-[12px] text-ink outline-none"
                  />
                  <button
                    type="submit"
                    className="h-7 rounded-md bg-accent px-2 text-[11.5px] font-semibold text-white hover:bg-accent-hover"
                  >
                    Lưu
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNewFolderOpen(false);
                      setNewFolderName('');
                    }}
                    aria-label="Huỷ tạo thư mục"
                    className="grid size-7 place-items-center rounded-md text-ink-4 hover:bg-surface-2 hover:text-ink"
                  >
                    <X className="size-3.5" />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setNewFolderOpen(true)}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-dashed border-line-strong px-2.5 text-[12px] font-medium text-ink-3 transition-colors hover:border-accent/50 hover:bg-surface-2 hover:text-accent"
                >
                  <FolderPlus className="size-3.5" aria-hidden />
                  <span>Thư mục mới</span>
                </button>
              )}
              <datalist id="exam-folder-suggestions">
                {FOLDER_SUGGESTIONS.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>

            {activeFolderName ? (
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-surface-2 px-2.5 py-1.5 text-[12px]">
                <Folder className="size-3.5 text-accent" aria-hidden />
                {renamingFolder && renamingFolder.from === activeFolderName ? (
                  <form
                    className="inline-flex items-center gap-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitRenameFolder();
                    }}
                  >
                    <input
                      autoFocus
                      value={renamingFolder.to}
                      onChange={(e) =>
                        setRenamingFolder((prev) => (prev ? { ...prev, to: e.target.value } : null))
                      }
                      aria-label="Tên mới cho thư mục"
                      className="h-6.5 w-44 rounded-sm border border-accent bg-surface px-2 text-[12px] text-ink outline-none"
                    />
                    <button
                      type="submit"
                      className="h-6.5 rounded-sm bg-accent px-2 text-[11px] font-semibold text-white"
                    >
                      Lưu
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingFolder(null)}
                      className="h-6.5 rounded-sm px-1.5 text-[11px] text-ink-3 hover:bg-surface-3"
                    >
                      Huỷ
                    </button>
                  </form>
                ) : (
                  <span className="font-medium text-ink">Thư mục: {activeFolderName}</span>
                )}
                <div className="ml-auto flex items-center gap-1.5">
                  {confirmDeleteFolder === activeFolderName ? (
                    <>
                      <span className="text-[11.5px] text-ink-3">Bỏ thư mục (giữ nguyên các đề)?</span>
                      <button
                        type="button"
                        onClick={() => deleteActiveFolder(activeFolderName)}
                        className="h-6 rounded-sm bg-danger px-2 text-[11px] font-semibold text-white"
                      >
                        Xác nhận
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteFolder(null)}
                        className="h-6 rounded-sm px-1.5 text-[11px] text-ink-3 hover:bg-surface-3"
                      >
                        Huỷ
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setRenamingFolder({ from: activeFolderName, to: activeFolderName })
                        }
                        className="inline-flex h-6 items-center gap-1 rounded-sm px-2 text-[11.5px] text-ink-2 hover:bg-surface-3 hover:text-ink"
                      >
                        <Pencil className="size-3" /> Đổi tên
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteFolder(activeFolderName)}
                        className="inline-flex h-6 items-center gap-1 rounded-sm px-2 text-[11.5px] text-danger hover:bg-danger-soft"
                      >
                        <Trash2 className="size-3" /> Xoá thư mục
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : null}

            {exams.length > 0 && dynamicFilters.length > 1 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {dynamicFilters.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={subjectFilter === f.id}
                    onClick={() => setSubjectFilter(f.id)}
                    className={cn(
                      'inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium transition-colors',
                      subjectFilter === f.id
                        ? 'bg-accent text-white'
                        : 'bg-surface-2 text-ink-3 hover:bg-surface-3 hover:text-ink',
                    )}
                  >
                    <span>{f.label}</span>
                    <span
                      className={cn(
                        'text-[10.5px] tabular-nums',
                        subjectFilter === f.id ? 'text-white/80' : 'text-ink-4',
                      )}
                    >
                      {f.count}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {!ready ? (
            <p className="py-14 text-center text-[13px] text-ink-4">Đang tải…</p>
          ) : filtered.length === 0 ? (
            <div className="mt-6 rounded-lg border border-dashed border-line-strong bg-surface-2 px-4 py-12 text-center">
              <p className="text-[14.5px] font-semibold text-ink">
                {exams.length === 0 ? 'Chưa có đề nào trong tài khoản' : 'Không có đề phù hợp bộ lọc'}
              </p>
              <p className="mt-1 text-[13px] text-ink-3">
                {exams.length === 0
                  ? 'Bắt đầu ngay từ đề mẫu 4 phần THPT 2025, tải tệp Word sẵn có hoặc mở trang trắng cùng AI.'
                  : 'Thử xoá từ khoá tìm kiếm hoặc chuyển sang mục Tất cả.'}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {exams.length === 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={createStarterSample}
                      className="inline-flex h-8.5 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[12.5px] font-semibold text-white hover:bg-accent-hover"
                    >
                      <FileSpreadsheet className="size-3.5" /> Mở đề mẫu THPT 2025
                    </button>
                    <button
                      type="button"
                      onClick={openDocxPicker}
                      className="inline-flex h-8.5 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3 text-[12.5px] font-medium text-ink hover:bg-surface-3"
                    >
                      <FileUp className="size-3.5 text-accent" /> Nhập tệp Word (.docx)
                    </button>
                  </>
                ) : null}
                <Link
                  href="/exams"
                  className="inline-flex h-8.5 items-center rounded-md border border-line bg-surface px-3 text-[12.5px] font-medium text-ink-2 hover:bg-surface-3 hover:text-ink"
                >
                  Xem đề thi cộng đồng
                </Link>
              </div>
            </div>
          ) : (
            <>
              {checkedIds.size > 0 ? (
                <div className="mt-4 flex flex-wrap items-center gap-2 rounded-md border border-accent/40 bg-accent-soft px-3 py-2 text-[12px]">
                  <span className="font-semibold text-accent">Đã chọn {checkedIds.size} đề</span>
                  <button
                    type="button"
                    onClick={() => {
                      const allVisibleChecked = filtered.every((d) => checkedIds.has(d.id));
                      if (allVisibleChecked) setCheckedIds(new Set());
                      else setCheckedIds(new Set(filtered.map((d) => d.id)));
                    }}
                    className="rounded-sm px-2 py-0.5 text-ink-2 hover:bg-surface/70 hover:text-ink"
                  >
                    {filtered.every((d) => checkedIds.has(d.id)) ? 'Bỏ chọn tất cả' : 'Chọn tất cả đang hiện'}
                  </button>
                  <div className="ml-auto flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setFolderTarget({
                          ids: Array.from(checkedIds),
                          label: `${checkedIds.size} đề đã chọn`,
                          folder: '',
                        })
                      }
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-surface px-2.5 font-medium text-ink hover:bg-surface-2"
                    >
                      <Folder className="size-3.5 text-accent" /> Chuyển thư mục
                    </button>
                    {confirmBulkDelete ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            for (const id of checkedIds) remove(id);
                            if (selectedId && checkedIds.has(selectedId)) setSelectedId(null);
                            setCheckedIds(new Set());
                            setConfirmBulkDelete(false);
                          }}
                          className="h-7 rounded-md bg-danger px-2.5 font-semibold text-white"
                        >
                          Xác nhận xoá {checkedIds.size} đề
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmBulkDelete(false)}
                          className="h-7 rounded-md px-2 text-ink-2 hover:bg-surface/70"
                        >
                          Huỷ
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmBulkDelete(true)}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-danger/30 bg-surface px-2.5 font-medium text-danger hover:bg-danger-soft"
                      >
                        <Trash2 className="size-3.5" /> Xoá đã chọn
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Huỷ chọn"
                      onClick={() => {
                        setCheckedIds(new Set());
                        setConfirmBulkDelete(false);
                      }}
                      className="grid size-7 place-items-center rounded-md text-ink-3 hover:bg-surface/70 hover:text-ink"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                </div>
              ) : null}
              <ul className="mt-4 space-y-1">
              {filtered.map((doc) => {
                const isPinned = Boolean(doc.pinned);
                const isChecked = checkedIds.has(doc.id);
                const qCount = countExamQuestionsQuick(doc.content);
                return (
                  <li key={doc.id}>
                    <div
                      className={cn(
                        'group relative flex items-center gap-3 rounded-md border p-2.5 transition-colors',
                        isChecked
                          ? 'border-accent/50 bg-accent-soft/40'
                          : selectedId === doc.id
                            ? 'border-line-strong bg-surface shadow-[var(--shadow-xs)]'
                            : 'border-transparent hover:border-line hover:bg-surface-2',
                      )}
                    >
                      <Link
                        href={`/doc/${doc.id}`}
                        aria-label={`Mở đề ${doc.title}`}
                        className="absolute inset-0 rounded-md"
                      />
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleChecked(doc.id)}
                        aria-label={`Chọn ${doc.title}`}
                        className={cn(
                          'relative z-10 size-4 shrink-0 cursor-pointer accent-accent transition-opacity',
                          checkedIds.size > 0 || isChecked
                            ? 'opacity-100'
                            : 'max-sm:opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100',
                        )}
                      />
                      <div className="pointer-events-none flex min-w-0 flex-1 items-center gap-3 text-left">
                        <span className="grid size-9 shrink-0 place-items-center rounded-md border border-line bg-surface-2 text-ink-3">
                          <FileText className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-[13.5px] font-medium text-ink">
                              {doc.title}
                            </span>
                            {isPinned ? (
                              <span className="shrink-0 rounded-sm bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                                Ghim
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-ink-3">
                            {doc.folder ? (
                              <span className="inline-flex items-center gap-1 rounded-sm bg-accent-soft/70 px-1.5 py-0.5 font-medium text-accent">
                                <Folder className="size-3" aria-hidden />
                                {doc.folder}
                              </span>
                            ) : null}
                            {subjectLabel(doc.subject) ? (
                              <span className="rounded-sm bg-surface-3 px-1.5 py-0.5 font-medium text-ink-2">
                                {subjectLabel(doc.subject)}
                              </span>
                            ) : null}
                            {doc.grade ? (
                              <span className="rounded-sm bg-surface-3 px-1.5 py-0.5 font-medium text-ink-2">
                                Lớp {doc.grade}
                              </span>
                            ) : null}
                            {qCount > 0 ? (
                              <span className="rounded-sm bg-surface-3 px-1.5 py-0.5 font-medium text-ink-2 tabular-nums">
                                {qCount} câu
                              </span>
                            ) : null}
                            <span>sửa {relativeTime(doc.updatedAt)}</span>
                            <span>
                              {doc.contentStatus === 'preview'
                                ? 'Bản xem trước'
                                : (() => {
                                    const key = docs.find((k) => k.parentId === doc.id);
                                    return !key
                                      ? 'Chưa có đáp án'
                                      : !key.sourceContentHash
                                        ? 'Barem cần kiểm tra'
                                        : key.sourceContentHash !== examContentHash(doc.content)
                                          ? 'Barem cần cập nhật'
                                          : 'Đã có đáp án & barem';
                                  })()}
                            </span>
                          </span>
                        </span>
                      </div>

                      <div className="relative z-10 flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-label={isPinned ? `Bỏ ghim ${doc.title}` : `Ghim ${doc.title}`}
                          title={isPinned ? 'Bỏ ghim đề này' : 'Ghim đề lên đầu'}
                          onClick={() => togglePin(doc)}
                          className={cn(
                            'grid size-7 place-items-center rounded-md transition-colors',
                            isPinned
                              ? 'text-accent hover:bg-accent-soft'
                              : 'text-ink-4 max-sm:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-surface-3 hover:text-ink',
                          )}
                        >
                          <Star className={cn('size-3.5', isPinned && 'fill-current')} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedId(doc.id === selectedId ? null : doc.id)}
                          aria-pressed={selectedId === doc.id}
                          aria-label={`Xem chi tiết ${doc.title}`}
                          className={cn(
                            'inline-flex h-8 items-center rounded-md border px-2.5 text-[12.5px] font-medium',
                            selectedId === doc.id
                              ? 'border-line-strong bg-accent-soft text-accent'
                              : 'border-transparent text-ink-3 hover:bg-surface-3 hover:text-ink',
                          )}
                        >
                          {selectedId === doc.id ? 'Đang xem' : 'Chi tiết'}
                        </button>
                        <Dropdown
                          align="end"
                          className="w-[210px]"
                          trigger={({ toggle }) => (
                            <button
                              type="button"
                              aria-label="Thao tác khác"
                              onClick={toggle}
                              className="grid size-8 place-items-center rounded-md text-ink-3 hover:bg-surface-3 hover:text-ink"
                            >
                              <MoreHorizontal className="size-4" />
                            </button>
                          )}
                        >
                          {(close) => (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setFolderTarget({ ids: [doc.id], label: doc.title, folder: doc.folder ?? '' });
                                  close();
                                }}
                                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13.5px] hover:bg-surface-3"
                              >
                                <Folder className="size-4 text-ink-3" /> Chuyển thư mục…
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  duplicate(doc.id);
                                  close();
                                }}
                                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13.5px] hover:bg-surface-3"
                              >
                                <Copy className="size-4 text-ink-3" /> Nhân bản
                              </button>
                              {doc.contentStatus !== 'preview' ? (
                                <Link
                                  href={`/grading/new?examId=${encodeURIComponent(doc.id)}`}
                                  onClick={close}
                                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13.5px] hover:bg-surface-3"
                                >
                                  <ClipboardCheck className="size-4 text-ink-3" /> Tạo đợt chấm
                                </Link>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => {
                                  void downloadDocx({
                                    title: doc.title,
                                    html: doc.content,
                                    settings: loadDocSettings(doc.id),
                                  }).catch((err) =>
                                    setImportError(
                                      err instanceof Error
                                        ? err.message
                                        : 'Không xuất được tệp Word (.docx).',
                                    ),
                                  );
                                  close();
                                }}
                                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13.5px] hover:bg-surface-3"
                              >
                                <FileDown className="size-4 text-ink-3" /> Xuất Word (.docx)
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  exportHtml(doc.id, doc.title);
                                  close();
                                }}
                                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13.5px] hover:bg-surface-3"
                              >
                                <FileText className="size-4 text-ink-3" /> Xuất HTML
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDelete({ id: doc.id, title: doc.title });
                                  close();
                                }}
                                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13.5px] text-danger hover:bg-danger-soft"
                              >
                                <Trash2 className="size-4" /> Xoá
                              </button>
                            </>
                          )}
                        </Dropdown>
                      </div>
                    </div>
                  </li>
                );
              })}
              </ul>
            </>
          )}
        </div>
      </div>
      {selected ? (
        <div
          className="fixed inset-0 z-50 flex items-end bg-ink/30 lg:hidden"
          onClick={() => setSelectedId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Thông tin đề"
            className="max-h-[85dvh] w-full overflow-y-auto bg-surface"
            onClick={(event) => event.stopPropagation()}
          >
            {aside}
          </div>
        </div>
      ) : null}

      {folderTarget ? (
        <Dialog
          open
          onClose={() => setFolderTarget(null)}
          labelledBy="doc-folder-title"
          className="max-w-sm p-5"
        >
          <h2 id="doc-folder-title" className="text-base font-semibold text-ink">
            Chuyển thư mục đề thi
          </h2>
          <p className="mt-1 truncate text-xs text-ink-3">{folderTarget.label}</p>
          <form
            className="mt-3 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const nextFolder = folderTarget.folder.trim().slice(0, 120);
              for (const id of folderTarget.ids) {
                update(id, { folder: nextFolder || undefined });
              }
              if (nextFolder) {
                setCustomFolders((prev) => (prev.includes(nextFolder) ? prev : [...prev, nextFolder]));
              }
              if (folderTarget.ids.length > 1) setCheckedIds(new Set());
              setFolderTarget(null);
            }}
          >
            <label className="block text-xs font-medium text-ink-2">
              Tên thư mục (để trống nếu muốn bỏ khỏi thư mục)
              <input
                autoFocus
                value={folderTarget.folder}
                onChange={(e) =>
                  setFolderTarget((prev) => (prev ? { ...prev, folder: e.target.value } : null))
                }
                placeholder="VD: Giữa kỳ 1, Ôn thi vào 10…"
                className="mt-1.5 h-9 w-full rounded-md border border-line bg-surface px-2.5 text-sm text-ink outline-none focus:border-accent"
              />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {Array.from(
                new Set([...availableFolders.entries.map(([name]) => name), ...FOLDER_SUGGESTIONS]),
              ).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    setFolderTarget((prev) => (prev ? { ...prev, folder: preset } : null))
                  }
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium transition-colors',
                    folderTarget.folder.trim() === preset
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-line bg-surface-2 text-ink-2 hover:bg-surface-3',
                  )}
                >
                  {preset}
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" size="sm" type="button" onClick={() => setFolderTarget(null)}>
                Huỷ
              </Button>
              <Button variant="blue" size="sm" type="submit">
                Lưu thư mục
              </Button>
            </div>
          </form>
        </Dialog>
      ) : null}

      {confirmDelete ? (
        <Dialog
          open
          onClose={() => setConfirmDelete(null)}
          labelledBy="doc-del-title"
          className="max-w-sm p-5"
        >
          <h2 id="doc-del-title" className="text-base font-semibold text-ink">
            Xoá đề thi
          </h2>
          <p className="mt-2 text-sm text-ink-2">
            Bạn có chắc muốn xoá <strong>{confirmDelete.title}</strong> và các trang đáp án đi kèm?
            Các đợt chấm lịch sử vẫn được giữ nguyên.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(null)}>
              Huỷ
            </Button>
            <Button
              variant="blue"
              size="sm"
              onClick={() => {
                remove(confirmDelete.id);
                if (selectedId === confirmDelete.id) setSelectedId(null);
                setConfirmDelete(null);
              }}
            >
              Xoá đề
            </Button>
          </div>
        </Dialog>
      ) : null}
    </AppFrame>
  );
}

/** Right-hand pane: the document picked in the list. */
function DocDetails({ doc, onClose }: { doc: ExamDoc | null; onClose: () => void }) {
  const { update } = useDocs();
  const [history, setHistory] = useState<SessionSummary[]>([]);
  const [historyError, setHistoryError] = useState('');
  useEffect(() => {
    let active = true;
    setHistory([]);
    setHistoryError('');
    if (doc)
      gradingApi
        .get<{ sessions: SessionSummary[] }>(
          `/api/grading/sessions?examId=${encodeURIComponent(doc.id)}`,
        )
        .then((data) => {
          if (active) setHistory(data.sessions);
        })
        .catch(() => {
          if (active) setHistoryError('Không tải được lịch sử chấm.');
        });
    return () => {
      active = false;
    };
  }, [doc?.id]);
  if (!doc) {
    return (
      <div className="p-4">
        <div className="rounded-md border border-dashed border-line-strong bg-surface p-4 text-center">
          <FileText className="mx-auto size-5 text-ink-4" aria-hidden />
          <p className="mt-2 text-[13px] font-medium text-ink">Chưa chọn đề nào</p>
          <p className="mt-1 text-[12px] text-ink-3">Chọn một đề để xem chi tiết.</p>
        </div>
      </div>
    );
  }

  const rows: Array<[string, string]> = [
    ['Thư mục', doc.folder?.trim() || 'Chưa phân loại'],
    ['Môn / Học phần', subjectLabel(doc.subject) || 'Chưa gắn môn'],
    ['Khối / Cấp độ', doc.grade ? `Lớp ${doc.grade}` : 'Không phân khối'],
    ['Cập nhật', relativeTime(doc.updatedAt)],
    ['Tạo lúc', new Date(doc.createdAt).toLocaleDateString('vi-VN')],
    ['Loại', doc.kind === 'answer-key' ? 'Trang đáp án' : 'Đề thi'],
  ];

  return (
    <div className="space-y-3 p-3">
      <section className="rounded-md border border-line bg-surface p-3.5">
        <div className="flex items-start gap-2">
          <p className="min-w-0 flex-1 text-[13.5px] leading-snug font-semibold text-ink">
            {doc.title}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Bỏ chọn"
            className="grid size-6 shrink-0 place-items-center rounded-md text-ink-4 hover:bg-surface-3 hover:text-ink"
          >
            <X className="size-3.5" />
          </button>
        </div>

        <dl className="mt-3 space-y-1.5">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-3">
              <dt className="shrink-0 text-[12px] text-ink-3">{label}</dt>
              <dd className="min-w-0 truncate text-right text-[12.5px] font-medium text-ink">
                {value}
              </dd>
            </div>
          ))}
        </dl>

        <details className="mt-3 border-t border-line pt-2">
          <summary className="cursor-pointer text-sm">Sửa thư mục, môn &amp; khối</summary>
          <label className="mt-2 block text-xs">
            Thư mục / Đợt thi
            <input
              aria-label="Thư mục của đề"
              list="exam-folder-suggestions"
              value={doc.folder ?? ''}
              onChange={(event) => {
                const raw = event.target.value.slice(0, 120);
                update(doc.id, { folder: raw.trim() ? raw : undefined });
              }}
              placeholder="VD: Giữa kỳ 1, Ôn thi vào 10…"
              className="mt-1 h-9 w-full rounded-md border border-line bg-surface px-2.5 text-ink outline-none focus:border-accent"
            />
          </label>
          <label className="mt-2 block text-xs">
            Môn học / Học phần (chọn hoặc tự nhập)
            <input
              aria-label="Môn học của đề"
              list="doc-custom-subject-list"
              value={subjectLabel(doc.subject)}
              onChange={(event) => {
                const raw = event.target.value;
                const matched = SUBJECTS.find((s) => s.label.toLowerCase() === raw.trim().toLowerCase());
                update(doc.id, { subject: matched ? matched.id : raw });
              }}
              placeholder="VD: Toán, Kinh tế vi mô, IELTS…"
              className="mt-1 h-9 w-full rounded-md border border-line bg-surface px-2.5 text-ink outline-none focus:border-accent"
            />
            <datalist id="doc-custom-subject-list">
              {CUSTOM_SUBJECT_SUGGESTIONS.map((label) => (
                <option key={label} value={label} />
              ))}
            </datalist>
          </label>
          <label className="mt-2 block text-xs">
            Khối lớp (nếu là phổ thông)
            <select
              aria-label="Khối lớp của đề"
              value={doc.grade ?? ''}
              onChange={(event) =>
                update(doc.id, { grade: event.target.value ? Number(event.target.value) : null })
              }
              className="mt-1 h-9 w-full rounded-md border border-line bg-surface px-2"
            >
              <option value="">Không phân khối (ĐH / Cao đẳng / Tự do)</option>
              {Array.from({ length: 12 }, (_, index) => (
                <option key={index + 1} value={index + 1}>
                  Lớp {index + 1}
                </option>
              ))}
            </select>
          </label>
        </details>
        <Link
          href={`/doc/${doc.id}`}
          className="mt-3.5 flex h-8 items-center justify-center gap-1.5 rounded-md bg-accent text-[12.5px] font-semibold text-white transition-colors hover:bg-accent-hover"
        >
          Mở trong trình soạn
        </Link>
        {doc.contentStatus !== 'preview' ? (
          <Link
            href={`/grading/new?examId=${encodeURIComponent(doc.id)}`}
            className="mt-2 flex h-8 items-center justify-center rounded-md border border-line text-sm font-medium"
          >
            Chấm đề này
          </Link>
        ) : (
          <p className="mt-2 text-xs text-warn">
            Bổ sung toàn bộ đề trong trình soạn trước khi chấm.
          </p>
        )}
      </section>

      <section className="rounded-md border border-line bg-surface p-3.5">
        <p className="text-sm font-medium">Các đợt đã dùng đề này</p>
        {historyError ? (
          <p className="mt-2 text-xs text-warn">{historyError}</p>
        ) : history.length ? (
          <ul className="mt-2 space-y-2">
            {history.map((item) => (
              <li key={item.id}>
                <Link className="text-sm underline" href={`/grading/${item.id}`}>
                  {item.className || item.title}
                </Link>
                <p className="text-xs text-ink-3">
                  {new Date(item.createdAt).toLocaleDateString('vi-VN')} · {item.confirmedCount}/
                  {item.submissionCount} bài đã duyệt
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-ink-3">Chưa có đợt chấm liên kết.</p>
        )}
        <p className="mt-1.5 text-[12px] leading-relaxed text-ink-3">
          Đề đã có đáp án thì trang barem nằm riêng, in cho học sinh không bị lộ đáp án.
        </p>
      </section>
    </div>
  );
}
