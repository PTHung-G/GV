'use client';

import { useRouter } from 'next/navigation';
import { AppFrame } from '@/components/shell/app-frame';
import { ShellHeader } from '@/components/shell/app-shell';
import { MatrixDialog } from '@/components/editor/matrix-dialog';
import { useAuth } from '@/lib/auth-context';
import { useDocs } from '@/lib/docs-store';
import { SUBJECTS } from '@/lib/site';

export default function MatrixStandalonePage() {
  const router = useRouter();
  const { user } = useAuth();
  const { create } = useDocs();

  return (
    <AppFrame>
      <ShellHeader
        title="Ma trận & Đặc tả đề thi"
        subtitle="Chuẩn CV 7991 · THPT 2025 · Thông tư 27"
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
          <MatrixDialog
            inline
            findings={[]}
            notice=""
            reviewing={false}
            owner={user?.id}
            subject="Toán"
            grade="9"
            onCreate={(template) => {
              const m = template.matrix;
              const g = Number(m.grade);
              const id = create({
                title: m.title,
                subject: SUBJECTS.find((s) => s.label === m.subject.trim())?.id ?? m.subject,
                grade: Number.isInteger(g) && g >= 1 && g <= 12 ? g : null,
                matrixBinding: { template, approved: {} },
              });
              router.push(
                `/doc/${id}?initialPrompt=${encodeURIComponent(
                  'Soạn một đề kiểm tra hoàn chỉnh theo ma trận và bản đặc tả đã gắn. Ghi rõ điểm từng câu.',
                )}`,
              );
            }}
            onClose={() => {}}
          />
        </div>
      </div>
    </AppFrame>
  );
}
