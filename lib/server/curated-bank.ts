import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type {
  CuratedCatalog,
  CuratedQuestion,
  CuratedQuestionType,
  CuratedSimilarCandidate,
  CuratedSimilarEntry,
  CuratedSubjectTree,
} from '@/lib/curated-bank/types';
import { renderCuratedQuestionHtml } from '@/lib/curated-bank/render';
import { createDocumentPair } from './documents-store';
import type { ExamDoc } from '@/lib/docs-store';
import type { AnswerKeyQuestion } from '@/lib/grading/rubric';
import { examContentHash } from '@/lib/exam-revision';

const DATA_ROOT = path.resolve(process.cwd(), '.data', 'curated-bank');

type IndexedQuestion = CuratedQuestion & {
  _search: string;
  _tokens: Set<string>;
};

type SubjectShard = {
  questions: IndexedQuestion[];
  byUid: Map<string, IndexedQuestion>;
  byBundle: Map<string, IndexedQuestion[]>;
};

type SimShard = {
  byQuestion: Record<string, CuratedSimilarEntry[]>;
  byBundle: Record<string, Array<{ bundleId: string; primaryNode: string | null; matchTier: string; score: number }>>;
};

const STOP_WORDS = new Set([
  'cau', 'bai', 'cho', 'cua', 'cac', 'la', 'va', 'co', 'trong', 'sau', 'day', 'nao',
  'duoc', 'mot', 'hai', 'khi', 'tai', 'voi', 'bang', 'tinh', 'tim', 'biet', 'gia', 'tri',
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were', 'have', 'has',
  'phan', 'diem', 'tra', 'loi', 'chon', 'dap', 'phuong', 'dung', 'sai', 'khong', 'nhung',
]);

