'use client';

import { useEffect, useState } from 'react';

const PHRASES = [
  'nhanh và nhẹ nhàng',
  'chuẩn cấu trúc hơn',
  'tiết kiệm hàng giờ',
  'ít áp lực hơn',
  'gọn gàng và chính xác',
];

export function RotatingPhrase() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const motion = window.matchMedia('(min-width: 768px) and (prefers-reduced-motion: no-preference)');
    let timer: ReturnType<typeof setInterval> | undefined;
    const sync = () => {
      clearInterval(timer);
      if (motion.matches) {
        timer = setInterval(() => setActive((index) => (index + 1) % PHRASES.length), 3200);
      } else {
        setActive(0);
      }
    };
    sync();
    motion.addEventListener('change', sync);
    return () => {
      clearInterval(timer);
      motion.removeEventListener('change', sync);
    };
  }, []);

  return (
    <span className="font-sans font-semibold tracking-[-0.02em] italic text-accent">
      <span className="sr-only">{PHRASES[0]}.</span>
      <span className="md:hidden" aria-hidden>{PHRASES[0]}.</span>
      <span className="hidden align-baseline md:inline-grid" aria-hidden>
        {PHRASES.map((phrase, index) => (
          <span
            key={phrase}
            className={`col-start-1 row-start-1 motion-safe:transition-opacity motion-safe:duration-300 ${index === active ? 'opacity-100' : 'opacity-0'}`}
          >
            {phrase}.
          </span>
        ))}
      </span>
    </span>
  );
}
