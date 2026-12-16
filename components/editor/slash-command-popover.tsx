'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlignJustify,
  BookOpen,
  CheckSquare,
  FileText,
  Globe,
  Heading3,
  Image as ImageIcon,
  ListChecks,
  Minus,
  PenLine,
  Sigma,
  Sparkles,
  Table,
  Variable,
} from 'lucide-react';
import {
  loadCustomPrompts,
  subscribeCustomPrompts,
  type CustomSlashPrompt,
} from '@/lib/custom-prompts';
import { cn } from '@/lib/utils';

export type CanvasSlashActionKind =
  | 'ai'
  | 'mc'
  | 'en-mc'
  | 'tf'
  | 'short'
  | 'essay'
  | 'context'
  | 'dotted'
  | 'math-inline'
  | 'math-display'
  | 'figure'
  | 'table'
  | 'section'
  | 'page-break';

export type CanvasSlashItem = {
  id: string;
  command: string;
  label: string;
  hint: string;
  Icon: typeof Sparkles;
  customPrompt?: string;
};

export const CANVAS_SLASH_ITEMS: CanvasSlashItem[] = [
  {
    id: 'ai',
    command: '/ai',
    label: 'AI viết tiếp câu hỏi tại đây',
    hint: 'Gợi ý câu hỏi mới bám sát chủ đề đề đang mở',
    Icon: Sparkles,
  },
  {
    id: 'mc',
    command: '/trac-nghiem',
    label: 'Câu trắc nghiệm 4 lựa chọn (A–D)',
    hint: 'Tự động đánh số Câu tiếp theo kèm lưới 4 đáp án',
    Icon: ListChecks,
  },
  {
    id: 'tf',
    command: '/dung-sai',
    label: 'Câu Đúng/Sai 4 ý (THPT 2025)',
    hint: 'Câu hỏi kèm 4 mệnh đề a), b), c), d)',
    Icon: CheckSquare,
  },
  {
    id: 'short',
    command: '/tra-loi-ngan',
    label: 'Câu trả lời ngắn (THPT 2025)',
    hint: 'Câu hỏi điền kết quả số chuẩn Phần III',
    Icon: PenLine,
  },
  {
    id: 'essay',
    command: '/tu-luan',
    label: 'Câu tự luận kèm thang điểm',
    hint: 'Câu tự luận kèm ghi chú điểm thành phần',
    Icon: FileText,
  },
  {
    id: 'en-mc',
    command: '/cau-tieng-anh',
    label: 'Câu Tiếng Anh (Question A–D)',
    hint: 'Chèn câu hỏi chuẩn Tiếng Anh với Question N và Option A–D',
    Icon: Globe,
  },
  {
    id: 'context',
    command: '/ngu-lieu',
    label: 'Khung ngữ liệu / Bài đọc',
    hint: 'Đoạn trích, bài đọc hiểu hoặc thông tin dùng chung cho nhóm câu',
    Icon: BookOpen,
  },
  {
    id: 'dotted',
    command: '/dong-ke',
    label: 'Dòng kẻ chấm viết tự luận',
    hint: 'Chèn 5 dòng chấm cho học sinh viết trực tiếp vào đề',
    Icon: AlignJustify,
  },
  {
    id: 'math-inline',
    command: '/cong-thuc',
    label: 'Công thức trong dòng (x)',
    hint: 'Mở bộ gõ công thức Toán – Lý – Hóa tại con trỏ',
    Icon: Variable,
  },
  {
    id: 'math-display',
    command: '/cong-thuc-khoi',
    label: 'Công thức riêng dòng ∑',
    hint: 'Chèn phương trình căn giữa dòng độc lập',
    Icon: Sigma,
  },
  {
    id: 'figure',
    command: '/hinh-hoc',
    label: 'Vẽ hình học / đồ thị hàm số',
    hint: 'Mở trình dựng hình phẳng và bảng biến thiên',
    Icon: ImageIcon,
  },
  {
    id: 'table',
    command: '/bang',
    label: 'Chèn bảng 3 × 3',
    hint: 'Bảng số liệu hoặc bảng giá trị hàm số',
    Icon: Table,
  },
  {
    id: 'section',
    command: '/phan-moi',
    label: 'Tiêu đề Phần mới',
    hint: 'Thêm tiêu đề PHẦN và đặt lại bộ đếm Câu 1',
    Icon: Heading3,
  },
  {
    id: 'page-break',
    command: '/ngat-trang',
    label: 'Ngắt sang trang A4 mới',
    hint: 'Đẩy phần nội dung sau sang tờ giấy mới',
    Icon: Minus,
  },
];

