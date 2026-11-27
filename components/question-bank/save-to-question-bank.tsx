"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { basePath } from "@/lib/api-url";
import { examContentHash } from "@/lib/exam-revision";
import { parseAnswerKeyHtml } from "@/lib/grading/answer-key-html";
import type { BankEnvelope } from "@/lib/question-bank/types";
import { reconcileStructure, type StructuredExam } from "@/lib/structured-exam";
import { snapshotSource } from "./source-snapshot";

type KeyDocument = {
  content: string;
  sourceContentHash?: string;
  answerKeyQuestions?: unknown[];
};
export function SaveToQuestionBank({
  docId,
  title,
  capture,
  keyDocs,
  structure,
  hideTrigger = false,
  openRef,
}: {
  docId: string;
  title: string;
  capture: () => string;
  keyDocs: KeyDocument[];
  structure?: StructuredExam;
  hideTrigger?: boolean;
  openRef?: MutableRefObject<(() => void) | null>;
}) {
  const { user, openDialog } = useAuth();
  const ownerId = user?.id;
  const currentOwner = useRef(ownerId);
  currentOwner.current = ownerId;
  const router = useRouter();
  const controller = useRef<AbortController | null>(null);
  const operation = useRef<{
    ownerId: string;
    payload: string;
    key: string;
  } | null>(null);
  const [snapshot, setSnapshot] = useState<{
    html: string;
    title: string;
    ownerId: string;
    docId: string;
    structure?: StructuredExam;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cancel = () => {
    controller.current?.abort();
    controller.current = null;
    setBusy(false);
    setSnapshot(null);
    setError("");
  };
  useEffect(() => {
    controller.current?.abort();
    setSnapshot(null);
    setBusy(false);
    setError("");
    operation.current = null;
    return () => {
      controller.current?.abort();
    };
  }, [ownerId, docId]);
  const save = async () => {
    if (
      !ownerId ||
      !snapshot ||
      snapshot.ownerId !== ownerId ||
      snapshot.docId !== docId ||
      busy
    )
      return;
    const owner = ownerId;
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setError("");
    try {
      const source = snapshotSource(snapshot.html);
      const matchingKey = keyDocs.find(
        (key) => key.sourceContentHash === examContentHash(snapshot.html),
      );
      const parsedQuestions =
        matchingKey && matchingKey.answerKeyQuestions?.length
          ? matchingKey.answerKeyQuestions
          : matchingKey?.content.trim()
            ? parseAnswerKeyHtml(matchingKey.content)
            : [];
      const payload = JSON.stringify({
        docId,
        title: snapshot.title,
        ...source,
        ...(snapshot.structure ? { structure: snapshot.structure } : {}),
        ...(matchingKey
          ? {
              answerKey: {
                content: matchingKey.content,
                questions: parsedQuestions,
              },
            }
          : {}),
      });
      if (
        operation.current?.ownerId !== owner ||
        operation.current.payload !== payload
      )
        operation.current = {
          ownerId: owner,
          payload,
          key: crypto.randomUUID(),
        };
      const response = await fetch(basePath("/api/question-bank/sources"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: request.signal,
        body: JSON.stringify({
          ...JSON.parse(payload),
          ownerId: owner,
          operationKey: operation.current.key,
        }),
      });
      const data = (await response.json()) as BankEnvelope & {
        sourceId: string;
        error?: string;
      };
      if (
        request.signal.aborted ||
        currentOwner.current !== owner ||
        controller.current !== request
      )
        return;
      if (!response.ok)
        throw new Error(data.error || "Chưa lưu được nguồn. Vui lòng thử lại.");
      if (data.ownerId !== owner || !data.sourceId)
        throw new Error("Phiên đăng nhập đã thay đổi. Hãy tải lại trang.");
      setSnapshot(null);
      router.push(`/question-bank?source=${encodeURIComponent(data.sourceId)}`);
    } catch (err) {
      if (
        !request.signal.aborted &&
        currentOwner.current === owner &&
        controller.current === request
      )
        setError(
          err instanceof Error ? err.message : "Không thể kết nối kho câu hỏi.",
        );
    } finally {
      if (currentOwner.current === owner && controller.current === request)
        setBusy(false);
    }
  };
  const openCaptureModal = () => {
    if (!ownerId) {
      openDialog("Đăng nhập để lưu vào kho câu hỏi riêng.");
      return;
    }
    // Capture before opening the modal, not a later server snapshot or stale doc.content.
    const html = capture();
    setSnapshot({
      html,
      title: title.trim() || "Đề chưa đặt tên",
      ownerId,
      docId,
      structure: structure ? reconcileStructure(snapshotSource(html).rawHtml, structure) ?? undefined : undefined,
    });
    setError("");
  };
  if (openRef) {
    openRef.current = openCaptureModal;
  }
  return (
    <>
      {!hideTrigger ? (
        <button
          type="button"
          title="Tách các câu hỏi trong đề này để lưu vào Kho câu hỏi cá nhân"
          className="inline-flex h-8 shrink-0 items-center rounded-md border border-line bg-surface px-2.5 text-[12.5px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-50"
          onClick={openCaptureModal}
        >
          Lưu vào kho câu
        </button>
      ) : null}
      {snapshot && snapshot.ownerId === ownerId && snapshot.docId === docId && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]"
          role="presentation"
          onClick={cancel}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="bank-save-title"
            className="w-full max-w-md rounded-lg border border-line bg-surface p-5 text-ink shadow-[var(--shadow-lg)]"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Escape") cancel();
            }}
          >
            <h2 id="bank-save-title" className="text-[16px] font-semibold">
              Lưu câu hỏi vào kho
            </h2>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-2">
              {snapshot.structure
                ? `Đã nhận diện sẵn ${snapshot.structure.questions.length} câu từ `
                : "AI sẽ tự tách từng câu hỏi từ "}
              <strong>{snapshot.title}</strong> để thầy cô kiểm tra và lưu vào Kho câu hỏi tái sử dụng sau này.
            </p>
            <p className="mt-1.5 text-[12px] text-ink-3">
              Đề đang soạn không bị thay đổi. Đáp án chỉ được lưu kèm khi đã khớp với bản đề hiện tại.
            </p>
            {error && (
              <p
                role="alert"
                className="mt-3 rounded-md bg-danger-soft p-2.5 text-[12.5px] text-danger"
              >
                {error}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                autoFocus
                type="button"
                onClick={cancel}
                className="h-8 rounded-md border border-line px-3 text-[13px] font-medium text-ink-2 hover:bg-surface-2"
              >
                {busy ? "Đóng" : "Hủy"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void save()}
                className="h-8 rounded-md bg-accent px-3.5 text-[13px] font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
              >
                {busy ? "Đang chuẩn bị…" : "Tiếp tục & lưu vào kho"}
              </button>
            </div>
            {busy && (
              <p role="status" className="mt-2 text-[11.5px] text-ink-3">
                Đang gửi đề sang kho câu hỏi…
              </p>
            )}
          </section>
        </div>
      )}
    </>
  );
}
