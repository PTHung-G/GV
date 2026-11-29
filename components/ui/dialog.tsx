'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';
import { useDraggableOffset } from '@/lib/use-draggable-offset';

export function Dialog({
  open,
  onClose,
  children,
  className,
  labelledBy,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
  labelledBy?: string;
}) {
  const [mounted, setMounted] = React.useState(false);
  const { offset, onDragStart } = useDraggableOffset(open);
  React.useEffect(() => setMounted(true), []);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[120] grid place-items-center p-4">
      <div
        className="absolute inset-0 bg-ink/35 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }}
        className={cn(
          'relative z-10 max-h-[90dvh] w-full max-w-[420px] overflow-y-auto rounded-lg border border-line bg-surface px-5 pb-5 pt-3 shadow-[var(--shadow-lg)]',
          'animate-[fade-up_.16s_ease-out]',
          className,
        )}
      >
        <div
          onPointerDown={onDragStart}
          title="Kéo để di chuyển hộp thoại"
          className="mb-2 flex cursor-grab items-center justify-center py-1 active:cursor-grabbing"
        >
          <span className="h-1 w-10 rounded-full bg-line-strong/80" />
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
