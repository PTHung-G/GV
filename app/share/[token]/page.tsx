import type { Metadata } from 'next';
import { SharedExamView } from '@/components/share/shared-exam-view';

export const metadata: Metadata = {
  title: 'Đề thi chia sẻ nội bộ',
  robots: { index: false, follow: false },
};

export default async function SharedExamPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <SharedExamView token={token} />;
}
