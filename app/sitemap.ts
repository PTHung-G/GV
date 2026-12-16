import type { MetadataRoute } from 'next';
import { listAllCommunityExams } from '@/lib/server/community-exams-store';
import { SUBJECTS } from '@/lib/site';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://aisupport.vn').replace(/\/+$/, '');

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const exams = await listAllCommunityExams();
  const staticPages: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${SITE_URL}/exams`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE_URL}/chuyen-doi`, lastModified: now, changeFrequency: 'monthly', priority: 0.85 },
    { url: `${SITE_URL}/ma-tran`, lastModified: now, changeFrequency: 'monthly', priority: 0.85 },
    { url: `${SITE_URL}/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE_URL}/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE_URL}/terms`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
  ];

  const subjectPages: MetadataRoute.Sitemap = SUBJECTS.filter((s) => s.id !== 'khac').map((s) => ({
    url: `${SITE_URL}/exams/mon/${s.id}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  const gradePairs = new Set<string>();
  const subjectGradePages: MetadataRoute.Sitemap = [];
  for (const exam of exams) {
    if (exam.subject && exam.grade >= 1 && exam.grade <= 12) {
      const key = `${exam.subject}:${exam.grade}`;
      if (!gradePairs.has(key)) {
        gradePairs.add(key);
        subjectGradePages.push({
          url: `${SITE_URL}/exams/mon/${exam.subject}/lop-${exam.grade}`,
          lastModified: now,
          changeFrequency: 'weekly',
          priority: 0.75,
        });
      }
    }
  }

  const examPages: MetadataRoute.Sitemap = exams.map((exam) => ({
    url: `${SITE_URL}/exams/${exam.slug}`,
    lastModified: now,
    changeFrequency: 'monthly',
    priority: 0.8,
  }));

  return [...staticPages, ...subjectPages, ...subjectGradePages, ...examPages];
}
