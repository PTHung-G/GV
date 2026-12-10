"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import {
  ArrowRight,
  Bell,
  Check,
  Clock3,
  Copy,
  ExternalLink,
  Gamepad2,
  BarChart3,
  Zap,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { GameRequestError, gameRequest } from "@/lib/games/client";
import { basePath } from "@/lib/api-url";
import type { RoomPhase, RoomState } from "@/lib/games/room";
import { GameText } from "./game-text";
import { QuestionFigures, QuestionOptions } from "./question-content";
import {
  BuzzerKey,
  BuzzerSignal,
  type BuzzerSignalState,
} from "./buzzer-stage";
import { BallotStatus, QuizTrack, Votes } from "./live-boards";

function buzzerSignal(
  state: RoomState,
  display: boolean,
  open: boolean,
  pending: boolean,
): {
  status: BuzzerSignalState;
  title: string;
  detail?: string;
} {
  const ownTurn = !display && state.buzzer === state.me?.name;
  if (state.phase === "reveal")
    return { status: "sent", title: "Đã công bố đáp án" };
  if (!display && state.me?.submitted)
    return { status: "sent", title: "Đã gửi", detail: state.me.submitted };
  if (state.buzzer) {
    if (state.buzzerAnswered)
      return { status: "sent", title: `${state.buzzer} đã trả lời` };
    if (display)
      return {
        status: "claimed",
        title: `${state.buzzer} giành quyền trả lời`,
        detail: open ? undefined : "Lượt đã đóng · Giáo viên vẫn có thể chấm",
      };
    if (ownTurn && open)
      return {
        status: "claimed",
        title: "Bạn giành quyền trả lời",
        detail: "Trả lời trực tiếp hoặc gửi đáp án bên dưới.",
      };
    if (open)
      return { status: "claimed", title: `${state.buzzer} đang trả lời` };
  }
  if (!open)
    return {
      status: "closed",
      title: "Lượt đã đóng",
      detail: "Chờ giáo viên công bố đáp án.",
    };
  if (pending)
    return {
      status: "pending",
      title: "Đã gửi tín hiệu",
      detail: "Đang xác nhận ai bấm trước.",
    };
  if (!display && state.me?.canBuzz === false)
    return {
      status: "waiting",
      title: "Bạn đã bấm lượt này",
      detail: "Chờ câu tiếp theo.",
    };
  if (state.buzzerOpen) return { status: "open", title: "Chuông đã mở" };
  return {
    status: "waiting",
    title: display ? "Chuông đang đóng" : "Chờ thầy cô mở chuông",
  };
}

export function AnswerForm({
  state,
  disabled,
  send,
}: {
  state: Pick<RoomState, "question" | "mode">;
  disabled: boolean;
  send: (answer: string) => void;
}) {
  const [choice, setChoice] = useState("");
  const choices = state.question?.choices ?? [];
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (choice.trim()) send(choices.length ? choice : choice.trim());
      }}
    >
      {choices.length ? (
        <div className="answer-buttons" role="group" aria-label="Phương án">
          {choices.map((c, i) => (
            <button
              type="button"
              key={i}
              aria-pressed={c === choice}
              disabled={disabled}
              onClick={() => setChoice(c)}
            >
              <b>{String.fromCharCode(65 + i)}</b>
              <span>
                <GameText text={c} />
              </span>
              {c === choice && <Check size={17} />}
            </button>
          ))}
        </div>
      ) : (
        <label>
          Câu trả lời
          <input
            value={choice}
            disabled={disabled}
            maxLength={600}
            onChange={(e) => setChoice(e.target.value)}
            required
          />
        </label>
      )}
      <div className="room-sticky">
        <button className="game-primary" disabled={disabled || !choice.trim()}>
          {disabled
            ? "Đang gửi…"
            : state.mode === "poll"
              ? "Gửi bình chọn"
              : "Gửi đáp án"}
          <ArrowRight size={16} />
        </button>
      </div>
    </form>
  );
}

