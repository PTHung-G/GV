import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { ExamsShell } from '@/components/exams/exams-shell';
import { ExamsBrowser } from '@/components/exams/exams-browser';
import { COMMUNITY_EXAMS } from '@/lib/community-exams';
import { listAllCommunityExams } from '@/lib/server/community-exams-store';
import { APP_NAME, SUBJECTS } from '@/lib/site';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://aisupport.vn').replace(/\/+$/, '');

export const revalidate = 3600;

function parseGradeSegment(seg: string): number | null {
  const m = /^lop-(\d{1,2})$/i.exec(seg);
  if (!m) return null;
  const g = Number(m[1]);
  return Number.isInteger(g) && g >= 1 && g <= 12 ? g : null;
}

export function generateStaticParams() {
  const pairs = new Map<string, { mon: string; lop: string }>();
  for (const e of COMMUNITY_EXAMS) {
    if (e.subject && e.grade >= 1 && e.grade <= 12) {
      pairs.set(`${e.subject}:${e.grade}`, { mon: e.subject, lop: `lop-${e.grade}` });
    }
  }
  return Array.from(pairs.values());
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ mon: string; lop: string }>;
}): Promise<Metadata> {
  const { mon, lop } = await params;
  const subj = SUBJECTS.find((s) => s.id === mon);
  const grade = parseGradeSegment(lop);
  if (!subj || !grade) return { title: 'Không tìm thấy trang đề thi' };
  const title = `Đề thi ${subj.label} lớp ${grade} — Có đáp án & tải Word/PDF`;
  const description = `Kho đề kiểm tra 15 phút, giữa kỳ, cuối kỳ môn ${subj.label} lớp ${grade} chuẩn GDPT 2018 trên ${APP_NAME}.`;
  return {
    title,
    description,
    alternates: { canonical: `${SITE_URL}/exams/mon/${subj.id}/lop-${grade}` },
    openGraph: {
      title,
      description,
      url: `${SITE_URL}/exams/mon/${subj.id}/lop-${grade}`,
      locale: 'vi_VN',
    },
  };
}

export default async function SubjectGradeExamsPage({
  params,
}: {
  params: Promise<{ mon: string; lop: string }>;
}) {
  const { mon, lop } = await params;
  const subj = SUBJECTS.find((s) => s.id === mon);
  const grade = parseGradeSegment(lop);
  if (!subj || !grade) notFound();

  const all = await listAllCommunityExams();
  const filtered = all.filter((e) => e.subject === subj.id && e.grade === grade);

  return (
    <ExamsShell subtitle={`Đề thi ${subj.label} lớp ${grade} (${filtered.length} đề)`}>
      <div className="mx-auto w-full max-w-(--page-max) px-(--gutter) pt-8 pb-16 sm:pt-10">
        <div className="flex flex-wrap items-center gap-2 text-[13.5px] text-ink-3">
          <Link href="/exams" className="hover:text-ink">Đề thi cộng đồng</Link>
          <span>/</span>
          <Link href={`/exams/mon/${subj.id}`} className="inline-flex items-center gap-1 hover:text-ink">
            <ArrowLeft className="size-3.5" /> {subj.label}
          </Link>
          <span>/</span>
          <span className="font-medium text-ink">Lớp {grade}</span>
        </div>
        <header className="mt-4">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Đề thi {subj.label} lớp {grade}
          </h1>
          <p className="mt-2 text-[14.5px] text-ink-3">
            {filtered.length > 0
              ? `Có ${filtered.length} đề mẫu sẵn sàng sao về trình soạn, trộn mã đề và tải Word/PDF.`
              : `Chưa có đề mẫu cho ${subj.label} lớp ${grade} — bạn có thể nhờ AI soạn đề mới chuẩn CV 7991 chỉ trong 30 giây hoặc đóng góp đề của mình!`}
          </p>
        </header>
        {filtered.length > 0 ? (
          <ExamsBrowser exams={filtered} initialSubject={subj.id} initialGrade={grade} />
        ) : (
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/ma-tran"
              className="inline-flex h-10 items-center rounded-md bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hover"
            >
              Soạn đề {subj.label} lớp {grade} bằng AI
            </Link>
            <Link
              href={`/exams/mon/${subj.id}`}
              className="inline-flex h-10 items-center rounded-md border border-line-strong bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-2"
            >
              Xem tất cả đề {subj.label}
            </Link>
          </div>
        )}
      </div>
    </ExamsShell>
  );
}
