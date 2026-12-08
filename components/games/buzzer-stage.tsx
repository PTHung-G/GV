import type { ReactNode } from "react";
import { Bell, BellRing, Check, Clock3, Lock, Mic } from "lucide-react";

export type BuzzerSignalState =
  | "waiting"
  | "open"
  | "pending"
  | "claimed"
  | "sent"
  | "closed";

export function BuzzerSignal({
  status,
  title,
  detail,
  children,
}: {
  status: BuzzerSignalState;
  title: string;
  detail?: string;
  children?: ReactNode;
}) {
  const Icon = {
    waiting: Bell,
    open: BellRing,
    pending: Clock3,
    claimed: Mic,
    sent: Check,
    closed: Lock,
  }[status];
  return (
    <div className="buzzer-signal" data-state={status}>
      <div
        className="buzzer-signal-status"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        <span className="buzzer-lamp" key={status}>
          <Icon aria-hidden size={30} />
        </span>
        <strong>{title}</strong>
        {detail && <p>{detail}</p>}
      </div>
      {children}
    </div>
  );
}

export function BuzzerKey({
  pending,
  disabled,
  onBuzz,
}: {
  pending?: boolean;
  disabled?: boolean;
  onBuzz: () => void;
}) {
  return (
    <button
      type="button"
      className="buzzer-key"
      disabled={disabled || pending}
      onClick={onBuzz}
    >
      <BellRing size={22} aria-hidden />{" "}
      {pending ? "Đang xác nhận…" : "Bấm chuông"}
    </button>
  );
}
