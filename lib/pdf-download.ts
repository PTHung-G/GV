import { basePath } from '@/lib/api-url';

export type PdfExportOptions = {
  title: string;
  html: string;
  showPageNumbers?: boolean;
  footerPrefix?: string;
  fontFamily?: string;
};

export async function exportPdfBlob({
  title,
  html,
  showPageNumbers,
  footerPrefix,
  fontFamily,
}: PdfExportOptions): Promise<Blob> {
  const res = await fetch(basePath('/api/editor/export-pdf'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title, html, showPageNumbers, footerPrefix, fontFamily }),
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(err?.error || 'Không tạo được tệp PDF.');
  }

  return res.blob();
}

export async function downloadPdf(options: PdfExportOptions): Promise<void> {
  const blob = await exportPdfBlob(options);
  const url = URL.createObjectURL(blob);
  const cleanName = (options.title || 'tai-lieu')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .trim()
    .slice(0, 80);

  const a = document.createElement('a');
  a.href = url;
  a.download = `${cleanName || 'tai-lieu'}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
