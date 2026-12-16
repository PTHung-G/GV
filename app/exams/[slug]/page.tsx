import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ExamDetail } from '@/components/exams/exam-detail';
import { COMMUNITY_EXAMS } from '@/lib/community-exams';
import { findCommunityExamBySlug } from '@/lib/server/community-exams-store';
import { APP_NAME, subjectLabel } from '@/lib/site';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://aisupport.vn').replace(/\/+$/, '');

export const revalidate = 3600;

export function generateStaticParams() {
  return COMMUNITY_EXAMS.map((e) => ({ slug: e.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const exam = await findCommunityExamBySlug(slug);
  if (!exam) return { title: 'Không tìm thấy đề' };
  const description = `${exam.title} — ${exam.author}, ${exam.copies} lượt sử dụng trên ${APP_NAME}.`;
  return {
    title: exam.title,
    description,
    alternates: { canonical: `${SITE_URL}/exams/${exam.slug}` },
    openGraph: {
      type: 'article',
      title: exam.title,
      description,
      url: `${SITE_URL}/exams/${exam.slug}`,
      siteName: APP_NAME,
      locale: 'vi_VN',
    },
  };
}

export default async function ExamDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const exam = await findCommunityExamBySlug(slug);
  if (!exam) notFound();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'LearningResource',
    name: exam.title,
    description: `${exam.title} — ${exam.author}`,
    inLanguage: 'vi',
    learningResourceType: 'Exam',
    educationalLevel: exam.grade ? `Lớp ${exam.grade}` : undefined,
    about: subjectLabel(exam.subject) || undefined,
    author: { '@type': 'Person', name: exam.author },
    url: `${SITE_URL}/exams/${exam.slug}`,
    provider: { '@type': 'Organization', name: APP_NAME, url: SITE_URL },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <ExamDetail exam={exam} />
    </>
  );
}
