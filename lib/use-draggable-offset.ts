'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

export function useDraggableOffset(resetKey: unknown) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const offsetRef = useRef(offset);
  offsetRef.current = offset;

  useEffect(() => {
    setOffset({ x: 0, y: 0 });
  }, [resetKey]);

  const onDragStart = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea, select, [role="button"], [contenteditable="true"]')) {
      return;
    }
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const originX = offsetRef.current.x;
    const originY = offsetRef.current.y;

    const onMove = (ev: PointerEvent) => {
      setOffset({
        x: originX + (ev.clientX - startX),
        y: originY + (ev.clientY - startY),
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, []);

  return { offset, onDragStart };
}
