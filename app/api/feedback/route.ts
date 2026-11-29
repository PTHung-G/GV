import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { query, queryOne } from '@/lib/server/db';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import {
  enforceDailyQuota,
  extractRequestMeta,
  logUserActivity,
} from '@/lib/server/security-monitor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type FeedbackRow = {
  id: string;
  user_id: string;
  category: 'survey' | 'improvement' | 'bug';
  rating: number;
  favorite_feature: string;
  improvement_note: string;
  detail: string;
  page_path: string;
  status: 'pending' | 'reviewed';
  credits_awarded: number;
  admin_reply: string;
  reviewed_at: string | Date | null;
  created_at: string | Date;
};

function toClientFeedback(r: FeedbackRow) {
  return {
    id: r.id,
    category: r.category,
    rating: r.rating,
    favoriteFeature: r.favorite_feature,
    improvementNote: r.improvement_note,
    detail: r.detail,
    pagePath: r.page_path,
    status: r.status,
    creditsAwarded: r.credits_awarded,
    adminReply: r.admin_reply,
    reviewedAt: r.reviewed_at,
    createdAt: r.created_at,
  };
}

export async function GET() {
  try {
    requireDatabase();
    const user = await requireUser();
    const rows = await query<FeedbackRow>(
      `select * from user_feedback where user_id = $1 order by created_at desc limit 50`,
      [user.id],
    );
    return NextResponse.json(
      { items: rows.map(toClientFeedback) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: NextRequest) {
  const meta = extractRequestMeta(req);
  let userId: string | null = null;
  try {
    requireDatabase();
    const user = await requireUser();
    userId = user.id;
    enforceRateLimit('user-feedback-submit', user.id, 5, 60_000);
    await enforceDailyQuota({
      scope: 'user_feedback_submit',
      actorKey: `user:${user.id}`,
      limit: 5,
      label: 'gửi góp ý & khảo sát',
      ip: meta.ip,
      userId: user.id,
      path: meta.path,
    });

    type RawPart = {
      category?: string;
      rating?: number;
      favoriteFeature?: string;
      improvementNote?: string;
      detail?: string;
      pagePath?: string;
    };

    const body = await readJson<RawPart & { parts?: RawPart[] }>(req);
    const rawParts: RawPart[] =
      Array.isArray(body.parts) && body.parts.length > 0 ? body.parts.slice(0, 3) : [body];

    const normalizedParts = rawParts.map((part) => {
      const category: 'survey' | 'improvement' | 'bug' =
        part.category === 'bug' || part.category === 'improvement' || part.category === 'survey'
          ? part.category
          : 'survey';
      const rating = Math.min(5, Math.max(1, Math.round(Number(part.rating ?? 5) || 5)));
      const favoriteFeature = String(part.favoriteFeature ?? '').trim().slice(0, 120);
      const improvementNote = String(part.improvementNote ?? '').trim().slice(0, 600);
      const detail = String(part.detail ?? '').trim().slice(0, 2000);
      const pagePath = String(part.pagePath ?? body.pagePath ?? '/').trim().slice(0, 180) || '/';

      if (category === 'improvement' && !improvementNote && !detail) {
        throw new HttpError(
          400,
          'Phần Đề xuất cải thiện cần nhập nội dung đề xuất trước khi gửi.',
          'empty_improvement',
        );
      }
      if (category === 'bug' && !detail && !improvementNote) {
        throw new HttpError(
          400,
          'Phần Báo lỗi cần mô tả lỗi gặp phải trước khi gửi.',
          'empty_bug',
        );
      }

      return { category, rating, favoriteFeature, improvementNote, detail, pagePath };
    });

    const existingRows = await query<FeedbackRow>(
      `select * from user_feedback where user_id = $1`,
      [user.id],
    );
    const existingByCat = new Map(existingRows.map((r) => [r.category, r]));

    for (const p of normalizedParts) {
      const prev = existingByCat.get(p.category);
      if (prev && prev.status === 'reviewed') {
        throw new HttpError(
          409,
          'Phần này đã được Admin duyệt nên bạn chỉ có thể xem lại, không thể gửi lại hoặc chỉnh sửa.',
          'feedback_already_reviewed',
        );
      }
    }

    const insertedItems = [];
    for (const p of normalizedParts) {
      const prev = existingByCat.get(p.category);
      if (prev) {
        const updated = await queryOne<FeedbackRow>(
          `update user_feedback
              set rating = $2,
                  favorite_feature = $3,
                  improvement_note = $4,
                  detail = $5,
                  page_path = $6
            where id = $1 and user_id = $7 and status = 'pending'
            returning *`,
          [prev.id, p.rating, p.favoriteFeature, p.improvementNote, p.detail, p.pagePath, user.id],
        );
        if (updated) insertedItems.push(toClientFeedback(updated));
      } else {
        const inserted = await queryOne<FeedbackRow>(
          `insert into user_feedback
             (user_id, category, rating, favorite_feature, improvement_note, detail, page_path)
           values ($1, $2, $3, $4, $5, $6, $7)
           returning *`,
          [user.id, p.category, p.rating, p.favoriteFeature, p.improvementNote, p.detail, p.pagePath],
        );
        if (inserted) insertedItems.push(toClientFeedback(inserted));
      }
    }

    void logUserActivity({
      userId: user.id,
      ip: meta.ip,
      userAgent: meta.userAgent,
      action: 'feedback.submit',
      method: meta.method,
      path: meta.path,
      statusCode: 201,
      detail: {
        categories: normalizedParts.map((p) => p.category),
        count: normalizedParts.length,
      },
    });

    return NextResponse.json(
      { item: insertedItems[0] ?? null, items: insertedItems },
      { status: 201 },
    );
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    requireDatabase();
    const user = await requireUser();
    enforceRateLimit('user-feedback-edit', user.id, 10, 60_000);

    const body = await readJson<{
      id?: string;
      rating?: number;
      favoriteFeature?: string;
      improvementNote?: string;
      detail?: string;
      pagePath?: string;
    }>(req);

    const id = String(body.id ?? '').trim();
    if (!id) throw new HttpError(400, 'Thiếu mã góp ý.', 'missing_id');

    const existing = await queryOne<FeedbackRow>(
      `select * from user_feedback where id = $1 and user_id = $2`,
      [id, user.id],
    );
    if (!existing) throw new HttpError(404, 'Không tìm thấy góp ý.', 'not_found');
    if (existing.status === 'reviewed') {
      throw new HttpError(
        409,
        'Góp ý này đã được Admin duyệt nên chỉ có thể xem lại, không thể chỉnh sửa.',
        'feedback_locked',
      );
    }

    const rating = Math.min(5, Math.max(1, Math.round(Number(body.rating ?? existing.rating) || 5)));
    const favoriteFeature = String(body.favoriteFeature ?? existing.favorite_feature).trim().slice(0, 120);
    const improvementNote = String(body.improvementNote ?? existing.improvement_note).trim().slice(0, 600);
    const detail = String(body.detail ?? existing.detail).trim().slice(0, 2000);
    const pagePath = String(body.pagePath ?? existing.page_path).trim().slice(0, 180) || '/';

    if (existing.category === 'improvement' && !improvementNote && !detail) {
      throw new HttpError(400, 'Vui lòng nhập nội dung đề xuất cải thiện.', 'empty_improvement');
    }
    if (existing.category === 'bug' && !detail && !improvementNote) {
      throw new HttpError(400, 'Vui lòng nhập mô tả lỗi gặp phải.', 'empty_bug');
    }

    const updated = await queryOne<FeedbackRow>(
      `update user_feedback
          set rating = $2,
              favorite_feature = $3,
              improvement_note = $4,
              detail = $5,
              page_path = $6
        where id = $1 and user_id = $7 and status = 'pending'
        returning *`,
      [id, rating, favoriteFeature, improvementNote, detail, pagePath, user.id],
    );

    return NextResponse.json({ item: updated ? toClientFeedback(updated) : null });
  } catch (err) {
    return jsonError(err);
  }
}
