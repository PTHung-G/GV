/**
 * User Activity Logging (30-day retention), Persistent Daily Query Quotas,
 * and Proactive Anomaly Alerting for Admin.
 */
import { isDatabaseConfigured, query, queryOne } from '@/lib/server/db';
import { HttpError } from '@/lib/server/http';
import { PLAN_DAILY_QUOTAS, getPlanDailyQuotas } from '@/lib/plan-quotas';

export { getPlanDailyQuotas, PLAN_DAILY_QUOTAS };
export const ACTIVITY_RETENTION_DAYS = 30;
const PRUNE_INTERVAL_MS = 30 * 60_000;
let lastPruneAt = 0;

export const DAILY_QUOTA_LIMITS = {
  curatedBankQueryAuth: PLAN_DAILY_QUOTAS.free.curatedBankQuery,
  curatedBankQueryAnon: PLAN_DAILY_QUOTAS.guest.curatedBankQuery,
  curatedBankSimilarAuth: PLAN_DAILY_QUOTAS.free.curatedBankSimilar,
  curatedBankSimilarAnon: PLAN_DAILY_QUOTAS.guest.curatedBankSimilar,
  libraryUpload: PLAN_DAILY_QUOTAS.free.libraryUpload,
  imageGenerate: PLAN_DAILY_QUOTAS.free.imageGenerate,
} as const;

export type SecurityAlertSeverity = 'critical' | 'warning' | 'info';
export type SecurityAlertStatus = 'open' | 'acknowledged' | 'resolved';

export type SecurityAnomalyAlertRow = {
  id: string;
  kind: string;
  severity: SecurityAlertSeverity;
  ip: string;
  user_id: string | null;
  actor_label: string;
  title: string;
  message: string;
  meta: Record<string, unknown>;
  hit_count: number;
  status: SecurityAlertStatus;
  acknowledged_at: string | Date | null;
  resolved_at: string | Date | null;
  last_seen_at: string | Date;
  created_at: string | Date;
};

export type UserActivityLogRow = {
  id: string;
  user_id: string | null;
  user_name?: string | null;
  user_email?: string | null;
  ip: string;
  user_agent: string;
  action: string;
  method: string;
  path: string;
  status_code: number;
  detail: Record<string, unknown>;
  created_at: string | Date;
};

export function extractRequestMeta(req: Request): {
  ip: string;
  userAgent: string;
  method: string;
  path: string;
} {
  const ip =
    req.headers.get('cf-connecting-ip')?.trim() ||
    req.headers.get('x-real-ip')?.trim() ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip')?.trim() ||
    'unknown';
  const userAgent = (req.headers.get('user-agent') ?? '').slice(0, 220);
  let path = '/';
  try {
    path = new URL(req.url).pathname;
  } catch {
    path = req.url.slice(0, 120);
  }
  return {
    ip: ip.slice(0, 80),
    userAgent,
    method: (req.method || 'GET').slice(0, 12),
    path: path.slice(0, 180),
  };
}

function todayKeyVN(): string {
  // Format YYYY-MM-DD in Asia/Ho_Chi_Minh (UTC+7)
  const now = new Date(Date.now() + 7 * 3600_000);
  return now.toISOString().slice(0, 10);
}

async function maybePruneOldLogs(): Promise<void> {
  const now = Date.now();
  if (now - lastPruneAt < PRUNE_INTERVAL_MS) return;
  lastPruneAt = now;
  try {
    await query(
      `delete from user_activity_logs where created_at < now() - ($1 || ' days')::interval`,
      [String(ACTIVITY_RETENTION_DAYS)],
    );
    await query(
      `delete from daily_usage_quotas where updated_at < now() - interval '7 days'`,
    );
  } catch (err) {
    console.error('[security-monitor] prune failed:', err);
  }
}

