import { randomInt, randomUUID } from "node:crypto";
import { requireUser } from "@/lib/server/auth";
import { validateAuthRequest } from "@/lib/server/auth-input";
import { query, queryOne, withTransaction } from "@/lib/server/db";
import { HttpError, jsonError, readJson } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { extractRequestMeta } from "@/lib/server/security-monitor";
import {
  correctChoice,
  isCorrect,
  roomIssue,
  shuffled,
  uuidPattern,
  validActivity,
  type Activity,
  type Question,
  type RoomMode,
} from "@/lib/games/activity";
import type { RoomAnswer, RoomPhase, RoomState } from "@/lib/games/room";

export const dynamic = "force-dynamic";
type Room = {
  owner_id: string;
  activity: Activity;
  mode: RoomMode;
  round: number;
  phase: RoomPhase;
  buzzer_name: string | null;
  buzzer_open: boolean;
  buzzer_used: string[];
  deadline: Date | null;
  projection_token: string;
  request_id: string | null;
};
type Player = {
  token: string;
  name: string;
  score: number;
  answers: Record<number, RoomAnswer>;
};
const unavailable = () =>
  new HttpError(
    404,
    "Mã phòng chưa đúng hoặc phòng đã hết hạn.",
    "room_missing",
  );
const stale = () =>
  new HttpError(
    409,
    "Lượt chơi đã thay đổi. Hãy xem lại màn hình.",
    "stale_round",
  );
const forbidden = () =>
  new HttpError(
    403,
    "Bạn không có quyền điều khiển phòng này.",
    "room_forbidden",
  );
