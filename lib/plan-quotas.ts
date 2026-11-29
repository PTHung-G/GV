/**
 * Shared plan-tiered daily rate limits (used by both backend enforcement
 * in `security-monitor.ts` and marketing/account UI cards).
 */
export type QuotaTier = 'guest' | 'free' | 'pro' | 'school';

export type PlanDailyQuotas = {
  curatedBankQuery: number;
  curatedBankSimilar: number;
  libraryUpload: number;
  imageGenerate: number;
};

export const PLAN_DAILY_QUOTAS: Record<QuotaTier, PlanDailyQuotas> = {
  guest: {
    curatedBankQuery: 60,
    curatedBankSimilar: 30,
    libraryUpload: 0,
    imageGenerate: 0,
  },
  free: {
    curatedBankQuery: 300,
    curatedBankSimilar: 150,
    libraryUpload: 40,
    imageGenerate: 30,
  },
  pro: {
    curatedBankQuery: 2000,
    curatedBankSimilar: 1000,
    libraryUpload: 200,
    imageGenerate: 150,
  },
  school: {
    curatedBankQuery: 10000,
    curatedBankSimilar: 5000,
    libraryUpload: 1000,
    imageGenerate: 500,
  },
};

export function getPlanDailyQuotas(plan?: string | null): PlanDailyQuotas {
  if (plan === 'pro' || plan === 'school' || plan === 'free') {
    return PLAN_DAILY_QUOTAS[plan];
  }
  return PLAN_DAILY_QUOTAS.guest;
}