export async function raiseSecurityAlert(input: {
  kind: string;
  severity: SecurityAlertSeverity;
  ip: string;
  userId?: string | null;
  actorLabel?: string;
  title: string;
  message: string;
  meta?: Record<string, unknown>;
}): Promise<void> {
  if (!isDatabaseConfigured()) return;
  try {
    const existing = await queryOne<{ id: string }>(
      `select id from security_anomaly_alerts
        where kind = $1 and ip = $2 and status = 'open'
          and last_seen_at > now() - interval '24 hours'
        order by last_seen_at desc
        limit 1`,
      [input.kind, input.ip],
    );

    if (existing) {
      await query(
        `update security_anomaly_alerts
            set hit_count = hit_count + 1,
                message = $2,
                meta = $3::jsonb,
                last_seen_at = now()
          where id = $1`,
        [existing.id, input.message, JSON.stringify(input.meta ?? {})],
      );
      return;
    }

    await query(
      `insert into security_anomaly_alerts
         (kind, severity, ip, user_id, actor_label, title, message, meta)
       values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
      [
        input.kind,
        input.severity,
        input.ip,
        input.userId ?? null,
        input.actorLabel ?? input.ip,
        input.title,
        input.message,
        JSON.stringify(input.meta ?? {}),
      ],
    );
  } catch (err) {
    console.error('[security-monitor] raiseSecurityAlert failed:', err);
  }
}

async function detectAnomaliesForEvent(input: {
  userId?: string | null;
  ip: string;
  action: string;
  path: string;
  statusCode: number;
}): Promise<void> {
  if (!isDatabaseConfigured()) return;
  try {
    if (input.statusCode === 401 || input.statusCode === 403) {
      const row = await queryOne<{ cnt: string | number }>(
        `select count(*) as cnt
           from user_activity_logs
          where ip = $1
            and status_code in (401, 403)
            and created_at > now() - interval '10 minutes'`,
        [input.ip],
      );
      const cnt = Number(row?.cnt ?? 0);
      if (cnt >= 8) {
        await raiseSecurityAlert({
          kind: 'brute_force_auth',
          severity: 'critical',
          ip: input.ip,
          userId: input.userId,
          actorLabel: input.ip,
          title: `Nghi vấn dò mật khẩu / truy cập trái phép từ ${input.ip}`,
          message: `IP ${input.ip} có ${cnt} lần lỗi 401/403 trong 10 phút gần nhất (gần nhất tại ${input.path}).`,
          meta: { count10m: cnt, path: input.path, action: input.action },
        });
      }
    }

    if (input.statusCode === 429) {
      const row = await queryOne<{ cnt: string | number }>(
        `select count(*) as cnt
           from user_activity_logs
          where ip = $1
            and status_code = 429
            and created_at > now() - interval '10 minutes'`,
        [input.ip],
      );
      const cnt = Number(row?.cnt ?? 0);
      if (cnt >= 3) {
        await raiseSecurityAlert({
          kind: 'rate_limit_abuse',
          severity: cnt >= 10 ? 'critical' : 'warning',
          ip: input.ip,
          userId: input.userId,
          actorLabel: input.ip,
          title: `Spam / vượt giới hạn tốc độ liên tục từ ${input.ip}`,
          message: `IP ${input.ip} bị chặn 429 tới ${cnt} lần trong 10 phút gần nhất (tại ${input.path}).`,
          meta: { count10m: cnt, path: input.path, action: input.action },
        });
      }
    }

    if (input.action.startsWith('curated_bank.') && input.statusCode < 400) {
      const row = await queryOne<{ cnt: string | number }>(
        `select count(*) as cnt
           from user_activity_logs
          where ip = $1
            and action like 'curated_bank.%'
            and created_at > now() - interval '5 minutes'`,
        [input.ip],
      );
      const cnt = Number(row?.cnt ?? 0);
      if (cnt >= 45) {
        await raiseSecurityAlert({
          kind: 'high_frequency_crawl',
          severity: 'warning',
          ip: input.ip,
          userId: input.userId,
          actorLabel: input.ip,
          title: `Nghi vấn crawl dữ liệu Kho câu hỏi từ ${input.ip}`,
          message: `IP ${input.ip} đã truy vấn Kho câu hỏi ${cnt} lần chỉ trong 5 phút gần nhất.`,
          meta: { count5m: cnt, path: input.path },
        });
      }
    }
  } catch (err) {
    console.error('[security-monitor] detectAnomalies failed:', err);
  }
}

export async function logUserActivity(input: {
  userId?: string | null;
  ip: string;
  userAgent?: string;
  action: string;
  method?: string;
  path: string;
  statusCode?: number;
  detail?: Record<string, unknown>;
}): Promise<void> {
  if (!isDatabaseConfigured()) return;
  const statusCode = input.statusCode ?? 200;
  try {
    await query(
      `insert into user_activity_logs
         (user_id, ip, user_agent, action, method, path, status_code, detail)
       values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
      [
        input.userId ?? null,
        input.ip || 'unknown',
        (input.userAgent ?? '').slice(0, 220),
        input.action.slice(0, 80),
        (input.method ?? 'GET').slice(0, 12),
        input.path.slice(0, 180),
        statusCode,
        JSON.stringify(input.detail ?? {}),
      ],
    );
    void maybePruneOldLogs();
    void detectAnomaliesForEvent({
      userId: input.userId,
      ip: input.ip || 'unknown',
      action: input.action,
      path: input.path,
      statusCode,
    });
  } catch (err) {
    console.error('[security-monitor] logUserActivity failed:', err);
  }
}

/**
 * Enforces a persistent per-day query limit in PostgreSQL (resets daily at 00:00 VN time).
 */
