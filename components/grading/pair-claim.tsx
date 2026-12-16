'use client';

/**
 * Claiming a pairing code on the phone.
 *
 * The code is the credential; once claimed, the phone holds a capture session
 * limited to this one grading session.
 */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { gradingApi, GradingApiError } from '@/lib/grading-client';

export function PairClaim({ code }: { code: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleClaim() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await gradingApi.post(`/api/grading/pairings/${encodeURIComponent(code)}/claim`);
      router.replace('/grading/capture');
    } catch (err) {
      setError(err instanceof GradingApiError ? err.message : 'Không ghép được thiết bị.');
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm px-6 py-24 text-center">
      <Smartphone className="mx-auto size-9 text-accent" />
      <h1 className="mt-4 text-[18px] font-medium text-ink">Ghép thiết bị quét bài</h1>
      <p className="mt-2 text-[13.5px] leading-relaxed text-ink-3">
        Xác nhận kết nối điện thoại này với đợt chấm (mã{' '}
        <span className="font-mono font-semibold text-ink">{code.toUpperCase()}</span>).
      </p>
      {error ? (
        <p role="alert" className="mt-3 rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-[13px] text-danger">
          {error}
        </p>
      ) : null}
      <div className="mt-5">
        <Button type="button" onClick={() => void handleClaim()} disabled={busy} className="w-full">
          {busy ? (
            <>
              <Loader2 className="mr-1.5 size-4 animate-spin" /> Đang kết nối…
            </>
          ) : (
            'Xác nhận ghép & mở camera'
          )}
        </Button>
      </div>
      <p className="mt-3 text-[12px] text-ink-4">
        Mã chỉ dùng một lần; nếu hết hạn hãy tạo mã mới trên máy tính.
      </p>
    </div>
  );
}