export function GameRoom({
  code: initial,
  host = false,
  projection,
}: {
  code: string;
  host?: boolean;
  projection?: string;
}) {
  const [code, setCode] = useState(initial),
    [name, setName] = useState(""),
    [roomTitle, setRoomTitle] = useState("");
  const [token, setToken] = useState(""),
    [qr, setQr] = useState(""),
    [joinUrl, setJoinUrl] = useState("");
  const [state, setState] = useState<RoomState | null>(null),
    [error, setError] = useState(""),
    [network, setNetwork] = useState("");
  const [busy, setBusy] = useState(false),
    [buzzPending, setBuzzPending] = useState(false),
    [copied, setCopied] = useState(false),
    [members, setMembers] = useState(false);
  const [confirm, setConfirm] = useState<"lock" | "end" | null>(null),
    [seconds, setSeconds] = useState<number | null>(null);
  const [revision, bump] = useState(0);
  const acting = useRef(false);
  const loadedQuestion = useRef<{
    round: number;
    figures: NonNullable<RoomState["question"]>["figures"];
  } | null>(null);
  const replayId = useRef("");
  const display = host || !!projection;
  useEffect(() => {
    if (!display && initial)
      setToken(sessionStorage.getItem("game-player:" + initial) || "");
  }, [initial, display]);
  useEffect(() => {
    if (display || token || code.length !== 6) return;
    const ctrl = new AbortController();
    gameRequest<{ title: string }>(
      "/api/games/rooms?lookup=1&code=" + code,
      undefined,
      undefined,
      ctrl.signal,
    )
      .then((data) => {
        if (!ctrl.signal.aborted) setRoomTitle(data.title);
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) setError(e.message);
      });
    return () => ctrl.abort();
  }, [code, display, token]);
  useEffect(() => {
    if (!display || !code) return;
    const url = window.location.origin + basePath("/games/join?code=" + code);
    setJoinUrl(url);
    void QRCode.toDataURL(url, { width: 312, margin: 2 })
      .then(setQr)
      .catch(() => setQr(""));
  }, [display, code]);
  useEffect(() => {
    if (!display && !token) return;
    let timer: ReturnType<typeof setTimeout>;
    const ctrl = new AbortController();
    const args = new URLSearchParams({
      code,
      ...(host ? { host: "1" } : {}),
      ...(projection ? { projection } : {}),
    });
    async function poll() {
      try {
        if (loadedQuestion.current)
          args.set("knownRound", String(loadedQuestion.current.round));
        const data = await gameRequest<RoomState>(
          "/api/games/rooms?" + args,
          undefined,
          token,
          ctrl.signal,
        );
        if (ctrl.signal.aborted) return;
        if (data.question) {
          if (loadedQuestion.current?.round === data.round)
            data.question.figures ??= loadedQuestion.current.figures;
          loadedQuestion.current = {
            round: data.round,
            figures: data.question.figures,
          };
        } else loadedQuestion.current = null;
        setState(data);
        setNetwork("");
        if (data.phase === "done") return;
      } catch (e) {
        if (ctrl.signal.aborted) return;
        if (
          e instanceof GameRequestError &&
          [
            "room_missing",
            "room_forbidden",
            "invalid_player",
            "unauthenticated",
            "account_suspended",
          ].includes(e.code || "")
        ) {
          setState(null);
          setError(e.message);
          if (!display) {
            sessionStorage.removeItem("game-player:" + code);
            sessionStorage.removeItem("game-pending:" + code);
            setToken("");
          }
          return;
        }
        setNetwork("Mất kết nối · đang thử lại");
      }
      if (!ctrl.signal.aborted) timer = setTimeout(poll, 1500);
    }
    void poll();
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [display, host, projection, code, token, revision]);
  useEffect(() => {
    const end = state?.deadline;
    if (!end) {
      setSeconds(null);
      return;
    }
    const update = () =>
      setSeconds(Math.max(0, Math.ceil((Date.parse(end) - Date.now()) / 1000)));
    update();
    const clock = setInterval(update, 250);
    return () => clearInterval(clock);
  }, [state?.deadline]);
  useEffect(() => {
    setConfirm(null);
    setError("");
  }, [state?.round, state?.phase]);
  async function act(action: string, extra?: Record<string, unknown>) {
    if (acting.current) return;
    acting.current = true;
    setBusy(true);
    if (action === "buzz") setBuzzPending(true);
    setError("");
    const round = state?.round,
      phase = state?.phase;
    try {
      let identity: string | undefined;
      if (action === "join") {
        const key = "game-pending:" + code;
        identity = sessionStorage.getItem(key) || crypto.randomUUID();
        sessionStorage.setItem(key, identity);
      }
      const result = await gameRequest<{ token?: string }>(
        "/api/games/rooms",
        { action, code, name, round, phase, identity, ...extra },
        token,
      );
      if (result.token) {
        sessionStorage.setItem("game-player:" + code, result.token);
        sessionStorage.removeItem("game-pending:" + code);
        setToken(result.token);
        history.replaceState(null, "", basePath("/games/join?code=" + code));
      }
      if (action === "answer" && typeof extra?.answer === "string") {
        const submitted = extra.answer;
        setState((prev) =>
          prev?.round === round && prev?.me
            ? { ...prev, me: { ...prev.me, submitted } }
            : prev,
        );
      }
      if (action === "buzz") {
        setState((prev) =>
          prev &&
          prev.round === round &&
          prev.phase === "open" &&
          prev.me &&
          !prev.buzzer
            ? {
                ...prev,
                buzzer: prev.me.name,
                me: { ...prev.me, canBuzz: false },
              }
            : prev,
        );
      }
      setConfirm(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa thực hiện được.");
    } finally {
      acting.current = false;
      setBusy(false);
      setBuzzPending(false);
      bump((n) => n + 1);
    }
  }
  function advance() {
    if (
      state?.phase === "open" &&
      state.responses < state.playerCount &&
      state.mode !== "buzzer" &&
      seconds !== 0
    )
      setConfirm("lock");
    else void act("advance");
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
    } catch {
      setError("Có thể sao chép địa chỉ từ liên kết bên dưới.");
    }
  }
  async function replay() {
    if (acting.current) return;
    acting.current = true;
    setBusy(true);
    try {
      if (!replayId.current) replayId.current = crypto.randomUUID();
      const next = await gameRequest<{ code: string }>("/api/games/rooms", {
        action: "create",
        replay: code,
        requestId: replayId.current,
      });
      window.location.assign(basePath("/games/join?host=1&code=" + next.code));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa mở được phòng mới.");
      acting.current = false;
      setBusy(false);
    }
  }
  function label(phase: RoomPhase) {
    if (phase === "lobby") return "Bắt đầu";
    if (phase === "open")
      return state?.mode === "poll" ? "Khóa bình chọn" : "Khóa lượt";
    if (phase === "locked")
      return state?.mode === "poll" ? "Hiện kết quả bình chọn" : "Hiện đáp án";
    return state?.round === (state?.total ?? 0) - 1
      ? "Xem kết quả"
      : "Câu tiếp theo";
  }
  const q = state?.question,
    mode = state?.mode;
  const questionOpen = state?.phase === "open" && seconds !== 0;
  const buzzer = mode === "buzzer";
  const buzzerActive = buzzer && !!q && !!state;
  const buzzSignal = buzzerActive
    ? buzzerSignal(state, display, questionOpen, buzzPending)
    : null;
  const canRing =
    buzzerActive &&
    !display &&
    questionOpen &&
    state.buzzerOpen &&
    !state.buzzer &&
    state.me?.canBuzz;
  return (
    <main
      className={[
        "game-room",
        display && "room-display",
        buzzer && "room-buzzer",
        buzzerActive && "room-buzzer-active",
        mode && !buzzer && `live-${mode}`,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="room-shell">
        <header>
          {buzzer ? (
            <Bell aria-hidden />
          ) : mode === "poll" ? (
            <BarChart3 aria-hidden />
          ) : mode === "quiz" ? (
            <Zap aria-hidden />
          ) : (
            <Gamepad2 aria-hidden />
          )}{" "}
          <span>{state?.title || "Trò chơi lớp học"}</span>
          {state && <span className="room-code">{code}</span>}
          {host && <Link href="/games">Thư viện</Link>}
        </header>
        {network && (
          <div className="room-network" role="status">
            {network}
          </div>
        )}
        {!display && !token ? (
          <form
            className="room-content"
            onSubmit={(e) => {
              e.preventDefault();
              void act("join");
            }}
          >
            <h1>Vào phòng chơi</h1>
            <label>
              Mã phòng
              <input
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, ""));
                  setRoomTitle("");
                  setError("");
                }}
              />
            </label>
            {roomTitle && (
              <p className="room-found">
                <Check size={17} /> {roomTitle}
              </p>
            )}
            <label>
              Tên hiển thị
              <input
                required
                maxLength={32}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Tên hoặc biệt danh"
              />
            </label>
            <button className="game-primary" disabled={busy || !roomTitle}>
              {busy ? "Đang vào phòng…" : "Tham gia"}
            </button>
          </form>
        ) : !state ? (
          <p className="room-content">{error || "Đang kết nối phòng chơi…"}</p>
        ) : (
          <div className="room-content">
            {state.phase === "lobby" ? (
              display ? (
                <div className="room-lobby">
                  <div>
                    <p className="game-eyeline">Phòng đang mở</p>
                    <h1>Mời lớp vào chơi</h1>
                    <p>Quét mã QR hoặc nhập mã trên điện thoại.</p>
                    <strong>{code}</strong>
                    <div className="game-actions">
                      <a
                        className="game-secondary"
                        href={joinUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Link học sinh <ExternalLink size={15} />
                      </a>
                      {host && (
                        <button
                          className="game-secondary"
                          onClick={() => void copy()}
                        >
                          <Copy size={15} />
                          {copied ? "Đã sao chép" : "Sao chép link"}
                        </button>
                      )}
                    </div>
                  </div>
                  {qr && (
                    <img
                      src={qr}
                      alt="Mã QR vào phòng"
                      width="232"
                      height="232"
                    />
                  )}
                </div>
              ) : (
                <div className="room-wait">
                  <Check size={26} />
                  <h1>Đã vào phòng</h1>
                  <p>{state.me?.name} · Chờ thầy cô bắt đầu</p>
                </div>
              )
            ) : state.phase === "done" ? (
              <section className="room-results">
                {mode !== "poll" && (
                  <Trophy className="buzzer-trophy" aria-hidden />
                )}
                <h1>Kết quả lớp học</h1>
                {!display && state.me && (
                  <p>
                    {state.me.answered}/{state.summary.length} câu đã gửi
                    {mode !== "poll" && " · " + state.me.score + " điểm"}
                  </p>
                )}
                {display || mode === "poll"
                  ? state.summary.map((s) => (
                      <details key={s.round}>
                        <summary>
                          Câu {s.round + 1} · {s.responses} phản hồi
                          {mode !== "poll" && " · " + s.correct + " đúng"}
                        </summary>
                        <GameText text={s.prompt} />
                        <QuestionFigures figures={s.figures} />
                        <Votes
                          tally={s.tally}
                          responses={s.responses}
                          chart={mode === "poll"}
                        />
                        {host && s.answer && (
                          <p>
                            Đáp án · <GameText text={s.answer} />
                          </p>
                        )}
                      </details>
                    ))
                  : state.me?.missed.map((i) => {
                      const entry = state.summary[i];
                      return (
                        <details key={i}>
                          <summary>Ôn lại câu {i + 1}</summary>
                          <p>
                            <GameText text={entry.prompt} />
                          </p>
                          <QuestionFigures figures={entry.figures} />
                          <p>
                            Đáp án · <GameText text={entry.answer || ""} />
                          </p>
                          {entry.explanation && (
                            <p>
                              <GameText text={entry.explanation} />
                            </p>
                          )}
                        </details>
                      );
                    })}
                {host && (
                  <button
                    className="game-primary"
                    onClick={() => void replay()}
                    disabled={busy}
                  >
                    Chơi lại với lớp khác
                  </button>
                )}
                {!display && (
                  <Link
                    className="game-secondary"
                    href="/games/join"
                    onClick={() => {
                      setCode("");
                      setToken("");
                      setState(null);
                      loadedQuestion.current = null;
                      setRoomTitle("");
                    }}
                  >
                    Rời phòng
                  </Link>
                )}
              </section>
            ) : buzzerActive && buzzSignal ? (
              <section className="room-round buzzer-round">
                <div className="room-progress buzzer-progress">
                  <span>
                    Câu {state.round + 1}/{state.total}
                  </span>
                  {seconds !== null && (
                    <b data-urgent={seconds <= 5}>
                      <Clock3 size={17} aria-hidden />{" "}
                      {seconds ? seconds + " giây" : "Hết giờ suy nghĩ"}
                    </b>
                  )}
                </div>
                <div
                  className="buzzer-board"
                  data-arming={!!canRing || buzzSignal.status === "pending"}
                >
                  <div
                    className="buzzer-question"
                    key={`question-${state.round}`}
                  >
                    <h1>
                      <GameText text={q.prompt} />
                    </h1>
                    <QuestionFigures figures={q.figures} />
                    {(display || state.phase === "reveal") && (
                      <QuestionOptions choices={q.choices} answer={q.answer} />
                    )}
                    {state.phase === "reveal" &&
                      (q.explanation || !q.choices.length) && (
                        <div className="stage-answer buzzer-answer">
                          {!q.choices.length && (
                            <>
                              <small>Đáp án</small>
                              <GameText text={q.answer || ""} />
                            </>
                          )}
                          {q.explanation && (
                            <>
                              <small>Giải thích</small>
                              <GameText text={q.explanation} />
                            </>
                          )}
                        </div>
                      )}
                    {state.phase === "reveal" &&
                      !display &&
                      state.me?.submitted && (
                        <p
                          className="buzzer-grade"
                          data-correct={!!state.me.correct}
                        >
                          {state.me.correct ? (
                            <Check size={20} aria-hidden />
                          ) : (
                            <X size={20} aria-hidden />
                          )}
                          {state.me.correct
                            ? "Bạn trả lời đúng"
                            : "Bạn trả lời chưa đúng"}
                        </p>
                      )}
                  </div>
                  {canRing && buzzSignal.status === "open" ? (
                    <BuzzerKey
                      disabled={busy || !!network}
                      onBuzz={() => void act("buzz")}
                    />
                  ) : (
                    <BuzzerSignal {...buzzSignal} />
                  )}
                  {!display &&
                    questionOpen &&
                    state.me &&
                    state.buzzer === state.me.name &&
                    !state.me.submitted && (
                      <AnswerForm
                        key={`answer-${state.round}`}
                        state={state}
                        disabled={busy || !!network}
                        send={(answer) => void act("answer", { answer })}
                      />
                    )}
                </div>
              </section>
            ) : (
              <section className="room-round">
                <div className="room-progress">
                  <span>
                    Câu {state.round + 1}/{state.total}
                  </span>
                  {seconds !== null && (
                    <b>{seconds ? seconds + " giây" : "Hết giờ suy nghĩ"}</b>
                  )}
                </div>
                {mode === "quiz" && (
                  <QuizTrack round={state.round} total={state.total} />
                )}
                {mode === "poll" && state.phase !== "reveal" && (
                  <BallotStatus
                    received={!display && !!state.me?.submitted}
                    closed={state.phase === "locked"}
                  />
                )}
                <div className="room-question" key={`question-${state.round}`}>
                  <h1>
                    <GameText text={q?.prompt || ""} />
                  </h1>
                  <QuestionFigures figures={q?.figures} />
                </div>
                {q &&
                  ((display && (mode !== "poll" || state.phase !== "reveal")) ||
                    (mode === "quiz" && state.phase === "reveal")) && (
                    <QuestionOptions
                      choices={q.choices}
                      answer={state.phase === "reveal" ? q.answer : undefined}
                      tally={
                        mode === "quiz" && state.phase === "reveal"
                          ? state.tally
                          : undefined
                      }
                    />
                  )}
                {state.phase === "reveal" && (
                  <>
                    {mode === "poll" && (
                      <Votes
                        key={`chart-${state.round}`}
                        tally={state.tally}
                        responses={state.responses}
                        chart
                      />
                    )}
                    {mode !== "poll" &&
                      (!q?.choices.length || q.explanation) && (
                        <div className="stage-answer">
                          {!q?.choices.length && (
                            <>
                              <small>Đáp án</small>
                              <GameText text={q?.answer || ""} />
                            </>
                          )}
                          {q?.explanation && (
                            <small>
                              <GameText text={q.explanation} />
                            </small>
                          )}
                        </div>
                      )}
                    {!display && state.me?.submitted && (
                      <p
                        className="live-response"
                        data-correct={
                          mode === "quiz" ? !!state.me.correct : undefined
                        }
                      >
                        {mode === "poll"
                          ? "Đã bình chọn"
                          : state.me.correct
                            ? "Bạn trả lời đúng"
                            : "Bạn trả lời chưa đúng"}{" "}
                        · <GameText text={state.me.submitted} />
                      </p>
                    )}
                  </>
                )}
                {state.phase === "locked" && (
                  <p className="room-found">
                    Đã khóa lượt · Chờ mở{" "}
                    {mode === "poll" ? "kết quả" : "đáp án"}
                  </p>
                )}
                {state.phase === "open" &&
                  !display &&
                  (state.me?.submitted ? (
                    <p className="room-found" role="status">
                      <Check size={17} /> Đã gửi ·{" "}
                      <GameText text={state.me.submitted} />
                    </p>
                  ) : !questionOpen ? (
                    <p>Đã hết thời gian trả lời.</p>
                  ) : (
                    <AnswerForm
                      key={`answer-${state.round}`}
                      state={state}
                      disabled={busy || !!network}
                      send={(answer) => void act("answer", { answer })}
                    />
                  ))}
              </section>
            )}
            <div className="room-status">
              <span>
                <Users size={17} /> {state.playerCount} học sinh
              </span>
              {q && (
                <span>
                  {state.responses}/{state.playerCount} đã trả lời
                </span>
              )}
              {host && state.phase === "lobby" && state.playerCount > 0 && (
                <button
                  className="game-back"
                  aria-expanded={members}
                  onClick={() => setMembers(!members)}
                >
                  {members ? "Ẩn danh sách" : "Xem danh sách"}
                </button>
              )}
            </div>
            {host && members && state.phase === "lobby" && (
              <ul className="room-members">
                {state.players.map((p) => (
                  <li key={p.name}>{p.name}</li>
                ))}
              </ul>
            )}
            {state.phase !== "lobby" && state.players.length > 0 && (
              <details className="room-players">
                <summary>Bảng xếp hạng</summary>
                {state.players.map((p) => (
                  <div key={p.name}>
                    {p.name}
                    <b>{p.score} điểm</b>
                  </div>
                ))}
              </details>
            )}
          </div>
        )}
        {error && (state || !display) && (
          <p className="room-error" role="alert">
            {error}
          </p>
        )}
        {host && state && state.phase !== "done" && (
          <footer className="room-controls">
            {!confirm &&
              buzzer &&
              (state.phase === "open" || state.phase === "locked") && (
                <div className="buzzer-controls">
                  {state.buzzer ? (
                    <>
                      {!state.buzzerAnswered && (
                        <>
                          <button
                            className="game-secondary buzzer-mark-correct"
                            disabled={busy || !!network}
                            onClick={() =>
                              void act("award_buzz", {
                                correct: true,
                                recipient: state.buzzer,
                              })
                            }
                          >
                            <Check size={17} aria-hidden /> Chấm đúng (miệng)
                          </button>
                          <button
                            className="game-secondary"
                            disabled={busy || !!network}
                            onClick={() =>
                              void act("award_buzz", {
                                correct: false,
                                recipient: state.buzzer,
                              })
                            }
                          >
                            <X size={17} aria-hidden /> Chấm sai (miệng)
                          </button>
                        </>
                      )}
                      {questionOpen && state.buzzerCanPass && (
                        <button
                          className="game-secondary"
                          disabled={busy || !!network}
                          onClick={() =>
                            void act("release_buzz", {
                              recipient: state.buzzer,
                            })
                          }
                        >
                          Mời bạn khác
                        </button>
                      )}
                    </>
                  ) : (
                    questionOpen &&
                    !state.buzzerOpen && (
                      <button
                        className="game-primary buzzer-open-control"
                        disabled={busy || !!network}
                        onClick={() => void act("enable_buzz")}
                      >
                        <Bell size={17} aria-hidden /> Mở chuông
                      </button>
                    )
                  )}
                </div>
              )}
            {confirm ? (
              <>
                <p>
                  {confirm === "lock"
                    ? "Còn " +
                      (state.playerCount - state.responses) +
                      " em chưa trả lời."
                    : "Kết thúc và tổng hợp các câu đã mở?"}
                </p>
                <button
                  className="game-secondary"
                  onClick={() => setConfirm(null)}
                >
                  Tiếp tục chờ
                </button>
                <button
                  className="game-primary"
                  onClick={() =>
                    void act(confirm === "lock" ? "advance" : "end")
                  }
                  disabled={busy}
                >
                  Xác nhận
                </button>
              </>
            ) : (
              <>
                <button
                  className="game-primary"
                  disabled={
                    busy ||
                    !!network ||
                    (state.phase === "lobby" && !state.playerCount)
                  }
                  onClick={advance}
                >
                  {label(state.phase)}
                  <ArrowRight size={17} />
                </button>
                {state.projectionToken && (
                  <a
                    className="game-secondary"
                    href={basePath(
                      "/games/join?" +
                        new URLSearchParams({
                          code,
                          projection: state.projectionToken,
                        }),
                    )}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink size={15} /> Màn chiếu
                  </a>
                )}
                <button className="game-back" onClick={() => setConfirm("end")}>
                  Kết thúc sớm
                </button>
              </>
            )}
          </footer>
        )}
      </div>
    </main>
  );
}
