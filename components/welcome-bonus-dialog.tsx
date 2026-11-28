'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { CheckCircle2, Coins, Gift, Sparkles } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

const SEEN_KEY = 'sdt.welcome_seen_v1';
const JUST_REGISTERED_KEY = 'sdt.just_registered';

export function WelcomeBonusDialog() {
  const { user, ready, dialogOpen, openDialog } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'registered' | 'visitor'>('visitor');

  useEffect(() => {
    const check = () => {
      if (!ready) return;
      if (pathname?.startsWith('/grading/capture') || pathname?.startsWith('/grading/pair') || pathname?.startsWith('/exam-releases/capture')) {
        return;
      }
      try {
        if (user && localStorage.getItem(JUST_REGISTERED_KEY) === '1') {
          setMode('registered');
          setOpen(true);
          return;
        }
        if (!user && !dialogOpen && localStorage.getItem(SEEN_KEY) !== '1') {
          setMode('visitor');
          setOpen(true);
        }
      } catch {
        /* ignore storage errors */
      }
    };

    check();
    window.addEventListener('sdt:welcome', check);
    return () => window.removeEventListener('sdt:welcome', check);
  }, [ready, user, dialogOpen, pathname]);

  const dismiss = () => {
    try {
      localStorage.setItem(SEEN_KEY, '1');
      localStorage.removeItem(JUST_REGISTERED_KEY);
    } catch {
      /* ignore */
    }
    setOpen(false);
  };

  const isRegistered = mode === 'registered' && Boolean(user);

  return (
    <Dialog open={open} onClose={dismiss} labelledBy="welcome-bonus-title">
      <div className="flex flex-col items-center text-center">
        <div className="grid size-12 place-items-center rounded-full bg-accent-soft text-accent">
          <Gift className="size-6" aria-hidden />
        </div>
        <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-ok-soft px-2.5 py-0.5 text-[11.5px] font-semibold text-ok">
          <Coins className="size-3.5" aria-hidden />
          Quà chào mừng · Tặng 500 Credit AI miễn phí
        </span>
        <h2 id="welcome-bonus-title" className="mt-2.5 text-[21px] leading-tight font-semibold tracking-tight text-ink">
          {isRegistered ? `Chào mừng ${user?.name ?? 'thầy/cô'}!` : 'Chào mừng đến với Hỗ trợ giáo viên'}
        </h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-3">
          {isRegistered
            ? 'Tài khoản mới của bạn đã được cộng sẵn 500 Credit AI miễn phí vào ví để trải nghiệm đầy đủ các tính năng.'
            : 'Đăng ký tài khoản miễn phí ngay để nhận 500 Credit AI dùng thử trọn bộ công cụ soạn đề và chấm bài.'}
        </p>
      </div>

      <ul className="mt-4 space-y-2 rounded-lg border border-line bg-surface-2 p-3.5 text-[13px] text-ink-2">
        {[
          'Soạn đề thi chuẩn A4 (4 phần GDPT 2018) & tự dựng hình Toán/Lý/Hóa/Sinh',
          'Khai thác kho câu hỏi 55 môn (Lớp 1–9 & Đại học) và trộn mã đề tức thì',
          'Chấm phiếu trắc nghiệm OMR & tự luận AI trực tiếp từ ảnh chụp',
        ].map((item) => (
          <li key={item} className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden />
            <span>{item}</span>
          </li>
        ))}
      </ul>

      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        {isRegistered ? (
          <>
            <Button
              variant="blue"
              className="flex-1"
              onClick={() => {
                dismiss();
              }}
            >
              <Sparkles className="size-4" aria-hidden />
              Bắt đầu sử dụng ngay
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                dismiss();
                router.push('/account');
              }}
            >
              Xem ví Credit
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="blue"
              className="flex-1"
              onClick={() => {
                dismiss();
                openDialog('Tạo tài khoản miễn phí để nhận ngay 500 Credit AI');
              }}
            >
              <Gift className="size-4" aria-hidden />
              Đăng ký nhận 500 Credit
            </Button>
            <Button variant="outline" onClick={dismiss}>
              Để sau
            </Button>
          </>
        )}
      </div>
    </Dialog>
  );
}
