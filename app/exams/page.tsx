import type { Metadata } from 'next';
import Link from 'next/link';
import { ExamsShell } from '@/components/exams/exams-shell';
import { ExamsBrowser } from '@/components/exams/exams-browser';
import { listAllCommunityExams } from '@/lib/server/community-exams-store';
import { SUBJECTS } from '@/lib/site';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Đề thi được chia sẻ',
  description: 'Tìm đề mẫu theo môn và lớp, sao về trình soạn để chỉnh theo ý, trộn mã đề và chấm bài.',
};

export default async function ExamsPage() {
  const exams = await listAllCommunityExams();

  return (
    <ExamsShell subtitle={`Thư viện ${exams.length} đề mẫu K–12 hoàn chỉnh kèm đáp án`}>
      <div className="mx-auto w-full max-w-(--page-max) px-(--gutter) pt-8 pb-16 sm:pt-12">
        <div className="w-full min-[520px]:mx-auto min-[520px]:w-[calc(round(down,100%_+_20px,230px)_-_20px)]">
          <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
            <h1 className="font-display text-4xl leading-none font-semibold tracking-tight text-ink sm:text-[2.75rem]">
              Đề thi được chia sẻ
            </h1>
          </header>
          <ExamsBrowser exams={exams} />
          <nav aria-label="Danh mục đề thi theo môn" className="mt-12 border-t border-line pt-6">
            <p className="mb-2.5 text-xs font-semibold tracking-wide text-ink-3 uppercase">
              Duyệt nhanh theo môn học
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SUBJECTS.filter((s) => s.id !== 'khac').map((s) => (
                <Link
                  key={s.id}
                  href={`/exams/mon/${s.id}`}
                  className="rounded-md border border-line bg-surface px-2.5 py-1 text-xs text-ink-2 hover:border-accent hover:text-accent"
                >
                  Đề thi {s.label}
                </Link>
              ))}
            </div>
          </nav>
        </div>
      </div>
    </ExamsShell>
  );
}
