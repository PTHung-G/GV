import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EditorWorkspace } from '@/components/editor/editor-workspace';

export const metadata: Metadata = {
  title: 'Trình soạn đề',
  robots: { index: false, follow: false },
};

const VALID_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,100}$/;
const UUID_LIKE_RE = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]+$/i;

export default async function DocPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!VALID_DOC_ID_RE.test(id) || (UUID_LIKE_RE.test(id) && id.length !== 36)) {
    notFound();
  }
  return (
    <div data-app-shell="" className="editor-shell flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-surface-2">
      <EditorWorkspace docId={id} />
    </div>
  );
}
