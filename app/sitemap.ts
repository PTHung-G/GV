import type { MetadataRoute } from 'next';
import { COMMUNITY_EXAMS } from '@/lib/community-exams';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://aisupport.vn').replace(/\/+$/, '');

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const staticPages: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${SITE_URL}/exams`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE_URL}/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE_URL}/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE_URL}/terms`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
  ];

  const examPages: MetadataRoute.Sitemap = COMMUNITY_EXAMS.map((exam) => ({
    url: `${SITE_URL}/exams/${exam.slug}`,
    lastModified: now,
    changeFrequency: 'monthly',
    priority: 0.8,
  }));

  return [...staticPages, ...examPages];
}
