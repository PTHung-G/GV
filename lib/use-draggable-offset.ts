'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

export function useDraggableOffset(resetKey: unknown, viewportTarget?: RefObject<HTMLElement | null>) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const offsetRef = useRef(offset);
  const endDragRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const origin = { x: 0, y: 0 };
    offsetRef.current = origin;
    setOffset(origin);
    return () => endDragRef.current?.();
  }, [resetKey]);

  const onDragStart = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea, select, [role="button"], [contenteditable="true"]')) {
      return;
    }
    e.preventDefault();
    endDragRef.current?.();
    const handle = e.currentTarget;
    const pointerId = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;
    const originX = offsetRef.current.x;
    const originY = offsetRef.current.y;
    const box = viewportTarget?.current?.getBoundingClientRect();

    const clamp = (value: number, min: number, max: number) =>
      Math.max(min, Math.min(value, max));

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const next = {
        x: originX + (box ? clamp(dx, -box.left, document.documentElement.clientWidth - box.right) : dx),
        y: originY + (box ? clamp(dy, -box.top, document.documentElement.clientHeight - box.bottom) : dy),
      };
      offsetRef.current = next;
      setOffset(next);
    };

    const endDrag = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      window.removeEventListener('blur', endDrag);
      handle.removeEventListener('lostpointercapture', onEnd);
      if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
      endDragRef.current = null;
    };
    const onEnd = (ev: PointerEvent) => {
      if (ev.pointerId === pointerId) endDrag();
    };

    endDragRef.current = endDrag;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    window.addEventListener('blur', endDrag);
    handle.addEventListener('lostpointercapture', onEnd);
    handle.setPointerCapture(pointerId);
  }, [viewportTarget]);

  return { offset, onDragStart };
}
