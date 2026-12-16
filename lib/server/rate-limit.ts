import { HttpError } from './http';

/**
 * Limits concurrent heavy subprocess or model calls without external services.
 */
export class Semaphore {
  private active = 0;
  private readonly waiters: Array<{ resolve: (release: () => void) => void; reject: (err: Error) => void; timer?: ReturnType<typeof setTimeout> }> = [];

  constructor(
    private readonly maxConcurrent: number,
    private readonly options: { maxQueue?: number; timeoutMs?: number } = {},
  ) {}

  async acquire(): Promise<() => void> {
    if (this.active < this.maxConcurrent) {
      this.active += 1;
      return () => this.release();
    }
    const maxQueue = this.options.maxQueue ?? 32;
    if (this.waiters.length >= maxQueue) {
      throw new HttpError(503, 'Hệ thống đang bận xử lý. Vui lòng thử lại sau giây lát.', 'queue_full');
    }
    return new Promise((resolve, reject) => {
      const entry: (typeof this.waiters)[number] = { resolve, reject };
      if (this.options.timeoutMs && this.options.timeoutMs > 0) {
        entry.timer = setTimeout(() => {
          const idx = this.waiters.indexOf(entry);
          if (idx >= 0) this.waiters.splice(idx, 1);
          reject(new HttpError(504, 'Hết thời gian chờ hàng đợi xử lý. Vui lòng thử lại.', 'queue_timeout'));
        }, this.options.timeoutMs);
        entry.timer.unref?.();
      }
      this.waiters.push(entry);
    });
  }

  private release(): void {
    this.active = Math.max(0, this.active - 1);
    const next = this.waiters.shift();
    if (next) {
      if (next.timer) clearTimeout(next.timer);
      this.active += 1;
      next.resolve(() => this.release());
    }
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    const release = await this.acquire();
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

type WindowBucket = { count: number; resetAt: number };
const buckets = new Map<string, WindowBucket>();
let lastSweep = 0;

function sweepExpired(now: number): void {
  if (now - lastSweep < 60_000 && buckets.size < 2_000) return;
  lastSweep = now;
  for (const [k, v] of buckets) {
    if (v.resetAt <= now) buckets.delete(k);
  }
}

export function enforceRateLimit(
  namespace: string,
  actorKey: string,
  maxRequests: number,
  windowMs: number,
): void {
  const now = Date.now();
  sweepExpired(now);
  const key = `${namespace}:${actorKey}`;
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  if (current.count >= maxRequests) {
    throw new HttpError(429, 'Thao tác quá nhanh. Vui lòng đợi giây lát rồi thử lại.', 'rate_limited');
  }
  current.count += 1;
}