function normalizeVi(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/<[^>]+>/g, ' ')
    .replace(/\\(?:frac|dfrac|tfrac|sqrt|left|right|text|mathrm|mathbf|begin|end)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(norm: string): Set<string> {
  const out = new Set<string>();
  for (const tok of norm.split(' ')) {
    if (tok.length >= 2 && !STOP_WORDS.has(tok)) out.add(tok);
  }
  return out;
}

function stripInternal(q: IndexedQuestion): CuratedQuestion {
  const { _search: _s, _tokens: _t, ...pub } = q;
  return pub;
}

let catalogCache: CuratedCatalog | null = null;
let treesCache: Record<string, CuratedSubjectTree> | null = null;
const subjectCache = new Map<string, SubjectShard>();
const simCache = new Map<string, SimShard>();

export function getCuratedCatalog(): CuratedCatalog {
  if (catalogCache) return catalogCache;
  const p = path.join(DATA_ROOT, 'catalog.json');
  if (!fs.existsSync(p)) {
    return {
      generatedAt: '',
      available: false,
      stats: { subjectCount: 0, questionCount: 0, treeNodeCount: 0, l3NodeCount: 0, bundleCount: 0, figureCount: 0 },
      subjects: [],
    };
  }
  catalogCache = JSON.parse(fs.readFileSync(p, 'utf8')) as CuratedCatalog;
  return catalogCache;
}

export function getCuratedTrees(): Record<string, CuratedSubjectTree> {
  if (treesCache) return treesCache;
  const p = path.join(DATA_ROOT, 'trees.json');
  if (!fs.existsSync(p)) return {};
  treesCache = JSON.parse(fs.readFileSync(p, 'utf8')) as Record<string, CuratedSubjectTree>;
  return treesCache;
}

export function getSubjectTree(slug: string): CuratedSubjectTree | null {
  return getCuratedTrees()[slug] ?? null;
}

function loadSubjectShard(slug: string): SubjectShard | null {
  const existing = subjectCache.get(slug);
  if (existing) return existing;
  if (!/^[a-z0-9_-]+$/i.test(slug)) return null;
  const p = path.join(DATA_ROOT, 'subjects', `${slug}.json`);
  if (!fs.existsSync(p)) return null;

  const raw = JSON.parse(fs.readFileSync(p, 'utf8')) as CuratedQuestion[];
  const questions: IndexedQuestion[] = [];
  const byUid = new Map<string, IndexedQuestion>();
  const byBundle = new Map<string, IndexedQuestion[]>();

  for (const q of raw) {
    const searchRaw = [
      q.stem,
      q.context ?? '',
      q.options?.join(' ') ?? '',
      q.subQuestions?.join(' ') ?? '',
      q.primaryNodeName ?? '',
      q.level2NodeName ?? '',
      q.level1NodeName ?? '',
    ].join(' ');
    const norm = normalizeVi(searchRaw);
    const iq: IndexedQuestion = {
      ...q,
      _search: norm,
      _tokens: tokenize(norm),
    };
    questions.push(iq);
    byUid.set(q.uid, iq);
    if (q.bundleId) {
      const arr = byBundle.get(q.bundleId) ?? [];
      arr.push(iq);
      byBundle.set(q.bundleId, arr);
    }
  }

  const shard: SubjectShard = { questions, byUid, byBundle };
  subjectCache.set(slug, shard);
  return shard;
}

function loadSimShard(slug: string): SimShard {
  const existing = simCache.get(slug);
  if (existing) return existing;
  if (!/^[a-z0-9_-]+$/i.test(slug)) return { byQuestion: {}, byBundle: {} };
  const p = path.join(DATA_ROOT, 'similarity', `${slug}.json`);
  if (!fs.existsSync(p)) return { byQuestion: {}, byBundle: {} };
  const parsed = JSON.parse(fs.readFileSync(p, 'utf8')) as SimShard;
  simCache.set(slug, parsed);
  return parsed;
}

export function queryCuratedQuestions(params: {
  subject: string;
  node?: string;
  q?: string;
  type?: string;
  cognitive?: string;
  difficulty?: number | null;
  hasFigure?: boolean;
  page?: number;
  pageSize?: number;
}): { total: number; page: number; pageSize: number; items: CuratedQuestion[] } {
  const shard = loadSubjectShard(params.subject);
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, params.pageSize ?? 20));
  if (!shard) return { total: 0, page, pageSize, items: [] };

  const nodeId = params.node?.trim() || '';
  const type = params.type?.trim() || '';
  const cognitive = params.cognitive?.trim().toLowerCase() || '';
  const diff = typeof params.difficulty === 'number' && params.difficulty >= 1 ? params.difficulty : null;
  const queryNorm = params.q?.trim() ? normalizeVi(params.q) : '';
  const queryParts = queryNorm ? queryNorm.split(' ').filter(Boolean) : [];

  const matched: IndexedQuestion[] = [];
  for (const item of shard.questions) {
    if (nodeId && item.primaryNode !== nodeId && item.level2Node !== nodeId && item.level1Node !== nodeId) {
      // Allow treeId root to match all
      const tree = getSubjectTree(params.subject);
      if (!tree || tree.treeId !== nodeId) continue;
    }
    if (type && item.type !== type) continue;
    if (cognitive && (item.cognitive ?? '').toLowerCase() !== cognitive) continue;
    if (diff !== null && item.difficulty !== diff) continue;
    if (params.hasFigure && !item.figureUrl) continue;
    if (queryParts.length > 0 && !queryParts.every((part) => item._search.includes(part))) continue;
    matched.push(item);
  }

  const start = (page - 1) * pageSize;
  return {
    total: matched.length,
    page,
    pageSize,
    items: matched.slice(start, start + pageSize).map(stripInternal),
  };
}

