import { requireUser } from "@/lib/server/auth";
import { validateAuthRequest } from "@/lib/server/auth-input";
import { query, queryOne } from "@/lib/server/db";
import { HttpError, jsonError, readJson } from "@/lib/server/http";
import {
  formats,
  uuidPattern,
  validActivity,
  type Activity,
} from "@/lib/games/activity";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    const shared = params.get("scope") === "community";
    const owner = shared ? null : (await requireUser()).id;
    const permission = shared ? "published" : "owner_id=$1::uuid";
    const content = shared ? "public_activity" : "activity";
    const date = shared ? "published_at" : "updated_at";
    const id = params.get("id");
    if (id) {
      if (!uuidPattern.test(id))
        throw new HttpError(400, "Mã trò chưa hợp lệ.", "invalid_id");
      const game = await queryOne(
        `select id, ${content} as activity, published
          ${shared ? "" : ", (published and (activity-'source') is distinct from public_activity) as \"hasPrivateChanges\""}
          from classroom_games where ${permission} and id=${shared ? "$1" : "$2"}`,
        shared ? [id] : [owner, id],
      );
      if (!game)
        throw new HttpError(
          404,
          "Hoạt động đã được gỡ hoặc chưa được chia sẻ.",
          "not_found",
        );
      return Response.json(game, {
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    const term = (params.get("q") || "")
      .trim()
      .slice(0, 120)
      .toLocaleLowerCase("vi");
    const family = params.get("family") || "Tất cả";
    const allowed = formats.filter(
      (f) => family === "Tất cả" || f.family === family,
    );
    const matching = allowed.filter((f) =>
      (f.name + " " + f.family).toLocaleLowerCase("vi").includes(term),
    );
    const page = Math.min(
      100000,
      Math.max(0, parseInt(params.get("page") || "0", 10) || 0),
    );
    const rows = await query(
      `select id, ${content}->>'title' as title,${content}->>'format' as format,jsonb_array_length(${content}->'questions') as count
      from classroom_games where ${permission}
      and ${content}->>'format'=any(${shared ? "$1" : "$2"}::text[])
      and (strpos(lower(${content}->>'title'),${shared ? "$2" : "$3"})>0 or ${content}->>'format'=any(${shared ? "$3" : "$4"}::text[]))
      order by ${date} desc,id limit 25 offset ${shared ? "$4" : "$5"}`,
      [
        ...(shared ? [] : [owner]),
        allowed.map((f) => f.id),
        term,
        matching.map((f) => f.id),
        page * 24,
      ],
    );
    return Response.json(
      { games: rows.slice(0, 24), more: rows.length > 24 },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return jsonError(e);
  }
}
export async function POST(req: Request) {
  try {
    validateAuthRequest(req);
    const user = await requireUser();
    const body = await readJson<{
      id?: string;
      activity: Activity;
      action?: "save" | "publish" | "unpublish";
      requestId?: string;
    }>(req);
    const action = body?.action ?? "save";
    if (
      !body ||
      !["save", "publish", "unpublish"].includes(action) ||
      (action === "unpublish" ? !body.id : !validActivity(body.activity))
    )
      throw new HttpError(
        400,
        "Nội dung hoạt động chưa hợp lệ.",
        "invalid_game",
      );
    if (
      body.id !== undefined &&
      (typeof body.id !== "string" || !uuidPattern.test(body.id))
    )
      throw new HttpError(400, "Mã hoạt động chưa hợp lệ.", "invalid_game");
    if (
      body.requestId !== undefined &&
      (typeof body.requestId !== "string" || !uuidPattern.test(body.requestId))
    )
      throw new HttpError(
        400,
        "Yêu cầu lưu chưa hợp lệ.",
        "invalid_request_id",
      );
    const returning = `returning id,published,
      (published and (activity-'source') is distinct from public_activity) as "hasPrivateChanges"`;
    const row =
      action === "unpublish"
        ? await queryOne(
            `update classroom_games set published=false,public_activity=null,published_at=null where owner_id=$1 and id=$2 ${returning}`,
            [user.id, body.id],
          )
        : body.id
          ? await queryOne(
              `update classroom_games set activity=$2::jsonb,updated_at=now()
            ${action === "publish" ? ",published=true,public_activity=$2::jsonb-'source',published_at=now()" : ""}
            where owner_id=$1 and id=$3 ${returning}`,
              [user.id, body.activity, body.id],
            )
          : await queryOne(
              `insert into classroom_games(owner_id,activity,request_id,published,public_activity,published_at)
            values($1,$2::jsonb,$3,$4,case when $4 then $2::jsonb-'source' end,case when $4 then now() end)
            on conflict(owner_id,request_id) do update set activity=excluded.activity,updated_at=now()
            ${action === "publish" ? ",published=true,public_activity=excluded.public_activity,published_at=excluded.published_at" : ""}
            ${returning}`,
              [
                user.id,
                body.activity,
                body.requestId ?? null,
                action === "publish",
              ],
            );
    if (!row)
      throw new HttpError(
        404,
        "Không tìm thấy hoạt động của bạn.",
        "not_found",
      );
    return Response.json(row);
  } catch (e) {
    return jsonError(e);
  }
}
