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
}: {
  status: BuzzerSignalState;
  title: string;
  detail?: string;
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
    </div>
  );
}

export function BuzzerKey({
  disabled,
  onBuzz,
}: {
  disabled?: boolean;
  onBuzz: () => void;
}) {
  return (
    <button
      type="button"
      className="buzzer-key"
      disabled={disabled}
      onClick={onBuzz}
    >
      <span className="buzzer-key-icon">
        <BellRing aria-hidden />
      </span>
      Bấm chuông
    </button>
  );
}
