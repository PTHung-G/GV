"use client";
import { useEffect, useId, useRef, useState } from "react";
import { AudioLines, Square, Volume2 } from "lucide-react";
import { shuffled, type Format, type Question } from "@/lib/games/activity";
import { GameText } from "./game-text";
import { QuestionFigures } from "./question-content";
export function WordRound({
  format,
  q,
  reveal,
}: {
  format: Format;
  q: Question;
  reveal: () => void;
}) {
  const answer = q.answer.normalize("NFC").trim().replace(/\s+/gu, " ");
  const units = Array.from(answer);
  const [opened, setOpened] = useState<number[]>([]);
  const [pieces] = useState(() => {
    const words = answer.split(" ");
    const items = words.length > 1 ? words : units;
    const mixed = shuffled(items);
    if (mixed.every((piece, i) => piece === items[i]))
      mixed.push(mixed.shift()!);
    return mixed;
  });
  const [chosen, choose] = useState<number[]>([]),
    [msg, setMsg] = useState("");
  const [transcript, showText] = useState(false);
  const transcriptId = useId();
  const [lang, setLang] = useState("vi-VN");
  const speech = useRef<SpeechSynthesisUtterance | null>(null);
  const [speaking, setSpeaking] = useState(false);
  useEffect(
    () => () => {
      if (speech.current) {
        speech.current = null;
        window.speechSynthesis.cancel();
      }
    },
    [],
  );
  if (format === "listening")
    return (
      <section
        className="listening-round"
        aria-label="Nghe câu hỏi"
        data-transcript={transcript}
      >
        <div className="listening-deck" data-playing={speaking}>
          <span className="listening-icon">
            <AudioLines size={34} aria-hidden="true" />
          </span>
          <div className="listening-wave" aria-hidden="true">
            {[
              18, 32, 48, 26, 68, 45, 28, 56, 72, 35, 50, 27, 64, 36, 23, 42,
              19,
            ].map((height, i) => (
              <i
                key={i}
                style={{
                  height: `${height}%`,
                  animationDelay: `${(i % 6) * -90}ms`,
                }}
              />
            ))}
          </div>
          <strong role="status">
            {speaking ? "Đang đọc câu hỏi" : "Sẵn sàng phát"}
          </strong>
        </div>
        <div className="game-actions">
          <select
            aria-label="Giọng đọc"
            value={lang}
            onChange={(e) => setLang(e.target.value)}
          >
            <option value="vi-VN">Tiếng Việt</option>
            <option value="en-US">Tiếng Anh</option>
          </select>
          <button
            className="game-primary"
            onClick={() => {
              if (!window.speechSynthesis) {
                setMsg("Thiết bị chưa hỗ trợ đọc. Hãy mở lời câu hỏi.");
                return;
              }
              if (speech.current) {
                speech.current = null;
                speechSynthesis.cancel();
                setSpeaking(false);
                return;
              }
              speechSynthesis.cancel();
              const u = new SpeechSynthesisUtterance(q.prompt);
              u.lang = lang;
              speech.current = u;
              setSpeaking(true);
              setMsg("");
              u.onend = () => {
                if (speech.current !== u) return;
                speech.current = null;
                setSpeaking(false);
              };
              u.onerror = () => {
                if (speech.current !== u) return;
                speech.current = null;
                setSpeaking(false);
                setMsg("Chưa phát được âm thanh. Hãy mở lời câu hỏi.");
              };
              speechSynthesis.speak(u);
            }}
          >
            {speaking ? <Square size={18} /> : <Volume2 size={18} />}
            {speaking ? "Dừng đọc" : "Phát câu hỏi"}
          </button>
          <button
            className="game-quiet"
            aria-expanded={transcript}
            aria-controls={transcriptId}
            onClick={() => showText(!transcript)}
          >
            {transcript ? "Ẩn lời câu hỏi" : "Mở lời câu hỏi"}
          </button>
        </div>
        <p
          className="listening-transcript"
          id={transcriptId}
          hidden={!transcript}
        >
          <GameText text={q.prompt} />
        </p>
        <QuestionFigures figures={q.figures} />
        {msg && <p role="status">{msg}</p>}
      </section>
    );
  if (format === "letters") {
    const hidden = units.flatMap((ch, i) =>
      /[\p{L}\p{N}]/u.test(ch) && !opened.includes(i) ? [i] : [],
    );
    return (
      <>
        <h2>
          <GameText text={q.prompt} />
        </h2>
        <QuestionFigures figures={q.figures} />
        <div className="letter-game">
          <p className="letter-count" aria-live="polite">
            {opened.length} chữ đã mở · {hidden.length} chữ còn ẩn
          </p>
          <div className="letter-line">
            {units.map((ch, i) =>
              ch === " " ? (
                <span className="letter-gap" key={i} aria-hidden="true" />
              ) : (
                <span
                  className="letter-tile"
                  key={i}
                  data-open={!hidden.includes(i)}
                  aria-label={hidden.includes(i) ? "Chữ chưa mở" : undefined}
                >
                  {hidden.includes(i) ? <i aria-hidden="true" /> : <b>{ch}</b>}
                </span>
              ),
            )}
          </div>
        </div>
        <div className="game-actions">
          <button
            className="game-quiet"
            disabled={!hidden.length}
            onClick={() => setOpened([...opened, shuffled(hidden)[0]])}
          >
            Gợi ý một chữ
          </button>
        </div>
      </>
    );
  }
  const separator = answer.includes(" ") ? " " : "";
  const assembly = chosen.map((i) => pieces[i]).join(separator);
  return (
    <>
      <h2>
        <GameText text={q.prompt} />
      </h2>
      <QuestionFigures figures={q.figures} />
      <div className="sequence-table" data-miss={!!msg}>
        <div className="sequence-track" aria-live="polite">
          <span>{assembly || "Chọn mảnh đầu tiên"}</span>
          <small>
            {chosen.length}/{pieces.length} mảnh
          </small>
        </div>
        <div className="sequence-slots" aria-hidden="true">
          {pieces.map((_, i) => (
            <span
              className="sequence-slot"
              key={i}
              data-filled={i < chosen.length}
              data-next={i === chosen.length}
            >
              {i < chosen.length ? (
                <b key={chosen[i]}>{pieces[chosen[i]]}</b>
              ) : (
                i + 1
              )}
            </span>
          ))}
        </div>
      </div>
      <div className="game-actions sequence-pieces">
        {pieces.map((word, i) => (
          <button
            className="game-quiet"
            key={i}
            disabled={chosen.includes(i)}
            onClick={() => {
              choose([...chosen, i]);
              setMsg("");
            }}
          >
            {word}
          </button>
        ))}
      </div>
      <div className="game-actions">
        <button
          className="game-quiet"
          disabled={!chosen.length}
          onClick={() => {
            choose(chosen.slice(0, -1));
            setMsg("");
          }}
        >
          Lùi một mảnh
        </button>
        <button
          className="game-primary"
          disabled={chosen.length !== pieces.length}
          onClick={() =>
            assembly === answer
              ? reveal()
              : setMsg("Thứ tự chưa khớp. Hãy xếp lại.")
          }
        >
          Kiểm tra
        </button>
      </div>
      {msg && <p role="status">{msg}</p>}
    </>
  );
}
