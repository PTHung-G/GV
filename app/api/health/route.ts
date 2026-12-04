import { NextResponse } from 'next/server';
import { isDatabaseConfigured, queryOne } from '@/lib/server/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Lightweight production healthcheck endpoint for Cloudflare / Uptime monitors.
 * Verifies database reachability and reports process uptime & memory usage.
 */
export async function GET() {
  const startedAt = Date.now();
  let dbStatus: 'ok' | 'unconfigured' | 'error' = 'unconfigured';
  let dbLatencyMs: number | null = null;

  if (isDatabaseConfigured()) {
    try {
      const t0 = Date.now();
      await queryOne<{ ok: number }>('select 1 as ok');
      dbLatencyMs = Date.now() - t0;
      dbStatus = 'ok';
    } catch {
      dbStatus = 'error';
    }
  }

  const ok = dbStatus !== 'error';
  const mem = process.memoryUsage();
  return NextResponse.json(
    {
      ok,
      status: ok ? 'healthy' : 'degraded',
      db: dbStatus,
      dbLatencyMs,
      uptimeSec: Math.floor(process.uptime()),
      memoryMb: Math.round(mem.rss / (1024 * 1024)),
      latencyMs: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
    },
    {
      status: ok ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
