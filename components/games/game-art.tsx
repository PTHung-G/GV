import {
  Flag,
  Hourglass,
  Orbit,
  Mountain,
  AudioLines,
  Star,
  Sun,
  Zap,
} from "lucide-react";
import type { Format } from "@/lib/games/activity";
export function GameArt({ format }: { format: Format }) {
  return (
    <div aria-hidden="true" className={"game-art art-" + format}>
      {format === "bingo" && (
        <div className="mini-bingo">
          {["B", "I", "N", "G", "O", "✓", "✓", "✓", "✓"].map((v, i) => (
            <b key={i}>{v}</b>
          ))}
        </div>
      )}
      {format === "expedition" && (
        <div className="mini-route">
          <Mountain />
          <Flag />
        </div>
      )}
      {format === "letters" && (
        <div className="mini-spell">
          <b>A</b>
          <b>?</b>
          <b>C</b>
        </div>
      )}
      {format === "sequence" && (
        <div className="mini-spell">
          <b>3</b>
          <b>1</b>
          <b>2</b>
        </div>
      )}
      {format === "listening" && (
        <div className="mini-sound">
          <AudioLines />
        </div>
      )}
      {format === "wheel" && (
        <div className="mini-wheel">
          <i />
        </div>
      )}
      {format === "tiles" && (
        <div className="mini-tiles">
          {["01", "02", "03", "04", "05", "06"].map((s) => (
            <b key={s}>{s}</b>
          ))}
        </div>
      )}
      {format === "race" && (
        <div className="mini-race">
          <Flag />
          <i />
          <i />
          <i />
        </div>
      )}
      {format === "cards" && (
        <div className="mini-cards">
          <i />
          <b>
            <Orbit />
          </b>
        </div>
      )}
      {format === "pairs" && (
        <div className="mini-pairs">
          <i>
            <Sun />
          </i>
          <i>
            <Star />
          </i>
          <i>
            <Sun />
          </i>
        </div>
      )}
      {format === "quick" && (
        <div className="mini-clock">
          <Hourglass />
          <b>00:30</b>
          <Zap />
        </div>
      )}
    </div>
  );
}
