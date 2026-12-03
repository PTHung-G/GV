export const FIRST_EXAM_REPORT_WINDOWS = [7, 14, 30, 90] as const;
export const FIRST_EXAM_REPORT_DEFAULT_DAYS = 30;

export type FirstExamReportDays = (typeof FIRST_EXAM_REPORT_WINDOWS)[number];

export type FirstExamReport = {
  days: FirstExamReportDays;
  instrumentationStartedAt: string;
  cohortStartedAt: string;
  asOf: string;
  teacherSignups: number;
  milestones: {
    editor_opened: number;
    request_submitted: number;
    draft_ready: number;
    draft_applied: number;
    exam_downloaded: number;
  };
  requestsWithoutDraft: {
    staleAfterHours: number;
    pending: number;
    stale: number;
  };
};
