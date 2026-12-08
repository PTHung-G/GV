"use client";
import { useMemo, useState } from "react";
import { Check, Grid2X2, Ticket } from "lucide-react";
import { correctChoice, shuffled, type Question } from "@/lib/games/activity";
import { GameText } from "./game-text";
import { QuestionFigures } from "./question-content";
export function BingoSheets({ questions }: { questions: Question[] }) {
  const size = questions.length < 9 ? 2 : 3;
  const boards = useMemo(() => {
    const starts = questions.flatMap((first) =>
      questions
        .filter((second) => second !== first)
        .map((second) => [first, second]),
    );
    return shuffled(starts)
      .slice(0, 12)
      .map(([first, second]) => [
        first,
        second,
        ...shuffled(questions.filter((q) => q !== first && q !== second)).slice(
          0,
          size * size - 2,
        ),
      ]);
  }, [questions, size]);
  return (
    <div>
      {boards.map((board, i) => (
        <article key={i}>
          <b>Phiếu Bingo {i + 1}</b>
          <section
            className="bingo-cells"
            style={{ gridTemplateColumns: "repeat(" + size + ",1fr)" }}
          >
            {board.map((q, j) => (
              <span key={j}>
                <GameText text={correctChoice(q) ?? q.answer} />
              </span>
            ))}
          </section>
        </article>
      ))}
    </div>
  );
}
export function BingoStage({
  questions,
  done,
  onProgress,
}: {
  questions: Question[];
  done: () => void;
  onProgress: (count: number) => void;
}) {
  const [deck] = useState(() => shuffled(questions)),
    [at, setAt] = useState(-1),
    [shown, show] = useState(false);
  return (
    <section className="bingo-arena">
      <p className="game-eyeline">
        Bingo · {at + 1}/{deck.length} câu
      </p>
      <div className="bingo-draw" data-called={shown}>
        <div className="bingo-puck" key={at} aria-hidden="true">
          {at < 0 ? <Ticket size={35} /> : String(at + 1).padStart(2, "0")}
        </div>
        <div className="bingo-paper">
          <h2>
            {at < 0 ? (
              "Phát phiếu Bingo cho lớp"
            ) : (
              <GameText text={deck[at].prompt} />
            )}
          </h2>
          {at >= 0 && <QuestionFigures figures={deck[at].figures} />}
          {at < 0 && (
            <p>
              Học sinh đánh dấu đáp án trên phiếu. Đủ một hàng ngang, dọc hoặc
              chéo thì hô Bingo.
            </p>
          )}
          {at >= 0 && shown && (
            <div className="stage-answer bingo-call">
              <Check size={20} aria-hidden="true" />
              <small>Đánh dấu trên phiếu</small>
              <GameText text={correctChoice(deck[at]) ?? deck[at].answer} />
            </div>
          )}
        </div>
      </div>
      <div className="bingo-ledger" aria-label="Các lượt đã đối chiếu">
        <Grid2X2 size={17} aria-hidden="true" />
        {deck.map((_, i) => (
          <span key={i} data-marked={i < at || (i === at && shown)}>
            {i + 1}
          </span>
        ))}
      </div>
      <div className="game-actions">
        {(at < 0 || shown) && at + 1 < deck.length ? (
          <button
            className="game-primary"
            onClick={() => {
              setAt(at + 1);
              show(false);
            }}
          >
            Rút câu hỏi
          </button>
        ) : !shown && at >= 0 ? (
          <button
            className="game-primary"
            onClick={() => {
              show(true);
              onProgress(at + 1);
            }}
          >
            Đối chiếu đáp án
          </button>
        ) : null}
        {at >= 0 && shown && (
          <button className="game-quiet" onClick={done}>
            Chốt ván Bingo
          </button>
        )}
      </div>
      {(at > 0 || shown) && (
        <details>
          <summary>Đáp án đã gọi</summary>
          <ol className="bingo-history">
            {deck.slice(0, at + (shown ? 1 : 0)).map((q, i) => (
              <li key={i}>
                <GameText text={correctChoice(q) ?? q.answer} />
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