function roomCode(value: unknown) {
  if (typeof value !== "string" || !/^\d{6}$/.test(value)) throw unavailable();
  return value;
}
function token(value: unknown) {
  if (typeof value !== "string" || !uuidPattern.test(value))
    throw new HttpError(403, "Hãy vào lại phòng.", "invalid_player");
  return value;
}
function payload(value: unknown) {
  return Response.json(value, {
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}

export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    const host = params.get("host") === "1";
    const projection = params.get("projection");
    const ip = extractRequestMeta(req).ip;
    if (params.get("scope") === "mine") {
      const user = await requireUser();
      return payload({
        rooms: await query(
          "select code,activity->>'title' as title,phase from game_rooms where owner_id=$1 and expires_at>now() order by expires_at desc limit 12",
          [user.id],
        ),
      });
    }
    const code = roomCode(params.get("code"));
    if (params.get("lookup") === "1") {
      enforceRateLimit("game-room-lookup", ip, 150, 60000);
      const room = await queryOne(
        "select activity->>'title' as title from game_rooms where code=$1 and phase<>'done' and expires_at>now()",
        [code],
      );
      if (!room) throw unavailable();
      return payload(room);
    }
    const user = host ? await requireUser() : null;
    const player =
      host || projection ? null : token(req.headers.get("x-player-token"));
    const knownRound = Number(params.get("knownRound") ?? "-2");
    const row = await queryOne<
      Omit<Room, "activity"> & {
        title: string;
        total: number;
        ranking: boolean;
        currentQuestion: Question | null;
        completed: Question[] | null;
        players: (Player & { answerCount: number })[];
      }
    >(
      `select r.owner_id,r.mode,r.round,r.phase,r.buzzer_name,r.buzzer_open,r.buzzer_used,r.deadline,r.projection_token,
        r.activity->>'title' as title,
        jsonb_array_length(r.activity->'questions') as total,
        coalesce((r.activity#>>'{settings,ranking}')::boolean,false) as ranking,
        case when r.phase in ('open','locked','reveal') then
          case when r.round=$2 then (r.activity->'questions'->r.round)-'figures'
          else r.activity->'questions'->r.round end
        end as "currentQuestion",
        case when r.phase='done' then (select jsonb_agg(item order by ord)
          from jsonb_array_elements(r.activity->'questions') with ordinality q(item,ord) where ord<=r.round) end as completed,
        coalesce((select jsonb_agg(jsonb_build_object('token',p.token,'name',p.name,'score',p.score,
          'answerCount',case when p.token::text=$5 then (select count(*) from jsonb_object_keys(p.answers)) else 0 end,
          'answers',case when r.phase='done' then p.answers else jsonb_build_object(r.round::text,p.answers->(r.round::text)) end) order by p.name)
        from game_players p where p.code=r.code),'[]'::jsonb) as players
      from game_rooms r where r.code=$1 and r.expires_at>now() and (
        r.owner_id::text=$3 or r.projection_token::text=$4 or exists(select 1 from game_players p where p.code=r.code and p.token::text=$5))`,
      [
        code,
        Number.isInteger(knownRound) && knownRound >= -2 && knownRound <= 40
          ? knownRound
          : -2,
        user?.id ?? null,
        host ? null : projection,
        player,
      ],
    );
    if (!row) throw unavailable();
    if (host && row.owner_id !== user?.id) throw forbidden();
    if (projection && projection !== row.projection_token) throw unavailable();
    const me = row.players.find((p) => p.token === player);
    if (player && !me) throw unavailable();

    const revealed = row.phase === "reveal";
    const done = row.phase === "done";
    const q = row.currentQuestion;
    const completed = row.completed ?? [];
    const current = me?.answers[row.round];
    const buzzerAnswer = row.players.find((p) => p.name === row.buzzer_name)
      ?.answers[row.round];
    const statistics = (question: Question, round: number) => {
      const answers = row.players.flatMap((p) =>
        p.answers[round] ? [p.answers[round]] : [],
      );
      return {
        responses: answers.length,
        correct: answers.filter((a) => a.correct).length,
        tally: question.choices.map((choice) => ({
          choice,
          count: answers.filter((a) => a.value === choice).length,
        })),
      };
    };
    const responses =
      row.round < 0 || done
        ? 0
        : row.players.filter((p) => p.answers[row.round]).length;
    const ranking = row.ranking && row.mode !== "poll" && (revealed || done);
    const discloseNames = host && row.phase === "lobby";
    const state: RoomState = {
      code,
      title: row.title,
      phase: row.phase,
      mode: row.mode,
      round: row.round,
      total: row.total,
      playerCount: row.players.length,
      buzzer: row.buzzer_name,
      buzzerOpen: row.buzzer_open,
      buzzerAnswered: !!buzzerAnswer,
      responses,
      deadline: row.deadline?.toISOString() ?? null,
      ...(host
        ? {
            projectionToken: row.projection_token,
            ...(row.mode === "buzzer"
              ? {
                  buzzerCanPass:
                    !!row.buzzer_name && buzzerAnswer?.correct !== true,
                }
              : {}),
          }
        : {}),
      players:
        discloseNames || ranking
          ? row.players
              .map(({ name, score }) => ({
                name,
                ...(ranking ? { score } : {}),
              }))
              .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
          : [],
      question: q
        ? {
            prompt: q.prompt,
            choices: q.choices,
            figures: q.figures,
            ...(revealed && row.mode !== "poll"
              ? {
                  answer: correctChoice(q) ?? q.answer,
                  explanation: q.explanation,
                }
              : {}),
          }
        : null,
      tally:
        q && (revealed || row.phase === "locked")
          ? statistics(q, row.round).tally
          : [],
      summary: done
        ? completed.map((item, round) => ({
            round,
            prompt: item.prompt,
            figures: item.figures,
            explanation: row.mode === "poll" ? undefined : item.explanation,
            ...statistics(item, round),
            ...(row.mode === "poll"
              ? {}
              : { answer: correctChoice(item) ?? item.answer }),
          }))
        : [],
      me: me
        ? {
            name: me.name,
            score: revealed || done ? me.score : 0,
            submitted: current?.value ?? null,
            correct:
              revealed && row.mode !== "poll"
                ? (current?.correct ?? null)
                : null,
            canBuzz: !row.buzzer_used.includes(me.name),
            answered: me.answerCount,
            missed:
              done && row.mode !== "poll"
                ? completed.flatMap((_, i) =>
                    me.answers[i]?.correct ? [] : [i],
                  )
                : [],
          }
        : null,
    };
    return payload(state);
  } catch (e) {
    return jsonError(e);
  }
}

