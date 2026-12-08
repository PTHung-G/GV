"use client";
import { useEffect, useState } from "react";
import { useDocs } from "@/lib/docs-store";
import { gameRequest } from "@/lib/games/client";
import { bankItems, examItems, type SourceItem } from "@/lib/games/sources";
import { maxQuestions, parsePaste, type Question } from "@/lib/games/activity";
import type { BankEnvelope } from "@/lib/question-bank/types";
export function Sources({
  initialDoc,
  selectedBlocks,
  apply,
  preview,
}: {
  initialDoc?: string;
  selectedBlocks?: string;
  apply: (qs: Question[], title?: string) => void;
  preview?: (qs: Question[], title?: string) => void;
}) {
  const { docs } = useDocs();
  const [kind, setKind] = useState(initialDoc ? "exam" : "paste"),
    [doc, setDoc] = useState(initialDoc || "");
  const [text, setText] = useState(""),
    [items, setItems] = useState<SourceItem[]>([]),
    [checked, setChecked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setItems([]);
    setChecked([]);
    setError("");
    setBusy(true);
    async function load() {
      if (kind === "bank")
        return bankItems(
          (
            await gameRequest<BankEnvelope>(
              "/api/question-bank",
              undefined,
              undefined,
              controller.signal,
            )
          ).bank,
        );
      if (kind === "exam") {
        const paper = docs.find((d) => d.id === doc);
        return paper
          ? examItems(
              paper,
              docs.find((d) => d.parentId === doc && d.kind === "answer-key"),
            )
          : [];
      }
      return [];
    }
    load()
      .then((list) => {
        if (active) {
          setItems(list);
          const selected =
            doc === initialDoc && selectedBlocks
              ? new Set(selectedBlocks.split(",").map(Number))
              : null;
          const all = list.flatMap((q, i) => (q.question ? [i] : []));
          const matching = selected
            ? all.filter((i) => selected.has(list[i].index ?? -1))
            : [];
          setChecked((matching.length ? matching : all).slice(0, maxQuestions));
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [kind, doc, docs, initialDoc, selectedBlocks]);
  function take(action = apply) {
    const selection =
      kind === "paste"
        ? parsePaste(text)
        : checked.map((i) => items[i].question!);
    if (!selection.length || selection.length > maxQuestions) {
      setError("Chọn từ 1 đến 40 câu.");
      return;
    }
    action(
      selection,
      kind === "exam" ? docs.find((d) => d.id === doc)?.title : undefined,
    );
  }
  return (
    <div className="game-source">
      <div className="game-pills">
        {[
          ["paste", "Dán câu hỏi"],
          ["exam", "Đề của tôi"],
          ["bank", "Kho câu hỏi"],
        ].map(([id, label]) => (
          <button
            key={id}
            aria-pressed={kind === id}
            onClick={() => setKind(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {kind === "paste" ? (
        <label>
          Mỗi dòng một câu, dùng dấu | để ngăn đáp án
          <textarea
            value={text}
            maxLength={100000}
            onChange={(e) => setText(e.target.value)}
            placeholder="Thủ đô của Nhật Bản là gì? | Tokyo"
            rows={4}
          />
        </label>
      ) : (
        <>
          {kind === "exam" && (
            <select
              aria-label="Chọn đề đã lưu"
              value={doc}
              onChange={(e) => setDoc(e.target.value)}
            >
              <option value="">Chọn đề đã lưu</option>
              {docs
                .filter((d) => d.kind !== "answer-key")
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
            </select>
          )}
          {items.length > 0 && (
            <div className="game-actions">
              <small>
                {checked.length}/{items.length} câu được chọn
              </small>
              <button
                className="game-back"
                onClick={() =>
                  setChecked(
                    items
                      .flatMap((q, i) => (q.question ? [i] : []))
                      .slice(0, maxQuestions),
                  )
                }
              >
                Chọn tất cả
              </button>
              <button className="game-back" onClick={() => setChecked([])}>
                Bỏ chọn
              </button>
            </div>
          )}
          <div className="source-list">
            {busy
              ? "Đang đọc câu hỏi…"
              : items.length
                ? items.map((item, i) => (
                    <label key={i}>
                      <input
                        type="checkbox"
                        checked={checked.includes(i)}
                        disabled={
                          !item.question ||
                          (!checked.includes(i) &&
                            checked.length >= maxQuestions)
                        }
                        onChange={(e) =>
                          setChecked(
                            e.target.checked
                              ? [...checked, i].sort((a, b) => a - b)
                              : checked.filter((j) => j !== i),
                          )
                        }
                      />
                      <span>
                        <b>{item.name}</b> ·{" "}
                        {item.question?.prompt || item.issue}
                      </span>
                    </label>
                  ))
                : !error &&
                  (kind === "bank"
                    ? "Kho chưa có câu hỏi."
                    : doc
                      ? "Đề này chưa có câu văn bản nhận diện được."
                      : "")}
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <button
        className="game-secondary"
        disabled={busy || (kind === "paste" ? !text.trim() : !checked.length)}
        onClick={() => take()}
      >
        Thay bộ câu hiện tại{kind !== "paste" ? ` (${checked.length})` : ""}
      </button>
      {preview && kind === "exam" && (
        <button
          className="game-primary"
          disabled={busy || !checked.length}
          onClick={() => take(preview)}
        >
          Chơi thử câu đã chọn
        </button>
      )}
    </div>
  );
}
