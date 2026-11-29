'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import { basePath } from '@/lib/api-url';
import { useDocs } from '@/lib/docs-store';
import { renderMathInHtml } from '@/lib/math';
import { cognitiveLabel, curatedTypeLabel } from '@/lib/curated-bank/render';
import type {
  CuratedCatalog,
  CuratedQuestion,
  CuratedQuestionType,
  CuratedSimilarCandidate,
  CuratedSubjectTree,
  CuratedTreeNode,
} from '@/lib/curated-bank/types';
import { Dialog } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function MathText({ text, className }: { text: string; className?: string }) {
  const html = useMemo(() => renderMathInHtml(escapeHtml(text)), [text]);
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

type MatrixRow = {
  id: string;
  nodeId: string;
  type: CuratedQuestionType | '';
  cognitive: string;
  count: number;
};

export function SystemBankExplorer() {
  const router = useRouter();
  const { refresh: refreshDocs } = useDocs();
  const [catalog, setCatalog] = useState<CuratedCatalog | null>(null);
  const [subjectSlug, setSubjectSlug] = useState('toan9');
  const [tree, setTree] = useState<CuratedSubjectTree | null>(null);
  const [selectedNode, setSelectedNode] = useState<string>('');
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [cognitiveFilter, setCognitiveFilter] = useState<string>('');
  const [onlyFigures, setOnlyFigures] = useState(false);
  const [page, setPage] = useState(1);

  const [questions, setQuestions] = useState<CuratedQuestion[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [basket, setBasket] = useState<string[]>([]);
  const [creatingExam, setCreatingExam] = useState(false);
  const [basketTitle, setBasketTitle] = useState('');

  // Inline similar preview state
  const [openSimilarUid, setOpenSimilarUid] = useState<string | null>(null);
  const [similarMap, setSimilarMap] = useState<Record<string, CuratedSimilarCandidate[]>>({});
  const [similarLoadingUid, setSimilarLoadingUid] = useState<string | null>(null);

  // Matrix Generator Modal state
  const [matrixOpen, setMatrixOpen] = useState(false);
  const [matrixTitle, setMatrixTitle] = useState('');
  const [matrixRows, setMatrixRows] = useState<MatrixRow[]>([]);
  const [matrixBusy, setMatrixBusy] = useState(false);
  const [matrixError, setMatrixError] = useState('');

  const loadCatalogAndTree = useCallback(async (slug: string) => {
    try {
      const res = await fetch(basePath(`/api/curated-bank/catalog?subject=${encodeURIComponent(slug)}`), {
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('Không tải được Kho hệ thống.');
      const data = (await res.json()) as { catalog: CuratedCatalog; tree?: CuratedSubjectTree | null };
      setCatalog(data.catalog);
      const nextTree = data.tree ?? null;
      setTree(nextTree);
      if (nextTree) {
        const l1Ids = nextTree.nodes.filter((n) => n.level === 1).map((n) => n.id);
        setExpandedNodes(new Set(l1Ids.slice(0, 2)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được Kho hệ thống.');
    }
  }, []);

  useEffect(() => {
    void loadCatalogAndTree(subjectSlug);
    setSelectedNode('');
    setPage(1);
    setBasket([]);
    setOpenSimilarUid(null);
  }, [subjectSlug, loadCatalogAndTree]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({
      subject: subjectSlug,
      page: String(page),
      pageSize: '18',
    });
    if (selectedNode) params.set('node', selectedNode);
    if (query.trim()) params.set('q', query.trim());
    if (typeFilter) params.set('type', typeFilter);
    if (cognitiveFilter) params.set('cognitive', cognitiveFilter);
    if (onlyFigures) params.set('hasFigure', '1');

    const timer = setTimeout(() => {
      void fetch(basePath(`/api/curated-bank/questions?${params.toString()}`), { cache: 'no-store' })
        .then(async (r) => {
          const data = (await r.json()) as {
            total?: number;
            items?: CuratedQuestion[];
            error?: string;
          };
          if (!r.ok) throw new Error(data.error || 'Không tải được danh sách câu hỏi.');
          return data;
        })
        .then((data) => {
          if (!active) return;
          setQuestions(Array.isArray(data.items) ? data.items : []);
          setTotal(typeof data.total === 'number' ? data.total : 0);
        })
        .catch((err) => {
          if (active) setError(err instanceof Error ? err.message : 'Không tải được danh sách câu hỏi.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, query ? 180 : 0);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [subjectSlug, selectedNode, query, typeFilter, cognitiveFilter, onlyFigures, page]);

  const currentSubject = useMemo(
    () => catalog?.subjects.find((s) => s.slug === subjectSlug) ?? null,
    [catalog, subjectSlug],
  );

  const treeByParent = useMemo(() => {
    const map = new Map<string | null, CuratedTreeNode[]>();
    if (!tree) return map;
    for (const node of tree.nodes) {
      if (node.level === 0) continue;
      const pKey = node.level === 1 ? null : node.parentId;
      const arr = map.get(pKey) ?? [];
      arr.push(node);
      map.set(pKey, arr);
    }
    return map;
  }, [tree]);

  const toggleExpand = (id: string) => {
    setExpandedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleBasket = (uid: string) => {
    setBasket((prev) => (prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]));
  };

  const toggleSimilarPreview = async (uid: string) => {
    if (openSimilarUid === uid) {
      setOpenSimilarUid(null);
      return;
    }
    setOpenSimilarUid(uid);
    if (similarMap[uid]) return;
    setSimilarLoadingUid(uid);
    try {
      const res = await fetch(basePath('/api/curated-bank/similar'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ uid, limit: 4 }),
      });
      const data = (await res.json()) as { candidates?: CuratedSimilarCandidate[] };
      setSimilarMap((prev) => ({ ...prev, [uid]: data.candidates ?? [] }));
    } catch {
      setSimilarMap((prev) => ({ ...prev, [uid]: [] }));
    } finally {
      setSimilarLoadingUid(null);
    }
  };

  const openMatrixDialog = () => {
    const l1Nodes = (tree?.nodes ?? []).filter((n) => n.level === 1 && n.questionCount > 0);
    const defaultRows: MatrixRow[] =
      l1Nodes.length > 0
        ? l1Nodes.slice(0, 4).map((n, idx) => ({
            id: `row-${idx}`,
            nodeId: n.id,
            type: idx < 2 ? 'mc' : '',
            cognitive: idx === 0 ? 'nb' : idx === 1 ? 'th' : '',
            count: idx < 2 ? 4 : 2,
          }))
        : [{ id: 'row-0', nodeId: tree?.treeId ?? '', type: 'mc', cognitive: '', count: 10 }];
    setMatrixRows(defaultRows);
    setMatrixTitle(`Đề luyện tập ${currentSubject?.name ?? ''} theo ma trận`);
    setMatrixError('');
    setMatrixOpen(true);
  };

  const applyMatrixPreset = (preset: '15p' | '45p' | '90p') => {
    const l1Nodes = (tree?.nodes ?? []).filter((n) => n.level === 1 && n.questionCount > 0);
    const rootId = tree?.treeId ?? '';
    if (preset === '15p') {
      setMatrixTitle(`Đề kiểm tra nhanh 15 phút ${currentSubject?.name ?? ''}`);
      setMatrixRows([
        { id: 'p-1', nodeId: rootId, type: 'mc', cognitive: 'nb', count: 6 },
        { id: 'p-2', nodeId: rootId, type: 'mc', cognitive: 'th', count: 4 },
      ]);
    } else if (preset === '45p') {
      setMatrixTitle(`Đề kiểm tra 45 phút ${currentSubject?.name ?? ''}`);
      setMatrixRows([
        { id: 'p-1', nodeId: l1Nodes[0]?.id ?? rootId, type: 'mc', cognitive: 'nb', count: 6 },
        { id: 'p-2', nodeId: l1Nodes[1]?.id ?? rootId, type: 'mc', cognitive: 'th', count: 6 },
        { id: 'p-3', nodeId: l1Nodes[2]?.id ?? rootId, type: 'essay', cognitive: 'vd', count: 3 },
      ]);
    } else {
      setMatrixTitle(`Đề ôn tập tổng hợp 90 phút ${currentSubject?.name ?? ''}`);
      setMatrixRows([
        { id: 'p-1', nodeId: rootId, type: 'mc', cognitive: 'nb', count: 8 },
        { id: 'p-2', nodeId: rootId, type: 'mc', cognitive: 'th', count: 4 },
        { id: 'p-3', nodeId: rootId, type: 'ds', cognitive: '', count: 2 },
        { id: 'p-4', nodeId: rootId, type: 'essay', cognitive: 'vd', count: 4 },
      ]);
    }
  };

  const handleGenerateMatrixExam = async () => {
    if (matrixBusy) return;
    const valid = matrixRows.filter((r) => r.count > 0);
    if (!valid.length) return;
    setMatrixBusy(true);
    setMatrixError('');
    try {
      const res = await fetch(basePath('/api/curated-bank/matrix-generate'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          subjectSlug,
          title: matrixTitle.trim() || undefined,
          selections: valid.map((r) => ({
            nodeId: r.nodeId,
            type: r.type || undefined,
            cognitive: r.cognitive || undefined,
            count: r.count,
          })),
        }),
      });
      const data = (await res.json()) as { docId?: string; error?: string };
      if (!res.ok || !data.docId) {
        throw new Error(data.error || 'Không tạo được đề từ ma trận này.');
      }
      await refreshDocs();
      setMatrixOpen(false);
      router.push(`/doc/${data.docId}`);
    } catch (err) {
      setMatrixError(err instanceof Error ? err.message : 'Không tạo được đề.');
    } finally {
      setMatrixBusy(false);
    }
  };

  const handleCreateExamFromBasket = async () => {
    if (!basket.length || creatingExam) return;
    setCreatingExam(true);
    setError('');
    try {
      const res = await fetch(basePath('/api/curated-bank/matrix-generate'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          subjectSlug,
          title: basketTitle.trim() || `Đề ghép ${basket.length} câu — ${currentSubject?.name ?? ''}`,
          questionUids: basket,
        }),
      });
      const data = (await res.json()) as { docId?: string; error?: string };
      if (!res.ok || !data.docId) throw new Error(data.error || 'Không tạo được đề từ giỏ câu.');
      await refreshDocs();
      router.push(`/doc/${data.docId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tạo được đề.');
      setCreatingExam(false);
    }
  };

  const renderTreeBranch = (parentId: string | null, depth = 0): React.ReactNode => {
    const items = treeByParent.get(parentId) ?? [];
    if (!items.length) return null;
    return items.map((node) => {
      const children = treeByParent.get(node.id) ?? [];
      const hasChildren = children.length > 0;
      const expanded = expandedNodes.has(node.id);
      const active = selectedNode === node.id;
      return (
        <div key={node.id}>
          <div
            className={cn(
              'flex items-center gap-1 rounded-md px-1.5 py-1 text-xs transition-colors',
              active ? 'bg-accent-soft font-semibold text-accent' : 'text-ink-2 hover:bg-surface-2',
            )}
            style={{ paddingLeft: `${depth * 12 + 6}px` }}
          >
            {hasChildren ? (
              <button
                type="button"
                aria-label={expanded ? 'Thu gọn nhánh' : 'Mở nhánh'}
                onClick={() => toggleExpand(node.id)}
                className="grid size-4 shrink-0 place-items-center text-ink-4 hover:text-ink"
              >
                {expanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
              </button>
            ) : (
              <span className="size-4 shrink-0" />
            )}
            <button
              type="button"
              onClick={() => {
                setSelectedNode(active ? '' : node.id);
                setPage(1);
              }}
              className="flex min-w-0 flex-1 items-center justify-between gap-1.5 text-left"
            >
              <span className="truncate">{node.name}</span>
              <span className="shrink-0 text-[10.5px] text-ink-4 tabular-nums">{node.questionCount}</span>
            </button>
          </div>
          {hasChildren && expanded ? renderTreeBranch(node.id, depth + 1) : null}
        </div>
      );
    });
  };

  const subjectGroups = useMemo(() => {
    const all = catalog?.subjects ?? [];
    const groups: Array<{ label: string; items: typeof all }> = [
      { label: 'Lớp 9', items: all.filter((s) => s.grade === 9) },
      { label: 'Lớp 8', items: all.filter((s) => s.grade === 8) },
      { label: 'Lớp 7', items: all.filter((s) => s.grade === 7) },
      { label: 'Lớp 6', items: all.filter((s) => s.grade === 6) },
      { label: 'Tiểu học (Lớp 1–5)', items: all.filter((s) => typeof s.grade === 'number' && s.grade >= 1 && s.grade <= 5) },
      { label: 'Đại học — CNTT', items: all.filter((s) => s.slug.startsWith('cs_')) },
      { label: 'Đại học — Kinh tế & Quản trị', items: all.filter((s) => s.slug.startsWith('biz_')) },
    ];
    return groups.filter((g) => g.items.length > 0);
  }, [catalog]);
  const matrixTotal = matrixRows.reduce((sum, r) => sum + r.count, 0);
  const totalPages = Math.max(1, Math.ceil(total / 18));

  if (catalog && !catalog.available) {
    return (
      <div className="rounded-lg border border-dashed border-line-strong bg-surface p-8 text-center text-sm text-ink-3">
        Kho hệ thống chưa được nạp dữ liệu. Chạy <code>node scripts/ingest-curated-bank.mjs</code> để nạp 35.000+ câu hỏi.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Subject Selector + Instant Matrix CTA Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface p-3.5 shadow-[var(--shadow-xs)]">
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 text-xs font-medium text-ink-2">
            <span>Môn học:</span>
            <select
              aria-label="Chọn môn trong kho hệ thống"
              value={subjectSlug}
              onChange={(e) => setSubjectSlug(e.target.value)}
              className="h-8.5 rounded-md border border-line-strong bg-surface px-2.5 text-sm font-semibold text-ink outline-none focus:border-accent"
            >
              {subjectGroups.map((grp) => (
                <optgroup key={grp.label} label={`${grp.label} (${grp.items.length} môn)`}>
                  {grp.items.map((s) => (
                    <option key={s.slug} value={s.slug}>
                      {s.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          {catalog ? (
            <span className="hidden text-xs text-ink-3 md:inline">
              {catalog.stats.subjectCount} môn học (Lớp 1–9 &amp; Đại học) · hỗ trợ đổi câu tức thì
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={openMatrixDialog}
          className="inline-flex h-8.5 items-center gap-1.5 rounded-md bg-accent px-3.5 text-xs font-semibold text-white transition-colors hover:bg-accent-hover"
        >
          <Zap className="size-3.5" aria-hidden />
          Tạo đề theo Ma trận (tức thì)
        </button>
      </div>

      {error ? (
        <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger">
          {error}
        </p>
      ) : null}

      <div className="grid items-start gap-4 lg:grid-cols-[270px_minmax(0,1fr)]">
        {/* Left: 3-Level Knowledge Tree */}
        <aside className="max-h-[68vh] overflow-y-auto rounded-lg border border-line bg-surface p-3 shadow-[var(--shadow-xs)]">
          <div className="mb-2 flex items-center justify-between px-1.5">
            <h2 className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-ink-4 uppercase">
              <Layers className="size-3.5 text-accent" /> Cây kiến thức
            </h2>
            {selectedNode ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedNode('');
                  setPage(1);
                }}
                className="text-[11px] font-medium text-accent hover:underline"
              >
                Tất cả
              </button>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedNode('');
              setPage(1);
            }}
            className={cn(
              'mb-1 flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs font-medium',
              !selectedNode ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-surface-2',
            )}
          >
            <span>Tất cả {currentSubject?.name ?? ''}</span>
            <span className="text-[11px] tabular-nums">{currentSubject?.questionCount ?? 0}</span>
          </button>

          <div className="space-y-0.5">{renderTreeBranch(null, 0)}</div>
        </aside>

        {/* Right: Filters + Paginated Question List */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface p-2.5 shadow-[var(--shadow-xs)]">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-4" />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Tìm từ khoá, công thức, chủ đề…"
                className="h-8 w-full rounded-md border border-line bg-surface-2 pr-2.5 pl-8 text-xs text-ink outline-none placeholder:text-ink-4 focus:border-accent focus:bg-surface"
              />
            </div>

            <select
              aria-label="Lọc theo dạng câu"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-md border border-line bg-surface-2 px-2 text-xs text-ink outline-none focus:border-accent"
            >
              <option value="">Mọi dạng câu</option>
              <option value="mc">Trắc nghiệm</option>
              <option value="ds">Đúng / Sai</option>
              <option value="p3">Trả lời ngắn</option>
              <option value="essay">Tự luận</option>
            </select>

            <select
              aria-label="Lọc theo mức độ nhận thức"
              value={cognitiveFilter}
              onChange={(e) => {
                setCognitiveFilter(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-md border border-line bg-surface-2 px-2 text-xs text-ink outline-none focus:border-accent"
            >
              <option value="">Mọi mức độ</option>
              <option value="nb">Nhận biết</option>
              <option value="th">Thông hiểu</option>
              <option value="vd">Vận dụng</option>
              <option value="vdc">Vận dụng cao</option>
            </select>

            <button
              type="button"
              aria-pressed={onlyFigures}
              onClick={() => {
                setOnlyFigures((v) => !v);
                setPage(1);
              }}
              className={cn(
                'inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors',
                onlyFigures
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-line bg-surface-2 text-ink-2 hover:text-ink',
              )}
            >
              <ImageIcon className="size-3.5" /> Có hình
            </button>

            <span className="ml-auto text-xs font-medium text-ink-3 tabular-nums">
              {total.toLocaleString('vi-VN')} câu
            </span>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-lg border border-line bg-surface py-16 text-sm text-ink-3">
              <Loader2 className="size-4 animate-spin text-accent" /> Đang tải câu hỏi…
            </div>
          ) : questions.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line-strong bg-surface py-12 text-center text-sm text-ink-3">
              Không tìm thấy câu hỏi phù hợp bộ lọc hiện tại.
            </div>
          ) : (
            <div className="space-y-2.5">
              {questions.map((q) => {
                const inBasket = basket.includes(q.uid);
                const isSimOpen = openSimilarUid === q.uid;
                const simList = similarMap[q.uid] ?? [];
                return (
                  <article
                    key={q.uid}
                    className={cn(
                      'rounded-lg border bg-surface p-3.5 transition-colors',
                      inBasket ? 'border-accent bg-accent-soft/20' : 'border-line hover:border-line-strong',
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="rounded-sm bg-surface-3 px-1.5 py-0.5 font-medium text-ink">
                          {curatedTypeLabel(q.type)}
                        </span>
                        {q.cognitive ? (
                          <span className="rounded-sm bg-accent-soft px-1.5 py-0.5 font-medium text-accent">
                            {cognitiveLabel(q.cognitive)}
                          </span>
                        ) : null}
                        {q.primaryNodeName ? (
                          <span className="max-w-[320px] truncate rounded-sm bg-surface-2 px-1.5 py-0.5 text-ink-3">
                            {q.primaryNodeName}
                          </span>
                        ) : null}
                        {q.answer ? (
                          <span className="rounded-sm bg-ok-soft px-1.5 py-0.5 font-medium text-ok">
                            Có đáp án
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {q.similarCount > 0 ? (
                          <button
                            type="button"
                            onClick={() => void toggleSimilarPreview(q.uid)}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-surface-2 px-2 text-[11.5px] font-medium text-ink-2 hover:border-accent hover:text-accent"
                          >
                            <RefreshCw className="size-3" />
                            Tương tự ({q.similarCount})
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => toggleBasket(q.uid)}
                          className={cn(
                            'inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11.5px] font-semibold transition-colors',
                            inBasket
                              ? 'bg-accent text-white hover:bg-accent-hover'
                              : 'border border-line-strong bg-surface text-ink hover:bg-surface-2',
                          )}
                        >
                          {inBasket ? <Check className="size-3" /> : <Plus className="size-3" />}
                          {inBasket ? 'Đã chọn' : 'Chọn ghép đề'}
                        </button>
                      </div>
                    </div>

                    {q.context ? (
                      <p className="mt-2 rounded-md border-l-2 border-line-strong bg-surface-2 px-2.5 py-1.5 text-xs leading-relaxed text-ink-2">
                        <MathText text={q.context.slice(0, 320)} />
                        {q.context.length > 320 ? '…' : ''}
                      </p>
                    ) : null}

                    <p className="mt-2 text-[13.5px] leading-relaxed text-ink">
                      <MathText text={q.stem} />
                    </p>

                    {q.figureUrl ? (
                      <div className="mt-2 flex justify-center rounded-md border border-line bg-surface-2 p-2">
                        <img
                          src={basePath(q.figureUrl)}
                          alt="Hình minh hoạ câu hỏi"
                          loading="lazy"
                          className="max-h-40 w-auto object-contain"
                        />
                      </div>
                    ) : null}

                    {q.options && q.options.length > 0 ? (
                      <div className="mt-2 grid grid-cols-1 gap-1 text-xs text-ink-2 sm:grid-cols-2">
                        {q.options.slice(0, 4).map((opt, idx) => (
                          <div key={idx} className="rounded-sm bg-surface-2 px-2 py-1">
                            <b className="mr-1 text-ink">{['A', 'B', 'C', 'D'][idx]}.</b>
                            <MathText text={opt.replace(/^[A-Da-d][.)]\s*/, '')} />
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {q.subQuestions && q.subQuestions.length > 0 ? (
                      <ul className="mt-2 space-y-1 pl-3 text-xs text-ink-2">
                        {q.subQuestions.map((sub, idx) => (
                          <li key={idx}>
                            <MathText text={sub} />
                          </li>
                        ))}
                      </ul>
                    ) : null}

                    {/* Inline Instant Similar Drawer */}
                    {isSimOpen ? (
                      <div className="mt-3 rounded-md border border-line-strong bg-surface-2 p-3">
                        <p className="mb-2 flex items-center gap-1.5 text-[11.5px] font-semibold text-ink">
                          <Sparkles className="size-3 text-accent" /> Câu hỏi tương tự cùng nhánh kiến thức (0ms, không cần AI)
                        </p>
                        {similarLoadingUid === q.uid ? (
                          <p className="flex items-center gap-1.5 py-2 text-xs text-ink-3">
                            <Loader2 className="size-3.5 animate-spin" /> Đang tìm câu tương tự…
                          </p>
                        ) : simList.length === 0 ? (
                          <p className="text-xs text-ink-3">Chưa có câu thay thế phù hợp.</p>
                        ) : (
                          <div className="space-y-2">
                            {simList.map((cand) => {
                              const candPicked = basket.includes(cand.uid);
                              return (
                                <div
                                  key={cand.uid}
                                  className="flex items-start justify-between gap-2 rounded-md border border-line bg-surface p-2 text-xs"
                                >
                                  <div className="min-w-0 flex-1">
                                    <span className="mr-1.5 rounded-sm bg-accent-soft px-1 py-0.2 text-[10px] font-semibold text-accent">
                                      {cand.matchTier === 'L3-exact' ? 'Cùng dạng bài' : 'Cùng chủ đề'}
                                    </span>
                                    <MathText text={cand.stem.slice(0, 180)} className="text-ink" />
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => toggleBasket(cand.uid)}
                                    className="shrink-0 rounded-sm border border-line px-2 py-1 text-[11px] font-medium text-ink-2 hover:border-accent hover:text-accent"
                                  >
                                    {candPicked ? '✓ Đã chọn' : '+ Chọn'}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : null}
                  </article>
                );
              })}

              {/* Pagination */}
              {totalPages > 1 ? (
                <div className="flex items-center justify-between pt-2 text-xs text-ink-3">
                  <span>
                    Trang {page} / {totalPages}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="h-8 rounded-md border border-line bg-surface px-3 font-medium text-ink disabled:opacity-40"
                    >
                      Trang trước
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="h-8 rounded-md border border-line bg-surface px-3 font-medium text-ink disabled:opacity-40"
                    >
                      Trang sau
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>

      {/* Sticky Basket Bar */}
      {basket.length > 0 ? (
        <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent bg-surface p-3 shadow-[var(--shadow-lg)]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent tabular-nums">
              Đã chọn {basket.length} câu
            </span>
            <input
              value={basketTitle}
              onChange={(e) => setBasketTitle(e.target.value)}
              placeholder={`Tên đề (VD: Đề kiểm tra ${currentSubject?.name ?? ''})…`}
              className="h-8 w-64 rounded-md border border-line bg-surface-2 px-2.5 text-xs text-ink outline-none focus:border-accent focus:bg-surface"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBasket([])}
              className="h-8 rounded-md border border-line px-3 text-xs font-medium text-ink-2 hover:bg-surface-2"
            >
              Bỏ chọn
            </button>
            <button
              type="button"
              disabled={creatingExam}
              onClick={() => void handleCreateExamFromBasket()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3.5 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
            >
              {creatingExam ? <Loader2 className="size-3.5 animate-spin" /> : <Zap className="size-3.5" />}
              Tạo đề &amp; mở trình soạn →
            </button>
          </div>
        </div>
      ) : null}

      {/* Matrix Generator Dialog */}
      <Dialog
        open={matrixOpen}
        onClose={() => setMatrixOpen(false)}
        labelledBy="matrix-gen-title"
        className="max-w-2xl p-5"
      >
        <h2 id="matrix-gen-title" className="flex items-center gap-2 text-base font-semibold text-ink">
          <Zap className="size-4 text-accent" /> Tạo đề tức thì theo Ma trận — {currentSubject?.name}
        </h2>
        <p className="mt-1 text-xs text-ink-3">
          Rút ngẫu nhiên câu hỏi từ cây kiến thức chuẩn (không cần chờ AI). Vào trình soạn vẫn đổi từng câu tương tự trong chớp mắt.
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11.5px] text-ink-3">Mẫu nhanh:</span>
          <button
            type="button"
            onClick={() => applyMatrixPreset('15p')}
            className="rounded-md border border-line bg-surface-2 px-2.5 py-1 text-xs font-medium text-ink-2 hover:border-accent hover:text-accent"
          >
            Kiểm tra 15p (10 câu)
          </button>
          <button
            type="button"
            onClick={() => applyMatrixPreset('45p')}
            className="rounded-md border border-line bg-surface-2 px-2.5 py-1 text-xs font-medium text-ink-2 hover:border-accent hover:text-accent"
          >
            Giữa kì 45p (15 câu)
          </button>
          <button
            type="button"
            onClick={() => applyMatrixPreset('90p')}
            className="rounded-md border border-line bg-surface-2 px-2.5 py-1 text-xs font-medium text-ink-2 hover:border-accent hover:text-accent"
          >
            Tổng hợp 90p (18 câu)
          </button>
        </div>

        <label className="mt-3 block">
          <span className="mb-1 block text-xs font-medium text-ink-2">Tên đề thi</span>
          <input
            value={matrixTitle}
            onChange={(e) => setMatrixTitle(e.target.value)}
            className="h-9 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-accent"
          />
        </label>

        <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
          {matrixRows.map((row) => (
            <div key={row.id} className="grid grid-cols-[1fr_110px_100px_72px_28px] items-center gap-1.5">
              <select
                value={row.nodeId}
                onChange={(e) =>
                  setMatrixRows((prev) =>
                    prev.map((r) => (r.id === row.id ? { ...r, nodeId: e.target.value } : r)),
                  )
                }
                className="h-8 rounded-md border border-line bg-surface px-2 text-xs text-ink"
              >
                <option value={tree?.treeId ?? ''}>Toàn bộ {currentSubject?.name}</option>
                {(tree?.nodes ?? [])
                  .filter((n) => n.level >= 1 && n.level <= 2 && n.questionCount > 0)
                  .map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.level === 2 ? '↳ ' : ''}
                      {n.name} ({n.questionCount})
                    </option>
                  ))}
              </select>

              <select
                value={row.type}
                onChange={(e) =>
                  setMatrixRows((prev) =>
                    prev.map((r) =>
                      r.id === row.id ? { ...r, type: e.target.value as CuratedQuestionType | '' } : r,
                    ),
                  )
                }
                className="h-8 rounded-md border border-line bg-surface px-1.5 text-xs text-ink"
              >
                <option value="">Mọi dạng</option>
                <option value="mc">Trắc nghiệm</option>
                <option value="ds">Đúng/Sai</option>
                <option value="p3">Trả lời ngắn</option>
                <option value="essay">Tự luận</option>
              </select>

              <select
                value={row.cognitive}
                onChange={(e) =>
                  setMatrixRows((prev) =>
                    prev.map((r) => (r.id === row.id ? { ...r, cognitive: e.target.value } : r)),
                  )
                }
                className="h-8 rounded-md border border-line bg-surface px-1.5 text-xs text-ink"
              >
                <option value="">Mọi mức</option>
                <option value="nb">Nhận biết</option>
                <option value="th">Thông hiểu</option>
                <option value="vd">Vận dụng</option>
                <option value="vdc">VD cao</option>
              </select>

              <input
                type="number"
                min={0}
                max={30}
                value={row.count}
                onChange={(e) =>
                  setMatrixRows((prev) =>
                    prev.map((r) =>
                      r.id === row.id ? { ...r, count: Math.max(0, Math.min(30, Number(e.target.value) || 0)) } : r,
                    ),
                  )
                }
                className="h-8 rounded-md border border-line bg-surface px-2 text-center text-xs font-semibold text-ink tabular-nums"
              />

              <button
                type="button"
                aria-label="Xoá dòng ma trận"
                onClick={() => setMatrixRows((prev) => prev.filter((r) => r.id !== row.id))}
                className="grid size-7 place-items-center rounded-sm text-ink-4 hover:bg-surface-3 hover:text-danger"
              >
                ×
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            setMatrixRows((prev) => [
              ...prev,
              { id: `row-${Date.now()}`, nodeId: tree?.treeId ?? '', type: '', cognitive: '', count: 2 },
            ])
          }
          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
        >
          <Plus className="size-3.5" /> Thêm dòng ma trận
        </button>

        {matrixError ? (
          <p role="alert" className="mt-2 rounded-md bg-danger-soft px-2.5 py-1.5 text-xs text-danger">
            {matrixError}
          </p>
        ) : null}

        <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
          <span className="text-xs font-medium text-ink-2">
            Tổng dự kiến: <strong className="text-ink tabular-nums">{matrixTotal} câu</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMatrixOpen(false)}
              className="h-8.5 rounded-md border border-line px-3 text-xs font-medium text-ink-2 hover:bg-surface-2"
            >
              Huỷ
            </button>
            <button
              type="button"
              disabled={matrixBusy || matrixTotal <= 0}
              onClick={() => void handleGenerateMatrixExam()}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-md bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
            >
              {matrixBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Zap className="size-3.5" />}
              Tạo đề ngay ({matrixTotal} câu)
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
