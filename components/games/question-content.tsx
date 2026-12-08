"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import type { Question } from "@/lib/games/activity";
import { GameDialog } from "./dialog";
import { GameText } from "./game-text";

export function QuestionFigures({ figures }: { figures: Question["figures"] }) {
  const [zoom, setZoom] = useState<number | null>(null);
  return (
    <>
      {figures?.length ? (
        <div className="game-figures">
          {figures.map(({ src, alt }, i) => (
            <button
              className="game-figure"
              key={i}
              aria-label={"Phóng to " + (alt || "hình " + (i + 1))}
              onClick={() => setZoom(i)}
            >
              <img src={src} alt={alt || "Hình " + (i + 1)} />
            </button>
          ))}
        </div>
      ) : null}
      {zoom !== null && figures?.[zoom] && (
        <GameDialog label="Hình minh họa" onClose={() => setZoom(null)}>
          <div className="game-zoom">
            <img
              src={figures[zoom].src}
              alt={figures[zoom].alt || "Hình minh họa"}
            />
            <button className="game-secondary" onClick={() => setZoom(null)}>
              Đóng hình
            </button>
          </div>
        </GameDialog>
      )}
    </>
  );
}
export function QuestionOptions({
  choices,
  answer,
  tally,
}: {
  choices: string[];
  answer?: string;
  tally?: { choice: string; count: number }[];
}) {
  return choices.length ? (
    <ol className="game-options">
      {choices.map((choice, i) => (
        <li
          key={i}
          data-correct={answer === undefined ? undefined : choice === answer}
        >
          <b>{String.fromCharCode(65 + i)}</b>
          <span>
            <GameText text={choice} />
          </span>
          {tally && (
            <small className="option-tally">
              {tally.find((item) => item.choice === choice)?.count ?? 0} chọn
            </small>
          )}
          {choice === answer && <Check size={19} aria-label="Đáp án đúng" />}
        </li>
      ))}
    </ol>
  ) : null;
}
