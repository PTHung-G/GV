'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  Eye,
  FilePlus2,
  FileText,
  FileUp,
  Folder,
  FolderKanban,
  Gamepad2,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  ListTree,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { type LibraryFileItem } from './file-library-dialog';
import { buildOutline } from '@/lib/editor-model';
import { useDocs } from '@/lib/docs-store';
import { useAuth } from '@/lib/auth-context';
import { ThemeSwitcher } from '@/lib/theme-context';
import { basePath } from '@/lib/api-url';
import { sanitizeExamHtml } from '@/lib/html-sanitize';
import { renderMathInHtml } from '@/lib/math';
import {
  cognitiveLabel,
  curatedTypeLabel,
  renderCuratedQuestionHtml,
} from '@/lib/curated-bank/render';
import type {
  CuratedCatalog,
  CuratedQuestion,
  CuratedSubjectTree,
} from '@/lib/curated-bank/types';
import { sourceFragment } from '@/components/question-bank/source-snapshot';
import type { BankEnvelope, BankQuestion } from '@/lib/question-bank/types';
import { cn } from '@/lib/utils';
import { Dialog } from '@/components/ui/dialog';
import type { PickedBankNote } from './bank-picker-dialog';

const TEMPLATES: Array<{ title: string; hint: string; html: string }> = [
  {
    title: 'Đề chuẩn Sở GD&ĐT / THPT 2025 (4 phần)',
    hint: 'Quốc hiệu 2 cột · TN A–D · Đúng/Sai · Trả lời ngắn · Tự luận',
    html: `<div class="doc-header"><div class="doc-header-col"><p>SỞ GIÁO DỤC VÀ ĐÀO TẠO …</p><p><b>TRƯỜNG THPT …</b></p><p><i>ĐỀ CHÍNH THỨC</i></p></div><div class="doc-header-col"><p><b>ĐỀ KIỂM TRA ĐỊNH KỲ NĂM HỌC 2025 – 2026</b></p><p><b>Môn: TOÁN – Lớp 12</b></p><p><i>Thời gian làm bài: 90 phút, không kể thời gian phát đề</i></p></div></div><p><b>Họ và tên thí sinh:</b> ............................................ <b>Số báo danh:</b> .............. <span class="doc-boxed"><b>Mã đề: 101</b></span></p><h3>PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (3,0 điểm)</h3><p><i>Thí sinh trả lời từ Câu 1 đến Câu 12. Mỗi câu hỏi thí sinh chỉ chọn một phương án.</i></p><p class="doc-question"><b>Câu 1.</b> Nội dung câu hỏi trắc nghiệm…</p><div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> Phương án A.</p></div><div class="doc-grid-cell"><p><b>B.</b> Phương án B.</p></div><div class="doc-grid-cell"><p><b>C.</b> Phương án C.</p></div><div class="doc-grid-cell"><p><b>D.</b> Phương án D.</p></div></div><h3>PHẦN II. Câu trắc nghiệm đúng sai (4,0 điểm)</h3><p><i>Trong mỗi ý <b>a), b), c), d)</b> ở mỗi câu, thí sinh chọn đúng hoặc sai.</i></p><p class="doc-question"><b>Câu 1.</b> Cho hàm số $y = f(x)$…</p><div class="doc-tf-list"><p>a) Mệnh đề a.</p><p>b) Mệnh đề b.</p><p>c) Mệnh đề c.</p><p>d) Mệnh đề d.</p></div><h3>PHẦN III. Câu trắc nghiệm trả lời ngắn (1,5 điểm)</h3><p class="doc-question"><b>Câu 1.</b> Nội dung câu hỏi trả lời ngắn…</p><h3>PHẦN IV. Tự luận (1,5 điểm)</h3><p class="doc-question"><b>Câu 1 (1,5 điểm).</b> Nội dung bài toán tự luận…</p><p style="text-align:center"><b>—————— HẾT ——————</b></p><p style="text-align:center"><i>Thí sinh không được sử dụng tài liệu. Cán bộ coi thi không giải thích gì thêm.</i></p>`,
  },
  {
    title: 'Đề kiểm tra học kỳ THCS / THPT (90 phút)',
    hint: 'Khung trường chuẩn · Trắc nghiệm 3đ + Tự luận 7đ',
    html: `<div class="doc-header"><div class="doc-header-col"><p>UBND QUẬN/HUYỆN …</p><p><b>TRƯỜNG THCS …</b></p><p><i>ĐỀ CHÍNH THỨC</i></p></div><div class="doc-header-col"><p><b>ĐỀ KIỂM TRA CUỐI HỌC KỲ I NĂM HỌC 2025 – 2026</b></p><p><b>Môn: TOÁN – Lớp 9</b></p><p><i>Thời gian làm bài: 90 phút, không kể thời gian phát đề</i></p></div></div><p><b>Họ và tên học sinh:</b> .................................................................... <b>Lớp:</b> 9......</p><h3>PHẦN I. TRẮC NGHIỆM KHÁCH QUAN (3,0 điểm)</h3><p><i>Hãy chọn chữ cái đứng trước câu trả lời đúng nhất.</i></p><p class="doc-question"><b>Câu 1 (0,5 điểm).</b> …</p><div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> …</p></div><div class="doc-grid-cell"><p><b>B.</b> …</p></div><div class="doc-grid-cell"><p><b>C.</b> …</p></div><div class="doc-grid-cell"><p><b>D.</b> …</p></div></div><h3>PHẦN II. TỰ LUẬN (7,0 điểm)</h3><p class="doc-question"><b>Câu 1 (2,0 điểm).</b> …</p><p style="text-align:center"><b>—————— HẾT ——————</b></p>`,
  },
  {
    title: 'Đề trắc nghiệm 4 lựa chọn',
    hint: 'Câu hỏi kèm lưới đáp án A, B, C, D chuẩn in',
    html: `<h1>ĐỀ KIỂM TRA TRẮC NGHIỆM</h1><p style="text-align:center"><i>Thời gian làm bài: 45 phút</i></p><p class="doc-question"><b>Câu 1.</b> Nội dung câu hỏi</p><div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> …</p></div><div class="doc-grid-cell"><p><b>B.</b> …</p></div><div class="doc-grid-cell"><p><b>C.</b> …</p></div><div class="doc-grid-cell"><p><b>D.</b> …</p></div></div><p class="doc-question"><b>Câu 2.</b> Nội dung câu hỏi</p><div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> …</p></div><div class="doc-grid-cell"><p><b>B.</b> …</p></div><div class="doc-grid-cell"><p><b>C.</b> …</p></div><div class="doc-grid-cell"><p><b>D.</b> …</p></div></div>`,
  },
  {
    title: 'Đề kiểm tra 15 phút / Đánh giá thường xuyên',
    hint: 'Khung trường gọn · 5 câu trắc nghiệm + 1 câu tự luận',
    html: `<div class="doc-header"><div class="doc-header-col"><p>UBND QUẬN/HUYỆN …</p><p><b>TRƯỜNG THCS/THPT …</b></p></div><div class="doc-header-col"><p><b>KIỂM TRA THƯỜNG XUYÊN (15 PHÚT)</b></p><p><b>Môn: TOÁN</b></p></div></div><p><b>Họ và tên học sinh:</b> .................................................................... <b>Lớp:</b> ..........</p><h3>PHẦN I. TRẮC NGHIỆM (5,0 điểm)</h3><p class="doc-question"><b>Câu 1.</b> Nội dung câu hỏi…</p><div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> …</p></div><div class="doc-grid-cell"><p><b>B.</b> …</p></div><div class="doc-grid-cell"><p><b>C.</b> …</p></div><div class="doc-grid-cell"><p><b>D.</b> …</p></div></div><h3>PHẦN II. TỰ LUẬN (5,0 điểm)</h3><p class="doc-question"><b>Câu 1 (5,0 điểm).</b> Nội dung bài toán…</p><p style="text-align:center"><b>—————— HẾT ——————</b></p>`,
  },
];

type LeftTab = 'outline' | 'templates' | 'docs' | 'bank' | 'files';

const KEEP_UPPERCASE_TOKENS = new Set([
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'THCS',
  'THPT',
  'GD&ĐT',
  'GDĐT',
  'UBND',
  'TN',
  'TL',
]);