function inferSubjectSlugs(input: {
  subjectHint?: string;
  gradeHint?: number | null;
  docTitle?: string;
  text?: string;
}): string[] {
  const catalog = getCuratedCatalog();
  if (!catalog.available) return [];

  const direct = input.subjectHint?.trim().toLowerCase() ?? '';
  if (direct && catalog.subjects.some((s) => s.slug === direct)) {
    return [direct];
  }

  const combined = normalizeVi(`${input.subjectHint ?? ''} ${input.docTitle ?? ''} ${input.text ?? ''}`);
  const grade =
    typeof input.gradeHint === 'number' && input.gradeHint >= 1 && input.gradeHint <= 9
      ? input.gradeHint
      : /\blop\s*([1-9])\b/.test(normalizeVi(input.docTitle ?? ''))
        ? Number(RegExp.$1)
        : 9;

  const primaryOrder = [grade, 9, 8, 7, 6, 5, 4, 3, 2, 1].filter((v, idx, arr) => arr.indexOf(v) === idx);

  const subjectKeyMap: Array<{ re: RegExp; prefix: string }> = [
    { re: /\btoan\b|phuong trinh|ham so|parabol|duong tron|tam giac|can bac|he phuong trinh|da thuc|hang dang thuc|sqrt|dfrac/, prefix: 'toan' },
    { re: /\btieng anh\b|\benglish\b|choose the|underline|pronunciation|passage|grammar|word whose|complete the sentence/, prefix: 'anh' },
    { re: /\bngu van\b|doan trich|tac gia|bien phap tu tu|nghi luan|doc hieu|bai tho|nhan vat/, prefix: 'van' },
    { re: /\btieng viet\b/, prefix: 'tv' },
    { re: /\bvat li\b|\bvat ly\b|dien tro|dinh luat om|cong suat dien|thau kinh|khuc xa|ap suat|khoi luong rieng/, prefix: 'li' },
    { re: /\bhoa hoc\b|axit|acid|bazo|base|muoi|kim loai|phi kim|phan ung hoa hoc|este|ester|ruou etylic|mol\b|hcl|naoh/, prefix: 'hoa' },
    { re: /\bsinh hoc\b|nhiem sac the|di truyen|gen\b|dna|arn|rna|te bao|nguyen phan|giam phan|he tuan hoan/, prefix: 'sinh' },
    { re: /\bkhtn\b|khoa hoc tu nhien/, prefix: 'khtn' },
    { re: /\bkhoa hoc\b/, prefix: 'kh' },
    { re: /\bcong nghe\b/, prefix: 'cn' },
    { re: /\blich su va dia li\b/, prefix: 'sudia' },
    { re: /\blich su\b|cach mang|khang chien|chien tranh|the chien|asean|lien hop quoc|nha nguyen|phap thuoc/, prefix: 'su' },
    { re: /\bdia li\b|\bdia ly\b|dong bang|khi hau|dan so|cong nghiep|nong nghiep|vung kinh te|song hong|cuu long/, prefix: 'dia' },
    { re: /\bgdcd\b|giao duc cong dan|phap luat|truyen thong|bao luc hoc duong|quyen lao dong|vi pham/, prefix: 'gdcd' },
    { re: /\btin hoc\b|thuat toan|python|excel|bang tinh|phan mem|mang may tinh|scratch|so do khoi/, prefix: 'tin' },
  ];

  // Check explicit subjectId from app's SUBJECTS
  const bySubjectId = catalog.subjects.filter((s) => s.subjectId === direct);
  if (bySubjectId.length > 0) {
    return bySubjectId
      .sort((a, b) => (a.grade === grade ? -1 : b.grade === grade ? 1 : 0))
      .map((s) => s.slug);
  }

  for (const rule of subjectKeyMap) {
    if (rule.re.test(combined)) {
      const slugs = primaryOrder
        .map((g) => `${rule.prefix}${g}`)
        .filter((sl) => catalog.subjects.some((s) => s.slug === sl));
      if (rule.prefix === 'li' || rule.prefix === 'hoa' || rule.prefix === 'sinh') {
        for (const g of primaryOrder) {
          const khtn = `khtn${g}`;
          if (catalog.subjects.some((s) => s.slug === khtn)) slugs.push(khtn);
        }
      }
      if (slugs.length) return slugs;
    }
  }

  // Fallback: check top core subjects
  return primaryOrder.flatMap((g) => [`toan${g}`, `anh${g}`, `khtn${g}`]).filter((sl) =>
    catalog.subjects.some((s) => s.slug === sl),
  );
}

