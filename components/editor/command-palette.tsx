'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  Command,
  Download,
  FileDown,
  FileText,
  FileUp,
  Hash,
  Moon,
  Plus,
  Search,
  Settings2,
  Sparkles,
  SplitSquareHorizontal,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { useTheme } from '@/lib/theme-context';
import {
  addCustomPrompt,
  loadCustomPrompts,
  removeCustomPrompt,
  subscribeCustomPrompts,
  type CustomSlashPrompt,
} from '@/lib/custom-prompts';
import type { ExamDoc } from '@/lib/docs-store';
import { cn } from '@/lib/utils';

export type PaletteAction = {
  id: string;
  group: string;
  label: string;
  hint?: string;
  Icon: typeof Search;
  run: () => void;
};

export function CommandPalette({
  open,
  onClose,
  docs,
  currentDocId,
  onNavigateDoc,
  onOpenSettings,
  onToggleReferencePane,
  onRenumberQuestions,
  onGenerateAnswerKey,
  onOpenExport,
  onExportDocx,
  onImportDocx,
  onToggleFocusCanvas,
  onRunCustomPrompt,
}: {
  open: boolean;
  onClose: () => void;
  docs: ExamDoc[];
  currentDocId: string;
  onNavigateDoc: (id: string) => void;
  onOpenSettings: () => void;
  onToggleReferencePane: () => void;
  onRenumberQuestions: () => void;
  onGenerateAnswerKey: () => void;
  onOpenExport: () => void;
  onExportDocx: () => void;
  onImportDocx: () => void;
  onToggleFocusCanvas: () => void;
  onRunCustomPrompt: (promptText: string) => void;
}) {
  const { setTheme } = useTheme();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [customPrompts, setCustomPrompts] = useState<CustomSlashPrompt[]>([]);
  const [creatingPrompt, setCreatingPrompt] = useState(false);
  const [newCmd, setNewCmd] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newPromptBody, setNewPromptBody] = useState('');

  useEffect(() => {
    setCustomPrompts(loadCustomPrompts());
    return subscribeCustomPrompts(() => setCustomPrompts(loadCustomPrompts()));
  }, []);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setCreatingPrompt(false);
    }
  }, [open]);

  const actions = useMemo<PaletteAction[]>(() => {
    const base: PaletteAction[] = [
      {
        id: 'settings',
        group: 'Trình soạn thảo',
        label: 'Thiết lập đề thi & tiêu đề 2 cột',
        hint: 'Phông chữ, Quốc hiệu / Trường, quy ước AI',
        Icon: Settings2,
        run: onOpenSettings,
      },
      {
        id: 'split-ref',
        group: 'Trình soạn thảo',
        label: 'Bật / tắt Đối chiếu ảnh đề gốc song song',
        hint: 'Xem ảnh chụp cạnh trang đề đang soạn',
        Icon: SplitSquareHorizontal,
        run: onToggleReferencePane,
      },
      {
        id: 'renumber',
        group: 'Trình soạn thảo',
        label: 'Đánh lại số thứ tự Câu 1..N toàn đề',
        hint: 'Chuẩn hóa số câu liên tục theo từng Phần',
        Icon: Hash,
        run: onRenumberQuestions,
      },
      {
        id: 'canvas-mode',
        group: 'Trình soạn thảo',
        label: 'Chuyển chế độ Tập trung / Trang giấy A4',
        Icon: FileText,
        run: onToggleFocusCanvas,
      },
      {
        id: 'gen-key',
        group: 'Đáp án & Xuất bản',
        label: 'AI giải chi tiết & tạo bảng đáp án',
        Icon: Sparkles,
        run: onGenerateAnswerKey,
      },
      {
        id: 'export-pdf',
        group: 'Đáp án & Xuất bản',
        label: 'Xuất đề PDF & Phiếu tô trắc nghiệm OMR',
        Icon: Download,
        run: onOpenExport,
      },
      {
        id: 'export-docx',
        group: 'Đáp án & Xuất bản',
        label: 'Tải tệp Word (.docx)',
        Icon: FileDown,
        run: onExportDocx,
      },
      {
        id: 'import-docx',
        group: 'Đáp án & Xuất bản',
        label: 'Nhập đề từ tệp Word (.docx)',
        Icon: FileUp,
        run: onImportDocx,
      },
      {
        id: 'theme-light',
        group: 'Giao diện',
        label: 'Giao diện Sáng (Light)',
        Icon: Sun,
        run: () => setTheme('light'),
      },
      {
        id: 'theme-paper',
        group: 'Giao diện',
        label: 'Giao diện Giấy ấm dịu mắt (Paper)',
        Icon: BookMarked,
        run: () => setTheme('paper'),
      },
      {
        id: 'theme-dark',
        group: 'Giao diện',
        label: 'Giao diện Tối (Dark)',
        Icon: Moon,
        run: () => setTheme('dark'),
      },
    ];

    const savedItems: PaletteAction[] = customPrompts.map((cp) => ({
      id: `cp-${cp.id}`,
      group: 'Lệnh AI cá nhân đã lưu',
      label: `${cp.label} (${cp.command})`,
      hint: cp.prompt.slice(0, 64),
      Icon: Sparkles,
      run: () => onRunCustomPrompt(cp.prompt),
    }));

    const docItems: PaletteAction[] = docs
      .filter((d) => d.kind !== 'answer-key' && d.id !== currentDocId)
      .slice(0, 15)
      .map((d) => ({
        id: `doc-${d.id}`,
        group: 'Chuyển nhanh sang đề khác',
        label: d.title || 'Đề chưa đặt tên',
        Icon: FileText,
        run: () => onNavigateDoc(d.id),
      }));

    return [...savedItems, ...base, ...docItems];
  }, [
    currentDocId,
    customPrompts,
    docs,
    onExportDocx,
    onGenerateAnswerKey,
    onImportDocx,
    onNavigateDoc,
    onOpenExport,
    onOpenSettings,
    onRenumberQuestions,
    onRunCustomPrompt,
    onToggleFocusCanvas,
    onToggleReferencePane,
    setTheme,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('vi');
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLocaleLowerCase('vi').includes(q) ||
        (a.hint ?? '').toLocaleLowerCase('vi').includes(q) ||
        a.group.toLocaleLowerCase('vi').includes(q),
    );
  }, [actions, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const saveNewCustomPrompt = () => {
    if (!newLabel.trim() || !newPromptBody.trim()) return;
    addCustomPrompt({
      command: newCmd.trim() || newLabel.trim(),
      label: newLabel.trim(),
      prompt: newPromptBody.trim(),
    });
    setNewCmd('');
    setNewLabel('');
    setNewPromptBody('');
    setCreatingPrompt(false);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      labelledBy="cmd-palette-title"
      className="max-w-lg p-0"
    >
      <div data-command-palette="" className="flex max-h-[82dvh] flex-col overflow-hidden">
        <h2 id="cmd-palette-title" className="sr-only">
          Bảng điều khiển nhanh
        </h2>

        {/* Search input */}
        <div className="flex items-center gap-2.5 border-b border-line px-3.5 py-2.5">
          <Search className="size-4 shrink-0 text-ink-4" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (creatingPrompt) return;
              if (e.key === 'ArrowDown' && filtered.length) {
                e.preventDefault();
                setActiveIndex((i) => (i + 1) % filtered.length);
              } else if (e.key === 'ArrowUp' && filtered.length) {
                e.preventDefault();
                setActiveIndex((i) => (i - 1 + filtered.length) % filtered.length);
              } else if (e.key === 'Enter' && filtered[activeIndex]) {
                e.preventDefault();
                const picked = filtered[activeIndex];
                onClose();
                picked.run();
              }
            }}
            aria-label="Tìm lệnh nhanh hoặc đề thi"
            placeholder="Tìm lệnh nhanh, chuyển đề hoặc gõ tên thao tác…"
            className="h-7 min-w-0 flex-1 bg-transparent text-[13.5px] text-ink outline-none placeholder:text-ink-4"
            autoFocus
          />
          <button
            type="button"
            onClick={() => setCreatingPrompt((v) => !v)}
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-accent-soft px-2 text-[11.5px] font-semibold text-accent hover:bg-accent hover:text-white"
          >
            <Plus className="size-3.5" /> Lưu lệnh / mới
          </button>
          <button
            type="button"
            aria-label="Đóng bảng lệnh"
            onClick={onClose}
            className="grid size-6 place-items-center rounded-sm text-ink-4 hover:bg-surface-3 hover:text-ink"
          >
            <X className="size-3.5" />
          </button>
        </div>

        {/* Inline Saved Custom Prompt Creator */}
        {creatingPrompt ? (
          <div className="space-y-2.5 border-b border-line bg-surface-2 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-ink">
                Tạo lệnh AI cá nhân (dùng được ngay khi gõ `/` trên mặt giấy &amp; AI Chat)
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                aria-label="Tên lệnh cá nhân"
                placeholder="Tên gợi nhớ (VD: Chuỗi phản ứng Hóa)"
                className="h-8 rounded-md border border-line bg-surface px-2.5 text-[12px] text-ink outline-none focus:border-accent"
              />
              <input
                value={newCmd}
                onChange={(e) => setNewCmd(e.target.value)}
                aria-label="Từ khoá lệnh /"
                placeholder="Lệnh tắt (VD: /chuoi-pu)"
                className="h-8 rounded-md border border-line bg-surface px-2.5 font-mono text-[12px] text-ink outline-none focus:border-accent"
              />
            </div>
            <textarea
              rows={2}
              value={newPromptBody}
              onChange={(e) => setNewPromptBody(e.target.value)}
              aria-label="Nội dung chỉ dẫn cho AI"
              placeholder="Nội dung yêu cầu AI thực hiện (VD: Tạo 1 câu tự luận hoàn thành chuỗi 4 phương trình phản ứng hoá học kèm điều kiện)…"
              className="w-full resize-none rounded-md border border-line bg-surface px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-accent"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setCreatingPrompt(false)}
                className="h-7 rounded-md px-2.5 text-[12px] font-medium text-ink-3 hover:bg-surface-3"
              >
                Huỷ
              </button>
              <button
                type="button"
                disabled={!newLabel.trim() || !newPromptBody.trim()}
                onClick={saveNewCustomPrompt}
                className="h-7 rounded-md bg-accent px-3 text-[12px] font-semibold text-white hover:bg-accent-hover disabled:opacity-45"
              >
                Lưu lệnh cá nhân
              </button>
            </div>
          </div>
        ) : null}

        {/* Action Results */}
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-[12.5px] text-ink-4">
              Không có lệnh phù hợp. Thử bấm &ldquo;+ Lưu lệnh / mới&rdquo; để tạo lệnh riêng.
            </p>
          ) : (
            <ul className="space-y-0.5">
              {filtered.map((item, idx) => {
                const Icon = item.Icon;
                const active = idx === activeIndex;
                const prevGroup = idx > 0 ? filtered[idx - 1].group : '';
                const cpId = item.id.startsWith('cp-') ? item.id.slice(3) : null;
                return (
                  <li key={item.id}>
                    {item.group !== prevGroup ? (
                      <p className="mt-1.5 px-2 py-1 text-[10.5px] font-semibold tracking-wider text-ink-4 uppercase">
                        {item.group}
                      </p>
                    ) : null}
                    <div
                      className={cn(
                        'flex items-center gap-2 rounded-md px-2.5 py-1.5 transition-colors',
                        active ? 'bg-accent-soft text-ink' : 'text-ink-2 hover:bg-surface-2',
                      )}
                      onMouseEnter={() => setActiveIndex(idx)}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          item.run();
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <Icon
                          className={cn('size-4 shrink-0', active ? 'text-accent' : 'text-ink-3')}
                          aria-hidden
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12.5px] font-medium text-ink">
                            {item.label}
                          </span>
                          {item.hint ? (
                            <span className="block truncate text-[11px] text-ink-3">
                              {item.hint}
                            </span>
                          ) : null}
                        </span>
                      </button>
                      {cpId ? (
                        <button
                          type="button"
                          aria-label="Xoá lệnh cá nhân"
                          onClick={() => removeCustomPrompt(cpId)}
                          className="grid size-6 shrink-0 place-items-center rounded-sm text-ink-4 hover:bg-danger-soft hover:text-danger"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-line bg-surface-2 px-3.5 py-1.5 text-[11px] text-ink-4">
          <span className="flex items-center gap-1">
            <Command className="size-3" /> Mở nhanh bất cứ lúc nào bằng{' '}
            <kbd className="rounded-sm border border-line bg-surface px-1 font-mono text-[10px]">
              Ctrl+K
            </kbd>
          </span>
          <span>↑↓ di chuyển · Enter chọn</span>
        </div>
      </div>
    </Dialog>
  );
}
