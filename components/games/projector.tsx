"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Compass,
  Flag,
  Maximize,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { WordRound } from "./word-round";
import { GameText } from "./game-text";
import { QuestionFigures, QuestionOptions } from "./question-content";
import { BingoStage } from "./bingo";
import {
  correctChoice,
  formats,
  legActivity,
  shuffled,
  type Activity,
} from "@/lib/games/activity";
import { GameDialog } from "./dialog";
import { RaceTrack, TileBoard } from "./projector-boards";
import {
  CardDeck,
  Flashcard,
  SprintClock,
  Trail,
  WheelBoard,
} from "./play-boards";

function PairBoard({
  activity,
  done,
  onProgress,
}: {
  activity: Activity;
  done: () => void;
  onProgress: (count: number) => void;
}) {
  const [page, setPage] = useState(0);
  const [deck, setDeck] = useState(() => makeDeck(0));
  const [open, setOpen] = useState<number[]>([]);
  const [found, setFound] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  function makeDeck(p: number) {
    return shuffled(
      activity.questions.slice(p * 4, p * 4 + 4).flatMap((q, i) => [
        { key: i, text: q.prompt, figures: q.figures },
        { key: i, text: correctChoice(q) ?? q.answer, figures: undefined },
      ]),
    );
  }
  const match = open.length === 2 && deck[open[0]].key === deck[open[1]].key;
  function flip(i: number) {
    if (open.length === 2 || open.includes(i) || found.includes(i)) return;
    const next = [...open, i];
    setOpen(next);
    if (next.length === 2) setMoves(moves + 1);
  }
  function proceed() {
    const next = match ? [...found, ...open] : found;
    if (match) onProgress(page * 4 + next.length / 2);
    setFound(next);
    setOpen([]);
    if (next.length === deck.length) {
      if ((page + 1) * 4 >= activity.questions.length) {
        done();
        return;
      }
      setDeck(makeDeck(page + 1));
      setFound([]);
      setPage(page + 1);
    }
  }
  return (
    <>
      <p className="game-eyeline">
        Bàn {page + 1} / {Math.ceil(activity.questions.length / 4)} · {moves}{" "}
        lượt lật
      </p>
      <h2>Tìm câu hỏi và đáp án cùng cặp</h2>
      <p className="pair-count" aria-live="polite">
        <Check size={18} aria-hidden="true" /> {page * 4 + found.length / 2}/
        {activity.questions.length} cặp đã ghép
      </p>
      <div className="pair-grid">
        {deck.map((card, i) => {
          const foundIndex = found.indexOf(i);
          const matched = foundIndex >= 0;
          const pair = Math.floor(foundIndex / 2) + 1;
          const visible = matched || open.includes(i);
          const state = matched
            ? "matched"
            : visible
              ? open.length === 2
                ? match
                  ? "match"
                  : "miss"
                : "open"
              : "closed";
          const number = String(i + 1).padStart(2, "0");
          return (
            <button
              key={i}
              disabled={
                found.includes(i) || open.includes(i) || open.length === 2
              }
              onClick={() => flip(i)}
              className="match-card"
              data-state={state}
              aria-label={visible ? undefined : number}
              data-pair={matched ? pair : undefined}
            >
              <span className="match-card-back" aria-hidden="true">
                {number}
              </span>
              <span className="match-card-face" aria-hidden={!visible}>
                {visible && (
                  <>
                    {matched && (
                      <span className="match-pair">
                        <Check size={14} aria-hidden /> Cặp {page * 4 + pair}
                      </span>
                    )}
                    <GameText text={card.text} />
                    {card.figures?.length ? (
                      <img
                        src={card.figures[0].src}
                        alt={card.figures[0].alt}
                      />
                    ) : null}
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>
      {open.length === 2 && (
        <button className="game-primary" onClick={proceed}>
          {match ? "Đúng một cặp · Tiếp tục" : "Chưa khớp · Úp thẻ"}
        </button>
      )}
    </>
  );
}
export function Projector({
  activity,
  trial = true,
  onClose,
}: {
  activity: Activity;
  trial?: boolean;
  onClose: () => void;
}) {
  const [round, setRound] = useState(0);
  const [leg, setLeg] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const current = activity.legs ? legActivity(activity, leg) : activity;
  return (
    <GameDialog
      label="Màn hình trình chiếu"
      stage
      onClose={onClose}
      onEscape={trial ? onClose : () => setConfirm((open) => !open)}
    >
      <Round
        key={round + "-" + leg}
        activity={current}
        trial={trial}
        confirm={confirm}
        setConfirm={setConfirm}
        instruction={activity.legs?.[leg].instruction}
        advance={
          activity.legs && leg + 1 < activity.legs.length
            ? () => setLeg(leg + 1)
            : undefined
        }
        restart={() => {
          setLeg(0);
          setRound(round + 1);
        }}
        onClose={onClose}
      />
    </GameDialog>
  );
}
function Round({
  activity: a,
  trial,
  restart,
  onClose,
  confirm,
  setConfirm,
  instruction,
  advance,
}: {
  activity: Activity;
  trial: boolean;
  restart: () => void;
  onClose: () => void;
  confirm: boolean;
  setConfirm: (open: boolean) => void;
  instruction?: string;
  advance?: () => void;
}) {
  const { format, questions } = a;
  const teams = a.settings?.teams ?? ["Đội 1", "Đội 2"];
  const points = a.settings?.points ?? 1;
  const [remaining, setRemaining] = useState(() =>
    a.settings?.shuffle
      ? shuffled(questions.map((_, i) => i))
      : questions.map((_, i) => i),
  );
  const [index, setIndex] = useState<number | null>(null);
  const [scores, setScores] = useState(() => teams.map(() => 0));
  const [last, setLast] = useState<{
    remaining: number[];
    index: number;
    turn: number;
    scores: number[];
    correct: boolean;
  } | null>(null);
  const [sound, setSound] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const [turn, setTurn] = useState(0);
  const [revealed, show] = useState(false);
  const [done, finish] = useState(false);
  const [played, setPlayed] = useState<number>();
  const [seconds, tick] = useState(30);
  const [spinning, setSpinning] = useState(false);
  const [wheelPick, setWheelPick] = useState<number | null>(null);
  const [rotation, setRotation] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [fullError, setFullError] = useState("");
  useEffect(
    () => () => {
      void audio.current?.close();
    },
    [],
  );
  function chime() {
    const context = audio.current;
    if (!sound || !context) return;
    const note = context.createOscillator(),
      gain = context.createGain();
    note.frequency.value = 620;
    gain.gain.setValueAtTime(0.1, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.22);
    note.connect(gain);
    gain.connect(context.destination);
    note.start();
    note.stop(context.currentTime + 0.24);
  }
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  useEffect(() => {
    if (format !== "quick" || index === null || revealed || done) return;
    const end = Date.now() + 30000;
    const id = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      tick(left);
      if (!left) {
        clearInterval(id);
      }
    }, 200);
    return () => clearInterval(id);
  }, [format, index, revealed, done]);
  function select(i: number) {
    setIndex(i);
    show(false);
    tick(30);
  }
  function spin() {
    if (spinning || !remaining.length) return;
    if (
      remaining.length === 1 ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      select(shuffled(remaining)[0]);
      return;
    }
    const target = Math.floor(Math.random() * remaining.length);
    const stop = (360 - ((target + 0.5) * 360) / remaining.length) % 360;
    setRotation(rotation + 720 + ((360 + stop - (rotation % 360)) % 360));
    setSpinning(true);
    timer.current = setTimeout(() => {
      const picked = remaining[target];
      setWheelPick(picked);
      timer.current = setTimeout(() => {
        select(picked);
        setSpinning(false);
        setWheelPick(null);
      }, 500);
    }, 950);
  }
  function score(correct: boolean) {
    if (index === null) return;
    const next = remaining.filter((i) => i !== index);
    if ((format === "cards" || format === "expedition") && !correct)
      next.push(index);
    setLast({ remaining, index, turn, scores, correct });
    if (correct) {
      setScores((s) => s.map((v, i) => v + (i === turn ? points : 0)));
      chime();
    }
    setRemaining(next);
    setIndex(null);
    show(false);
    setTurn((turn + 1) % teams.length);
    if (!next.length) finish(true);
  }
  function undo() {
    if (!last) return;
    setRemaining(last.remaining);
    setIndex(last.index);
    setTurn(last.turn);
    setScores(last.scores);
    finish(false);
    show(true);
    setLast(null);
  }
  const compact =
    format === "cards" ||
    format === "pairs" ||
    format === "expedition" ||
    format === "bingo";
  const q = index === null ? null : questions[index];
  const race = format === "race";
  const tiles = format === "tiles";
  const inlineAnswer =
    q && ["race", "tiles", "wheel", "quick", "expedition"].includes(format)
      ? correctChoice(q)
      : undefined;
  const meta = formats.find((f) => f.id === format)!;
  const winners = teams.filter((_, i) => scores[i] === Math.max(...scores));
  const scrollArea = useRef<HTMLElement | null>(null);
  const answerBlock = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    scrollArea.current?.scrollTo({ top: 0 });
  }, [index, done]);
  useEffect(() => {
    if (revealed) {
      const answer =
        answerBlock.current ??
        scrollArea.current?.querySelector('[data-correct="true"]');
      answer?.scrollIntoView({
        block: "nearest",
        behavior: "instant",
      });
    }
  }, [revealed]);
  return (
    <div
      className={
        "game-project tone-" +
        meta.tone +
        (race || tiles ? ` projector-${format}` : "")
      }
      data-play-format={format}
      data-race-phase={
        race && !confirm
          ? done
            ? "finished"
            : q
              ? "question"
              : "track"
          : undefined
      }
    >
      <header>
        <span>
          {meta.name}
          {trial && <small className="trial-label">Đang chơi thử</small>}
        </span>
        <div>
          <button
            aria-label={sound ? "Tắt âm" : "Bật âm"}
            aria-pressed={sound}
            onClick={() => {
              if (!sound) {
                try {
                  audio.current ??= new AudioContext();
                  void audio.current.resume().catch(() => setSound(false));
                } catch {
                  setFullError("Thiết bị chưa phát được âm thanh.");
                  return;
                }
              }
              setSound(!sound);
            }}
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </button>
          <button
            aria-label="Toàn màn hình"
            onClick={() => {
              const el = document.querySelector(".game-project");
              if (document.fullscreenElement) void document.exitFullscreen();
              else if (el?.requestFullscreen)
                void el
                  .requestFullscreen()
                  .catch(() =>
                    setFullError("Trình duyệt chưa cho phép toàn màn hình."),
                  );
            }}
          >
            <Maximize />
          </button>
          <button
            aria-label="Thoát trình chiếu"
            onClick={() => setConfirm(true)}
          >
            <X />
          </button>
        </div>
      </header>
      {fullError && <p role="status">{fullError}</p>}
      {race && !confirm && (
        <RaceTrack
          teams={teams}
          scores={scores}
          turn={done ? null : turn}
          steps={Math.ceil(questions.length / teams.length)}
          points={points}
        />
      )}
      {tiles && !done && !confirm && (
        <TileBoard
          total={questions.length}
          remaining={remaining}
          active={index}
          select={select}
        />
      )}
      {confirm && (
        <main>
          <h2>Kết thúc lượt chơi này?</h2>
          <div className="game-actions">
            <button
              className="game-quiet"
              autoFocus
              onClick={() => setConfirm(false)}
            >
              Tiếp tục chơi
            </button>
            <button
              className="game-primary"
              onClick={() => {
                if (done || trial) {
                  onClose();
                  return;
                }
                if (format !== "bingo" && format !== "pairs") {
                  setPlayed(questions.length - remaining.length);
                }
                setConfirm(false);
                finish(true);
              }}
            >
              {done || trial ? "Rời trò chơi" : "Kết thúc và xem kết quả"}
            </button>
          </div>
        </main>
      )}
      <main ref={scrollArea} hidden={confirm}>
        {instruction && !done && <p>{instruction}</p>}
        {done ? (
          <>
            <Trophy className="stage-symbol stage-trophy" />
            <p className="game-eyeline">{a.title}</p>
            <h2>
              {compact
                ? "Đã hoàn thành"
                : winners.length > 1
                  ? teams.length === 2
                    ? "Hai đội hòa nhau"
                    : winners.join(" và ") + " hòa nhau"
                  : `${winners[0]} chiến thắng`}
            </h2>
            {race || tiles ? (
              <ul
                className="projector-final-scores"
                aria-label="Điểm chung cuộc"
              >
                {teams.map((name, i) => (
                  <li key={i} data-winner={winners.includes(name)}>
                    <span>{name}</span>
                    <strong>{scores[i]} điểm</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                {compact
                  ? `Cả lớp đã ôn ${played ?? (format === "bingo" || format === "pairs" ? 0 : questions.length)} câu hỏi.`
                  : teams
                      .map((name, i) => name + " · " + scores[i] + " điểm")
                      .join(" / ")}
              </p>
            )}
            <div className="game-actions">
              {advance ? (
                <button className="game-primary" onClick={advance}>
                  Sang chặng tiếp theo <ArrowRight size={17} />
                </button>
              ) : (
                <button className="game-primary" onClick={restart}>
                  <RotateCcw size={17} /> Chơi lại
                </button>
              )}
              <button className="game-quiet" onClick={onClose}>
                Đóng màn chơi
              </button>
              {!compact && last && (
                <button className="game-quiet" onClick={undo}>
                  Hoàn tác lượt vừa chấm
                </button>
              )}
            </div>
          </>
        ) : format === "bingo" ? (
          <BingoStage
            questions={questions}
            onProgress={setPlayed}
            done={() => finish(true)}
          />
        ) : format === "pairs" ? (
          <PairBoard
            activity={a}
            onProgress={setPlayed}
            done={() => finish(true)}
          />
        ) : (
          <>
            {format !== "listening" || !q || revealed ? (
              <p className="game-eyeline">
                {a.title} · {questions.length - remaining.length}/
                {questions.length} câu
              </p>
            ) : null}
            {tiles && !q && <h2>Chọn một ô để mở</h2>}
            {race && !q && last?.correct && (
              <p className="race-gain" role="status" key={last.index}>
                <Check size={17} aria-hidden /> {teams[last.turn]} tiến một
                chặng · +{points} điểm
              </p>
            )}
            {format === "expedition" && (
              <Trail
                total={questions.length}
                remaining={remaining}
                current={index}
              />
            )}
            {format === "quick" && q && !revealed && (
              <SprintClock seconds={seconds} />
            )}
            {format === "wheel" && index !== null && (
              <p className="draw-winner">
                <Compass size={19} aria-hidden="true" /> Câu {index + 1} được
                chọn
              </p>
            )}
            {format === "cards" && q ? (
              <Flashcard question={q} revealed={revealed} />
            ) : q &&
              !revealed &&
              ["sequence", "letters", "listening"].includes(format) ? (
              <WordRound
                key={index}
                format={format}
                q={{ ...q, answer: correctChoice(q) ?? q.answer }}
                reveal={() => show(true)}
              />
            ) : q ? (
              <>
                <h2
                  key={index}
                  className={[
                    q.prompt.length > 260 && "projector-long-question",
                    "projector-question-enter",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <GameText text={q.prompt} />
                </h2>
                <QuestionFigures figures={q.figures} />
                <QuestionOptions
                  choices={q.choices}
                  answer={revealed ? inlineAnswer : undefined}
                />
                {revealed && (!inlineAnswer || q.explanation) && (
                  <div className="stage-answer" ref={answerBlock}>
                    {!inlineAnswer && (
                      <>
                        <small>Đáp án</small>
                        <GameText
                          text={
                            (correctChoice(q) ?? q.answer) ||
                            "Giáo viên nhận xét trực tiếp"
                          }
                        />
                      </>
                    )}
                    {q.explanation && (
                      <small>
                        <GameText text={q.explanation} />
                      </small>
                    )}
                  </div>
                )}
              </>
            ) : tiles ? null : (
              <>
                <h2>
                  {format === "wheel"
                    ? "Quay để chọn câu hỏi"
                    : format === "cards"
                      ? "Sẵn sàng lật thẻ?"
                      : format === "expedition"
                        ? "Cả lớp cùng vượt trạm"
                        : `Đến lượt ${teams[turn]}`}
                </h2>
                {format === "cards" && (
                  <CardDeck
                    remaining={remaining.length}
                    total={questions.length}
                    review={last?.correct === false}
                  />
                )}
                {format === "wheel" ? (
                  <>
                    <WheelBoard
                      remaining={remaining}
                      rotation={rotation}
                      picked={wheelPick}
                    />
                  </>
                ) : race ? null : (
                  <button
                    className="game-primary"
                    onClick={() => select(remaining[0])}
                  >
                    {format === "cards" ? "Mở thẻ" : "Mở câu hỏi"}
                    <ArrowRight size={17} />
                  </button>
                )}
              </>
            )}
          </>
        )}
      </main>
      {!done && !confirm && (q || race || tiles || format === "wheel") && (
        <footer className="projector-turn">
          {!q ? (
            <div className="game-actions">
              {race ? (
                <button
                  className="game-primary"
                  onClick={() => select(remaining[0])}
                >
                  Mở câu hỏi <Flag size={17} aria-hidden />
                </button>
              ) : format === "wheel" ? (
                <button
                  className="game-primary"
                  disabled={spinning}
                  onClick={spin}
                >
                  {wheelPick !== null
                    ? `Câu ${wheelPick + 1} được chọn`
                    : spinning
                      ? "Đang quay…"
                      : remaining.length === 1
                        ? "Mở câu cuối"
                        : "Quay vòng"}
                </button>
              ) : (
                <p>Đến lượt {teams[turn]} chọn ô</p>
              )}
              {last && format !== "wheel" && (
                <button className="game-quiet" onClick={undo}>
                  Hoàn tác lượt vừa chấm
                </button>
              )}
            </div>
          ) : revealed ? (
            <div className="game-actions">
              <button className="game-quiet" onClick={() => score(false)}>
                {format === "cards" || format === "expedition"
                  ? "Ôn lại"
                  : "Chưa đúng"}
              </button>
              <button className="game-primary" onClick={() => score(true)}>
                {format === "expedition"
                  ? "Vượt trạm"
                  : format === "cards"
                    ? "Đã nhớ"
                    : `${teams[turn]} đúng +${points}`}{" "}
                <ArrowRight size={17} />
              </button>
            </div>
          ) : (
            <button className="game-primary" onClick={() => show(true)}>
              {format === "cards" ? "Lật thẻ" : "Xem đáp án"}
            </button>
          )}
        </footer>
      )}
      {!done && !compact && !race && (
        <footer>
          {teams.map((name, i) => (
            <span key={i} className={turn === i ? "active" : ""}>
              {name} <b>{scores[i]}</b>
            </span>
          ))}
          {!tiles && !q && last && (
            <button className="game-quiet" onClick={undo}>
              Hoàn tác lượt vừa chấm
            </button>
          )}
        </footer>
      )}
    </div>
  );
}
