'use client';

import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { X } from 'lucide-react';
import { basePath } from '@/lib/api-url';
import { useAuth } from '@/lib/auth-context';

export function WelcomeCreditsButton({ onClaimed }: { onClaimed?: () => void }) {
  const { refreshUser } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function claim() {
    setPending(true);
    setError('');
    try {
      const res = await fetch(basePath('/api/account/welcome-credits'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const data = await res.json() as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Chưa nhận được credit. Vui lòng thử lại.');
      await refreshUser();
      onClaimed?.();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Chưa nhận được credit. Vui lòng thử lại.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button type="button" disabled={pending} onClick={() => void claim()}
        className="rounded-md bg-accent px-3 py-2 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-50">
        {pending ? 'Đang nhận…' : 'Nhận 500 credit'}
      </button>
      {error ? <p role="alert" className="mt-2 text-xs text-danger">{error}</p> : null}
    </div>
  );
}

export function WelcomeBonusDialog() {
  const { user, firstExamOfferOpen } = useAuth();
  const pathname = usePathname();
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);
  if (!user?.welcomeCreditsAvailable || pathname !== '/hub' || dismissedFor === user.id || firstExamOfferOpen) return null;

  return (
    <aside aria-label="Quà chào mừng" className="no-print fixed inset-x-3 bottom-3 z-40 flex items-start gap-3 rounded-lg border border-line bg-surface p-3 text-sm shadow-[var(--shadow-md)] sm:right-4 sm:left-auto sm:max-w-sm">
      <div className="flex-1 space-y-2">
        <p className="font-semibold text-ink">Quà chào mừng</p>
        <p className="text-ink-2">Nhận thêm 500 credit một lần. Bạn cũng có 500 credit miễn phí mỗi tháng.</p>
        <WelcomeCreditsButton />
      </div>
      <button type="button" aria-label="Đóng quà chào mừng"
        className="grid size-9 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface-2" onClick={() => setDismissedFor(user.id)}>
        <X className="size-4" aria-hidden />
      </button>
    </aside>
  );
}
