'use client';

import { useEffect, useRef, useState } from 'react';

/** Marks its container when the inner scroll container is wider than its visible area. */
export function ScrollHint({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scrollable, setScrollable] = useState(false);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const scroller = (root.firstElementChild as HTMLElement | null) ?? root;
    const check = () => setScrollable(scroller.scrollWidth - scroller.clientWidth > 6);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(root);
    ro.observe(scroller);
    if (scroller.firstElementChild) ro.observe(scroller.firstElementChild);
    scroller.addEventListener('scroll', check);
    return () => {
      ro.disconnect();
      scroller.removeEventListener('scroll', check);
    };
  }, []);

  return (
    <div ref={ref} data-scrollable={scrollable} className={className}>
      {children}
    </div>
  );
}
