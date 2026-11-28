'use client';

import { useEffect, useState } from 'react';
import { basePath } from '@/lib/api-url';

export type AdminAlertBadge = {
  count: number;
  allDown: boolean;
};

/**
 * Lightweight live badge hook for Admin users across all shells (SiteHeader + Sidebar).
 * Does nothing for regular teachers. Polls every 20s while the tab is visible + on window focus.
 */
export function useAdminAlertBadge(isAdmin: boolean): AdminAlertBadge {
  const [badge, setBadge] = useState<AdminAlertBadge>({ count: 0, allDown: false });

  useEffect(() => {
    if (!isAdmin) {
      setBadge({ count: 0, allDown: false });
      return;
    }
    let alive = true;
    const poll = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await fetch(basePath('/api/admin/alerts?compact=1'), { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { badgeCount?: number; allDown?: boolean };
        if (alive) {
          setBadge({ count: Number(data.badgeCount ?? 0), allDown: Boolean(data.allDown) });
        }
      } catch {
        /* ignore transient network errors */
      }
    };
    void poll();
    const timer = setInterval(() => void poll(), 20_000);
    const onFocus = () => void poll();
    window.addEventListener('focus', onFocus);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [isAdmin]);

  return badge;
}