export async function enforceDailyQuota(input: {
  scope: string;
  actorKey: string;
  limit: number;
  label: string;
  ip: string;
  userId?: string | null;
  path: string;
}): Promise<{ count: number; limit: number; remaining: number }> {
  if (!isDatabaseConfigured()) {
    return { count: 1, limit: input.limit, remaining: Math.max(0, input.limit - 1) };
  }
  const dayKey = todayKeyVN();
  const row = await queryOne<{ count: number }>(
    `insert into daily_usage_quotas (day_key, scope, actor_key, count, updated_at)
     values ($1, $2, $3, 1, now())
     on conflict (day_key, scope, actor_key)
     do update set count = daily_usage_quotas.count + 1, updated_at = now()
     returning count`,
    [dayKey, input.scope, input.actorKey],
  );
  const count = Number(row?.count ?? 1);
  if (count > input.limit) {
    await raiseSecurityAlert({
      kind: 'daily_quota_exceeded',
      severity: 'warning',
      ip: input.ip,
      userId: input.userId,
      actorLabel: input.actorKey,
      title: `Vượt hạn mức truy vấn ngày (${input.label})`,
      message: `${input.actorKey} (IP ${input.ip}) đã vượt giới hạn ${input.limit} lượt/ngày cho ${input.label} (lượt thứ ${count}).`,
      meta: { scope: input.scope, count, limit: input.limit, path: input.path },
    });
    throw new HttpError(
      429,
      `Bạn đã dùng hết hạn mức ${input.limit.toLocaleString('vi-VN')} lượt/ngày cho ${input.label}. Hạn mức sẽ tự làm mới lúc 00:00 ngày mai.`,
      'daily_quota_exceeded',
    );
  }
  return {
    count,
    limit: input.limit,
    remaining: Math.max(0, input.limit - count),
  };
}

export async function getSecurityMonitorData(opts?: {
  ip?: string;
  action?: string;
  statusFilter?: 'all' | 'errors' | 'blocked';
  limit?: number;
}) {
  if (!isDatabaseConfigured()) {
    return {
      retentionDays: ACTIVITY_RETENTION_DAYS,
      limits: DAILY_QUOTA_LIMITS,
      alerts: [],
      openAlertCount: 0,
      logs: [],
      topIps: [],
      todayQuotas: [],
    };
  }

  const limit = Math.min(200, Math.max(10, opts?.limit ?? 80));
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (opts?.ip?.trim()) {
    params.push(`%${opts.ip.trim()}%`);
    conditions.push(`l.ip ilike $${params.length}`);
  }
  if (opts?.action?.trim()) {
    params.push(`%${opts.action.trim()}%`);
    conditions.push(`l.action ilike $${params.length}`);
  }
  if (opts?.statusFilter === 'errors') {
    conditions.push(`l.status_code >= 400`);
  } else if (opts?.statusFilter === 'blocked') {
    conditions.push(`l.status_code in (401, 403, 429)`);
  }

  const where = conditions.length ? `where ${conditions.join(' and ')}` : '';
  params.push(limit);

  const [alertsRes, logsRes, topIpsRes, quotasRes] = await Promise.all([
    query<SecurityAnomalyAlertRow>(
      `select * from security_anomaly_alerts
        order by case status when 'open' then 0 when 'acknowledged' then 1 else 2 end,
                 last_seen_at desc
        limit 40`,
    ),
    query<UserActivityLogRow>(
      `select l.*, u.name as user_name, u.email as user_email
         from user_activity_logs l
         left join users u on u.id = l.user_id
         ${where}
        order by l.created_at desc
        limit $${params.length}`,
      params,
    ),
    query<{
      ip: string;
      total_hits: string | number;
      error_hits: string | number;
      blocked_hits: string | number;
      last_seen: string | Date;
    }>(
      `select ip,
              count(*) as total_hits,
              count(*) filter (where status_code >= 400) as error_hits,
              count(*) filter (where status_code in (401, 403, 429)) as blocked_hits,
              max(created_at) as last_seen
         from user_activity_logs
        where created_at > now() - interval '24 hours'
        group by ip
        order by blocked_hits desc, total_hits desc
        limit 15`,
    ),
    query<{ scope: string; actor_key: string; count: number; updated_at: string | Date }>(
      `select scope, actor_key, count, updated_at
         from daily_usage_quotas
        where day_key = $1
        order by count desc
        limit 25`,
      [todayKeyVN()],
    ),
  ]);

  const alerts = alertsRes;
  return {
    retentionDays: ACTIVITY_RETENTION_DAYS,
    limits: DAILY_QUOTA_LIMITS,
    alerts,
    openAlertCount: alerts.filter((a) => a.status === 'open').length,
    logs: logsRes,
    topIps: topIpsRes.map((r) => ({
      ip: r.ip,
      totalHits: Number(r.total_hits),
      errorHits: Number(r.error_hits),
      blockedHits: Number(r.blocked_hits),
      lastSeen: r.last_seen,
    })),
    todayQuotas: quotasRes,
  };
}

export async function updateSecurityAlertStatus(
  alertId: string,
  status: SecurityAlertStatus,
): Promise<boolean> {
  if (!isDatabaseConfigured()) return false;
  const row = await queryOne<{ id: string }>(
    `update security_anomaly_alerts
        set status = $2::text,
            acknowledged_at = case when $2::text = 'acknowledged' then coalesce(acknowledged_at, now()) else acknowledged_at end,
            resolved_at = case when $2::text = 'resolved' then now() else null end
      where id = $1
      returning id`,
    [alertId, status],
  );
  return Boolean(row);
}
