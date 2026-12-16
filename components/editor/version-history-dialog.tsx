'use client';

/**
 * Persistent Version History dialog (`Lịch sử phiên bản`).
 * Uses `/api/documents/[id]/versions` when signed in, with a localStorage fallback for guests.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookmarkPlus, History, Loader2, RotateCcw, X } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { basePath } from '@/lib/api-url';
import { sanitizeExamHtml } from '@/lib/html-sanitize';
import { cn, relativeTime } from '@/lib/utils';

export type DocVersionItem = {
  id: string;
  title: string;
  content: string;
  label: string;
  createdAt: string;
};

const LOCAL_PREFIX = 'sdt.docVersions.v1.';

function loadLocalVersions(docId: string): DocVersionItem[] {
  try {
    const raw = window.localStorage.getItem(`${LOCAL_PREFIX}${docId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DocVersionItem[]) : [];
  } catch {
    return [];
  }
}

function saveLocalVersion(docId: string, item: DocVersionItem): DocVersionItem[] {
  const prev = loadLocalVersions(docId);
  const next = [item, ...prev].slice(0, 20);
  try {
    window.localStorage.setItem(`${LOCAL_PREFIX}${docId}`, JSON.stringify(next));
  } catch {
    /* ignore quota */
  }
  return next;
}

export async function recordDocVersionSnapshot(opts: {
  docId: string;
  title: string;
  content: string;
  label?: string;
  isSignedIn: boolean;
}): Promise<DocVersionItem | null> {
  if (!opts.docId || !opts.content.trim()) return null;
  if (opts.isSignedIn) {
    try {
      const res = await fetch(basePath(`/api/documents/${encodeURIComponent(opts.docId)}/versions`), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: opts.title,
          content: opts.content,
          label: opts.label ?? '',
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { version?: DocVersionItem | null };
        if (data.version) return data.version;
      }
    } catch {
      /* fallback to local */
    }
  }
  const item: DocVersionItem = {
    id: crypto.randomUUID(),
    title: opts.title,
    content: opts.content,
    label: opts.label ?? '',
    createdAt: new Date().toISOString(),
  };
  saveLocalVersion(opts.docId, item);
  return item;
}