function detectQuestionType(text: string): CuratedQuestionType | null {
  if (/(?:^|\n|\s)A\.\s.+\sB\.\s.+C\.\s/i.test(text) || /\bA\.\s/.test(text) && /\bD\.\s/.test(text)) {
    return 'mc';
  }
  if (/(?:^|\n)\s*a\)\s.+\n\s*b\)\s/i.test(text)) return 'ds';
  return null;
}

export function findSimilarCuratedQuestions(input: {
  uid?: string;
  text?: string;
  subjectHint?: string;
  gradeHint?: number | null;
  docTitle?: string;
  type?: CuratedQuestionType | null;
  difficultyMode?: 'same' | 'easier' | 'harder' | 'any';
  excludeUids?: string[];
  limit?: number;
}): {
  mode: 'index' | 'semantic-local';
  sourceNodeName: string | null;
  sourceSubjectSlug: string | null;
  sourceQuestion: CuratedQuestion | null;
  candidates: CuratedSimilarCandidate[];
} {
  const limit = Math.min(12, Math.max(1, input.limit ?? 6));
  const exclude = new Set(input.excludeUids ?? []);
  const diffMode = input.difficultyMode ?? 'same';

  // PATH 1: Instant O(1) lookup via precomputed similarity-index.json
  if (input.uid) {
    exclude.add(input.uid);
    const slug = input.uid.split(':')[0] ?? '';
    const shard = loadSubjectShard(slug);
    const sourceQ = shard?.byUid.get(input.uid) ?? null;

    if (shard && sourceQ) {
      const simShard = loadSimShard(slug);
      const rawEntries = simShard.byQuestion[input.uid] ?? [];
      const candidates: CuratedSimilarCandidate[] = [];

      const acceptByDifficulty = (candDiff: number | null) => {
        if (diffMode === 'any' || sourceQ.difficulty === null || candDiff === null) return true;
        if (diffMode === 'easier') return candDiff < sourceQ.difficulty;
        if (diffMode === 'harder') return candDiff > sourceQ.difficulty;
        return Math.abs(candDiff - sourceQ.difficulty) <= 1;
      };

      for (const entry of rawEntries) {
        if (exclude.has(entry.uid)) continue;
        const cand = shard.byUid.get(entry.uid);
        if (!cand) continue;
        if (cand.needsFigure && !cand.figureUrl) continue;
        if (input.type && cand.type !== input.type) continue;
        if (!acceptByDifficulty(cand.difficulty)) continue;
        candidates.push({
          ...stripInternal(cand),
          matchTier: entry.matchTier,
          score: entry.score,
          reason: entry.matchTier === 'L3-exact' ? 'Cùng dạng bài & chủ đề' : 'Cùng chương / chủ đề',
        });
        if (candidates.length >= limit) break;
      }

      // If difficulty filter was strict (e.g. 'easier' or 'harder') and yielded few results, pull directly from same L3/L2 node
      if (candidates.length < limit && (sourceQ.primaryNode || sourceQ.level2Node)) {
        const picked = new Set(candidates.map((c) => c.uid));
        for (const cand of shard.questions) {
          if (exclude.has(cand.uid) || picked.has(cand.uid)) continue;
          if (cand.needsFigure && !cand.figureUrl) continue;
          if (cand.type !== (input.type ?? sourceQ.type)) continue;
          const sameL3 = sourceQ.primaryNode && cand.primaryNode === sourceQ.primaryNode;
          const sameL2 = sourceQ.level2Node && cand.level2Node === sourceQ.level2Node;
          if (!sameL3 && !sameL2) continue;
          if (!acceptByDifficulty(cand.difficulty)) continue;
          candidates.push({
            ...stripInternal(cand),
            matchTier: sameL3 ? 'L3-exact' : 'L2-fallback',
            score: sameL3 ? 0.72 : 0.45,
            reason:
              diffMode === 'easier'
                ? 'Câu dễ hơn cùng chủ đề'
                : diffMode === 'harder'
                  ? 'Câu nâng cao hơn cùng chủ đề'
                  : sameL3
                    ? 'Cùng dạng bài'
                    : 'Cùng chủ đề',
          });
          picked.add(cand.uid);
          if (candidates.length >= limit) break;
        }
      }

      return {
        mode: 'index',
        sourceNodeName: sourceQ.primaryNodeName ?? sourceQ.level2NodeName ?? null,
        sourceSubjectSlug: slug,
        sourceQuestion: stripInternal(sourceQ),
        candidates,
      };
    }
  }

  // PATH 2: Fast local BM25/token similarity for teacher-typed or AI-generated questions (0ms LLM!)
  const text = (input.text ?? '').trim();
  if (!text) {
    return { mode: 'semantic-local', sourceNodeName: null, sourceSubjectSlug: null, sourceQuestion: null, candidates: [] };
  }

  const targetSlugs = inferSubjectSlugs({
    subjectHint: input.subjectHint,
    gradeHint: input.gradeHint,
    docTitle: input.docTitle,
    text,
  });

  const qNorm = normalizeVi(text);
  const qTokens = tokenize(qNorm);
  const inferredType = input.type ?? detectQuestionType(text);
  const scored: Array<{ q: IndexedQuestion; score: number; matchedNode: boolean }> = [];

  for (const slug of targetSlugs.slice(0, 3)) {
    const shard = loadSubjectShard(slug);
    if (!shard) continue;

    for (const cand of shard.questions) {
      if (exclude.has(cand.uid)) continue;
      if (cand.needsFigure && !cand.figureUrl) continue;

      let overlap = 0;
      for (const tok of qTokens) {
        if (cand._tokens.has(tok)) overlap += 1;
      }
      if (overlap === 0) continue;

      const nodeNorm = normalizeVi(`${cand.primaryNodeName ?? ''} ${cand.level2NodeName ?? ''}`);
      let nodeHits = 0;
      for (const tok of qTokens) {
        if (tok.length >= 3 && nodeNorm.includes(tok)) nodeHits += 1;
      }

      const jaccard = overlap / Math.max(4, qTokens.size + cand._tokens.size - overlap);
      const coverage = overlap / Math.max(1, qTokens.size);
      let score = coverage * 0.55 + jaccard * 0.35 + Math.min(0.25, nodeHits * 0.08);

      if (inferredType && cand.type === inferredType) score += 0.18;
      else if (inferredType && cand.type !== inferredType) score *= 0.55;

      if (diffMode === 'easier' && typeof cand.difficulty === 'number') {
        score += cand.difficulty <= 2 ? 0.14 : cand.difficulty >= 4 ? -0.14 : 0;
      } else if (diffMode === 'harder' && typeof cand.difficulty === 'number') {
        score += cand.difficulty >= 4 ? 0.16 : cand.difficulty <= 2 ? -0.14 : 0;
      }

      // Avoid suggesting an almost identical copy (>92% identical text)
      if (jaccard > 0.92 && Math.abs(cand._search.length - qNorm.length) < 12) continue;

      if (score >= 0.18) {
        scored.push({ q: cand, score, matchedNode: nodeHits > 0 });
      }
    }
    if (scored.length >= 40) break;
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, limit);

  return {
    mode: 'semantic-local',
    sourceNodeName: top[0]?.q.primaryNodeName ?? top[0]?.q.level2NodeName ?? null,
    sourceSubjectSlug: targetSlugs[0] ?? null,
    sourceQuestion: null,
    candidates: top.map(({ q, score, matchedNode }) => ({
      ...stripInternal(q),
      matchTier: matchedNode ? 'L3-matched' : 'keyword-match',
      score: Number(Math.min(0.99, score).toFixed(3)),
      reason: matchedNode
        ? `Khớp chủ đề: ${q.primaryNodeName ?? q.level2NodeName ?? q.subjectName}`
        : `Tương đồng nội dung (${q.subjectName})`,
    })),
  };
}