export function SlashCommandPopover({
  open,
  query,
  top,
  left,
  onSelect,
  onSelectCustomPrompt,
  onClose,
}: {
  open: boolean;
  query: string;
  top: number;
  left: number;
  onSelect: (kind: CanvasSlashActionKind) => void;
  onSelectCustomPrompt?: (prompt: string) => void;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [customPrompts, setCustomPrompts] = useState<CustomSlashPrompt[]>([]);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
    setCustomPrompts(loadCustomPrompts());
    return subscribeCustomPrompts(() => setCustomPrompts(loadCustomPrompts()));
  }, []);

  const items = useMemo<CanvasSlashItem[]>(() => {
    const saved: CanvasSlashItem[] = customPrompts.map((cp) => ({
      id: `custom:${cp.id}`,
      command: cp.command,
      label: cp.label,
      hint: `Lệnh cá nhân · ${cp.prompt.slice(0, 48)}`,
      Icon: Sparkles,
      customPrompt: cp.prompt,
    }));
    const all = [...saved, ...CANVAS_SLASH_ITEMS];
    const q = query.trim().toLocaleLowerCase('vi');
    if (!q) return all;
    return all.filter(
      (item) =>
        item.command.slice(1).toLocaleLowerCase('vi').includes(q) ||
        item.label.toLocaleLowerCase('vi').includes(q),
    );
  }, [customPrompts, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  const executeItem = (item: CanvasSlashItem) => {
    if (item.customPrompt && onSelectCustomPrompt) {
      onSelectCustomPrompt(item.customPrompt);
      return;
    }
    onSelect(item.id as CanvasSlashActionKind);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (!items.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        setActiveIndex((prev) => (prev + 1) % items.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        const picked = items[activeIndex] ?? items[0];
        if (picked) executeItem(picked);
      }
    };
    const onDown = (e: MouseEvent) => {
      const node = e.target as Node | null;
      if (node && popRef.current?.contains(node)) return;
      onClose();
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('mousedown', onDown, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('mousedown', onDown, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex, items, onClose, open]);

  if (!mounted || !open || items.length === 0) return null;

  const clampedTop = Math.max(56, Math.min(top, window.innerHeight - 330));
  const clampedLeft = Math.max(12, Math.min(left, window.innerWidth - 336));

  return createPortal(
    <div
      ref={popRef}
      data-canvas-slash-popover=""
      role="listbox"
      aria-label="Menu lệnh chèn nhanh"
      style={{ position: 'fixed', top: clampedTop, left: clampedLeft, width: 320 }}
      className="sdt-dropdown-panel no-print z-50 overflow-hidden"
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="flex items-center justify-between px-2 py-1">
        <span className="text-[10.5px] font-semibold tracking-wider text-ink-4 uppercase">
          Chèn nhanh vào trang đề
        </span>
        <span className="text-[10px] text-ink-4">↑↓ · Enter</span>
      </div>
      <ul className="max-h-[268px] space-y-0.5 overflow-y-auto">
        {items.map((item, idx) => {
          const Icon = item.Icon;
          const active = idx === activeIndex;
          return (
            <li key={item.id}>
              <button
                type="button"
                role="option"
                aria-selected={active}
                data-slash-option={item.id}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => executeItem(item)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors',
                  active ? 'bg-accent-soft text-ink' : 'text-ink-2 hover:bg-surface-2',
                )}
              >
                <span
                  className={cn(
                    'grid size-7 shrink-0 place-items-center rounded-md border',
                    active
                      ? 'border-accent/30 bg-surface text-accent'
                      : 'border-line bg-surface-2 text-ink-3',
                  )}
                >
                  <Icon className="size-3.5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-[12.5px] font-medium text-ink">
                      {item.label}
                    </span>
                    <code className="shrink-0 font-mono text-[10px] text-accent">
                      {item.command}
                    </code>
                  </span>
                  <span className="block truncate text-[11px] text-ink-3">{item.hint}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>,
    document.body,
  );
}
