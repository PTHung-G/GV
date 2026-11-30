'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, FileText, Folder, Loader2, Search, Trash2, Upload, X } from 'lucide-react';
import { basePath } from '@/lib/api-url';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type LibraryFileItem = {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  folder: string;
  subject: string;
  summary: string;
  chunkCount: number;
  createdAt: string;
};

export const LIBRARY_FILE_ACCEPT = '.pdf,.docx,.txt,.md,.csv,.html';

export async function uploadLibraryFile(file: File, folder = 'Chung') {
  const form = new FormData();
  form.append('file', file);
  form.append('folder', folder);
  const res = await fetch(basePath('/api/libraries'), { method: 'POST', body: form });
  const data = (await res.json()) as { file?: LibraryFileItem; error?: string };
  if (!res.ok || !data.file) {
    throw new Error(data.error || `Không tải lên được "${file.name}".`);
  }
  return data.file;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function FileLibraryDialog({
  open,
  onClose,
  selectedIds,
  onChangeSelected,
  onFilesUpdated,
  onLibraryChanged,
}: {
  open: boolean;
  onClose: () => void;
  selectedIds: string[];
  onChangeSelected: (ids: string[]) => void;
  onFilesUpdated?: (files: LibraryFileItem[]) => void;
  onLibraryChanged?: () => void;
}) {
  const [files, setFiles] = useState<LibraryFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [folderFilter, setFolderFilter] = useState('');
  const [uploadFolder, setUploadFolder] = useState('Chung');
  const [previewFile, setPreviewFile] = useState<{ title: string; fullText: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadFiles = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(basePath('/api/libraries'), { cache: 'no-store' });
      const data = (await res.json()) as { files?: LibraryFileItem[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Không tải được kho tài liệu.');
      const list = Array.isArray(data.files) ? data.files : [];
      setFiles(list);
      onFilesUpdated?.(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được kho tài liệu.');
    } finally {
      setLoading(false);
    }
  }, [onFilesUpdated]);

  useEffect(() => {
    if (open) void loadFiles();
  }, [open, loadFiles]);

  const handleUpload = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (!arr.length) return;
    setUploading(true);
    setError('');
    try {
      const nextIds = new Set(selectedIds);
      for (const file of arr) {
        const uploaded = await uploadLibraryFile(file, uploadFolder.trim() || 'Chung');
        nextIds.add(uploaded.id);
        onChangeSelected([...nextIds]);
        setFiles((prev) => [uploaded, ...prev]);
        onLibraryChanged?.();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi tải tệp lên.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (id: string) => {
    setError('');
    try {
      const res = await fetch(basePath(`/api/libraries/${id}`), { method: 'DELETE' });
      if (!res.ok) throw new Error('Không xoá được tài liệu.');
      onChangeSelected(selectedIds.filter((x) => x !== id));
      await loadFiles();
      onLibraryChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xoá được tài liệu.');
    }
  };

  const openPreview = async (id: string) => {
    try {
      const res = await fetch(basePath(`/api/libraries/${id}`), { cache: 'no-store' });
      const data = (await res.json()) as { file?: { title: string; fullText: string } };
      if (res.ok && data.file) setPreviewFile(data.file);
    } catch {
      /* ignore */
    }
  };

  const folders = useMemo(() => {
    const set = new Set<string>();
    for (const f of files) if (f.folder) set.add(f.folder);
    return Array.from(set).sort();
  }, [files]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return files.filter((f) => {
      if (folderFilter && f.folder !== folderFilter) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.fileName.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q)
      );
    });
  }, [files, folderFilter, query]);

  const toggleSelect = (id: string) => {
    if (selectedIds.includes(id)) {
      onChangeSelected(selectedIds.filter((x) => x !== id));
    } else {
      onChangeSelected([...selectedIds, id]);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} labelledBy="file-library-title" className="max-w-2xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="file-library-title" className="text-[18px] font-semibold text-ink">
            Kho tài liệu cá nhân (Nguồn AI)
          </h2>
          <p className="mt-0.5 text-[12.5px] text-ink-3">
            Tải lên PDF, Word (.docx), TXT/Markdown. Chọn tài liệu để AI đọc đúng ngữ liệu khi soạn đề hoặc trả lời (hoặc gõ <code>@</code> trong ô chat).
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="rounded-md p-1 text-ink-3 hover:bg-surface-2 hover:text-ink"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Upload bar */}
      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-line-strong bg-surface-2 p-3">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={LIBRARY_FILE_ACCEPT}
          className="hidden"
          onChange={(e) => e.target.files && void handleUpload(e.target.files)}
        />
        <input
          type="text"
          value={uploadFolder}
          onChange={(e) => setUploadFolder(e.target.value)}
          placeholder="Thư mục (vd: Sinh 9)"
          aria-label="Thư mục lưu tài liệu"
          className="h-8.5 w-36 rounded-md border border-line bg-surface px-2.5 text-[12.5px] text-ink outline-none focus:border-accent"
        />
        <Button
          type="button"
          variant="blue"
          size="sm"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
        >
          {uploading ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
          {uploading ? 'Đang trích xuất…' : 'Tải tài liệu lên (.pdf, .docx, .txt)'}
        </Button>
        <span className="text-[11.5px] text-ink-4">Tối đa 8 MB/tệp</span>
      </div>

      {error ? (
        <p role="alert" className="mt-2.5 rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-[12.5px] text-danger">
          {error}
        </p>
      ) : null}

      {/* Search + Folder Filter */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-4" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo tên hoặc nội dung tài liệu…"
            className="h-8.5 w-full rounded-md border border-line bg-surface pl-8 pr-3 text-[12.5px] text-ink outline-none focus:border-accent"
          />
        </div>
        {folders.length > 0 ? (
          <select
            aria-label="Lọc theo thư mục"
            value={folderFilter}
            onChange={(e) => setFolderFilter(e.target.value)}
            className="h-8.5 rounded-md border border-line bg-surface px-2.5 text-[12.5px] text-ink-2 outline-none focus:border-accent"
          >
            <option value="">Tất cả thư mục</option>
            {folders.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {/* File List */}
      <div className="mt-3 max-h-[44vh] space-y-2 overflow-y-auto pr-1">
        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="size-5 animate-spin text-ink-4" />
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-ink-4">
            Chưa có tài liệu nào. Hãy tải lên giáo trình, đề cương hoặc văn bản mẫu để AI tham khảo.
          </p>
        ) : (
          filtered.map((file) => {
            const selected = selectedIds.includes(file.id);
            return (
              <div
                key={file.id}
                className={cn(
                  'flex items-start gap-2.5 rounded-lg border p-2.5 transition-colors',
                  selected ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:bg-surface-2',
                )}
              >
                <button
                  type="button"
                  onClick={() => toggleSelect(file.id)}
                  aria-label={selected ? `Bỏ chọn ${file.title}` : `Chọn ${file.title}`}
                  className={cn(
                    'mt-0.5 grid size-5 shrink-0 place-items-center rounded border transition-colors',
                    selected ? 'border-accent bg-accent text-white' : 'border-line-strong bg-surface',
                  )}
                >
                  {selected ? <Check className="size-3.5" /> : null}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <FileText className="size-3.5 shrink-0 text-accent" />
                    <span className="truncate text-[13px] font-semibold text-ink">{file.title}</span>
                    <span className="inline-flex items-center gap-1 rounded bg-surface-3 px-1.5 py-0.5 text-[10.5px] text-ink-3">
                      <Folder className="size-2.5" /> {file.folder}
                    </span>
                    <span className="text-[11px] text-ink-4 tabular-nums">
                      {formatBytes(file.sizeBytes)} · {file.chunkCount} đoạn
                    </span>
                  </div>
                  {file.summary ? (
                    <p className="mt-1 line-clamp-2 text-[11.5px] text-ink-3">{file.summary}</p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void openPreview(file.id)}
                    className="rounded px-2 py-1 text-[11.5px] font-medium text-accent hover:bg-surface-3"
                  >
                    Xem
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(file.id)}
                    aria-label={`Xoá ${file.title}`}
                    className="rounded p-1 text-ink-4 hover:bg-danger-soft hover:text-danger"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {previewFile ? (
        <div className="mt-3 rounded-lg border border-line bg-surface-2 p-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[12.5px] font-semibold text-ink">Nội dung đã trích xuất: {previewFile.title}</span>
            <button
              type="button"
              onClick={() => setPreviewFile(null)}
              className="text-[11.5px] text-ink-3 hover:text-ink"
            >
              Đóng xem trước
            </button>
          </div>
          <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap font-sans text-[12px] leading-relaxed text-ink-2">
            {previewFile.fullText}
          </pre>
        </div>
      ) : null}

      <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
        <span className="text-[12.5px] text-ink-3">
          Đã chọn <strong className="text-ink">{selectedIds.length}</strong> tài liệu làm ngữ cảnh cho AI
        </span>
        <Button type="button" variant="blue" size="sm" onClick={onClose}>
          Xong
        </Button>
      </div>
    </Dialog>
  );
}
