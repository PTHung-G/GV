'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';

const JUST_REGISTERED_KEY = 'sdt.just_registered';

export function WelcomeBonusDialog() {
  const { user } = useAuth();
  const pathname = usePathname();
  const [creditNotice, setCreditNotice] = useState(false);

  useEffect(() => {
    if (!user) {
      setCreditNotice(false);
      return;
    }
    if (pathname !== '/hub') return;
    try {
      if (localStorage.getItem(JUST_REGISTERED_KEY) === '1') {
        localStorage.removeItem(JUST_REGISTERED_KEY);
        setCreditNotice(true);
      }
    } catch {
      /* Storage may be disabled. */
    }
  }, [pathname, user]);

  if (!user || pathname !== '/hub' || !creditNotice) return null;

  return (
    <div className="no-print fixed inset-x-3 bottom-3 z-40 flex items-center gap-3 rounded-lg border border-line bg-surface p-3 text-sm shadow-[var(--shadow-md)] sm:right-4 sm:left-auto sm:max-w-sm">
      <p role="status">Tài khoản của bạn đã sẵn sàng. <Link href="/account" className="font-medium text-accent hover:underline">Xem ví Credit</Link></p>
      <button type="button" aria-label="Đóng thông báo chào mừng" className="grid size-9 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface-2" onClick={() => setCreditNotice(false)}>
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
