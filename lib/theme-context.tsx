'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { BookOpen, Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ThemeMode = 'light' | 'paper' | 'dark';

const STORAGE_KEY = 'sdt.theme';

type ThemeContextValue = {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  setTheme: () => {},
});

function applyThemeToDocument(theme: ThemeMode) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle('dark', theme === 'dark');
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>('light');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'paper' || saved === 'dark') {
        setThemeState(saved);
        applyThemeToDocument(saved);
        return;
      }
    } catch {
      /* storage unavailable */
    }
    applyThemeToDocument('light');
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    applyThemeToDocument(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}

const OPTIONS: Array<{ id: ThemeMode; label: string; shortLabel: string; Icon: typeof Sun }> = [
  { id: 'light', label: 'Giao diện Sáng', shortLabel: 'Sáng', Icon: Sun },
  { id: 'paper', label: 'Giấy ấm dịu mắt', shortLabel: 'Giấy ấm', Icon: BookOpen },
  { id: 'dark', label: 'Giao diện Tối', shortLabel: 'Tối', Icon: Moon },
];

export function ThemeSwitcher({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const { theme, setTheme } = useTheme();

  return (
    <div
      role="group"
      aria-label="Chế độ hiển thị"
      className={cn(
        'inline-flex items-center rounded-md border border-line bg-surface-2 p-0.5',
        className,
      )}
    >
      {OPTIONS.map(({ id, label, shortLabel, Icon }) => {
        const active = theme === id;
        return (
          <button
            key={id}
            type="button"
            aria-label={label}
            aria-pressed={active}
            title={label}
            data-theme-option={id}
            onClick={() => setTheme(id)}
            className={cn(
              'flex items-center justify-center gap-1 rounded-sm transition-colors',
              compact ? 'h-6 px-1.5 text-[11.5px]' : 'h-7 flex-1 px-2 text-[12px]',
              active
                ? 'bg-surface font-medium text-ink shadow-[var(--shadow-xs)]'
                : 'text-ink-3 hover:text-ink',
            )}
          >
            <Icon className="size-3.5 shrink-0" aria-hidden />
            {!compact ? <span>{shortLabel}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
