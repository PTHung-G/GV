"use client";
import { useEffect, useRef, type ReactNode } from "react";
export function GameDialog({
  children,
  onClose,
  onEscape = onClose,
  label,
  stage = false,
}: {
  children: ReactNode;
  onClose: () => void;
  onEscape?: () => void;
  label: string;
  stage?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={stage ? "game-dialog game-stage" : "game-dialog"}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onEscape();
      }}
    >
      {children}
    </dialog>
  );
}
