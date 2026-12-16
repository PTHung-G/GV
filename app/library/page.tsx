'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  FileText,
  FileUp,
  Folder,
  Loader2,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppFrame } from '@/components/shell/app-frame';
import { ShellHeader } from '@/components/shell/app-shell';
import {
  LIBRARY_FILE_ACCEPT,
  uploadLibraryFile,
  type LibraryFileItem,
} from '@/components/editor/file-library-dialog';
import { basePath } from '@/lib/api-url';
import { useAuth } from '@/lib/auth-context';
import { cn } from '@/lib/utils';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function LibraryStandalonePage() {
  const { user, ready, openDialog } = useAuth();
  const [files, setFiles] = useState<LibraryFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [folderFilter, setFolderFilter] = useState('');
  const [uploadFolder, setUploadFolder] = useState('Chung');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadFiles = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(basePath('/api/libraries'), { cache: 'no-store' });
      const data = (await res.json()) as { files?: LibraryFileItem[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Không tải được kho tài liệu.');
      setFiles(Array.isArray(data.files) ? data.files : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được kho tài liệu.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) void loadFiles();
  }, [user, loadFiles]);

  const folders = useMemo(
    () => Array.from(new Set(files.map((f) => f.folder || 'Chung'))).sort(),
    [files],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return files.filter((f) => {
      if (folderFilter && (f.folder || 'Chung') !== folderFilter) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.fileName.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q)
      );
    });
  }, [files, folderFilter, query]);

  const handleUpload = async (list: FileList | File[]) => {
    const arr = Array.from(list);
    if (!arr.length) return;
    setUploading(true);
    setError('');
    try {
      for (const file of arr) {
        const uploaded = await uploadLibraryFile(file, uploadFolder.trim() || 'Chung');
        setFiles((prev) => [uploaded, ...prev]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải tệp lên được.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(basePath(`/api/libraries/${id}`), { method: 'DELETE' });
      if (!res.ok) throw new Error('Không xóa được tài liệu.');
      setFiles((prev) => prev.filter((f) => f.id !== id));
      setConfirmDeleteId((cur) => (cur === id ? null : cur));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xóa được tài liệu.');
    }
  };

  return (
    <AppFrame>
      <ShellHeader
        title="Kho tài liệu tham khảo"
        subtitle="Tải PDF, Word, giáo trình để AI bám sát khi soạn đề"
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
          {!ready ? (
            <p className="text-sm text-ink-3">Đang kiểm tra tài khoản…</p>
          ) : !user ? (
            <div className="rounded-lg border border-line bg-surface p-8 text-center">
              <h1 className="text-lg font-semibold text-ink">Kho tài liệu tham khảo</h1>
              <p className="mt-2 text-sm text-ink-3">
                Đăng nhập để lưu trữ sách giáo khoa, đề mẫu, tài liệu PDF/Word cho AI trích dẫn khi soạn đề thi.
              </p>
              <button
                type="button"
                onClick={() => openDialog('Đăng nhập để quản lý kho tài liệu')}
                className="mt-4 inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hover"
              >
                Đăng nhập
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-[22px] font-semibold text-ink">
                    Kho tài liệu cá nhân ({files.length})
                  </h1>
                  <p className="text-[13px] text-ink-3">
                    Tài liệu tải lên có thể đính kèm trực tiếp trong khung Trợ lý AI khi soạn đề.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/chuyen-doi"
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[12.5px] font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"
                  >
                    <FileUp className="size-4" /> Chuyển PDF → Đề
                  </Link>
                  <input
                    value={uploadFolder}
                    onChange={(e) => setUploadFolder(e.target.value)}
                    placeholder="Thư mục (VD: Toán 12)"
                    className="h-9 w-36 rounded-md border border-line bg-surface px-2.5 text-[12.5px] text-ink outline-none focus:border-accent"
                  />
                  <input
                    ref={inputRef}
                    type="file"
                    multiple
                    accept={LIBRARY_FILE_ACCEPT}
                    className="hidden"
                    onChange={(e) => e.target.files && void handleUpload(e.target.files)}
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => inputRef.current?.click()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[13px] font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
                  >
                    {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                    <span>{uploading ? 'Đang tải…' : 'Tải tài liệu lên'}</span>
                  </button>
                </div>
              </div>

              {error ? (
                <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
                  {error}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-4" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm tên tệp, nội dung tóm tắt…"
                    className="h-9 w-full rounded-md border border-line bg-surface pl-8 pr-3 text-[13px] text-ink outline-none focus:border-accent"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setFolderFilter('')}
                    className={cn(
                      'h-8 rounded-md border px-2.5 text-xs font-medium',
                      !folderFilter ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-surface text-ink-2',
                    )}
                  >
                    Tất cả
                  </button>
                  {folders.map((folder) => (
                    <button
                      key={folder}
                      type="button"
                      onClick={() => setFolderFilter(folder)}
                      className={cn(
                        'inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium',
                        folderFilter === folder
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-line bg-surface text-ink-2',
                      )}
                    >
                      <Folder className="size-3" /> {folder}
                    </button>
                  ))}
                </div>
              </div>

              {loading ? (
                <div className="flex items-center justify-center py-16 text-sm text-ink-3">
                  <Loader2 className="mr-2 size-4 animate-spin" /> Đang tải kho tài liệu…
                </div>
              ) : visible.length === 0 ? (
                <div className="rounded-lg border border-dashed border-line-strong bg-surface-2/40 py-14 text-center text-sm text-ink-3">
                  Chưa có tài liệu nào khớp bộ lọc. Bấm <b>Tải tài liệu lên</b> để thêm PDF, Word, TXT hoặc Markdown.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {visible.map((f) => (
                    <div
                      key={f.id}
                      className="flex flex-col justify-between rounded-lg border border-line bg-surface p-3.5 shadow-[var(--shadow-xs)]"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <FileText className="size-4 shrink-0 text-accent" />
                            <h3 className="truncate text-[13.5px] font-semibold text-ink" title={f.title}>
                              {f.title}
                            </h3>
                          </div>
                          {confirmDeleteId === f.id ? (
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDelete(f.id)}
                                className="rounded-sm bg-danger px-2 py-0.5 text-[11px] font-semibold text-white"
                              >
                                Xoá
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-sm px-1.5 py-0.5 text-[11px] text-ink-3 hover:bg-surface-2"
                              >
                                Huỷ
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(f.id)}
                              aria-label={`Xóa ${f.title}`}
                              className="rounded-sm p-1 text-ink-4 hover:text-danger"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="mt-1 line-clamp-2 text-[12px] text-ink-3">
                          {f.summary || f.fileName}
                        </p>
                      </div>
                      <div className="mt-3 flex items-center justify-between border-t border-line/70 pt-2 text-[11px] text-ink-4">
                        <span className="inline-flex items-center gap-1">
                          <Folder className="size-3" /> {f.folder || 'Chung'}
                        </span>
                        <span>
                          {formatBytes(f.sizeBytes)} · {f.chunkCount} đoạn
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </AppFrame>
  );
}
