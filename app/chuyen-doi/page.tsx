import type { Metadata } from 'next';
import { AppFrame } from '@/components/shell/app-frame';
import { ShellHeader } from '@/components/shell/app-shell';
import { ConverterWorkspace } from '@/components/convert/converter-workspace';

export const metadata: Metadata = {
  title: 'Chuyển đổi PDF, Ảnh, Word sang đề thi',
  description:
    'Tách từng trang PDF nhiều trang, nhận dạng công thức LaTeX bằng AI, cắt hình vẽ gốc và nhập Word (.docx) sang đề thi chỉnh sửa trực tiếp.',
};

export default function ConvertPage() {
  return (
    <AppFrame>
      <ShellHeader
        title="Chuyển đổi đề thi"
        subtitle="PDF nhiều trang · Ảnh chụp · Word (.docx) → Đề chỉnh sửa"
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <ConverterWorkspace />
      </div>
    </AppFrame>
  );
}
