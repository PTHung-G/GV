import type { CSSProperties } from "react";
import { Check, Compass, Flag, Layers, Zap } from "lucide-react";
import type { Question } from "@/lib/games/activity";
import { correctChoice } from "@/lib/games/activity";
import { GameText } from "./game-text";
import { QuestionFigures, QuestionOptions } from "./question-content";

export function WheelBoard({
  remaining,
  rotation,
  picked,
}: {
  remaining: number[];
  rotation: number;
  picked: number | null;
}) {
  const palette = [
    "#f3c577",
    "#a63f5f",
    "#80beb2",
    "#533e81",
    "#e18470",
    "#467d9d",
  ];
  return (
    <div className="draw-wheel" data-landed={picked !== null}>
      <div className="wheel-wrap">
        <div
          className="stage-wheel"
          aria-hidden="true"
          style={{
            transform: `rotate(${rotation}deg)`,
            background: `conic-gradient(${remaining.map((_, i) => `${palette[i % palette.length]} ${(i * 100) / remaining.length}% ${((i + 1) * 100) / remaining.length}%`).join(",")})`,
          }}
        >
          {remaining.length <= 16 &&
            remaining.map((v, i) => {
              const angle = ((i + 0.5) * 360) / remaining.length;
              return (
                <b
                  key={v}
                  style={
                    {
                      "--wedge-angle": `${angle}deg`,
                      "--wedge-counter": `${-angle - rotation}deg`,
                    } as CSSProperties
                  }
                >
                  {v + 1}
                </b>
              );
            })}
        </div>
        <span className="wheel-hub" aria-hidden="true">
          <Compass />
        </span>
      </div>
    </div>
  );
}

export function CardDeck({
  remaining,
  total,
  review,
}: {
  remaining: number;
  total: number;
  review: boolean;
}) {
  return (
    <div className="flash-deck">
      <div className="flash-deck-stack" aria-hidden="true">
        <Layers size={40} />
      </div>
      <strong>
        {remaining}/{total} thẻ cần ôn
      </strong>
      {review && <p role="status">Thẻ vừa ôn đã chuyển về cuối bộ</p>}
    </div>
  );
}

export function Flashcard({
  question,
  revealed,
}: {
  question: Question;
  revealed: boolean;
}) {
  return (
    <div className="flashcard" data-turned={revealed}>
      <div className="flashcard-paper">
        <section
          className="flashcard-face"
          data-face="front"
          aria-hidden={revealed}
          inert={revealed}
        >
          <span>Mặt câu hỏi</span>
          <h2>
            <GameText text={question.prompt} />
          </h2>
          <QuestionFigures figures={question.figures} />
          <QuestionOptions choices={question.choices} />
        </section>
        <section
          className="flashcard-face"
          data-face="back"
          aria-hidden={!revealed}
          inert={!revealed}
        >
          {revealed && (
            <>
              <span>Mặt đáp án</span>
              <h2>
                <GameText
                  text={
                    (correctChoice(question) ?? question.answer) ||
                    "Giáo viên nhận xét trực tiếp"
                  }
                />
              </h2>
              {question.explanation && (
                <p>
                  <GameText text={question.explanation} />
                </p>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export function SprintClock({ seconds }: { seconds: number }) {
  return (
    <div className="sprint-clock" data-urgent={seconds <= 5}>
      <div
        className="sprint-ring"
        style={{ "--clock-angle": `${seconds * 12}deg` } as CSSProperties}
      >
        <b>{seconds}</b>
        <Zap size={16} aria-hidden="true" />
      </div>
      <div className="quick-clock">
        <b>{seconds ? "Giây suy nghĩ" : "Hết giờ suy nghĩ"}</b>
        <progress max={30} value={seconds} aria-label="Thời gian suy nghĩ" />
      </div>
    </div>
  );
}

export function Trail({
  total,
  remaining,
  current,
}: {
  total: number;
  remaining: number[];
  current: number | null;
}) {
  const active = current ?? remaining[0];
  return (
    <section className="expedition-map" aria-label="Tiến độ hành trình">
      <p>
        <Compass size={18} aria-hidden="true" /> {total - remaining.length}/
        {total} trạm đã vượt <Flag size={16} aria-hidden="true" />
      </p>
      <ol
        className="trail-stops"
        style={
          {
            "--trail-columns": Math.min(total, 8),
            "--trail-mobile-columns": Math.min(total, 6),
          } as CSSProperties
        }
      >
        {Array.from({ length: total }, (_, i) => {
          const visited = !remaining.includes(i);
          return (
            <li
              key={i}
              data-visited={visited}
              aria-current={active === i ? "step" : undefined}
              aria-label={`Trạm ${i + 1}${visited ? " đã vượt" : ""}`}
            >
              <span key={visited ? "visited" : "pending"}>
                {visited ? <Check size={18} aria-hidden="true" /> : i + 1}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
