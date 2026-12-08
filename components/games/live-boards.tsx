import type { CSSProperties } from "react";
import { BarChart3, Check, LockKeyhole, TicketCheck } from "lucide-react";
import type { RoomState } from "@/lib/games/room";
import { GameText } from "./game-text";

export function QuizTrack({ round, total }: { round: number; total: number }) {
  const start = Math.max(0, Math.min(round - 3, total - 7));
  return (
    <ol
      className="quiz-track"
      aria-label={`Tiến độ câu ${round + 1} trên ${total}`}
    >
      {Array.from({ length: Math.min(total, 7) }, (_, i) => {
        const index = start + i;
        return (
          <li
            key={index}
            aria-current={index === round ? "step" : undefined}
            data-past={index < round}
            aria-label={`Câu ${index + 1}`}
          >
            {index < round ? <Check size={14} aria-hidden="true" /> : index + 1}
          </li>
        );
      })}
    </ol>
  );
}

export function BallotStatus({
  received,
  closed = false,
}: {
  received?: boolean;
  closed?: boolean;
}) {
  return (
    <div className="ballot-status" data-received={!!received}>
      {received ? (
        <TicketCheck size={20} aria-hidden="true" />
      ) : closed ? (
        <LockKeyhole size={19} aria-hidden="true" />
      ) : (
        <BarChart3 size={20} aria-hidden="true" />
      )}
      <span>
        {received
          ? "Đã nhận phiếu"
          : closed
            ? "Đã đóng bình chọn"
            : "Bình chọn ẩn danh"}
      </span>
    </div>
  );
}

export function Votes({
  tally,
  responses,
  chart = false,
}: {
  tally: RoomState["tally"];
  responses: number;
  chart?: boolean;
}) {
  if (!tally.length) return null;
  return (
    <div className={chart ? "ballot-chart" : "vote-tally"}>
      {chart && (
        <p className="ballot-chart-title">
          <BarChart3 size={20} aria-hidden="true" /> Kết quả bình chọn
        </p>
      )}
      {tally.map(({ choice, count }, i) => {
        const fraction = count / Math.max(1, responses);
        return (
          <div key={i} className={chart ? "ballot-bar" : undefined}>
            <span>
              <GameText text={choice} />
            </span>
            <meter
              aria-label={choice}
              min={0}
              max={Math.max(1, responses)}
              value={count}
            />
            {chart && (
              <i className="ballot-bar-track" aria-hidden="true">
                <i style={{ "--ballot-fill": fraction } as CSSProperties} />
              </i>
            )}
            <b>
              {chart ? `${Math.round(fraction * 100)}% · ` : ""}
              {count} phiếu
            </b>
          </div>
        );
      })}
    </div>
  );
}
