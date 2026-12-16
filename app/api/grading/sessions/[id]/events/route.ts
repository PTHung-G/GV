/**
 * GET /api/grading/sessions/[id]/events — live progress over SSE.
 *
 * The desktop workspace subscribes while papers are being scanned on a phone,
 * so counts and statuses move without polling from the browser.
 */
import { jsonError, requireDatabase } from '@/lib/server/http';
import { authorizeSession } from '@/lib/grading/access';
import { queryOne } from '@/lib/server/db';
import { sessionProgress } from '@/lib/grading/submissions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const POLL_MS = 2_000;

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireDatabase();
    const { id } = await params;
    await authorizeSession(id);

    const encoder = new TextEncoder();
    let timer: ReturnType<typeof setInterval> | null = null;
    let closed = false;
    let cleanup: () => void = () => {};

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let lastPayload = '';

        const close = () => {
          if (closed) return;
          closed = true;
          if (timer) clearInterval(timer);
          timer = null;
          req.signal.removeEventListener('abort', close);
          try {
            controller.close();
          } catch {
            /* already closed */
          }
        };
        cleanup = close;

        const send = (event: string, data: unknown): boolean => {
          if (closed || req.signal.aborted) {
            close();
            return false;
          }
          try {
            controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
            return true;
          } catch {
            close();
            return false;
          }
        };

        const tick = async () => {
          if (closed || req.signal.aborted) {
            close();
            return;
          }
          try {
            const counts = await sessionProgress(id);
            const changed = await queryOne<{ revision: string }>(
              `select concat(s.updated_at::text, ':', coalesce((select max(sub.updated_at)::text from submissions sub where sub.session_id = s.id), '')) as revision from grading_sessions s where s.id = $1`, [id],
            );
            if (closed || req.signal.aborted) return;
            const progress = { ...counts, revision: changed?.revision ?? '' };
            const payload = JSON.stringify(progress);
            // Only push when something actually changed.
            if (payload !== lastPayload) {
              lastPayload = payload;
              send('progress', progress);
            }
          } catch {
            // A transient database error must not kill the stream.
          }
        };

        req.signal.addEventListener('abort', close);

        if (!send('hello', { sessionId: id })) return;
        await tick();
        if (!closed && !req.signal.aborted) {
          timer = setInterval(tick, POLL_MS);
        }
      },
      cancel() {
        cleanup();
      },
    });

    return new Response(stream, {
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
