'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowUp, Command, Sparkles } from 'lucide-react';
import { loadCustomPrompts, subscribeCustomPrompts } from '@/lib/custom-prompts';
import { cn } from '@/lib/utils';

export type SlashPromptItem = {
  command: string;
  label: string;
  description: string;
  prompt: string;
};

export const SLASH_PROMPTS: SlashPromptItem[] = [
  {
    command: '/tao-de-thpt-2025',
    label: 'Soạn đề chuẩn 4 phần THPT 2025',
    description: 'Phần I (TN), Phần II (Đúng/Sai), Phần III (Trả lời ngắn), Phần IV (Tự luận)',
    prompt:
      'Soạn một đề kiểm tra hoàn chỉnh chuẩn cấu trúc 4 phần THPT 2025 gồm Trắc nghiệm A–D, Đúng/Sai 4 ý, Trả lời ngắn và Tự luận kèm công thức LaTeX.',
  },
  {
    command: '/tao-dap-an',
    label: 'Giải chi tiết & lập barem',
    description: 'Viết lời giải từng câu và phân bổ thang điểm chuẩn xác',
    prompt: 'Giải đề đang mở, viết hướng dẫn chấm và thang điểm chi tiết cho từng câu.',
  },
  {
    command: '/doi-so-lieu',
    label: 'Đổi số liệu tạo đề tương đương',
    description: 'Giữ nguyên dạng bài và độ khó, thay mới số liệu các câu hỏi',
    prompt:
      'Giữ nguyên cấu trúc và ma trận độ khó của đề đang mở, đổi số liệu toàn bộ câu hỏi để tạo thành một đề tương đương mới.',
  },
  {
    command: '/them-van-dung-cao',
    label: 'Bổ sung 2 câu Vận dụng cao',
    description: 'Tăng cường câu phân hóa bám sát chủ đề đề hiện tại',
    prompt: 'Bổ sung thêm 2 câu hỏi mức Vận dụng cao bám sát chủ đề của đề đang mở.',
  },
  {
    command: '/soat-loi-de',
    label: 'Soát lỗi & kiểm tra đáp án nhiễu',
    description: 'Kiểm tra công thức toán, diễn đạt và tính hợp lý các phương án',
    prompt:
      'Rà soát toàn bộ đề đang mở xem có lỗi diễn đạt, sai công thức toán học hoặc phương án nhiễu nào chưa chuẩn không.',
  },
];

export function FloatingAskBar({
  onSubmitPrompt,
  onOpenAiPanel,
}: {
  onSubmitPrompt: (prompt: string) => void;
  onOpenAiPanel: () => void;
}) {
  const [value, setValue] = useState('');
  const [customList, setCustomList] = useState<SlashPromptItem[]>([]);

  useEffect(() => {
    const sync = () =>
      setCustomList(
        loadCustomPrompts().map((cp) => ({
          command: cp.command,
          label: cp.label,
          description: cp.prompt,
          prompt: cp.prompt,
        })),
      );
    sync();
    return subscribeCustomPrompts(sync);
  }, []);

  const allPrompts = useMemo(() => [...customList, ...SLASH_PROMPTS], [customList]);
  const slashOpen = value.startsWith('/');
  const query = slashOpen ? value.slice(1).toLowerCase() : '';
  const filtered = allPrompts.filter(
    (item) =>
      !query ||
      item.command.toLowerCase().includes(query) ||
      item.label.toLowerCase().includes(query),
  );

  const submit = (text?: string) => {
    const clean = (text ?? value).trim();
    if (!clean) return;
    const matched = allPrompts.find((item) => item.command === clean);
    onSubmitPrompt(matched ? matched.prompt : clean);
    setValue('');
  };

  return (
    <div
      data-floating-ask-bar=""
      className="no-print pointer-events-none sticky bottom-4 z-20 mx-auto flex w-full max-w-[540px] flex-col items-center px-3"
    >
      {slashOpen && (
        <div
          data-slash-menu=""
          role="listbox"
          aria-label="Lệnh mẫu AI"
          className="pointer-events-auto mb-2 w-full overflow-hidden rounded-lg border border-line bg-surface p-1.5 shadow-[var(--shadow-lg)]"
        >
          <p className="flex items-center gap-1.5 px-2.5 py-1 text-[10.5px] font-semibold tracking-wider text-ink-4 uppercase">
            <Command className="size-3" aria-hidden /> Lệnh tắt soạn đề
          </p>
          {filtered.length === 0 ? (
            <p className="px-2.5 py-2 text-[12.5px] text-ink-3">
              Không có lệnh phù hợp. Nhấn Enter để gửi trực tiếp cho AI.
            </p>
          ) : (
            <ul className="max-h-56 space-y-0.5 overflow-y-auto">
              {filtered.map((item) => (
                <li key={item.command}>
                  <button
                    type="button"
                    onClick={() => submit(item.prompt)}
                    className="flex w-full items-start justify-between gap-2 rounded-md px-2.5 py-1.5 text-left transition-colors hover:bg-surface-3"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12.5px] font-medium text-ink">
                        {item.label}
                      </span>
                      <span className="block truncate text-[11.5px] text-ink-3">
                        {item.description}
                      </span>
                    </span>
                    <code className="shrink-0 rounded-sm bg-surface-2 px-1.5 py-0.5 text-[10.5px] text-accent">
                      {item.command}
                    </code>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="pointer-events-auto flex h-11 w-full items-center gap-2 rounded-full border border-line-strong bg-surface pr-1.5 pl-3.5 shadow-[var(--shadow-md)] transition-shadow focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/15">
        <button
          type="button"
          onClick={onOpenAiPanel}
          title="Mở ngăn Trợ lý AI"
          aria-label="Mở ngăn Trợ lý AI"
          className="grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-accent transition-colors hover:bg-accent hover:text-white"
        >
          <Sparkles className="size-3.5" aria-hidden />
        </button>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (slashOpen && filtered.length === 1) {
                submit(filtered[0].prompt);
              } else {
                submit();
              }
            } else if (e.key === 'Escape' && slashOpen) {
              setValue('');
            }
          }}
          aria-label="Hỏi nhanh AI về đề này"
          placeholder="Hỏi AI về đề này hoặc gõ / để chọn lệnh nhanh…"
          className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-4"
        />
        <button
          type="button"
          aria-label="Thực hiện yêu cầu nhanh"
          disabled={!value.trim()}
          onClick={() => submit()}
          className={cn(
            'grid size-8 shrink-0 place-items-center rounded-full text-white transition-colors',
            value.trim() ? 'bg-accent hover:bg-accent-hover' : 'bg-line-strong',
          )}
        >
          <ArrowUp className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