export function VersionHistoryDialog({
  open,
  docId,
  currentTitle,
  currentContent,
  isSignedIn,
  onRestore,
  onClose,
}: {
  open: boolean;
  docId: string;
  currentTitle: string;
  currentContent: string;
  isSignedIn: boolean;
  onRestore: (title: string, content: string) => void;
  onClose: () => void;
}) {
  const [versions, setVersions] = useState<DocVersionItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [label, setLabel] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (isSignedIn) {
        const res = await fetch(basePath(`/api/documents/${encodeURIComponent(docId)}/versions`), {
          cache: 'no-store',
        });
        if (res.ok) {
          const data = (await res.json()) as { versions?: DocVersionItem[] };
          const list = Array.isArray(data.versions) ? data.versions : [];
          setVersions(list);
          if (list[0]) setSelectedId((prev) => prev || list[0].id);
          return;
        }
      }
      const local = loadLocalVersions(docId);
      setVersions(local);
      if (local[0]) setSelectedId((prev) => prev || local[0].id);
    } catch {
      setError('Không tải được lịch sử phiên bản.');
    } finally {
      setLoading(false);
    }
  }, [docId, isSignedIn]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const selected = useMemo(
    () => versions.find((v) => v.id === selectedId) ?? versions[0] ?? null,
    [versions, selectedId],
  );

  const previewHtml = useMemo(() => {
    if (!selected) return '';
    return sanitizeExamHtml(selected.content);
  }, [selected]);

  const handleSaveSnapshot = async () => {
    if (!currentContent.trim()) return;
    setSaving(true);
    setError('');
    try {
      const saved = await recordDocVersionSnapshot({
        docId,
        title: currentTitle,
        content: currentContent,
        label: label.trim() || 'Mốc lưu thủ công',
        isSignedIn,
      });
      if (saved) {
        setLabel('');
        await load();
        setSelectedId(saved.id);
      }
    } catch {
      setError('Không lưu được mốc phiên bản.');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    setConfirmRestore(false);
  }, [selectedId, open]);

  const handleRestore = async () => {
    if (!selected || restoring) return;
    setRestoring(true);
    setError('');
    try {
      // Automatically snapshot current version so restoring is reversible.
      await recordDocVersionSnapshot({
        docId,
        title: currentTitle,
        content: currentContent,
        label: 'Tự động lưu trước khi khôi phục',
        isSignedIn,
      });
      onRestore(selected.title, selected.content);
      onClose();
    } catch {
      setError('Không khôi phục được phiên bản này. Vui lòng thử lại.');
    } finally {
      setRestoring(false);
      setConfirmRestore(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      labelledBy="version-history-title"
      className="max-w-5xl p-0"
    >
      <div className="flex h-[84dvh] flex-col">
        <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div className="flex items-center gap-2">
            <History className="size-4.5 text-accent" />
            <div>
              <h2 id="version-history-title" className="text-[15.5px] font-semibold text-ink">
                Lịch sử phiên bản
              </h2>
              <p className="text-[12px] text-ink-3">
                {isSignedIn
                  ? 'Lưu bền vững trên tài khoản (tối đa 40 mốc mỗi đề).'
                  : 'Đang lưu tạm trên trình duyệt (đăng nhập để đồng bộ nhiều máy).'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng lịch sử phiên bản"
            className="grid size-8 place-items-center rounded-md text-ink-3 hover:bg-surface-2 hover:text-ink"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[290px_minmax(0,1fr)]">
          {/* Left sidebar */}
          <aside className="flex min-h-0 flex-col border-r border-line bg-surface-2/40 p-3">
            <div className="space-y-1.5 border-b border-line pb-3">
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Ghi chú mốc (VD: Trước khi trộn đề)"
                className="h-8 w-full rounded-md border border-line bg-surface px-2.5 text-[12px] text-ink outline-none focus:border-accent"
              />
              <button
                type="button"
                disabled={saving || !currentContent.trim()}
                onClick={() => void handleSaveSnapshot()}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-accent px-3 text-[12px] font-semibold text-white hover:bg-accent-hover disabled:opacity-40"
              >
                {saving ? <Loader2 className="size-3.5 animate-spin" /> : <BookmarkPlus className="size-3.5" />}
                <span>Lưu mốc hiện tại</span>
              </button>
            </div>

            {error ? <p className="mt-2 text-xs text-danger">{error}</p> : null}

            <div className="mt-2 flex-1 space-y-1 overflow-y-auto pr-0.5">
              {loading ? (
                <div className="flex items-center justify-center py-8 text-xs text-ink-3">
                  <Loader2 className="mr-1.5 size-3.5 animate-spin" /> Đang tải…
                </div>
              ) : versions.length === 0 ? (
                <p className="py-8 text-center text-xs text-ink-3">
                  Chưa có mốc nào được lưu. Bấm <b>Lưu mốc hiện tại</b> để tạo bản sao dự phòng.
                </p>
              ) : (
                versions.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedId(v.id)}
                    className={cn(
                      'w-full rounded-md border p-2.5 text-left transition-colors',
                      selected?.id === v.id
                        ? 'border-accent bg-surface shadow-[var(--shadow-xs)]'
                        : 'border-transparent hover:border-line hover:bg-surface/70',
                    )}
                  >
                    <p className="truncate text-[12.5px] font-semibold text-ink">
                      {v.label || 'Bản lưu tự động'}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-ink-3">{v.title}</p>
                    <p className="mt-1 text-[10.5px] text-ink-4">
                      {relativeTime(v.createdAt)} · {new Date(v.createdAt).toLocaleString('vi-VN')}
                    </p>
                  </button>
                ))
              )}
            </div>
          </aside>

          {/* Right preview */}
          <div className="flex min-h-0 flex-col bg-surface-2">
            <div className="flex items-center justify-between border-b border-line bg-surface px-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-ink">
                  {selected ? selected.label || selected.title : 'Xem trước'}
                </p>
              </div>
              {confirmRestore ? (
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="text-[11.5px] text-ink-3">Khôi phục mốc này?</span>
                  <button
                    type="button"
                    disabled={restoring}
                    onClick={() => void handleRestore()}
                    className="inline-flex h-8 items-center gap-1 rounded-md bg-accent px-3 text-[12px] font-semibold text-white hover:bg-accent-hover disabled:opacity-40"
                  >
                    {restoring ? <Loader2 className="size-3.5 animate-spin" /> : null}
                    Xác nhận
                  </button>
                  <button
                    type="button"
                    disabled={restoring}
                    onClick={() => setConfirmRestore(false)}
                    className="inline-flex h-8 items-center rounded-md border border-line bg-surface px-2.5 text-[12px] text-ink-2 hover:bg-surface-2"
                  >
                    Huỷ
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!selected || restoring}
                  onClick={() => setConfirmRestore(true)}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-accent bg-accent-soft/60 px-3 text-[12px] font-semibold text-accent hover:bg-accent hover:text-white disabled:opacity-40"
                >
                  <RotateCcw className="size-3.5" /> Khôi phục mốc này
                </button>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6">
              {selected ? (
                <div className="doc-page doc-page-paper mx-auto max-w-none rounded-sm border border-line p-6" dangerouslySetInnerHTML={{ __html: previewHtml }} />
              ) : (
                <div className="grid h-full place-items-center text-sm text-ink-3">
                  Chọn một mốc bên trái để xem lại nội dung.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
