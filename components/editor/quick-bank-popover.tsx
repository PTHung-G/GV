'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, FileText, Search, X } from 'lucide-react';
import { basePath } from '@/lib/api-url';
import { renderMathInHtml } from '@/lib/math';
import { sanitize } from '@/lib/editor-model';
import { cn } from '@/lib/utils';

type BankQuickItem = {
  id: string;
  label: string;
  topic?: string;
  html: string;
};

const QUICK_STRUCTURES: BankQuickItem[] = [
  {
    id: 'tpl-part-1',
    label: 'PHẦN I. Trắc nghiệm 4 lựa chọn (THPT 2025)',
    topic: 'Khung đề chuẩn',
    html: '<h3>PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn</h3><p class="doc-question"><b>Câu 1.</b> Nội dung câu hỏi…</p><div class="doc-grid"><div class="doc-grid-cell"><p>A. Phương án A</p></div><div class="doc-grid-cell"><p>B. Phương án B</p></div><div class="doc-grid-cell"><p>C. Phương án C</p></div><div class="doc-grid-cell"><p>D. Phương án D</p></div></div>',
  },
  {
    id: 'tpl-part-2',
    label: 'PHẦN II. Trắc nghiệm Đúng/Sai 4 ý a, b, c, d',
    topic: 'Khung đề chuẩn',
    html: '<h3>PHẦN II. Câu trắc nghiệm đúng sai</h3><p class="doc-question"><b>Câu 1.</b> Xét tính đúng sai của các mệnh đề sau:</p><p>a) Mệnh đề a</p><p>b) Mệnh đề b</p><p>c) Mệnh đề c</p><p>d) Mệnh đề d</p>',
  },
  {
    id: 'tpl-part-3',
    label: 'PHẦN III. Câu trả lời ngắn (THPT 2025)',
    topic: 'Khung đề chuẩn',
    html: '<h3>PHẦN III. Câu trắc nghiệm trả lời ngắn</h3><p class="doc-question"><b>Câu 1.</b> Nhập nội dung câu trả lời ngắn…</p>',
  },
  {
    id: 'tpl-part-4',
    label: 'PHẦN IV. Tự luận kèm thang điểm',
    topic: 'Khung đề chuẩn',
    html: '<h3>PHẦN IV. Tự luận</h3><p class="doc-question"><b>Câu 1.</b> (2,0 điểm) Nhập nội dung câu hỏi tự luận…</p>',
  },
];

export function QuickBankPopover({
  open,
  top,
  left,
  onClose,
  onSelectHtml,
}: {
  open: boolean;
  top: number;
  left: number;
  onClose: () => void;
  onSelectHtml: (html: string) => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [tab, setTab] = useState<'bank' | 'templates'>('bank');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [bankItems, setBankItems] = useState<BankQuickItem[]>([]);
  const fetchedRef = useRef(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open || fetchedRef.current) return;
    fetchedRef.current = true;
    setLoading(true);
    fetch(basePath('/api/question-bank'))
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { bank?: { questions?: Array<{ id: string; text?: string; html?: string; topicName?: string }>; nodes?: Array<{ id: string; label: string }> } } | null) => {
        const list = data?.bank?.questions ?? [];
        setBankItems(
          list.slice(0, 60).map((q, idx) => ({
            id: q.id || `q-${idx}`,
            label: (q.text ?? q.html?.replace(/<[^>]+>/g, ' ') ?? `Câu ${idx + 1}`).replace(/\s+/g, ' ').trim(),
            topic: q.topicName || 'Kho câu hỏi',
            html: q.html || `<p>${q.text ?? ''}</p>`,
          })),
        );
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const activeList = useMemo(() => {
    const q = query.trim().toLowerCase();
    const source = tab === 'bank' && bankItems.length > 0 ? bankItems : QUICK_STRUCTURES;
    return source.filter(
      (item) => !q || item.label.toLowerCase().includes(q) || (item.topic ?? '').toLowerCase().includes(q),
    );
  }, [bankItems, query, tab]);

  if (!mounted || !open) return null;

  return createPortal(
    <div
      ref={boxRef}
      data-quick-bank-popover=""
      role="dialog"
      aria-label="Chèn nhanh từ kho và khung đề"
      className="no-print fixed z-50 w-[390px] max-w-[calc(100vw-24px)] rounded-lg border border-line-strong bg-surface p-2.5 shadow-[var(--shadow-lg)]"
      style={{
        top: Math.max(56, Math.min(top, window.innerHeight - 360)),
        left: Math.max(12, Math.min(left, window.innerWidth - 402)),
      }}
    >
      <div className="flex items-center gap-1.5 border-b border-line pb-2">
        <Search className="size-3.5 shrink-0 text-ink-4" aria-hidden />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Tìm câu hỏi hoặc khung chèn nhanh"
          placeholder="Tìm câu từ kho hoặc khung THPT 2025..."
          className="min-w-0 flex-1 bg-transparent text-[12.5px] text-ink outline-none placeholder:text-ink-4"
          autoFocus
        />
        <button
          type="button"
          aria-label="Đóng kho nhanh"
          onClick={onClose}
          className="grid size-6 place-items-center rounded-sm text-ink-3 hover:bg-surface-3"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <div className="mt-2 flex gap-1 rounded-md bg-surface-2 p-0.5">
        <button
          type="button"
          onClick={() => setTab('bank')}
          className={cn(
            'flex h-6 flex-1 items-center justify-center gap-1 rounded-sm text-[11.5px] font-medium transition-colors',
            tab === 'bank' ? 'bg-surface text-ink shadow-[var(--shadow-xs)]' : 'text-ink-3 hover:text-ink',
          )}
        >
          <BookOpen className="size-3" aria-hidden /> Kho câu hỏi ({bankItems.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('templates')}
          className={cn(
            'flex h-6 flex-1 items-center justify-center gap-1 rounded-sm text-[11.5px] font-medium transition-colors',
            tab === 'templates' ? 'bg-surface text-ink shadow-[var(--shadow-xs)]' : 'text-ink-3 hover:text-ink',
          )}
        >
          <FileText className="size-3" aria-hidden /> Khung THPT 2025
        </button>
      </div>

      <div className="mt-2 max-h-60 space-y-1 overflow-y-auto">
        {loading && tab === 'bank' ? (
          <p className="py-6 text-center text-[12px] text-ink-3">Đang tải câu hỏi từ kho…</p>
        ) : activeList.length === 0 ? (
          <p className="py-6 text-center text-[12px] text-ink-3">Không tìm thấy mục phù hợp.</p>
        ) : (
          activeList.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectHtml(item.html);
                onClose();
              }}
              className="block w-full rounded-md border border-transparent px-2.5 py-2 text-left transition-colors hover:border-line hover:bg-surface-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[11px] font-medium text-accent">{item.topic}</span>
                <span className="shrink-0 text-[10.5px] text-ink-4">Chèn ↵</span>
              </div>
              <div
                className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-ink"
                dangerouslySetInnerHTML={{ __html: renderMathInHtml(sanitize(item.html)) }}
              />
            </button>
          ))
        )}
      </div>
    </div>,
    document.body,
  );
}