export async function POST(req: Request) {
  try {
    validateAuthRequest(req);
    const body = await readJson<Record<string, unknown> | null>(req);
    if (!body || typeof body.action !== "string")
      throw new HttpError(400, "Thao tác phòng chưa hợp lệ.", "invalid_action");
    if (body.action === "create") {
      const user = await requireUser();
      enforceRateLimit("game-room-create", user.id, 16, 60000);
      const replay = body.replay
        ? await queryOne<Pick<Room, "activity" | "mode">>(
            "select activity,mode from game_rooms where code=$1 and owner_id=$2 and expires_at>now()",
            [roomCode(body.replay), user.id],
          )
        : null;
      if (body.replay && !replay) throw unavailable();
      const source = replay?.activity ?? body.activity;
      if (!validActivity(source))
        throw new HttpError(400, "Bộ câu hỏi chưa hợp lệ.", "invalid_activity");
      const mode = replay?.mode ?? body.mode ?? source.settings?.mode ?? "quiz";
      if (mode !== "quiz" && mode !== "poll" && mode !== "buzzer")
        throw new HttpError(400, "Kiểu phòng chưa hợp lệ.", "invalid_mode");
      const issue = roomIssue(source, mode);
      if (issue) throw new HttpError(400, issue, "invalid_answers");
      const activity = source.settings?.shuffle
        ? { ...source, questions: shuffled(source.questions) }
        : source;
      const requestId =
        body.requestId === undefined ? randomUUID() : token(body.requestId);
      await query("delete from game_rooms where expires_at<=now()");
      for (let tries = 0; tries < 5; tries++) {
        const code = String(randomInt(100000, 1000000));
        const result = await queryOne(
          `insert into game_rooms(code,owner_id,activity,mode,request_id)
          values($1,$2,$3,$4,$5) on conflict do nothing returning code`,
          [code, user.id, activity, mode, requestId],
        );
        if (result) return payload(result);
        const existing = await queryOne(
          "select code from game_rooms where owner_id=$1 and request_id=$2",
          [user.id, requestId],
        );
        if (existing) return payload(existing);
      }
      throw new HttpError(503, "Chưa mở được phòng. Hãy thử lại.", "room_busy");
    }
    const code = roomCode(body.code);
    const isHost = [
      "advance",
      "end",
      "enable_buzz",
      "release_buzz",
      "award_buzz",
    ].includes(body.action);
    const user = isHost ? await requireUser() : null;
    if (body.action === "join")
      enforceRateLimit("game-join", extractRequestMeta(req).ip, 180, 60000);
    const result = await withTransaction(async (client) => {
      const row = (
        await client.query<Room>(
          "select * from game_rooms where code=$1 and expires_at>now() for update",
          [code],
        )
      ).rows[0];
      if (!row) throw unavailable();
      if (isHost && row.owner_id !== user?.id) throw forbidden();
      if (body.action === "join") {
        const identity =
          body.identity === undefined ? randomUUID() : token(body.identity);
        const existing = (
          await client.query(
            "select token from game_players where code=$1 and token=$2",
            [code, identity],
          )
        ).rows[0];
        if (existing) return existing;
        if (row.phase === "done") throw unavailable();
        const name =
          typeof body.name === "string"
            ? body.name.normalize("NFC").replace(/\s+/gu, " ").trim()
            : "";
        if (!name || name.length > 32)
          throw new HttpError(
            400,
            "Biệt danh cần từ 1 đến 32 ký tự.",
            "invalid_name",
          );
        const size = await client.query(
          "select count(*)::int as n from game_players where code=$1",
          [code],
        );
        if (size.rows[0].n >= 120)
          throw new HttpError(409, "Phòng đã đủ 120 người.", "room_full");
        const joined = await client.query(
          "insert into game_players(code,name,token) values($1,$2,$3) on conflict do nothing returning token",
          [code, name, identity],
        );
        if (!joined.rowCount)
          throw new HttpError(
            409,
            "Biệt danh này đã có trong phòng. Hãy chọn tên khác.",
            "duplicate_name",
          );
        return joined.rows[0];
      }
      if (body.round !== row.round) throw stale();
      if (body.action === "advance" || body.action === "end") {
        if (body.phase !== row.phase || row.phase === "done") throw stale();
        const nextRound =
          body.action === "end"
            ? row.round + (row.phase === "lobby" ? 0 : 1)
            : row.phase === "open" || row.phase === "locked"
              ? row.round
              : row.round + 1;
        const phase: RoomPhase =
          body.action === "end" || nextRound >= row.activity.questions.length
            ? "done"
            : row.phase === "open"
              ? "locked"
              : row.phase === "locked"
                ? "reveal"
                : "open";
        const seconds = row.activity.settings?.seconds ?? 0;
        const deadline =
          phase === "open" && row.mode !== "buzzer" && seconds
            ? new Date(Date.now() + seconds * 1000)
            : null;
        await client.query(
          `update game_rooms set round=$2,phase=$3,deadline=$4,
          buzzer_open=false,buzzer_name=case when $3='open' then null else buzzer_name end,
          buzzer_used=case when $3='open' then '{}' else buzzer_used end where code=$1`,
          [code, Math.max(0, nextRound), phase, deadline],
        );
        return { ok: true };
      }
      const isOpen =
        row.phase === "open" &&
        (!row.deadline || row.deadline.getTime() > Date.now());
      if (
        body.action === "enable_buzz" ||
        body.action === "release_buzz" ||
        body.action === "award_buzz"
      ) {
        if (row.mode !== "buzzer") throw stale();
        if (body.action === "award_buzz") {
          if (
            (row.phase !== "open" && row.phase !== "locked") ||
            !row.buzzer_name ||
            body.recipient !== row.buzzer_name ||
            typeof body.correct !== "boolean"
          )
            throw stale();
          const correct = body.correct;
          const points = correct ? (row.activity.settings?.points ?? 1) : 0;
          const changed = await client.query(
            `update game_players set score=score+$3,
            answers=answers||jsonb_build_object($4::text,$5::jsonb) where code=$1 and name=$2 and not (answers ? $4::text)`,
            [
              code,
              row.buzzer_name,
              points,
              String(row.round),
              JSON.stringify({ value: "Trả lời miệng", correct }),
            ],
          );
          if (!changed.rowCount) throw stale();
          return { ok: true };
        }
        if (!isOpen) throw stale();
        if (body.action === "release_buzz") {
          if (!row.buzzer_name || body.recipient !== row.buzzer_name)
            throw stale();
          const released = await client.query(
            `update game_rooms set buzzer_open=true,buzzer_name=null where code=$1
             and not exists (select 1 from game_players where code=$1 and name=$2
               and answers->($3::text)->'correct'='true'::jsonb)`,
            [code, row.buzzer_name, String(row.round)],
          );
          if (!released.rowCount)
            throw new HttpError(
              409,
              "Câu này đã có đáp án đúng.",
              "buzzer_already_correct",
            );
        } else if (body.action === "enable_buzz") {
          if (row.buzzer_name) throw stale();
          const seconds = row.activity.settings?.seconds ?? 0;
          await client.query(
            "update game_rooms set buzzer_open=true,deadline=coalesce(deadline,$2) where code=$1",
            [code, seconds ? new Date(Date.now() + seconds * 1000) : null],
          );
        }
        return { ok: true };
      }
      if (body.action !== "answer" && body.action !== "buzz") throw stale();
      const player = (
        await client.query<Player>(
          "select * from game_players where code=$1 and token=$2",
          [code, token(req.headers.get("x-player-token"))],
        )
      ).rows[0];
      if (!player) throw unavailable();
      if (body.action === "buzz") {
        if (!isOpen || row.mode !== "buzzer" || !row.buzzer_open) throw stale();
        if (row.buzzer_name || row.buzzer_used.includes(player.name))
          throw new HttpError(
            409,
            "Bạn khác đã giành quyền hoặc bạn đã bấm trong lượt này.",
            "already_buzzed",
          );
        await client.query(
          "update game_rooms set buzzer_name=$2,buzzer_used=array_append(buzzer_used,$2) where code=$1",
          [code, player.name],
        );
        return { ok: true };
      }
      if (
        typeof body.answer !== "string" ||
        !body.answer.trim() ||
        body.answer.length > 600
      )
        throw new HttpError(400, "Hãy nhập câu trả lời.", "invalid_answer");
      const previous = player.answers[row.round];
      if (previous?.value === body.answer) return { ok: true };
      if (
        previous ||
        !isOpen ||
        (row.mode === "buzzer" && row.buzzer_name !== player.name)
      )
        throw stale();
      const q = row.activity.questions[row.round];
      if (q.choices.length && !q.choices.includes(body.answer))
        throw new HttpError(
          400,
          "Hãy chọn một phương án trong câu hỏi.",
          "invalid_choice",
        );
      const correct = row.mode !== "poll" && isCorrect(q, body.answer);
      await client.query(
        "update game_players set score=score+$3,answers=answers||jsonb_build_object($4::text,$5::jsonb) where code=$1 and token=$2",
        [
          code,
          player.token,
          correct ? (row.activity.settings?.points ?? 1) : 0,
          String(row.round),
          JSON.stringify({ value: body.answer, correct }),
        ],
      );
      return { ok: true };
    });
    return payload(result);
  } catch (e) {
    return jsonError(e);
  }
}
