import { basePath } from '@/lib/api-url';

export async function downloadPdf({
  title,
  html,
}: {
  title: string;
  html: string;
}): Promise<void> {
  const res = await fetch(basePath('/api/editor/export-pdf'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title, html }),
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(err?.error || 'Không tạo được tệp PDF.');
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const cleanName = (title || 'tai-lieu')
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
