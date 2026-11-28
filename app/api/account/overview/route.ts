import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { requireUser, sessionToken } from '@/lib/server/auth';
import { FEATURE_PRICING, PLAN_CATALOG } from '@/lib/server/credits';
import { query, queryOne } from '@/lib/server/db';
import { jsonError, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    requireDatabase();
    const user = await requireUser();
    const currentTok = await sessionToken();
    const currentHash = currentTok ? createHash('sha256').update(currentTok).digest('hex') : '';

    const [docStats, bankStats, usageTotals, featureBreakdown, ledger, events, sessions] = await Promise.all([
      queryOne<{ count: string }>(`select count(*)::text as count from documents where owner_id = $1`, [user.id]),
      queryOne<{ count: string }>(`select count(*)::text as count from bank_questions where owner_id = $1`, [user.id]),
      queryOne<{
        calls: string;
        tokens: string;
        credits_spent: string;
        cost_usd: string;
      }>(
        `select
           count(*)::text as calls,
           coalesce(sum(total_tokens), 0)::text as tokens,
           coalesce(sum(credits_charged), 0)::text as credits_spent,
           coalesce(sum(estimated_cost_usd), 0)::text as cost_usd
         from ai_usage_events
         where user_id = $1`,
        [user.id],
      ),
      query<{
        feature: string;
        calls: string;
        tokens: string;
        credits: string;
      }>(
        `select
           feature,
           count(*)::text as calls,
           coalesce(sum(total_tokens), 0)::text as tokens,
           coalesce(sum(credits_charged), 0)::text as credits
         from ai_usage_events
         where user_id = $1
         group by feature
         order by sum(credits_charged) desc, count(*) desc`,
        [user.id],
      ),
      query<{
        id: string;
        delta: number;
        balance_after: number;
        kind: string;
        feature: string;
        note: string;
        created_at: string;
      }>(
        `select id, delta, balance_after, kind, feature, note, created_at
           from credit_ledger
          where user_id = $1
          order by created_at desc
          limit 40`,
        [user.id],
      ),
      query<{
        id: string;
        feature: string;
        model: string;
        prompt_tokens: number;
        completion_tokens: number;
        cached_tokens: number;
        total_tokens: number;
        credits_charged: number;
        latency_ms: number;
        status: string;
        error_code: string | null;
        created_at: string;
      }>(
        `select id, feature, credits_charged, latency_ms, status, error_code, created_at
           from ai_usage_events
          where user_id = $1
          order by created_at desc
          limit 30`,
        [user.id],
      ),
      query<{
        token_hash: string;
        kind: string;
        created_at: string;
        expires_at: string;
        last_seen_at: string | null;
      }>(
        `select token_hash, kind, created_at, expires_at, last_seen_at
           from auth_sessions
          where user_id = $1 and expires_at > now()
          order by created_at desc`,
        [user.id],
      ),
    ]);

    const sanitizeLedgerNote = (note: string, feature: string): string => {
      const ruleLabel = FEATURE_PRICING[feature as keyof typeof FEATURE_PRICING]?.label;
      if (/\b(?:tokens?|lượt nội bộ|deepseek|gemini|gpt|claude|qwen|llama|offline)\b/i.test(note)) {
        return ruleLabel ?? (note.replace(/\s*\([^)]*\)\s*/g, '').trim() || 'Sử dụng tính năng AI');
      }
      return note;
    };

    return NextResponse.json(
      {
        user,
        stats: {
          documents: Number(docStats?.count ?? 0),
          bankQuestions: Number(bankStats?.count ?? 0),
          aiCalls: Number(usageTotals?.calls ?? 0),
          creditsSpent: Number(usageTotals?.credits_spent ?? 0),
        },
        featureBreakdown: featureBreakdown.map((f) => ({
          feature: f.feature,
          label: FEATURE_PRICING[f.feature as keyof typeof FEATURE_PRICING]?.label ?? f.feature,
          calls: Number(f.calls),
          credits: Number(f.credits),
        })),
        ledger: ledger.map((row) => ({
          ...row,
          note: sanitizeLedgerNote(row.note, row.feature),
        })),
        events,
        sessions: sessions.map((s) => ({
          id: s.token_hash.slice(0, 12),
          kind: s.kind,
          current: s.token_hash === currentHash,
          createdAt: s.created_at,
          expiresAt: s.expires_at,
          lastSeenAt: s.last_seen_at,
        })),
        pricing: Object.values(FEATURE_PRICING),
        plans: PLAN_CATALOG,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    return jsonError(err);
  }
}