/** Softens ALL-CAPS Vietnamese exam headings into calm Notion-style sentence case. */
function formatNotionHeading(raw: string, opts?: { stripLeadingCau?: boolean }): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const letters = trimmed.replace(/[^a-zA-ZÀ-ỹ]/g, '');
  const isAllCaps = letters.length > 2 && letters === letters.toLocaleUpperCase('vi');
  let text = trimmed;
  if (isAllCaps) {
    const words = trimmed.toLocaleLowerCase('vi').split(/\s+/);
    text = words
      .map((w, idx) => {
        const clean = w.replace(/^[([{"']+|[.,:;)\]!?"']+$/g, '');
        const upper = clean.toLocaleUpperCase('vi');
        if (KEEP_UPPERCASE_TOKENS.has(upper)) {
          return w.replace(clean, upper);
        }
        if (idx === 0 && w.length > 0) {
          return w.charAt(0).toLocaleUpperCase('vi') + w.slice(1);
        }
        return w;
      })
      .join(' ');
  }
  if (opts?.stripLeadingCau) {
    text = text.replace(/^câu\s+(?=trắc nghiệm)/i, '');
    if (text.length > 0) {
      text = text.charAt(0).toLocaleUpperCase('vi') + text.slice(1);
    }
  }
  return text;
}

function escapeHtmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function SidebarMathText({ text, className }: { text: string; className?: string }) {
  const rendered = useMemo(() => renderMathInHtml(escapeHtmlText(text)), [text]);
  return <span className={className} dangerouslySetInnerHTML={{ __html: rendered }} />;
}

function guessInitialCuratedSlug(
  catalog: CuratedCatalog,
  docSubject?: string,
  docGrade?: number | null,
  docTitle?: string,
): string {
  const grade = typeof docGrade === 'number' && docGrade >= 1 && docGrade <= 9 ? docGrade : 9;
  const hay = `${docSubject ?? ''} ${docTitle ?? ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
  const pick = (prefix: string) => {
    const exact = `${prefix}${grade}`;
    if (catalog.subjects.some((s) => s.slug === exact)) return exact;
    for (const g of [9, 8, 7, 6, 5, 4, 3, 2, 1]) {
      const alt = `${prefix}${g}`;
      if (catalog.subjects.some((s) => s.slug === alt)) return alt;
    }
    return null;
  };
  if (/\btoan\b/.test(hay)) return pick('toan') ?? catalog.subjects[0]?.slug ?? 'toan9';
  if (/tieng anh|\banh\b|english/.test(hay)) return pick('anh') ?? 'anh9';
  if (/ngu van|\bvan\b/.test(hay)) return pick('van') ?? 'van9';
  if (/tieng viet/.test(hay)) return pick('tv') ?? 'tv1';
  if (/khtn|khoa hoc tu nhien/.test(hay)) return pick('khtn') ?? 'khtn9';
  if (/khoa hoc/.test(hay)) return pick('kh') ?? 'kh5';
  if (/cong nghe/.test(hay)) return pick('cn') ?? 'cn7';
  if (/vat l[iy]/.test(hay)) return pick('li') ?? 'li9';
  if (/hoa/.test(hay)) return pick('hoa') ?? 'hoa9';
  if (/sinh/.test(hay)) return pick('sinh') ?? 'sinh9';
  if (/lich su/.test(hay)) return pick('su') ?? 'su9';
  if (/dia l[iy]/.test(hay)) return pick('dia') ?? 'dia9';
  if (/gdcd/.test(hay)) return pick('gdcd') ?? 'gdcd9';
  if (/tin/.test(hay)) return pick('tin') ?? 'tin9';
  return catalog.subjects.find((s) => s.slug === `toan${grade}`)?.slug ?? catalog.subjects[0]?.slug ?? 'toan9';
}

export function EditorOutline({
  docId,
  docTitle,
  docSubject,
  docGrade,
  html,
  onClose,
  onFlush,
  onApplyTemplate,
  onInsertHtml,
  onAttachBankNote,
  onImportDocxFile,
  selectedLibraryIds = [],
  onToggleLibraryFile,
  libraryRefreshTick = 0,
  onLibraryFilesChanged,
}: {
  docId?: string;
  docTitle?: string;
  docSubject?: string;
  docGrade?: number | null;
  html: string;
  onClose: () => void;
  onFlush?: () => void;
  onPrint?: () => void;
  onApplyTemplate?: (tplHtml: string) => void;
  onInsertHtml?: (snippet: string) => void;
  onAttachBankNote?: (note: PickedBankNote) => void;
  onImportDocxFile?: (file: File) => Promise<void>;
  selectedLibraryIds?: string[];
  onToggleLibraryFile?: (id: string) => void;
  libraryRefreshTick?: number;
  onLibraryFilesChanged?: () => void;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { docs, create } = useDocs();
  const docxInputRef = useRef<HTMLInputElement>(null);
  const [importingDocx, setImportingDocx] = useState(false);

  const [tab, setTab] = useState<LeftTab>('outline');
  const [pendingTpl, setPendingTpl] = useState<{ title: string; html: string } | null>(null);
  const [docSearch, setDocSearch] = useState('');
  const [activeBlockIdx, setActiveBlockIdx] = useState<number>(0);
  const [collapsedSections, setCollapsedSections] = useState<Set<number>>(() => new Set());

  // In-place Question Bank state (lazy-loaded when teacher opens 'Kho câu')
  const [bankSource, setBankSource] = useState<'mine' | 'system'>('mine');
  const [bankEnv, setBankEnv] = useState<BankEnvelope | null>(null);
  const [bankLoading, setBankLoading] = useState(false);
  const [bankError, setBankError] = useState('');
  const [bankQuery, setBankQuery] = useState('');

  // Curated 15k System Bank sidebar state
  const [sysCatalog, setSysCatalog] = useState<CuratedCatalog | null>(null);
  const [sysSubject, setSysSubject] = useState<string>('');
  const [sysTree, setSysTree] = useState<CuratedSubjectTree | null>(null);
  const [sysNode, setSysNode] = useState<string>('');
  const [sysQuery, setSysQuery] = useState<string>('');
  const [sysItems, setSysItems] = useState<CuratedQuestion[]>([]);
  const [sysTotal, setSysTotal] = useState<number>(0);
  const [sysLoading, setSysLoading] = useState(false);
  const [sysError, setSysError] = useState('');
  const [previewBankItem, setPreviewBankItem] = useState<
    | { kind: 'mine'; q: BankQuestion; srcTitle: string; preview: string }
    | { kind: 'system'; q: CuratedQuestion }
    | null
  >(null);

  // User File Library state (lazy-loaded when teacher opens 'Tài liệu')
  const [libraryFiles, setLibraryFiles] = useState<LibraryFileItem[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState('');
  const [librarySearch, setLibrarySearch] = useState('');
  const [libraryFolder, setLibraryFolder] = useState('ALL');
  const [uploadFolder, setUploadFolder] = useState('Tài liệu chung');
  const [uploadingLibrary, setUploadingLibrary] = useState(false);
  const [previewFileId, setPreviewFileId] = useState<string | null>(null);
  const [previewContent, setPreviewContent] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [editingFileId, setEditingFileId] = useState<string | null>(null);
  const [editFileTitle, setEditFileTitle] = useState('');
  const [editFileFolder, setEditFileFolder] = useState('');
  const [savingFileEdit, setSavingFileEdit] = useState(false);
  const libraryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (tab !== 'files' || !user) return;
    let active = true;
    setLibraryLoading(true);
    setLibraryError('');
    fetch(basePath('/api/libraries'), { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Không tải được thư viện tài liệu'))))
      .then((d: { files?: LibraryFileItem[] }) => {
        if (active && Array.isArray(d.files)) setLibraryFiles(d.files);
      })
      .catch((err) => {
        if (active) setLibraryError(err instanceof Error ? err.message : 'Lỗi tải thư viện');
      })
      .finally(() => {
        if (active) setLibraryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tab, user, libraryRefreshTick]);

  const libraryFolders = useMemo(() => {
    const set = new Set<string>();
    for (const f of libraryFiles) {
      if (f.folder) set.add(f.folder);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [libraryFiles]);

  const filteredLibraryFiles = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    return libraryFiles.filter((f) => {
      if (libraryFolder !== 'ALL' && f.folder !== libraryFolder) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.fileName.toLowerCase().includes(q) ||
        f.folder.toLowerCase().includes(q) ||
        (f.summary ?? '').toLowerCase().includes(q)
      );
    });
  }, [libraryFiles, libraryFolder, librarySearch]);

  const handleUploadLibraryFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadingLibrary(true);
    setLibraryError('');
    try {
      const uploadedIds: string[] = [];
      for (const file of Array.from(fileList)) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('folder', uploadFolder.trim() || 'Tài liệu chung');
        const res = await fetch(basePath('/api/libraries'), {
          method: 'POST',
          body: fd,
        });
        const data = (await res.json().catch(() => null)) as { file?: LibraryFileItem; error?: string } | null;
        if (!res.ok || !data?.file) {
          throw new Error(data?.error ?? `Không tải lên được ${file.name}`);
        }
        uploadedIds.push(data.file.id);
      }
      const listRes = await fetch(basePath('/api/libraries'), { cache: 'no-store' });
      const listData = (await listRes.json().catch(() => null)) as { files?: LibraryFileItem[] } | null;
      if (Array.isArray(listData?.files)) {
        setLibraryFiles(listData.files);
      }
      for (const id of uploadedIds) {
        if (!selectedLibraryIds.includes(id)) {
          onToggleLibraryFile?.(id);
        }
      }
      onLibraryFilesChanged?.();
    } catch (err) {
      setLibraryError(err instanceof Error ? err.message : 'Lỗi tải file');
    } finally {
      setUploadingLibrary(false);
      if (libraryInputRef.current) libraryInputRef.current.value = '';
    }
  };

  const handleDeleteLibraryFile = async (id: string) => {
    setLibraryError('');
    try {
      const res = await fetch(basePath(`/api/libraries/${encodeURIComponent(id)}`), { method: 'DELETE' });
      if (!res.ok) throw new Error('Không xóa được tài liệu');
      setLibraryFiles((prev) => prev.filter((f) => f.id !== id));
      if (selectedLibraryIds.includes(id)) onToggleLibraryFile?.(id);
      if (previewFileId === id) {
        setPreviewFileId(null);
        setPreviewContent('');
      }
      onLibraryFilesChanged?.();
    } catch (err) {
      setLibraryError(err instanceof Error ? err.message : 'Lỗi xóa tài liệu');
    }
  };

  const handlePreviewLibraryFile = async (id: string) => {
    if (previewFileId === id) {
      setPreviewFileId(null);
      setPreviewContent('');
      return;
    }
    setPreviewFileId(id);
    setPreviewLoading(true);
    setPreviewContent('');
    try {
      const res = await fetch(basePath(`/api/libraries/${encodeURIComponent(id)}`), { cache: 'no-store' });
      const data = (await res.json().catch(() => null)) as { file?: { fullText?: string } } | null;
      setPreviewContent(data?.file?.fullText ?? 'Không có nội dung trích xuất.');
    } catch {
      setPreviewContent('Không đọc được nội dung tài liệu.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSaveLibraryFileEdit = async (id: string) => {
    const nextTitle = editFileTitle.trim();
    const nextFolder = editFileFolder.trim() || 'Chung';
    if (!nextTitle) return;
    setSavingFileEdit(true);
    setLibraryError('');
    try {
      const res = await fetch(basePath(`/api/libraries/${encodeURIComponent(id)}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: nextTitle, folder: nextFolder }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(data?.error ?? 'Không cập nhật được tài liệu.');
      setLibraryFiles((prev) =>
        prev.map((f) => (f.id === id ? { ...f, title: nextTitle, folder: nextFolder } : f)),
      );
      setEditingFileId(null);
      onLibraryFilesChanged?.();
    } catch (err) {
      setLibraryError(err instanceof Error ? err.message : 'Lỗi cập nhật tài liệu.');
    } finally {
      setSavingFileEdit(false);
    }
  };

  const outline = useMemo(() => (typeof window === 'undefined' ? [] : buildOutline(html)), [html]);
  const hasContent = useMemo(() => html.replace(/<[^>]+>/g, '').trim().length > 0, [html]);

  // Live Scroll-Spy & Caret Active Tracking for Outline
  useEffect(() => {
    if (typeof window === 'undefined' || tab !== 'outline' || outline.length === 0) return;

    const getRealSurfaceChildren = () => {
      const surface = document.querySelector('.doc-surface');
      if (!surface) return { surface: null, children: [] as HTMLElement[] };
      const children = Array.from(surface.children).filter(
        (el): el is HTMLElement => !el.hasAttribute('data-page-spacer') && el.getAttribute('data-split-part') !== 't',
      );
      return { surface, children };
    };

    const syncFromCaret = () => {
      const { surface, children } = getRealSurfaceChildren();
      if (!surface || !children.length) return false;
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return false;
      const anchor = sel.anchorNode;
      if (!anchor || !surface.contains(anchor)) return false;
      let node: HTMLElement | null =
        anchor.nodeType === Node.ELEMENT_NODE ? (anchor as HTMLElement) : anchor.parentElement;
      while (node && node.parentElement !== surface) {
        node = node.parentElement;
      }
      if (!node) return false;
      const idx = children.indexOf(node);
      if (idx >= 0) {
        setActiveBlockIdx(idx);
        return true;
      }
      return false;
    };

    const syncFromScroll = () => {
      if (syncFromCaret()) return;
      const scrollArea = document.querySelector('.print-area');
      const { children } = getRealSurfaceChildren();
      if (!scrollArea || !children.length) return;
      const containerTop = scrollArea.getBoundingClientRect().top;
      const threshold = containerTop + 130;
      let best = outline[0]?.index ?? 0;
      for (const item of outline) {
        const el = children[item.index];
        if (!el) continue;
        if (el.getBoundingClientRect().top <= threshold) {
          best = item.index;
        } else {
          break;
        }
      }
      setActiveBlockIdx(best);
    };

    syncFromScroll();
    const scrollArea = document.querySelector('.print-area');
    scrollArea?.addEventListener('scroll', syncFromScroll, { passive: true });
    document.addEventListener('selectionchange', syncFromCaret);
    return () => {
      scrollArea?.removeEventListener('scroll', syncFromScroll);
      document.removeEventListener('selectionchange', syncFromCaret);
    };
  }, [tab, outline]);

  // Map each outline entry to its owning section & compute active item + active section
  const outlineTree = useMemo(() => {
    let activeItemIndex = outline[0]?.index ?? -1;
    for (const item of outline) {
      if (item.index <= activeBlockIdx) activeItemIndex = item.index;
      else break;
    }

    let currentSectionIdx: number | null = null;
    const sectionQuestionCounts = new Map<number, number>();
    const withParent = outline.map((item) => {
      if (item.kind === 'title') {
        currentSectionIdx = null;
        return { item, parentSectionIdx: null };
      }
      if (item.kind === 'section') {
        currentSectionIdx = item.index;
        sectionQuestionCounts.set(item.index, 0);
        return { item, parentSectionIdx: null };
      }
      if (currentSectionIdx !== null) {
        sectionQuestionCounts.set(
          currentSectionIdx,
          (sectionQuestionCounts.get(currentSectionIdx) ?? 0) + 1,
        );
      }
      return { item, parentSectionIdx: currentSectionIdx };
    });

    const activeEntry = withParent.find((x) => x.item.index === activeItemIndex);
    const activeSectionIdx =
      activeEntry?.item.kind === 'section'
        ? activeEntry.item.index
        : (activeEntry?.parentSectionIdx ?? null);

    return { entries: withParent, activeItemIndex, activeSectionIdx, sectionQuestionCounts };
  }, [outline, activeBlockIdx]);

  const examDocs = useMemo(() => {
    const q = docSearch.trim().toLocaleLowerCase('vi');
    return docs
      .filter((d) => d.kind !== 'answer-key')
      .filter((d) => !q || d.title.toLocaleLowerCase('vi').includes(q))
      .slice(0, 50);
  }, [docs, docSearch]);

  useEffect(() => {
    if (tab !== 'bank' || bankSource !== 'mine' || bankEnv) return;
    let active = true;
    setBankLoading(true);
    setBankError('');
    fetch(basePath('/api/question-bank'), { cache: 'no-store' })
      .then(async (r) => {
        const d = (await r.json()) as BankEnvelope & { error?: string };
        if (!r.ok) throw new Error(d.error || 'Chưa tải được kho câu hỏi.');
        if (active) setBankEnv(d);
      })
      .catch((err) => {
        if (active) setBankError(err instanceof Error ? err.message : 'Chưa tải được kho câu hỏi.');
      })
      .finally(() => {
        if (active) setBankLoading(false);
      });
    return () => {
      active = false;
      setBankLoading(false);
    };
  }, [tab, bankSource, bankEnv]);

  useEffect(() => {
    if (tab !== 'bank' || bankSource !== 'system' || sysCatalog) return;
    let active = true;
    fetch(basePath('/api/curated-bank/catalog'), { cache: 'no-store' })
      .then((r) => r.json() as Promise<CuratedCatalog & { catalog?: CuratedCatalog }>)
      .then((raw) => {
        if (!active) return;
        const cat = raw.catalog ?? raw;
        setSysCatalog(cat);
        if (cat.available && cat.subjects.length > 0 && !sysSubject) {
          setSysSubject(guessInitialCuratedSlug(cat, docSubject, docGrade, docTitle));
        }
      })
      .catch(() => {
        if (active) setSysError('Chưa tải được Kho hệ thống.');
      });
    return () => {
      active = false;
    };
  }, [tab, bankSource, sysCatalog, sysSubject, docSubject, docGrade, docTitle]);

  useEffect(() => {
    if (tab !== 'bank' || bankSource !== 'system' || !sysSubject) return;
    let active = true;
    const timer = setTimeout(() => {
      setSysLoading(true);
      setSysError('');
      const qs = new URLSearchParams({
        subject: sysSubject,
        includeTree: '1',
        pageSize: '20',
      });
      if (sysNode) qs.set('node', sysNode);
      if (sysQuery.trim()) qs.set('q', sysQuery.trim());
      fetch(basePath(`/api/curated-bank/questions?${qs.toString()}`), { cache: 'no-store' })
        .then(async (r) => {
          const data = (await r.json()) as {
            total?: number;
            items?: CuratedQuestion[];
            tree?: CuratedSubjectTree | null;
            error?: string;
          };
          if (!r.ok) throw new Error(data.error || 'Không tải được câu hỏi.');
          if (!active) return;
          setSysItems(data.items ?? []);
          setSysTotal(data.total ?? 0);
          if (data.tree) setSysTree(data.tree);
        })
        .catch((err) => {
          if (active) setSysError(err instanceof Error ? err.message : 'Lỗi tải dữ liệu.');
        })
        .finally(() => {
          if (active) setSysLoading(false);
        });
    }, sysQuery ? 180 : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [tab, bankSource, sysSubject, sysNode, sysQuery]);

  const bankItems = useMemo(() => {
    const bank = bankEnv?.bank;
    if (!bank) return [];
    const term = bankQuery.trim().toLocaleLowerCase('vi');
    return bank.questions
      .map((q) => {
        const src = bank.sources.find((s) => s.id === q.sourceId);
        const preview = src
          ? [...q.contextBlockIds, ...q.bodyBlockIds]
              .map((bid) => src.blocks[bid]?.text ?? '')
              .filter(Boolean)
              .join(' ')
          : q.customHtml?.replace(/<[^>]+>/g, ' ') ?? '';
        return { q, srcTitle: src?.title ?? '', preview: preview.replace(/\s+/g, ' ').trim() };
      })
      .filter(
        ({ q, srcTitle, preview }) =>
          !term ||
          `${q.label} ${srcTitle} ${preview}`.toLocaleLowerCase('vi').includes(term),
      )
      .slice(0, 60);
  }, [bankEnv, bankQuery]);

  const materializeQuestion = (q: BankQuestion): string => {
    const bank = bankEnv?.bank;
    if (!bank) return '';
    if (q.customHtml?.trim()) return sanitizeExamHtml(q.customHtml, { renderMath: false });
    const src = bank.sources.find((s) => s.id === q.sourceId);
    if (!src) return `<p><b>${q.label}</b></p>`;
    return sanitizeExamHtml(sourceFragment(src, [...q.contextBlockIds, ...q.bodyBlockIds]), {
      renderMath: false,
    });
  };

  const applyTemplateNow = (tplHtml: string) => {
    if (onApplyTemplate) {
      onApplyTemplate(tplHtml);
      return;
    }
    const surface = document.querySelector('.doc-surface') as HTMLElement | null;
    if (!surface) return;
    surface.focus();
    document.execCommand('selectAll', false);
    document.execCommand('insertHTML', false, tplHtml);
    surface.dispatchEvent(new Event('input', { bubbles: true }));
  };

  const scrollToBlock = (blockIndex: number) => {
    setActiveBlockIdx(blockIndex);
    const surface = document.querySelector('.doc-surface');
    if (!surface) return;
    const realChildren = Array.from(surface.children).filter(
      (el) => !el.hasAttribute('data-page-spacer') && el.getAttribute('data-split-part') !== 't',
    );
    const target = realChildren[blockIndex] as HTMLElement | undefined;
    target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  const toggleCollapseSection = (sectionIndex: number) => {
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      if (next.has(sectionIndex)) next.delete(sectionIndex);
      else next.add(sectionIndex);
      return next;
    });
  };

  const userInitials = useMemo(() => {
    const parts = (user?.name ?? '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'GV';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }, [user?.name]);

  return (
    <aside
      aria-label="Dàn ý và mẫu chèn"
      className="no-print flex h-full w-[264px] shrink-0 flex-col border-r border-line bg-surface max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:w-[min(86vw,276px)] max-md:shadow-[var(--shadow-lg)]"
    >
      {/* Top Workspace Header */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-1.5 border-b border-line px-3">
        <Link
          href="/my-exams"
          onClick={() => onFlush?.()}
          title="Về kho đề của tôi"
          className="flex min-w-0 flex-1 items-center gap-2 rounded-md py-0.5 pr-1 text-left transition-colors hover:bg-surface-2"
        >
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-[10.5px] font-semibold text-white">
            {userInitials}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold leading-tight text-ink">
              {user?.name ?? 'Không gian soạn đề'}
            </div>
            {user ? (
              <div className="mt-0.5 flex items-center gap-1 text-[10.5px] leading-none text-ink-3">
                <Zap className="size-2.5 shrink-0 fill-amber-500 text-amber-500" />
                <span className="tabular-nums font-medium text-ink-2">
                  {user.credits.toLocaleString('vi-VN')}
                </span>
                <span>credit</span>
              </div>
            ) : null}
          </div>
        </Link>
        {user ? (
          <Link
            href="/account"
            onClick={() => onFlush?.()}
            title="Xem chi tiết tài khoản & credit"
            className="shrink-0 rounded bg-accent-soft px-1.5 py-0.5 text-[9.5px] font-semibold uppercase text-accent transition-opacity hover:opacity-80"
          >
            {user.plan}
          </Link>
        ) : null}
        <button
          type="button"
          onClick={onClose}
          aria-label="Ẩn dàn ý và mẫu chèn"
          title="Thu gọn thanh bên trái"
          className="grid size-7 shrink-0 place-items-center rounded-md text-ink-3 transition-colors hover:bg-surface-3 hover:text-ink"
        >
          <ChevronsLeft className="size-[17px]" />
        </button>
      </div>

      {/* Primary + New Document CTA & Word (.docx) Import */}
      <div className="flex items-center gap-1.5 px-3 pt-2.5 pb-2">
        <button
          type="button"
          onClick={() => {
            onFlush?.();
            const id = create();
            router.push(`/doc/${id}`);
          }}
          className="flex h-8 flex-1 items-center gap-1.5 rounded-md bg-accent-soft/60 px-2.5 text-[12.5px] font-semibold text-accent transition-colors hover:bg-accent-soft"
        >
          <FilePlus2 className="size-3.5 shrink-0" aria-hidden />
          <span>Tạo đề mới</span>
        </button>

        {onImportDocxFile ? (
          <>
            <input
              ref={docxInputRef}
              type="file"
              accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setImportingDocx(true);
                void onImportDocxFile(file)
                  .catch(() => {})
                  .finally(() => setImportingDocx(false));
              }}
            />
            <button
              type="button"
              disabled={importingDocx}
              aria-label="Nhập tệp Word (.docx)"
              title="Nhập đề từ tệp Word (.docx)"
              onClick={() => docxInputRef.current?.click()}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-line bg-surface px-2 text-[11.5px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-50"
            >
              {importingDocx ? (
                <Loader2 className="size-3.5 animate-spin text-accent" />
              ) : (
                <FileUp className="size-3.5 text-ink-3" />
              )}
              <span>.docx</span>
            </button>
          </>
        ) : null}
      </div>

      {/* 5-way Panel Switcher (Icon + full label, zero truncation) */}
      <div className="mx-2.5 mb-2 grid grid-cols-5 gap-1 rounded-lg border border-line/60 bg-surface-2/90 p-1">
        {(
          [
            { id: 'outline', label: 'Mục lục', ariaLabel: 'Mục lục', Icon: ListTree, badge: 0 },
            { id: 'templates', label: 'Mẫu đề', ariaLabel: 'Mẫu đề thi', Icon: LayoutGrid, badge: 0 },
            { id: 'docs', label: 'Đề lưu', ariaLabel: 'Đề lưu', Icon: FileText, badge: 0 },
            { id: 'bank', label: 'Kho câu', ariaLabel: 'Kho câu', Icon: BookOpen, badge: 0 },
            {
              id: 'files',
              label: 'Tài liệu',
              ariaLabel: 'Thư viện tài liệu',
              Icon: Folder,
              badge: selectedLibraryIds.length,
            },
          ] as const
        ).map(({ id, label, ariaLabel, Icon, badge }) => (
          <button
            key={id}
            type="button"
            aria-label={ariaLabel}
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              'relative flex flex-col items-center justify-center gap-0.5 rounded-md px-0.5 py-1.5 text-[10px] leading-tight font-medium whitespace-nowrap transition-all',
              tab === id
                ? 'bg-surface text-accent shadow-[var(--shadow-xs)]'
                : 'text-ink-3 hover:bg-surface/50 hover:text-ink',
            )}
          >
            <Icon className="size-3.5 shrink-0" />
            <span>{label}</span>
            {badge > 0 && (
              <span className="absolute right-0.5 top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[9px] font-semibold leading-none text-white">
                {badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Active Left Panel Body — clean Notion-style hidden scrollbar */}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tab === 'outline' &&
          (outlineTree.entries.length === 0 ? (
            <div className="px-2 py-8 text-center">
              <span className="mx-auto grid size-9 place-items-center rounded-md bg-surface-2 text-ink-4">
                <ListTree className="size-4" />
              </span>
              <p className="mx-auto mt-2.5 max-w-[184px] text-[12.5px] leading-relaxed text-ink-4">
                Các phần và câu hỏi sẽ tự động hiện tại đây để di chuyển nhanh.
              </p>
            </div>
          ) : (
            <ul className="space-y-px py-0.5">
              {outlineTree.entries.map(({ item, parentSectionIdx }) => {
                if (parentSectionIdx !== null && collapsedSections.has(parentSectionIdx)) {
                  return null;
                }

                const isActive = outlineTree.activeItemIndex === item.index;
                const isActiveSection = outlineTree.activeSectionIdx === item.index;

                // Level 1: Notion-style calm document title row (no border/box)
                if (item.kind === 'title') {
                  const displayTitle = formatNotionHeading(item.cleanText || item.label);
                  return (
                    <li key={item.index} className="pb-1">
                      <button
                        type="button"
                        aria-label={item.label}
                        title={item.label}
                        onClick={() => scrollToBlock(item.index)}
                        className={cn(
                          'flex w-full items-center rounded-sm px-2 py-1 text-left text-[12.5px] font-semibold transition-colors',
                          isActive
                            ? 'bg-surface-2 text-ink'
                            : 'text-ink-2 hover:bg-surface-2/80 hover:text-ink',
                        )}
                      >
                        <span className="truncate">{displayTitle}</span>
                      </button>
                    </li>
                  );
                }

                // Level 2: Notion-style toggle section heading (borderless, no pills)
                if (item.kind === 'section') {
                  const collapsed = collapsedSections.has(item.index);
                  const qCount = outlineTree.sectionQuestionCounts.get(item.index) ?? 0;
                  const prefix = item.badge ? `${formatNotionHeading(item.badge)}. ` : '';
                  const sectionBody = formatNotionHeading(item.cleanText || item.label, {
                    stripLeadingCau: true,
                  });
                  return (
                    <li key={item.index} className="pt-2 first:pt-0">
                      <div
                        className={cn(
                          'group flex items-center gap-0.5 rounded-sm px-1 py-0.5 transition-colors hover:bg-surface-2/80',
                          isActive && 'bg-surface-2',
                        )}
                      >
                        {qCount > 0 ? (
                          <button
                            type="button"
                            aria-label={collapsed ? 'Mở rộng phần' : 'Thu gọn phần'}
                            onClick={() => toggleCollapseSection(item.index)}
                            className="grid size-5 shrink-0 place-items-center rounded-sm text-ink-4 transition-colors hover:bg-surface-3 hover:text-ink"
                          >
                            {collapsed ? (
                              <ChevronRight className="size-3.5" />
                            ) : (
                              <ChevronDown className="size-3.5" />
                            )}
                          </button>
                        ) : (
                          <span className="w-1.5 shrink-0" />
                        )}

                        <button
                          type="button"
                          aria-label={item.label}
                          title={item.label}
                          onClick={() => scrollToBlock(item.index)}
                          className="flex min-w-0 flex-1 items-center py-0.5 pr-1 text-left"
                        >
                          <span
                            className={cn(
                              'min-w-0 flex-1 truncate text-[12.5px] font-semibold',
                              isActiveSection || isActive
                                ? 'text-ink'
                                : 'text-ink-2 group-hover:text-ink',
                            )}
                          >
                            {prefix}
                            {sectionBody}
                          </span>
                        </button>
                      </div>
                    </li>
                  );
                }

                // Level 3: Minimalist Notion sub-item (no pill badges, clean text + subtle active bar)
                const qPrefix = item.badge ? `${item.badge}.` : '';
                return (
                  <li key={item.index}>
                    <button
                      type="button"
                      aria-label={item.label}
                      title={item.label}
                      onClick={() => scrollToBlock(item.index)}
                      className={cn(
                        'group relative flex w-full items-center gap-1.5 rounded-sm py-1 pr-2 text-left text-[12px] leading-6 transition-colors',
                        parentSectionIdx !== null ? 'pl-6' : 'pl-2.5',
                        isActive
                          ? 'bg-surface-2 font-medium text-ink before:absolute before:top-1.5 before:bottom-1.5 before:left-2.5 before:w-[2px] before:rounded-full before:bg-accent'
                          : 'text-ink-3 hover:bg-surface-2/70 hover:text-ink',
                      )}
                    >
                      {qPrefix ? (
                        <span
                          className={cn(
                            'shrink-0 tabular-nums',
                            isActive ? 'font-semibold text-ink' : 'text-ink-2 group-hover:text-ink',
                          )}
                        >
                          {qPrefix}
                        </span>
                      ) : null}
                      <span className="min-w-0 flex-1 overflow-hidden whitespace-nowrap [mask-image:linear-gradient(to_right,black_86%,transparent_100%)] [&_.katex]:text-[11px]">
                        <SidebarMathText
                          text={item.mathCleanText || item.cleanText || item.label}
                        />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ))}

        {tab === 'templates' && (
          <ul className="space-y-1.5 pt-0.5">
            {TEMPLATES.map((tpl) => (
              <li key={tpl.title}>
                <button
                  type="button"
                  onClick={() => {
                    if (hasContent) {
                      setPendingTpl({ title: tpl.title, html: tpl.html });
                    } else {
                      applyTemplateNow(tpl.html);
                    }
                  }}
                  className="w-full rounded-md border border-line bg-surface px-2.5 py-2 text-left transition-colors hover:border-line-strong hover:bg-surface-2"
                >
                  <span className="block text-[12.5px] font-medium text-ink">{tpl.title}</span>
                  <span className="mt-0.5 block text-[11.5px] leading-snug text-ink-4">
                    {tpl.hint}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {tab === 'docs' && (
          <div className="space-y-2 pt-0.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-4" />
              <input
                type="search"
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
                placeholder="Tìm đề của tôi…"
                aria-label="Tìm đề của tôi"
                className="h-8 w-full rounded-md border border-line bg-surface-2 pr-2.5 pl-8 text-[12px] text-ink outline-none placeholder:text-ink-4 focus:border-accent focus:bg-surface"
              />
            </div>

            {examDocs.length === 0 ? (
              <p className="px-2 py-6 text-center text-[12px] text-ink-4">
                Chưa có đề nào khớp từ khoá.
              </p>
            ) : (
              <ul className="space-y-0.5">
                {examDocs.map((d) => {
                  const active = d.id === docId;
                  return (
                    <li key={d.id}>
                      <Link
                        href={`/doc/${d.id}`}
                        onClick={() => {
                          if (!active) onFlush?.();
                        }}
                        className={cn(
                          'flex items-center gap-2 rounded-md px-2 py-1.5 text-[12.5px] transition-colors',
                          active
                            ? 'bg-accent-soft font-semibold text-accent'
                            : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
                        )}
                      >
                        <FileText
                          className={cn('size-3.5 shrink-0', active ? 'text-accent' : 'text-ink-4')}
                        />
                        <span className="min-w-0 flex-1 truncate">{d.title || 'Đề chưa đặt tên'}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {tab === 'bank' && (
          <div className="space-y-2 pt-0.5">
            {/* Sub-toggle: My Bank vs System 15k Bank */}
            <div className="grid grid-cols-2 gap-0.5 rounded-md bg-surface-2 p-0.5">
              <button
                type="button"
                onClick={() => setBankSource('mine')}
                className={cn(
                  'h-6.5 rounded-sm text-[11px] font-medium transition-colors',
                  bankSource === 'mine'
                    ? 'bg-surface text-ink shadow-[var(--shadow-xs)]'
                    : 'text-ink-3 hover:text-ink',
                )}
              >
                Của tôi
              </button>
              <button
                type="button"
                onClick={() => setBankSource('system')}
                className={cn(
                  'inline-flex h-6.5 items-center justify-center gap-1 rounded-sm text-[11px] font-medium transition-colors',
                  bankSource === 'system'
                    ? 'bg-surface text-accent shadow-[var(--shadow-xs)]'
                    : 'text-ink-3 hover:text-ink',
                )}
              >
                <Zap className="size-2.5" aria-hidden />
                Kho hệ thống
              </button>
            </div>

            {bankSource === 'mine' ? (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-4" />
                  <input
                    type="search"
                    value={bankQuery}
                    onChange={(e) => setBankQuery(e.target.value)}
                    placeholder="Tìm câu trong kho…"
                    aria-label="Tìm câu trong kho"
                    className="h-8 w-full rounded-md border border-line bg-surface-2 pr-2.5 pl-8 text-[12px] text-ink outline-none placeholder:text-ink-4 focus:border-accent focus:bg-surface"
                  />
                </div>

                {bankLoading ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-[12px] text-ink-4">
                    <Loader2 className="size-3.5 animate-spin" /> Đang tải kho câu hỏi…
                  </div>
                ) : bankError ? (
                  <div className="rounded-md border border-line bg-surface-2 p-3 text-center text-[12px] text-ink-3">
                    <p>{bankError}</p>
                    <Link
                      href="/question-bank"
                      onClick={() => onFlush?.()}
                      className="mt-2 inline-block font-medium text-accent hover:underline"
                    >
                      Mở Kho câu hỏi →
                    </Link>
                  </div>
                ) : bankItems.length === 0 ? (
                  <div className="px-2 py-6 text-center text-[12px] text-ink-4">
                    <BookOpen className="mx-auto mb-2 size-4 text-ink-4" />
                    <p>Chưa có câu hỏi nào trong kho cá nhân.</p>
                    <button
                      type="button"
                      onClick={() => setBankSource('system')}
                      className="mt-2 inline-flex items-center gap-1 font-medium text-accent hover:underline"
                    >
                      <Zap className="size-3" /> Dùng ngay Kho hệ thống →
                    </button>
                  </div>
                ) : (
                  <>
                    <ul className="space-y-1.5">
                      {bankItems.map(({ q, srcTitle, preview }) => (
                        <li
                          key={q.id}
                          className="rounded-md border border-line bg-surface p-2 transition-colors hover:border-line-strong"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-[11.5px] font-semibold text-ink">
                              {q.label}
                            </span>
                            {srcTitle ? (
                              <span className="max-w-[110px] truncate text-[10.5px] text-ink-4">
                                {srcTitle}
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-1 line-clamp-3 text-[11.5px] leading-snug text-ink-2">
                            <SidebarMathText text={preview || '(Câu có công thức / hình vẽ)'} />
                          </div>
                          <div className="mt-2 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                const snippet = materializeQuestion(q);
                                if (snippet) onInsertHtml?.(`${snippet}<p><br></p>`);
                              }}
                              className="inline-flex h-6 flex-1 items-center justify-center gap-1 rounded-sm bg-surface-2 px-1.5 text-[11px] font-medium text-ink-2 transition-colors hover:bg-accent-soft hover:text-accent"
                            >
                              <Plus className="size-3" /> Chèn vào đề
                            </button>
                            <button
                              type="button"
                              title="Xem chi tiết câu hỏi"
                              aria-label={`Xem ${q.label}`}
                              onClick={() =>
                                setPreviewBankItem({ kind: 'mine', q, srcTitle, preview })
                              }
                              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border border-line text-ink-3 transition-colors hover:border-ink-3 hover:text-ink"
                            >
                              <Eye className="size-3" />
                            </button>
                            {onAttachBankNote ? (
                              <button
                                type="button"
                                title="Gắn làm ngữ cảnh cho Trợ lý AI"
                                onClick={() =>
                                  onAttachBankNote({
                                    id: `bank-${q.id}`,
                                    label: q.label,
                                    content: `${q.label}: ${preview.slice(0, 600)}`,
                                  })
                                }
                                className="inline-flex h-6 items-center justify-center gap-1 rounded-sm border border-line px-1.5 text-[11px] font-medium text-ink-3 transition-colors hover:border-accent hover:text-accent"
                              >
                                <Sparkles className="size-2.5" /> Gắn AI
                              </button>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                    <Link
                      href="/question-bank"
                      onClick={() => onFlush?.()}
                      className="block pt-1 text-center text-[11.5px] font-medium text-accent hover:underline"
                    >
                      Mở toàn bộ Kho câu hỏi →
                    </Link>
                  </>
                )}
              </>
            ) : (
              <div className="space-y-1.5">
                {sysCatalog?.subjects.length ? (
                  <select
                    aria-label="Chọn môn học trong Kho hệ thống"
                    value={sysSubject}
                    onChange={(e) => {
                      setSysSubject(e.target.value);
                      setSysNode('');
                    }}
                    className="h-7.5 w-full rounded-md border border-line bg-surface px-2 text-[11.5px] font-medium text-ink outline-none focus:border-accent"
                  >
                    {sysCatalog.subjects.map((s) => (
                      <option key={s.slug} value={s.slug}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                ) : null}

                {sysTree?.nodes.length ? (
                  <select
                    aria-label="Lọc theo chương hoặc chủ đề"
                    value={sysNode}
                    onChange={(e) => setSysNode(e.target.value)}
                    className="h-7.5 w-full rounded-md border border-line bg-surface px-2 text-[11.5px] text-ink-2 outline-none focus:border-accent"
                  >
                    <option value="">Tất cả chủ đề ({sysTotal})</option>
                    {sysTree.nodes
                      .filter((n) => n.level >= 1 && n.level <= 2 && n.questionCount > 0)
                      .map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.level === 2 ? `↳ ${n.name}` : n.name} ({n.questionCount})
                        </option>
                      ))}
                  </select>
                ) : null}

                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-4" />
                  <input
                    type="search"
                    value={sysQuery}
                    onChange={(e) => setSysQuery(e.target.value)}
                    placeholder="Tìm câu hỏi trong kho…"
                    aria-label="Tìm trong Kho hệ thống"
                    className="h-8 w-full rounded-md border border-line bg-surface-2 pr-2.5 pl-8 text-[12px] text-ink outline-none placeholder:text-ink-4 focus:border-accent focus:bg-surface"
                  />
                </div>

                {sysLoading ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-[12px] text-ink-4">
                    <Loader2 className="size-3.5 animate-spin text-accent" /> Đang tải…
                  </div>
                ) : sysError ? (
                  <p className="rounded-md bg-danger-soft p-2.5 text-center text-[11.5px] text-danger">
                    {sysError}
                  </p>
                ) : sysItems.length === 0 ? (
                  <p className="px-2 py-6 text-center text-[12px] text-ink-4">
                    Không có câu hỏi khớp bộ lọc.
                  </p>
                ) : (
                  <>
                    <ul className="space-y-1.5">
                      {sysItems.map((q) => {
                        const cog = cognitiveLabel(q.cognitive);
                        return (
                          <li
                            key={q.uid}
                            className="rounded-md border border-line bg-surface p-2 transition-colors hover:border-line-strong"
                          >
                            <div className="flex flex-wrap items-center gap-1 text-[10px]">
                              <span className="rounded-sm bg-surface-2 px-1.5 py-0.5 font-medium text-ink-2">
                                {curatedTypeLabel(q.type)}
                              </span>
                              {cog ? (
                                <span className="rounded-sm bg-accent-soft px-1.5 py-0.5 text-accent">
                                  {cog}
                                </span>
                              ) : null}
                              {q.figureUrl ? (
                                <span className="inline-flex items-center gap-0.5 rounded-sm bg-warn-soft px-1 py-0.5 text-warn">
                                  <ImageIcon className="size-2.5" /> Hình
                                </span>
                              ) : null}
                            </div>
                            {q.primaryNodeName ? (
                              <p className="mt-1 truncate text-[10.5px] text-ink-4">
                                {q.primaryNodeName}
                              </p>
                            ) : null}
                            <div className="mt-1 line-clamp-3 text-[11.5px] leading-snug text-ink-2">
                              <SidebarMathText text={q.stem} />
                            </div>
                            <div className="mt-2 flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const nextNum =
                                    outline.filter((o) => o.kind === 'question').length + 1;
                                  const snippet = renderCuratedQuestionHtml(q, nextNum);
                                  onInsertHtml?.(`${snippet}<p><br></p>`);
                                }}
                                className="inline-flex h-6 flex-1 items-center justify-center gap-1 rounded-sm bg-surface-2 px-1.5 text-[11px] font-medium text-ink-2 transition-colors hover:bg-accent-soft hover:text-accent"
                              >
                                <Plus className="size-3" /> Chèn vào đề
                              </button>
                              <button
                                type="button"
                                title="Xem chi tiết câu hỏi"
                                aria-label="Xem chi tiết câu hỏi"
                                onClick={() => setPreviewBankItem({ kind: 'system', q })}
                                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border border-line text-ink-3 transition-colors hover:border-ink-3 hover:text-ink"
                              >
                                <Eye className="size-3" />
                              </button>
                              {onAttachBankNote ? (
                                <button
                                  type="button"
                                  title="Gắn câu mẫu làm ngữ cảnh AI"
                                  onClick={() =>
                                    onAttachBankNote({
                                      id: `sys-${q.uid}`,
                                      label: q.primaryNodeName || q.subjectName,
                                      content: `${q.stem}${q.options?.length ? '\n' + q.options.join(' | ') : ''}`.slice(
                                        0,
                                        600,
                                      ),
                                    })
                                  }
                                  className="inline-flex h-6 items-center justify-center gap-1 rounded-sm border border-line px-1.5 text-[11px] font-medium text-ink-3 transition-colors hover:border-accent hover:text-accent"
                                >
                                  <Sparkles className="size-2.5" /> Gắn AI
                                </button>
                              ) : null}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                    <Link
                      href="/question-bank?tab=system"
                      onClick={() => onFlush?.()}
                      className="block pt-1 text-center text-[11.5px] font-medium text-accent hover:underline"
                    >
                      Mở Kho hệ thống →
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: USER FILE LIBRARY (Tài liệu AI) */}
        {tab === 'files' && (
          <div className="px-2.5 pb-4 space-y-2.5">
            {!user ? (
              <div className="rounded-md border border-border-1 bg-surface-2/60 p-3 text-center">
                <p className="text-[12px] font-medium text-ink-2">Đăng nhập để dùng Thư viện tài liệu</p>
                <p className="mt-1 text-[11px] text-ink-4">
                  Tải lên PDF, Word, giáo án để AI lấy đúng thông tin khi soạn đề.
                </p>
              </div>
            ) : (
              <>
                <div className="rounded-md border border-border-1 bg-surface-2/40 p-2 space-y-2">
                  <div className="flex items-center gap-1.5">
                    <Folder className="h-3.5 w-3.5 shrink-0 text-ink-3" />
                    <input
                      type="text"
                      list="library-folder-suggestions"
                      value={uploadFolder}
                      onChange={(e) => setUploadFolder(e.target.value)}
                      placeholder="Tên thư mục (vd: Sinh 12)"
                      className="h-7 min-w-0 flex-1 rounded border border-border-1 bg-surface px-2 text-[11.5px] text-ink placeholder:text-ink-4 focus:border-ink focus:outline-none"
                    />
                    <datalist id="library-folder-suggestions">
                      {libraryFolders.map((folder) => (
                        <option key={folder} value={folder} />
                      ))}
                    </datalist>
                  </div>
                  <input
                    ref={libraryInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.docx,.txt,.md,.csv,.html,.htm"
                    className="hidden"
                    onChange={(e) => void handleUploadLibraryFiles(e.target.files)}
                  />
                  <button
                    type="button"
                    disabled={uploadingLibrary}
                    onClick={() => libraryInputRef.current?.click()}
                    className="flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-ink px-2.5 text-[12px] font-medium text-surface transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {uploadingLibrary ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Đang xử lý & tách đoạn...
                      </>
                    ) : (
                      <>
                        <Upload className="h-3.5 w-3.5" />
                        Tải tài liệu (.pdf, .docx, .txt)
                      </>
                    )}
                  </button>
                </div>

                {libraryError && (
                  <p className="rounded bg-red-50 px-2 py-1.5 text-[11px] text-red-700 border border-red-200">
                    {libraryError}
                  </p>
                )}

                <div className="space-y-1.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-ink-4" />
                    <input
                      type="text"
                      value={librarySearch}
                      onChange={(e) => setLibrarySearch(e.target.value)}
                      placeholder="Tìm tài liệu..."
                      className="h-7 w-full rounded-md border border-border-1 bg-surface pl-7 pr-2 text-[11.5px] text-ink placeholder:text-ink-4 focus:border-ink focus:outline-none"
                    />
                  </div>

                  {libraryFolders.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => setLibraryFolder('ALL')}
                        className={cn(
                          'rounded px-1.5 py-0.5 text-[10.5px] font-medium transition-colors',
                          libraryFolder === 'ALL'
                            ? 'bg-ink text-surface'
                            : 'bg-surface-2 text-ink-3 hover:text-ink',
                        )}
                      >
                        Tất cả ({libraryFiles.length})
                      </button>
                      {libraryFolders.map((folder) => (
                        <button
                          key={folder}
                          type="button"
                          onClick={() => {
                            setLibraryFolder(folder);
                            setUploadFolder(folder);
                          }}
                          className={cn(
                            'rounded px-1.5 py-0.5 text-[10.5px] font-medium transition-colors truncate max-w-[120px]',
                            libraryFolder === folder
                              ? 'bg-ink text-surface'
                              : 'bg-surface-2 text-ink-3 hover:text-ink',
                          )}
                        >
                          {folder}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {selectedLibraryIds.length > 0 && (
                  <div className="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50/80 px-2.5 py-1.5 text-[11px] text-emerald-800">
                    <span className="font-medium">
                      Đang chọn {selectedLibraryIds.length} tài liệu cho AI
                    </span>
                  </div>
                )}

                {libraryLoading ? (
                  <div className="flex items-center justify-center py-6 text-[12px] text-ink-3 gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Đang tải thư viện...
                  </div>
                ) : filteredLibraryFiles.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border-1 p-4 text-center">
                    <FileText className="mx-auto h-5 w-5 text-ink-4" />
                    <p className="mt-1.5 text-[11.5px] font-medium text-ink-2">
                      {libraryFiles.length === 0 ? 'Chưa có tài liệu nào' : 'Không thấy tài liệu khớp'}
                    </p>
                    <p className="mt-0.5 text-[10.5px] text-ink-4">
                      Tải giáo án, đề cương hoặc PDF để chọn nhanh vào AI.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {filteredLibraryFiles.map((f) => {
                      const selected = selectedLibraryIds.includes(f.id);
                      const isPreviewing = previewFileId === f.id;
                      return (
                        <div
                          key={f.id}
                          className={cn(
                            'rounded-md border p-2 transition-colors',
                            selected
                              ? 'border-emerald-300 bg-emerald-50/50'
                              : 'border-border-1 bg-surface hover:border-border-2',
                          )}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[12px] font-medium text-ink" title={f.title}>
                                {f.title}
                              </p>
                              <p className="mt-0.5 truncate text-[10.5px] text-ink-4">
                                {f.folder} · {f.chunkCount} đoạn · {(f.sizeBytes / 1024).toFixed(1)} KB
                              </p>
                            </div>
                          </div>

                          <div className="mt-2 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onToggleLibraryFile?.(f.id)}
                              className={cn(
                                'flex h-6 flex-1 items-center justify-center gap-1 rounded px-2 text-[11px] font-medium transition-colors',
                                selected
                                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                  : 'bg-surface-2 text-ink-2 hover:bg-surface-3 hover:text-ink',
                              )}
                            >
                              {selected ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  Đang chọn
                                </>
                              ) : (
                                <>
                                  <Plus className="h-3 w-3" />
                                  Đưa vào AI
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              title="Đổi tên / Chuyển thư mục"
                              aria-label={`Sửa ${f.title}`}
                              onClick={() => {
                                if (editingFileId === f.id) {
                                  setEditingFileId(null);
                                } else {
                                  setEditingFileId(f.id);
                                  setEditFileTitle(f.title);
                                  setEditFileFolder(f.folder);
                                }
                              }}
                              className={cn(
                                'flex h-6 w-6 items-center justify-center rounded border border-border-1 text-ink-3 hover:text-ink',
                                editingFileId === f.id && 'bg-surface-2 text-ink',
                              )}
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              title="Xem nội dung trích xuất"
                              aria-label={`Xem ${f.title}`}
                              onClick={() => void handlePreviewLibraryFile(f.id)}
                              className={cn(
                                'flex h-6 w-6 items-center justify-center rounded border border-border-1 text-ink-3 hover:text-ink',
                                isPreviewing && 'bg-surface-2 text-ink',
                              )}
                            >
                              <Eye className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              title="Xóa tài liệu"
                              aria-label={`Xóa ${f.title}`}
                              onClick={() => void handleDeleteLibraryFile(f.id)}
                              className="flex h-6 w-6 items-center justify-center rounded border border-border-1 text-ink-3 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>

                          {editingFileId === f.id && (
                            <div className="mt-2 space-y-1.5 rounded border border-border-1 bg-surface-2/60 p-2">
                              <input
                                type="text"
                                value={editFileTitle}
                                onChange={(e) => setEditFileTitle(e.target.value)}
                                placeholder="Tên tài liệu"
                                className="h-7 w-full rounded border border-border-1 bg-surface px-2 text-[11.5px] text-ink focus:border-ink focus:outline-none"
                              />
                              <input
                                type="text"
                                list="library-folder-suggestions"
                                value={editFileFolder}
                                onChange={(e) => setEditFileFolder(e.target.value)}
                                placeholder="Thư mục"
                                className="h-7 w-full rounded border border-border-1 bg-surface px-2 text-[11.5px] text-ink focus:border-ink focus:outline-none"
                              />
                              <div className="flex justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => setEditingFileId(null)}
                                  className="h-6 rounded px-2 text-[11px] text-ink-3 hover:bg-surface-2"
                                >
                                  Huỷ
                                </button>
                                <button
                                  type="button"
                                  disabled={savingFileEdit || !editFileTitle.trim()}
                                  onClick={() => void handleSaveLibraryFileEdit(f.id)}
                                  className="h-6 rounded bg-ink px-2.5 text-[11px] font-medium text-surface disabled:opacity-50"
                                >
                                  {savingFileEdit ? 'Đang lưu...' : 'Lưu'}
                                </button>
                              </div>
                            </div>
                          )}

                          {isPreviewing && (
                            <div className="mt-2 max-h-40 overflow-y-auto rounded border border-border-1 bg-surface-2/60 p-2 text-[11px] leading-relaxed text-ink-2 whitespace-pre-wrap">
                              {previewLoading ? 'Đang tải nội dung...' : previewContent}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Bottom Quick-Jump Rail & Theme Switcher */}
      <div className="shrink-0 space-y-2 border-t border-line px-2.5 py-2.5">
        <nav aria-label="Điều hướng nhanh" className="space-y-0.5">
          <Link
            href="/hub"
            onClick={() => onFlush?.()}
            className="flex h-7 items-center gap-2 rounded-md px-2 text-[12px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <LayoutGrid className="size-3.5 text-ink-3" aria-hidden />
            <span>Sảnh tính năng</span>
          </Link>
          <Link
            href="/my-exams"
            onClick={() => onFlush?.()}
            className="flex h-7 items-center gap-2 rounded-md px-2 text-[12px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <FolderKanban className="size-3.5 text-ink-3" aria-hidden />
            <span>Đề thi của tôi</span>
          </Link>
          <Link
            href="/exam-releases"
            onClick={() => onFlush?.()}
            className="flex h-7 items-center gap-2 rounded-md px-2 text-[12px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <Layers className="size-3.5 text-ink-3" aria-hidden />
            <span>Bộ mã đề</span>
          </Link>
          <Link
            href={docId ? `/games?doc=${encodeURIComponent(docId)}` : '/games'}
            onClick={() => onFlush?.()}
            className="flex h-7 items-center gap-2 rounded-md px-2 text-[12px] font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"
          >
            <Gamepad2 className="size-3.5 text-ink-3" aria-hidden />
            <span>Trò chơi lớp học</span>
          </Link>
          <Link
            href="/grading"
            onClick={() => onFlush?.()}
            className="flex h-7 items-center gap-2 rounded-md px-2 text-[12px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <GraduationCap className="size-3.5 text-ink-3" aria-hidden />
            <span>Chấm bài thi</span>
          </Link>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('sdt:open-feedback'))}
            className="flex h-7 items-center justify-between gap-2 rounded-md px-2 text-[12px] font-medium text-accent transition-colors hover:bg-accent-soft"
          >
            <span className="inline-flex items-center gap-2">
              <Sparkles className="size-3.5" aria-hidden />
              <span>Góp ý nhận Credit</span>
            </span>
            <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold">
              +500–1k
            </span>
          </button>
        </nav>

        <div className="flex items-center justify-between pt-0.5">
          <span className="text-[11px] font-medium text-ink-4">Giao diện</span>
          <ThemeSwitcher compact />
        </div>
      </div>

      <Dialog
        open={pendingTpl !== null}
        onClose={() => setPendingTpl(null)}
        labelledBy="tpl-confirm-title"
      >
        <h3 id="tpl-confirm-title" className="text-[15.5px] font-semibold text-ink">
          Áp dụng mẫu đề mới?
        </h3>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-2">
          Mẫu <b>{pendingTpl?.title}</b> sẽ thay thế toàn bộ nội dung đang có trên trang soạn. Thầy
          cô vẫn có thể bấm Hoàn tác (Ctrl+Z) nếu cần.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setPendingTpl(null)}
            className="h-8 rounded-md px-3 text-[13px] font-medium text-ink-2 hover:bg-surface-3"
          >
            Huỷ
          </button>
          <button
            type="button"
            onClick={() => {
              if (pendingTpl) applyTemplateNow(pendingTpl.html);
              setPendingTpl(null);
            }}
            className="h-8 rounded-md bg-accent px-3.5 text-[13px] font-medium text-white hover:bg-accent-hover"
          >
            Ghi đè mẫu đề
          </button>
        </div>
      </Dialog>

      <Dialog
        open={previewBankItem !== null}
        onClose={() => setPreviewBankItem(null)}
        className="max-w-2xl"
        labelledBy="bank-preview-title"
      >
        {previewBankItem && (() => {
          const isSystem = previewBankItem.kind === 'system';
          const sysQ = isSystem ? previewBankItem.q : null;
          const mineQ = !isSystem ? previewBankItem.q : null;
          const rawHtml = sysQ
            ? renderCuratedQuestionHtml(sysQ, 1)
            : mineQ
              ? materializeQuestion(mineQ)
              : '';
          const renderedHtml = renderMathInHtml(sanitizeExamHtml(rawHtml));
          const cog = sysQ ? cognitiveLabel(sysQ.cognitive) : '';

          return (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {sysQ ? (
                      <>
                        <span className="rounded bg-surface-2 px-2 py-0.5 font-medium text-ink-2">
                          {curatedTypeLabel(sysQ.type)}
                        </span>
                        {cog ? (
                          <span className="rounded bg-accent-soft px-2 py-0.5 font-medium text-accent">
                            {cog}
                          </span>
                        ) : null}
                        <span className="rounded bg-surface-2 px-2 py-0.5 text-ink-3">
                          {sysQ.subjectName} · Lớp {sysQ.grade}
                        </span>
                      </>
                    ) : mineQ ? (
                      <>
                        <span className="rounded bg-surface-2 px-2 py-0.5 font-semibold text-ink">
                          {mineQ.label}
                        </span>
                        {previewBankItem.kind === 'mine' && previewBankItem.srcTitle ? (
                          <span className="text-ink-4">{previewBankItem.srcTitle}</span>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                  <h3 id="bank-preview-title" className="mt-1.5 text-[15px] font-semibold text-ink">
                    {sysQ?.primaryNodeName || mineQ?.label || 'Xem trước câu hỏi'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewBankItem(null)}
                  className="rounded-md px-2 py-1 text-[12px] text-ink-3 hover:bg-surface-2 hover:text-ink"
                >
                  Đóng
                </button>
              </div>

              <div className="max-h-[55vh] overflow-y-auto rounded-lg border border-line bg-surface p-4">
                <div
                  className="doc-surface !min-h-0 !p-0 !shadow-none text-[14px] leading-relaxed text-ink"
                  dangerouslySetInnerHTML={{ __html: renderedHtml }}
                />

                {sysQ && (sysQ.answer || sysQ.solution) ? (
                  <div className="mt-4 space-y-2 rounded-md border border-emerald-200 bg-emerald-50/70 p-3 text-[13px] text-emerald-950">
                    {sysQ.answer ? (
                      <div>
                        <span className="font-semibold">Đáp án: </span>
                        <SidebarMathText text={sysQ.answer} />
                      </div>
                    ) : null}
                    {sysQ.solution ? (
                      <div className="leading-relaxed">
                        <span className="font-semibold">Hướng dẫn giải: </span>
                        <SidebarMathText text={sysQ.solution} />
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {onAttachBankNote ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (sysQ) {
                        onAttachBankNote({
                          id: `sys-${sysQ.uid}`,
                          label: sysQ.primaryNodeName || sysQ.subjectName,
                          content: `${sysQ.stem}${sysQ.options?.length ? '\n' + sysQ.options.join(' | ') : ''}`.slice(
                            0,
                            600,
                          ),
                        });
                      } else if (mineQ && previewBankItem.kind === 'mine') {
                        onAttachBankNote({
                          id: `bank-${mineQ.id}`,
                          label: mineQ.label,
                          content: `${mineQ.label}: ${previewBankItem.preview.slice(0, 600)}`,
                        });
                      }
                      setPreviewBankItem(null);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-3 text-[12.5px] font-medium text-ink-2 hover:border-accent hover:text-accent"
                  >
                    <Sparkles className="size-3.5" /> Gắn vào AI
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    if (sysQ) {
                      const nextNum = outline.filter((o) => o.kind === 'question').length + 1;
                      const snippet = renderCuratedQuestionHtml(sysQ, nextNum);
                      onInsertHtml?.(`${snippet}<p><br></p>`);
                    } else if (mineQ) {
                      const snippet = materializeQuestion(mineQ);
                      if (snippet) onInsertHtml?.(`${snippet}<p><br></p>`);
                    }
                    setPreviewBankItem(null);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[12.5px] font-medium text-white hover:bg-accent-hover"
                >
                  <Plus className="size-3.5" /> Chèn vào đề
                </button>
              </div>
            </div>
          );
        })()}
      </Dialog>
    </aside>
  );
}
