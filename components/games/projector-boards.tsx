import type { CSSProperties } from "react";
import { Check, Flag } from "lucide-react";

export function RaceTrack({
  teams,
  scores,
  turn,
  steps,
  points,
}: {
  teams: string[];
  scores: number[];
  turn: number | null;
  steps: number;
  points: number;
}) {
  return (
    <section
      className="race-track"
      aria-label="Đường đua"
      tabIndex={teams.length > 3 ? 0 : undefined}
    >
      <div className="race-track-label">
        <span>Xuất phát</span>
        <span>
          <Flag size={14} aria-hidden /> Về đích
        </span>
      </div>
      {teams.map((name, i) => {
        const stepsWon = scores[i] / points;
        const rank = scores.filter((score) => score > scores[i]).length + 1;
        const tied = scores.filter((score) => score === scores[i]).length > 1;
        return (
          <div className="race-team" key={i} data-active={turn === i}>
            <span className="race-team-name">
              <strong>{name}</strong>
              <span aria-live="polite">
                {scores[i]} điểm
                <small className="race-rank">
                  {tied ? "Đồng hạng" : "Hạng"} {rank}
                </small>
              </span>
            </span>
            <div className="race-lane">
              <div className="race-course">
                <span
                  className="race-car"
                  role="img"
                  aria-label={`${name}: ${stepsWon}/${steps} chặng`}
                  style={
                    {
                      "--race-progress": `${Math.min(1, stepsWon / steps) * 100}%`,
                    } as CSSProperties
                  }
                >
                  <span className="race-car-body" aria-hidden />
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </section>
  );
}

export function TileBoard({
  total,
  remaining,
  active,
  select,
}: {
  total: number;
  remaining: number[];
  active: number | null;
  select: (index: number) => void;
}) {
  return (
    <div
      className="flip-board"
      role="group"
      aria-label="Bàn lật ô"
      data-dense={total > 12}
      tabIndex={total > 12 ? 0 : undefined}
      style={
        {
          "--board-columns": Math.min(total, total > 12 ? 10 : 6),
          "--board-mobile-columns": Math.min(total, 6),
        } as CSSProperties
      }
    >
      {Array.from({ length: total }, (_, i) => {
        const number = String(i + 1).padStart(2, "0");
        const status =
          active === i ? "open" : remaining.includes(i) ? "ready" : "played";
        return (
          <button
            key={i}
            type="button"
            className="flip-tile"
            aria-label={status === "played" ? `${number} · Đã chơi` : number}
            aria-current={status === "open" ? "step" : undefined}
            disabled={active !== null || status === "played"}
            data-state={status}
            onClick={() => select(i)}
          >
            <span className="flip-tile-inner" aria-hidden>
              <span className="flip-tile-front">{number}</span>
              <span className="flip-tile-back">
                {number}
                {status === "played" && <Check className="flip-tile-check" />}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