export type MatrixSelection = {
  nodeId: string;
  type?: CuratedQuestionType | '';
  cognitive?: string;
  count: number;
};

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

export async function generateExamFromCuratedMatrix(
  ownerId: string,
  input: {
    subjectSlug: string;
    title?: string;
    selections?: MatrixSelection[];
    questionUids?: string[];
  },
): Promise<{ docId: string; keyDocId?: string; questionCount: number }> {
  const catalog = getCuratedCatalog();
  const subjectMeta = catalog.subjects.find((s) => s.slug === input.subjectSlug);
  const shard = loadSubjectShard(input.subjectSlug);
  if (!subjectMeta || !shard) {
    const err = new Error('Không tìm thấy môn học trong Kho hệ thống.') as Error & { status?: number; code?: string };
    err.status = 404;
    err.code = 'subject_not_found';
    throw err;
  }

  const picked: CuratedQuestion[] = [];
  const usedUids = new Set<string>();

  if (Array.isArray(input.questionUids) && input.questionUids.length > 0) {
    for (const uid of input.questionUids.slice(0, 60)) {
      const q = shard.byUid.get(uid);
      if (q && !usedUids.has(q.uid)) {
        picked.push(stripInternal(q));
        usedUids.add(q.uid);
      }
    }
  } else if (Array.isArray(input.selections) && input.selections.length > 0) {
    const tree = getSubjectTree(input.subjectSlug);
    for (const sel of input.selections) {
      const wanted = Math.min(30, Math.max(0, Math.floor(sel.count)));
      if (wanted <= 0) continue;

      const isRoot = !sel.nodeId || (tree && sel.nodeId === tree.treeId);
      const exactPool = shard.questions.filter((q) => {
        if (usedUids.has(q.uid)) return false;
        if (q.needsFigure && !q.figureUrl) return false;
        if (!isRoot && q.primaryNode !== sel.nodeId && q.level2Node !== sel.nodeId && q.level1Node !== sel.nodeId) {
          return false;
        }
        if (sel.type && q.type !== sel.type) return false;
        if (sel.cognitive && (q.cognitive ?? '').toLowerCase() !== sel.cognitive.toLowerCase()) return false;
        return true;
      });

      const chosen = shuffleInPlace(exactPool).slice(0, wanted);
      for (const item of chosen) {
        picked.push(stripInternal(item));
        usedUids.add(item.uid);
      }

      // Soft fallback if cognitive filter had slightly fewer matches than requested
      if (chosen.length < wanted && sel.cognitive) {
        const relaxedPool = shard.questions.filter((q) => {
          if (usedUids.has(q.uid)) return false;
          if (q.needsFigure && !q.figureUrl) return false;
          if (!isRoot && q.primaryNode !== sel.nodeId && q.level2Node !== sel.nodeId && q.level1Node !== sel.nodeId) {
            return false;
          }
          if (sel.type && q.type !== sel.type) return false;
          return true;
        });
        for (const item of shuffleInPlace(relaxedPool).slice(0, wanted - chosen.length)) {
          picked.push(stripInternal(item));
          usedUids.add(item.uid);
        }
      }
    }
  }

  if (picked.length === 0) {
    const err = new Error('Không tìm thấy câu hỏi phù hợp với ma trận đã chọn.') as Error & { status?: number; code?: string };
    err.status = 400;
    err.code = 'no_matching_questions';
    throw err;
  }

  const title = (input.title || `Đề kiểm tra ${subjectMeta.name} (từ Kho hệ thống)`).trim().slice(0, 200);
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const mc = picked.filter((q) => q.type === 'mc');
  const ds = picked.filter((q) => q.type === 'ds');
  const p3 = picked.filter((q) => q.type === 'p3');
  const essay = picked.filter((q) => q.type === 'essay');

  const htmlParts: string[] = [
    `<div class="doc-header"><div class="doc-header-col"><p><b>ĐỀ KIỂM TRA THEO MA TRẬN</b></p><p><b>Môn: ${esc(subjectMeta.name)}</b></p></div><div class="doc-header-col"><p><b>${esc(title)}</b></p><p><i>Tổng số: ${picked.length} câu hỏi</i></p></div></div>`,
    `<h1>${esc(title)}</h1>`,
  ];

  const keyQuestions: AnswerKeyQuestion[] = [];
  const keyLines: string[] = [`<h1>ĐÁP ÁN — ${title}</h1>`];
  let sectionNo = 0;

  const pushSection = (
    heading: string,
    items: CuratedQuestion[],
    mappedType: 'mc' | 'tf' | 'short' | 'essay',
  ) => {
    if (!items.length) return;
    sectionNo += 1;
    const roman = ['I', 'II', 'III', 'IV'][sectionNo - 1] ?? String(sectionNo);
    htmlParts.push(`<h3><b>PHẦN ${roman}. ${heading}</b></h3>`);
    keyLines.push(`<h3>PHẦN ${roman}. ${heading}</h3>`);

    let prevContext = '';
    items.forEach((q, idx) => {
      const qNum = idx + 1;
      const includeCtx = Boolean(q.context?.trim() && q.context.trim() !== prevContext);
      if (q.context?.trim()) prevContext = q.context.trim();
      htmlParts.push(renderCuratedQuestionHtml(q, qNum, { includeContext: includeCtx }));
      if (q.answer || q.solution) {
        keyQuestions.push({
          label: `Câu ${qNum}`,
          type: mappedType,
          answer: q.answer ?? q.solution ?? '',
          sectionNo,
          displayNo: qNum,
        });
        keyLines.push(`<p><b>Câu ${qNum}:</b> ${q.answer ?? q.solution ?? ''}</p>`);
      }
    });
  };

  pushSection('Câu trắc nghiệm nhiều phương án lựa chọn', mc, 'mc');
  pushSection('Câu trắc nghiệm đúng sai', ds, 'tf');
  pushSection('Câu trắc nghiệm trả lời ngắn', p3, 'short');
  pushSection('Tự luận', essay, 'essay');
  htmlParts.push('<p style="text-align:center"><b>————— HẾT —————</b></p>');

  const examContent = htmlParts.join('\n');
  const now = new Date().toISOString();
  const docId = `doc-${randomUUID().slice(0, 12)}`;

  const docGrade = typeof subjectMeta.grade === 'number' ? subjectMeta.grade : null;
  const examDoc: ExamDoc = {
    id: docId,
    title,
    subject: subjectMeta.subjectId,
    grade: docGrade,
    content: examContent,
    createdAt: now,
    updatedAt: now,
  };

  const docsToCreate: ExamDoc[] = [examDoc];
  let keyDocId: string | undefined;

  if (keyQuestions.length > 0) {
    keyDocId = `key-${randomUUID().slice(0, 12)}`;
    docsToCreate.push({
      id: keyDocId,
      kind: 'answer-key',
      parentId: docId,
      title: `Đáp án – ${title}`,
      subject: subjectMeta.subjectId,
      grade: docGrade,
      content: keyLines.join('\n'),
      answerKeyQuestions: keyQuestions,
      sourceContentHash: examContentHash(examContent),
      createdAt: now,
      updatedAt: now,
    });
  }

  await createDocumentPair(ownerId, docsToCreate);
  return { docId, keyDocId, questionCount: picked.length };
}

export function resolveCuratedFigureAsset(segments: string[]): string | null {
  if (!segments.length) return null;
  const figuresRoot = path.join(DATA_ROOT, 'figures');
  let decoded: string[];
  try {
    decoded = segments.map((s) => decodeURIComponent(s));
  } catch {
    return null;
  }
  if (decoded.some((seg) => !seg || seg === '.' || seg === '..' || seg.includes('\\') || seg.includes('/'))) {
    return null;
  }
  const abs = path.resolve(figuresRoot, ...decoded);
  if (!abs.startsWith(figuresRoot + path.sep)) return null;
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return null;
  return abs;
}
