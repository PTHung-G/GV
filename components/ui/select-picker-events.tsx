'use client';

import { useEffect } from 'react';

export function SelectPickerEvents() {
  useEffect(() => {
    if (!CSS.supports('selector(select:open)')) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && event.target instanceof Element && event.target.closest('select:open')) {
        // Let the native picker close before an enclosing dialog handles Escape.
        event.stopPropagation();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  return null;
}
