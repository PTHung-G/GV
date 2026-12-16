import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { ExamsShell } from '@/components/exams/exams-shell';
import { ExamsBrowser } from '@/components/exams/exams-browser';
import { listAllCommunityExams } from '@/lib/server/community-exams-store';
import { APP_NAME, GRADES, SUBJECTS } from '@/lib/site';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://aisupport.vn').replace(/\/+$/, '');

export const revalidate = 3600;

export function generateStaticParams() {
  return SUBJECTS.filter((s) => s.id !== 'khac').map((s) => ({ mon: s.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ mon: string }> }): Promise<Metadata> {
  const { mon } = await params;
  const subj = SUBJECTS.find((s) => s.id === mon);
  if (!subj) return { title: 'Không tìm thấy môn học' };
  const title = `Đề thi môn ${subj.label} — Có đáp án & tải Word/PDF`;
  const description = `Tổng hợp đề kiểm tra, đề thi môn ${subj.label} từ lớp 1 đến lớp 12 theo chương trình GDPT 2018 trên ${APP_NAME}. Chỉnh sửa trực tiếp, trộn mã đề và tải Word/PDF miễn phí.`;
  return {
    title,
    description,
    alternates: { canonical: `${SITE_URL}/exams/mon/${subj.id}` },
    openGraph: { title, description, url: `${SITE_URL}/exams/mon/${subj.id}`, locale: 'vi_VN' },
  };
}

export default async function SubjectExamsPage({ params }: { params: Promise<{ mon: string }> }) {
  const { mon } = await params;
  const subj = SUBJECTS.find((s) => s.id === mon);
  if (!subj) notFound();

  const all = await listAllCommunityExams();
  const subjectExams = all.filter((e) => e.subject === subj.id);
  const gradesWithCount = GRADES.map((g) => ({
    grade: g,
    count: subjectExams.filter((e) => e.grade === g).length,
  }));

  return (
    <ExamsShell subtitle={`Kho đề thi môn ${subj.label} (${subjectExams.length} đề)`}>
      <div className="mx-auto w-full max-w-(--page-max) px-(--gutter) pt-8 pb-16 sm:pt-10">
        <Link href="/exams" className="inline-flex items-center gap-1.5 text-[13.5px] text-ink-3 hover:text-ink">
          <ArrowLeft className="size-4" /> Tất cả môn học
        </Link>
        <header className="mt-4">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Đề thi môn {subj.label}
          </h1>
          <p className="mt-2 text-[14.5px] text-ink-3">
            Chọn nhanh khối lớp bên dưới hoặc tìm theo từ khóa. Mọi đề đều có thể sao về trình soạn thảo, trộn mã đề và tải Word/PDF.
          </p>
        </header>
        <nav aria-label="Lọc theo khối lớp" className="mt-4 flex flex-wrap gap-1.5">
          {gradesWithCount.map(({ grade, count }) => (
            <Link
              key={grade}
              href={`/exams/mon/${subj.id}/lop-${grade}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[12.5px] font-medium text-ink-2 hover:border-accent hover:text-accent"
            >
              <span>Lớp {grade}</span>
              {count > 0 ? (
                <span className="rounded bg-surface-3 px-1 text-[10.5px] text-ink-3">{count}</span>
              ) : null}
            </Link>
          ))}
        </nav>
        <ExamsBrowser exams={subjectExams} initialSubject={subj.id} />
      </div>
    </ExamsShell>
  );
}
