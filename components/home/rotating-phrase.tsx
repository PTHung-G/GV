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
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [charCount, setCharCount] = useState(Array.from(PHRASES[0]).length);
  const [phase, setPhase] = useState<'pausing' | 'deleting' | 'typing'>('pausing');

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const currentChars = Array.from(PHRASES[phraseIndex]!);
    let timer: ReturnType<typeof setTimeout>;

    if (phase === 'pausing') {
      timer = setTimeout(() => {
        setPhase('deleting');
      }, 1800);
    } else if (phase === 'deleting') {
      if (charCount > 0) {
        timer = setTimeout(() => {
          setCharCount((c) => Math.max(0, c - 1));
        }, 26);
      } else {
        timer = setTimeout(() => {
          setPhraseIndex((i) => (i + 1) % PHRASES.length);
          setPhase('typing');
        }, 220);
      }
    } else {
      if (charCount < currentChars.length) {
        timer = setTimeout(() => {
          setCharCount((c) => c + 1);
        }, 48);
      } else {
        setPhase('pausing');
      }
    }

    return () => clearTimeout(timer);
  }, [charCount, phase, phraseIndex]);

  const displayed = Array.from(PHRASES[phraseIndex]!).slice(0, charCount).join('');

  return (
    <span className="inline-flex items-baseline font-sans font-semibold tracking-[-0.02em] italic text-accent">
      <span>{displayed}</span>
      <span
        aria-hidden
        className="ml-0.5 inline-block h-[0.86em] w-[2.5px] translate-y-[0.06em] animate-pulse rounded-full bg-accent"
      />
    </span>
  );
}
