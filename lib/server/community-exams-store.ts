import { isDatabaseConfigured, query, queryOne } from './db';
import { COMMUNITY_EXAMS, type CommunityExam } from '../community-exams';
import type { AnswerKeyQuestion } from '../grading/rubric';

type DbRow = {
  id: string;
  slug: string;
  owner_id: string;
  author_name: string;
  author_color: string;
  title: string;
  subject: string;
  grade: number;
  question_count: number;
  duration_minutes: number;
  exam_standard: string;
  preview: string[];
  content: string;
  answer_key_content: string | null;
  answer_key_questions: AnswerKeyQuestion[] | null;
  copies: number;
  status: 'pending' | 'approved' | 'rejected';
  reject_reason: string;
  created_at: string;
  updated_at: string;
};

export type CommunitySubmission = {
  id: string;
  slug: string;
  title: string;
  subject: string;
  grade: number;
  author: string;
  questionCount: number;
  durationMinutes: number;
  examStandard: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectReason: string;
  createdAt: string;
};

function rowToExam(r: DbRow): CommunityExam {
  return {
    slug: r.slug,
    title: r.title,
    subject: r.subject || 'khac',
    grade: Number(r.grade) || 0,
    author: r.author_name || 'Giáo viên',
    authorColor: r.author_color || '#2383e2',
    copies: Number(r.copies) || 0,
    questionCount: Number(r.question_count) || 0,
    durationMinutes: Number(r.duration_minutes) || undefined,
    examStandard: r.exam_standard || undefined,
    preview: Array.isArray(r.preview) ? r.preview : [r.title],
    content: r.content,
    answerKeyContent: r.answer_key_content ?? undefined,
    answerKeyQuestions: Array.isArray(r.answer_key_questions) ? r.answer_key_questions : undefined,
  };
}

export async function listApprovedDbExams(): Promise<CommunityExam[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    const rows = await query<DbRow>(
      `select * from community_exams where status = 'approved' order by copies desc, created_at desc limit 500`,
    );
    return rows.map(rowToExam);
  } catch {
    return [];
  }
}

export async function listAllCommunityExams(): Promise<CommunityExam[]> {
  const dbExams = await listApprovedDbExams();
  if (!dbExams.length) return COMMUNITY_EXAMS;
  const seen = new Set(dbExams.map((e) => e.slug));
  return [...dbExams, ...COMMUNITY_EXAMS.filter((e) => !seen.has(e.slug))];
}

export async function findCommunityExamBySlug(slug: string): Promise<CommunityExam | null> {
  const builtIn = COMMUNITY_EXAMS.find((e) => e.slug === slug);
  if (builtIn) return builtIn;
  if (!isDatabaseConfigured()) return null;
  try {
    const row = await queryOne<DbRow>(
      `select * from community_exams where slug = $1 and status = 'approved'`,
      [slug],
    );
    return row ? rowToExam(row) : null;
  } catch {
    return null;
  }
}

export async function listUserSubmissions(ownerId: string): Promise<CommunitySubmission[]> {
  const rows = await query<DbRow>(
    `select id, slug, title, subject, grade, author_name, question_count, duration_minutes, exam_standard, status, reject_reason, created_at
     from community_exams where owner_id = $1 order by updated_at desc limit 100`,
    [ownerId],
  );
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    subject: r.subject,
    grade: r.grade,
    author: r.author_name,
    questionCount: r.question_count,
    durationMinutes: r.duration_minutes,
    examStandard: r.exam_standard,
    status: r.status,
    rejectReason: r.reject_reason,
    createdAt: r.created_at,
  }));
}

export async function listSubmissionsByStatus(
  status: 'pending' | 'approved' | 'rejected',
): Promise<CommunitySubmission[]> {
  const rows = await query<DbRow>(
    `select id, slug, title, subject, grade, author_name, question_count, duration_minutes, exam_standard, status, reject_reason, created_at
     from community_exams where status = $1 order by created_at asc limit 200`,
    [status],
  );
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    subject: r.subject,
    grade: r.grade,
    author: r.author_name,
    questionCount: r.question_count,
    durationMinutes: r.duration_minutes,
    examStandard: r.exam_standard,
    status: r.status,
    rejectReason: r.reject_reason,
    createdAt: r.created_at,
  }));
}

export function slugifyVietnamese(title: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base || 'de-thi'}-${suffix}`;
}

export function extractPreviewLines(title: string, html: string): { preview: string[]; questionCount: number } {
  const plain = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|h1|h2|h3|h4|li|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+/g, ' ');
  const lines = plain
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const qCount = lines.filter((l) => /^(?:Câu|Bài|Question)\s+\d+/i.test(l)).length;
  const preview = [title, ...lines.filter((l) => l !== title)].slice(0, 10).map((l) => l.slice(0, 160));
  return { preview, questionCount: qCount };
}
