'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { FilePlus2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useAuth } from '@/lib/auth-context';
import { useDocs } from '@/lib/docs-store';

export function FirstExamOnboardingDialog() {
  const { firstExamOfferOpen, firstExamDocId, dismissFirstExamOffer, startFirstExam, dialogOpen } = useAuth();
  const { ready, create, saveStatus } = useDocs();
  const router = useRouter();
  const pathname = usePathname();
  const heading = useRef<HTMLHeadingElement>(null);
  const started = useRef(false);
  const [error, setError] = useState('');
  const open = firstExamOfferOpen && !firstExamDocId && !dialogOpen && pathname === '/hub';

  useEffect(() => {
    if (open) heading.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!firstExamOfferOpen) {
      started.current = false;
      setError('');
    } else if (firstExamDocId && pathname !== '/hub') {
      // Keep the welcome bonus out of the way until the editor navigation completes.
      dismissFirstExamOffer();
    }
  }, [firstExamOfferOpen, firstExamDocId, pathname, dismissFirstExamOffer]);

  function openEditor() {
    // Wait for the signed-in document library; creating into a loading library can lose the draft.
    if (!open || !ready || saveStatus === 'error' || started.current) return;
    started.current = true;
    try {
      const id = create();
      startFirstExam(id);
      router.push(`/doc/${id}`);
    } catch {
      started.current = false;
      setError('Chưa mở được trình soạn đề. Vui lòng thử lại.');
    }
  }

  return (
    <Dialog open={open} onClose={dismissFirstExamOffer} labelledBy="first-exam-title">
      <div className="mb-3 grid size-10 place-items-center rounded-lg bg-accent-soft text-accent">
        <FilePlus2 className="size-5" aria-hidden />
      </div>
      <h2 id="first-exam-title" ref={heading} tabIndex={-1} className="text-xl font-semibold text-ink">Chào mừng bạn!</h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-2">
        Bắt đầu với một đề trống và yêu cầu mẫu cho trợ lý AI. Bạn có thể sửa yêu cầu trước khi gửi.
        Mở trình soạn không gửi yêu cầu và không dùng credit.
      </p>
      {open && (!ready || saveStatus === 'error') ? (
        <p role="status" className="mt-3 text-sm text-ink-3">
          {saveStatus === 'error' ? 'Chưa tải được kho đề. Bạn có thể bỏ qua và thử lại sau.' : 'Đang tải kho đề…'}
        </p>
      ) : null}
      {error ? <p role="alert" className="mt-3 text-sm text-danger">{error}</p> : null}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={dismissFirstExamOffer}>Để sau</Button>
        <Button onClick={openEditor} disabled={!ready || saveStatus === 'error'}>Tạo đề đầu tiên</Button>
      </div>
    </Dialog>
  );
}
