import { BASE_PATH } from './api-url';

export const FIRST_EXAM_STAGES = [
  'editor_opened', 'request_submitted', 'draft_ready', 'draft_applied', 'exam_downloaded',
] as const;
export type FirstExamStage = (typeof FIRST_EXAM_STAGES)[number];

const sent = new Set<string>();

/** Best effort; the server independently deduplicates per account and stage. */
export function trackFirstExam(user: { id: string; role?: string } | null | undefined, stage: FirstExamStage) {
  if (user?.role !== 'teacher') return;
  const key = `${user.id}:${stage}`;
  if (sent.has(key)) return;
  sent.add(key);
  void fetch(`${BASE_PATH}/api/first-exam/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stage }),
    keepalive: true,
  }).then(response => { if (!response.ok) sent.delete(key); }, () => sent.delete(key));
}
