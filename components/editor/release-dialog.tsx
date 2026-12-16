'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  FolderArchive,
  Loader2,
  Printer,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { basePath } from '@/lib/api-url';
import { printFontStackForChoice } from '@/lib/doc-settings';
import { downloadDocx, exportDocxBuffer, safeDocxFilename } from '@/lib/docx-export';
import { downloadPdf, exportPdfBlob } from '@/lib/pdf-download';
import { downloadXlsxSheet } from '@/lib/roster';
import { Dropdown } from '@/components/ui/dropdown';
import { examContentHash } from '@/lib/exam-revision';
import { parsePoints, type AnswerKeyQuestion } from '@/lib/grading/rubric';
import { RubricEditorDialog, seedQuestionsFromHtml } from './rubric-editor-dialog';
import {
  exportKeyStatus,
  exportPrintHtml,
  type ExportSnapshot,
} from '@/lib/editor-export';
import { describeReleaseSource } from '@/lib/exam-release/engine';
import { MAX_NUMERIC_VARIANTS, RELEASE_CODE_RE, replacementKey } from '@/lib/exam-release/replacement-content';
import type { RecipeId, ReleaseBuild, ReleaseInput, ReleaseReplacementMode, ReleaseSuggestion, ReleaseSuggestionRequest, SectionShuffle } from '@/lib/exam-release/types';
import { ReleaseReplacementReview, type ReplacementDecision } from './release-replacement-review';
import { parseAnswerKeyHtml } from '@/lib/grading/answer-key-html';
import { renderAnswerKeyHtml } from '@/lib/grading/answer-key-render';
import { splitEmbeddedAnswerKey } from '@/lib/exam-answer-split';
import { escapeHtml } from '@/lib/editor-model';
import { renderMathInHtml } from '@/lib/math';
import { cn } from '@/lib/utils';

type Summary = {
  id: string;
  title: string;
  createdAt: string;
  variantCount?: number;
};

const CODE_COUNTS = Array.from({ length: 30 }, (_, index) => index + 1);
const PAGE_BREAK = '<div class="page-break" data-page-break></div>';
const RECIPE_LABELS: Record<RecipeId, string> = {
  'square-root': 'Căn bậc hai số học',
  'linear-equation': 'Phương trình bậc nhất',
  'rational-addition': 'Cộng hai phân số cùng mẫu',
};

function studentVariantHtml(code: string, content: string) {
  content = splitEmbeddedAnswerKey(content).cleanExamHtml;
  const hasCode = new RegExp(`Mã\\s*đề\\s*:?\\s*(?:<[^>]+>\\s*)*${code}(?![A-Za-z0-9_-])`, 'iu');
  return hasCode.test(content) ? content
    : `<p style="text-align:right"><b>Mã đề ${escapeHtml(code)}</b></p>${content}`;
}

function answerVariantHtml(code: string, content: string) {
  return `<p style="text-align:right;font-size:11pt;margin-bottom:6px"><b>Mã đề ${escapeHtml(code)} · Bản chấm giáo viên</b></p>${content}`;
}

export function ReleaseDialog({
  snapshot,
  hidden = false,
  onClose,
  onQuickPrint,
  onSaveAnswerKey,
}: {
  snapshot: ExportSnapshot;
  hidden?: boolean;
  onClose: () => void;
  onQuickPrint: () => void;
  onSaveAnswerKey?: (questions: AnswerKeyQuestion[]) => void;
}) {
  const [codes, setCodes] = useState('101, 102, 103, 104');
  const [seed, setSeed] = useState(() => crypto.randomUUID());
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [gradingOpen, setGradingOpen] = useState(false);
  const [keepSingleOriginal, setKeepSingleOriginal] = useState(true);
  const [answersChangedOrder, setAnswersChangedOrder] = useState(false);
  const [groups, setGroups] = useState<number[][]>([]);
  const [groupStart, setGroupStart] = useState<number | null>(null);
  const [groupEnd, setGroupEnd] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number[]>([]);
  const [pinnedOptions, setPinnedOptions] = useState<number[]>([]);
  const [sectionRules, setSectionRules] = useState<SectionShuffle[]>([]);
  const [keepFirstOriginal, setKeepFirstOriginal] = useState(false);
  const [reducePositionOverlap, setReducePositionOverlap] = useState(true);
  const [balanceChoices, setBalanceChoices] = useState(true);
  const [generalInstructions, setGeneralInstructions] = useState(false);
  const [recipes, setRecipes] = useState<NonNullable<ReleaseInput['recipes']>>([]);
  const [bankAll, setBankAll] = useState(false);
  const [solveBank, setSolveBank] = useState(false);
  const [replacementModes, setReplacementModes] = useState<Record<number, ReleaseReplacementMode | 'original'>>({});
  const [replacementReview, setReplacementReview] = useState<{ config: string; rows: ReleaseSuggestion[] } | null>(null);
  const [replacementDecisions, setReplacementDecisions] = useState<Record<string, ReplacementDecision>>({});
  const [showReplacementReview, setShowReplacementReview] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [legacyReviewed, setLegacyReviewed] = useState(false);
  const [preview, setPreview] = useState<ReleaseBuild<true> | null>(null);
  const [previewInput, setPreviewInput] = useState<ReleaseInput | null>(null);
  const [previewView, setPreviewView] = useState<'paper' | 'key' | 'mapping'>('paper');
  const [selectedCode, setSelectedCode] = useState('');
  const [compareQuestion, setCompareQuestion] = useState<number | null>(null);
  const [busy, setBusy] = useState<'' | 'ai-key' | 'preview' | 'publish' | 'docx' | 'zip' | 'replacements'>('');
  const [zipProgress, setZipProgress] = useState('');
  const [error, setError] = useState('');
  const [releases, setReleases] = useState<Summary[]>([]);
  const [published, setPublished] = useState<{ id: string; title: string } | null>(null);
  const [printHtml, setPrintHtml] = useState('');
  const [printPending, setPrintPending] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [artifact, setArtifact] = useState<'exam' | 'key' | 'sheet'>('exam');
  const [ready, setReady] = useState(false);
  const [rubricOpen, setRubricOpen] = useState(false);
  const [editedQuestions, setEditedQuestions] = useState<AnswerKeyQuestion[] | null>(null);
  const [classId, setClassId] = useState('');
  const [savedClasses, setSavedClasses] = useState<
    Array<{ id: string; name: string; studentCount: number }>
  >([]);

  const frame = useRef<HTMLIFrameElement>(null);
  const previewPanel = useRef<HTMLDivElement>(null);
  const modal = useRef<HTMLElement>(null);
  const idempotency = useRef(crypto.randomUUID());
  const generation = useRef(0);
  const replacementRequest = useRef<AbortController | null>(null);

  // Gateways/CDNs may force X-Frame-Options on frame-navigations, so the
  // published preview is fetched with the session and rendered via srcDoc —
  // the same sandboxed preview contract as the pre-release view.
  useEffect(() => {
    if (!published) {
      setPrintHtml('');
      return;
    }
    let cancelled = false;
    setPrintPending(true);
    void (async () => {
      try {
        const res = await fetch(basePath(`/api/exam-releases/${published.id}/print?kind=${artifact}`));
        const html = res.ok ? await res.text() : '';
        if (!cancelled) setPrintHtml(html);
      } catch {
        if (!cancelled) setPrintHtml('');
      } finally {
        if (!cancelled) setPrintPending(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [published, artifact]);

  const status = editedQuestions ? 'current' : exportKeyStatus(snapshot);
  const effectiveHash = editedQuestions
    ? examContentHash(snapshot.content)
    : snapshot.answerKey?.sourceContentHash;

  const keyQuestions = useMemo(
    () =>
      editedQuestions ??
      (snapshot.answerKey?.answerKeyQuestions?.length
        ? snapshot.answerKey.answerKeyQuestions
        : parseAnswerKeyHtml(snapshot.answerKey?.content ?? '')),
    [editedQuestions, snapshot.answerKey?.answerKeyQuestions, snapshot.answerKey?.content],
  );

  const detectedCount = useMemo(
    () => seedQuestionsFromHtml(snapshot.content).length,
    [snapshot.content],
  );
  const source = useMemo(() => describeReleaseSource(snapshot.content), [snapshot.content]);
  const parsedCodes = codes.split(/[,;\s]+/).filter(Boolean);
  const singleOriginal = parsedCodes.length === 1 && keepSingleOriginal;
  const validCodes = parsedCodes.length >= 1 && parsedCodes.length <= CODE_COUNTS.length &&
    parsedCodes.every(code => RELEASE_CODE_RE.test(code)) && new Set(parsedCodes).size === parsedCodes.length;
  const replacementCodeCount = singleOriginal ? 0 : Math.max(0, parsedCodes.length - (keepFirstOriginal ? 1 : 0));
  const replacementQuestions = source.questions.filter(q =>
    q.canReplace && !groups.some(group => group.includes(q.no)) && !recipes.some(recipe => recipe.questionNo === q.no));
  const replacementSelections: ReleaseSuggestionRequest['selections'] = replacementQuestions.flatMap(q => {
    if (singleOriginal) return [];
    const mode = replacementModes[q.no] ?? (bankAll ? 'bank' : 'original');
    return mode === 'original' ? [] : [{ questionNo: q.no, mode }];
  });
  const numericVariantCount = replacementSelections.filter(row => row.mode === 'ai-numbers').length * replacementCodeCount;
  const replacementConfig = JSON.stringify([
    snapshot.sourceExamId, snapshot.title, examContentHash(snapshot.content), parsedCodes, keepFirstOriginal, replacementSelections, solveBank,
  ]);
  useEffect(() => () => replacementRequest.current?.abort(), [replacementConfig, hidden]);
  const reviewRows = replacementReview?.config === replacementConfig ? replacementReview.rows : null;
  const pendingReplacements = reviewRows?.filter(row => row.candidate && !replacementDecisions[replacementKey(row)]).length ?? 0;
  const chosenReplacements = reviewRows?.flatMap(row => {
    const decision = replacementDecisions[replacementKey(row)];
    return row.candidate && decision?.use ? [{ ...row.candidate, teacherAnswer: decision.teacherAnswer }] : [];
  }) ?? [];
  const reviewingReplacements = showReplacementReview && reviewRows !== null;
  const rulesFor = (section: number): SectionShuffle =>
    sectionRules.find(rule => rule.section === section) ?? {
      section,
      questions: shuffleQuestions && !/tự luận|writing|essay/i.test(source.sections.find(part => part.section === section)?.label ?? ''),
      choices: shuffleOptions && source.questions.some(q => q.section === section && q.hasChoices),
      statements: shuffleOptions && source.questions.some(q => q.section === section && q.hasStatements),
    };
  const hasUsableKey = status !== 'missing' && status !== 'stale' &&
    keyQuestions.length > 0 && (status !== 'unverified' || legacyReviewed);

  const totalKeyPoints = useMemo(() => {
    const sum = keyQuestions.reduce((acc, q) => acc + (parsePoints(q.points) ?? 0), 0);
    return (Math.round(sum * 100) / 100).toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
  }, [keyQuestions]);

  const selectedGroup = groupStart === null || groupEnd === null ? []
    : source.questions.filter(q => q.section === source.questions.find(first => first.no === groupStart)?.section &&
      q.no >= groupStart && q.no <= groupEnd);
  const invalidate = () => {
    generation.current++;
    setPreview(null);
    setPreviewInput(null);
    setReviewed(false);
    setError('');
    setReady(false);
    setAnswersChangedOrder(false);
    idempotency.current = crypto.randomUUID();
  };

  const invalidateAnswers = () => {
    if (previewInput) invalidate();
    else setError('');
  };

  const changeCodeCount = (count: number) => {
    const next = [...new Set(parsedCodes.filter(code => RELEASE_CODE_RE.test(code)))].slice(0, count);
    for (let number = 101; next.length < count; number++) {
      const code = String(number);
      if (!next.includes(code)) next.push(code);
    }
    setCodes(next.join(', '));
    invalidate();
  };

  const prepareReplacements = async () => {
    if (!snapshot.sourceExamId) return;
    replacementRequest.current?.abort();
    const request = new AbortController();
    replacementRequest.current = request;
    setBusy('replacements');
    setError('');
    try {
      const input: ReleaseSuggestionRequest = {
        sourceExamId: snapshot.sourceExamId, title: snapshot.title, content: snapshot.content,
        codes: parsedCodes, keepFirstOriginal, selections: replacementSelections, solveBank,
      };
      const response = await fetch(basePath('/api/exam-releases/replacements'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal: request.signal,
      });
      const data = await response.json() as { suggestions?: ReleaseSuggestion[]; error?: string };
      if (request.signal.aborted || request !== replacementRequest.current) return;
      if (!response.ok || !data.suggestions) throw new Error(data.error || 'Chưa chuẩn bị được câu thay thế.');
      invalidate();
      setReplacementReview({ config: replacementConfig, rows: data.suggestions });
      setReplacementDecisions({});
      setShowReplacementReview(true);
    } catch (error) {
      if (!request.signal.aborted && request === replacementRequest.current)
        setError(error instanceof Error ? error.message : 'Chưa chuẩn bị được câu thay thế.');
    } finally {
      if (request === replacementRequest.current) {
        replacementRequest.current = null;
        setBusy(previous => previous === 'replacements' ? '' : previous);
      }
    }
  };

  useEffect(() => {
    if (hidden) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    modal.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', handler);
      previous?.focus();
    };
  }, [hidden, onClose]);

  useEffect(() => {
    let active = true;
    fetch(basePath('/api/classes'), { cache: 'no-store' })
      .then(async (r) => {
        const d = (await r.json()) as {
          classes?: Array<{ id: string; name: string; studentCount: number }>;
        };
        if (r.ok && active && d.classes) setSavedClasses(d.classes);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!snapshot.sourceExamId) return;
    let active = true;
    fetch(
      basePath(`/api/exam-releases?sourceExamId=${encodeURIComponent(snapshot.sourceExamId)}`),
    )
      .then(async (r) => {
        const d = (await r.json()) as { releases?: Summary[] };
        if (r.ok && active) setReleases(d.releases ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [snapshot.sourceExamId]);

  const handleGenerateAiKey = async () => {
    if (busy) return;
    setBusy('ai-key');
    setError('');
    try {
      const res = await fetch(basePath('/api/exam-answer-key'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ exam: { title: snapshot.title, content: snapshot.content } }),
      });
      const data = (await res.json()) as {
        codes?: Array<{ questions?: AnswerKeyQuestion[] }>;
        error?: string;
        message?: string;
      };
      const qs = data.codes?.[0]?.questions ?? [];
      if (!res.ok || !qs.length) {
        throw new Error(data.error || data.message || 'AI chưa tạo được đáp án tự động.');
      }
      setEditedQuestions(qs);
      onSaveAnswerKey?.(qs);
      invalidateAnswers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không gọi được AI tạo đáp án.');
    } finally {
      setBusy('');
    }
  };

  const buildInput = (paperOnly: boolean): ReleaseInput => {
    if (!snapshot.sourceExamId) {
      throw new Error('Hãy lưu đề vào tài khoản trước khi chốt bộ in.');
    }
    return {
      sourceExamId: snapshot.sourceExamId,
      title: snapshot.title,
      content: snapshot.content,
      answerKey: paperOnly ? [] : keyQuestions,
      sourceContentHash: paperOnly ? undefined : effectiveHash,
      reviewed: true,
      codes: parsedCodes,
      seed,
      shuffleQuestions: !singleOriginal && shuffleQuestions,
      globalInstructionsReviewed: generalInstructions,
      sections: singleOriginal ? [] : source.sections.map(({ section }) => rulesFor(section)),
      keepFirstOriginal,
      reducePositionOverlap,
      balanceChoices,
      shuffleOptions: !singleOriginal && shuffleOptions,
      groups: singleOriginal ? [] : groups.map(questionNos => ({ questionNos })),
      pinnedQuestionNos: singleOriginal ? [] : pinned,
      pinnedOptionNos: singleOriginal ? [] : pinnedOptions,
      recipes: singleOriginal ? [] : recipes,
      ...(chosenReplacements.length ? { replacements: chosenReplacements } : {}),
    };
  };

  const generate = async ({ withAnswers = false, newSeed }: { withAnswers?: boolean; newSeed?: string } = {}) => {
    const request = ++generation.current;
    setBusy('preview');
    setError('');
    setReviewed(false);
    try {
      const paperOnly = !withAnswers;
      const base = buildInput(paperOnly);
      const input = newSeed ? { ...base, seed: newSeed } : base;
      const r = await fetch(basePath('/api/exam-releases/preview'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, paperOnly }),
      });
      const d = (await r.json()) as ReleaseBuild<true> & { error?: string };
      if (request !== generation.current) return;
      if (!r.ok) throw new Error(d.error || 'Không tạo được bản xem trước các mã đề.');
      if (newSeed) setSeed(newSeed);
      idempotency.current = crypto.randomUUID();
      setAnswersChangedOrder(withAnswers && !!preview &&
        (answersChangedOrder || d.variants.some((item, index) => item.examHtml !== preview.variants[index]?.examHtml)));
      setPreview(d);
      setPreviewInput(paperOnly ? null : input);
      setShowReplacementReview(false);
      setPreviewView('paper');
      setSelectedCode(d.variants[0]?.code ?? '');
      setCompareQuestion(null);
      if (!withAnswers) requestAnimationFrame(() => previewPanel.current?.focus());
    } catch (e) {
      if (request === generation.current) {
        const message = e instanceof Error ? e.message : 'Không xem trước được các mã đề.';
        if (/ngữ liệu|ngữ cảnh|hướng dẫn chung|hãy bật trộn|tham chiếu số|giữ thứ tự phương án|thiết lập từng phần/i.test(message)) {
          setAdvancedOpen(true);
        }
        setError(message);
      }
    } finally {
      setBusy('');
    }
  };

  const publish = async () => {
    if (!previewInput || !reviewed) return;
    setBusy('publish');
    setError('');
    try {
      const r = await fetch(basePath('/api/exam-releases'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: { ...previewInput, ...(classId ? { classId } : {}) },
          idempotencyKey: idempotency.current,
        }),
      });
      const d = (await r.json()) as { release?: { id: string; title: string }; error?: string };
      if (!r.ok || !d.release) throw new Error(d.error || 'Không chốt được bộ in.');
      setPublished(d.release);
      setArtifact('exam');
      setReady(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không chốt được bộ in.');
    } finally {
      setBusy('');
    }
  };

  const variant = preview?.variants.find((v) => v.code === selectedCode);
  const cleanStudentContent = useMemo(
    () => splitEmbeddedAnswerKey(snapshot.content).cleanExamHtml,
    [snapshot.content],
  );
  const variantKeyHtml = useMemo(() => {
    if (!variant?.answerKey.length || typeof document === 'undefined') return '';
    return renderAnswerKeyHtml(variant.answerKey, document);
  }, [variant]);

  const previewHtml = useMemo(() => {
    const printOpts = snapshot.docSettings ? { settings: snapshot.docSettings } : {};
    if (variant && previewView === 'key') {
      return exportPrintHtml(
        `${snapshot.title} — Đáp án & Barem Mã ${variant.code}`,
        answerVariantHtml(variant.code, variantKeyHtml),
        printOpts,
      );
    }
    if (variant) {
      return exportPrintHtml(
        `${snapshot.title} — Mã đề ${variant.code}`,
        studentVariantHtml(variant.code, variant.examHtml),
        printOpts,
      );
    }
    return exportPrintHtml(snapshot.title, cleanStudentContent, printOpts);
  }, [variant, previewView, variantKeyHtml, snapshot.title, snapshot.docSettings, cleanStudentContent]);

  const canGenerate = !busy && !pdfBusy && validCodes && Boolean(snapshot.sourceExamId && snapshot.content.trim()) &&
    (!replacementSelections.length || (reviewRows !== null && pendingReplacements === 0));
  const canPrepare = !busy && Boolean(snapshot.sourceExamId) && replacementSelections.length > 0 &&
    replacementCodeCount > 0 && validCodes && numericVariantCount <= MAX_NUMERIC_VARIANTS;
  const configBusy = pdfBusy || (!!busy && busy !== 'replacements');
  const sectionSettings = source.sections.map(({ section }) => rulesFor(section));
  const questionShuffle = sectionSettings.length ? sectionSettings.some(rule => rule.questions) : shuffleQuestions;
  const optionShuffle = sectionSettings.length ? sectionSettings.some(rule => rule.choices || rule.statements) : shuffleOptions;
  const shuffleSummary = [
    questionShuffle ? 'Trộn câu' : null,
    optionShuffle ? 'đảo phương án' : null,
    replacementSelections.length || recipes.length ? 'thay câu' : null,
  ].filter(Boolean).join(', ');
  const needsGrouping = /ngữ liệu trước|tạo nhóm ngữ cảnh/i.test(error);
  const previewWarnings = preview?.warnings.filter(warning => warning !== 'Bản xem trước đề học sinh chưa kèm barem.') ?? [];

  const downloadBundlePdf = async (kind: 'exam' | 'key') => {
    if (!preview || (kind === 'key' && !previewInput)) return;
    setPdfBusy(true);
    setError('');
    try {
      const title = `${snapshot.title} — ${kind === 'key' ? 'Đáp án bộ mã đề' : 'Bộ mã đề'}`;
      const content = preview.variants.map(({ code, examHtml, answerKey }) => kind === 'exam'
        ? studentVariantHtml(code, examHtml)
        : answerVariantHtml(code, renderAnswerKeyHtml(answerKey, document))).join(PAGE_BREAK);
      await downloadPdf({
        title,
        html: exportPrintHtml(title, content, { settings: snapshot.docSettings }),
        showPageNumbers: snapshot.docSettings?.showPageNumbers ?? true,
        fontFamily: snapshot.docSettings ? printFontStackForChoice(snapshot.docSettings.font) : undefined,
      });
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Không tạo được tệp PDF.');
    } finally {
      setPdfBusy(false);
    }
  };

  const downloadBundleWord = async (kind: 'exam' | 'key' = 'exam') => {
    if (!preview) return;
    setBusy('docx');
    setError('');
    try {
      const content = preview.variants
        .map((v) =>
          kind === 'exam'
            ? studentVariantHtml(v.code, v.examHtml)
            : answerVariantHtml(v.code, renderAnswerKeyHtml(v.answerKey, document)),
        )
        .join(PAGE_BREAK);
      const suffix = kind === 'key' ? ' - Dap an bo ma de' : ' - Bo ma de';
      await downloadDocx({
        title: `${snapshot.title}${kind === 'key' ? ' — Đáp án' : ''}`,
        filename: safeDocxFilename(`${snapshot.title}${suffix}`),
        html: content,
        settings: snapshot.docSettings,
        showPageNumbers: snapshot.docSettings?.showPageNumbers ?? true,
      });
    } catch {
      setError('Không tạo được tệp Word của bộ mã.');
    } finally {
      setBusy('');
    }
  };

  const downloadMasterKeyExcel = () => {
    if (!preview || !preview.variants.length) return;
    const hasKeys = preview.variants.some((v) => v.answerKey.length > 0);
    if (!hasKeys) {
      setError('Chưa có bảng đáp án để xuất Excel. Hãy tạo hoặc nhập đáp án trước.');
      return;
    }
    const maxLen = Math.max(...preview.variants.map((v) => v.answerKey.length));
    const header = ['Câu', 'Dạng', ...preview.variants.map((v) => `Mã ${v.code}`)];
    const typeLabel = (t?: string) =>
      t === 'tf' ? 'Đúng/Sai' : t === 'short' ? 'TL ngắn' : t === 'essay' ? 'Tự luận' : 'TN';
    const rows: string[][] = [header];
    for (let i = 0; i < maxLen; i += 1) {
      const refQ = preview.variants[0].answerKey[i];
      const lbl = refQ
        ? refQ.sectionNo
          ? `P${refQ.sectionNo} - ${refQ.label}`
          : refQ.label
        : `Câu ${i + 1}`;
      rows.push([
        lbl,
        typeLabel(refQ?.type),
        ...preview.variants.map((v) => v.answerKey[i]?.answer ?? ''),
      ]);
    }
    const base = safeDocxFilename(snapshot.title).replace(/\.docx$/i, '');
    downloadXlsxSheet({
      filename: `${base}-bang-dap-an-tong-hop.xlsx`,
      sheetName: 'BangDapAn',
      rows,
      colWidths: [14, 11, ...preview.variants.map(() => 10)],
    });
  };

  const downloadBundleZip = async (format: 'docx' | 'pdf') => {
    if (!preview || !preview.variants.length) return;
    setBusy('zip');
    setZipProgress('');
    setError('');
    try {
      const { zipSync } = await import('fflate');
      const files: Record<string, Uint8Array> = {};
      const base = safeDocxFilename(snapshot.title).replace(/\.docx$/i, '');
      const showNums = snapshot.docSettings?.showPageNumbers ?? true;
      const totalVariants = preview.variants.length;
      for (let i = 0; i < totalVariants; i += 1) {
        const v = preview.variants[i];
        setZipProgress(`${i + 1}/${totalVariants}`);
        const examBody = studentVariantHtml(v.code, v.examHtml);
        if (format === 'docx') {
          files[`De-${v.code}.docx`] = await exportDocxBuffer({
            title: `${snapshot.title} — Mã đề ${v.code}`,
            html: examBody,
            settings: snapshot.docSettings,
            showPageNumbers: showNums,
            footerPrefix: `Mã đề ${v.code}`,
          });
          if (v.answerKey.length > 0) {
            files[`DapAn-${v.code}.docx`] = await exportDocxBuffer({
              title: `${snapshot.title} — Đáp án Mã ${v.code}`,
              html: answerVariantHtml(v.code, renderAnswerKeyHtml(v.answerKey, document)),
              settings: snapshot.docSettings,
              showPageNumbers: showNums,
              footerPrefix: `Đáp án Mã ${v.code}`,
            });
          }
        } else {
          const pdfBlob = await exportPdfBlob({
            title: `${snapshot.title} — Mã đề ${v.code}`,
            html: exportPrintHtml(`${snapshot.title} — Mã đề ${v.code}`, examBody, {
              settings: snapshot.docSettings,
            }),
            showPageNumbers: showNums,
            footerPrefix: `Mã đề ${v.code}`,
            fontFamily: snapshot.docSettings
              ? printFontStackForChoice(snapshot.docSettings.font)
              : undefined,
          });
          files[`De-${v.code}.pdf`] = new Uint8Array(await pdfBlob.arrayBuffer());
          if (v.answerKey.length > 0) {
            const keyBlob = await exportPdfBlob({
              title: `${snapshot.title} — Đáp án Mã ${v.code}`,
              html: exportPrintHtml(
                `${snapshot.title} — Đáp án Mã ${v.code}`,
                answerVariantHtml(v.code, renderAnswerKeyHtml(v.answerKey, document)),
                { settings: snapshot.docSettings },
              ),
              showPageNumbers: showNums,
              footerPrefix: `Đáp án Mã ${v.code}`,
              fontFamily: snapshot.docSettings
                ? printFontStackForChoice(snapshot.docSettings.font)
                : undefined,
            });
            files[`DapAn-${v.code}.pdf`] = new Uint8Array(await keyBlob.arrayBuffer());
          }
        }
      }
      const zipped = zipSync(files, { level: 6 });
      const copy = new Uint8Array(zipped.byteLength);
      copy.set(zipped);
      const blob = new Blob([copy.buffer], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${base}-${preview.variants.length}-ma-${format}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không đóng gói được tệp ZIP.');
    } finally {
      setBusy('');
      setZipProgress('');
    }
  };

  return (
    <div
      className={cn(
        'fixed inset-0 z-[60] flex items-center justify-center bg-ink/40 p-2 backdrop-blur-[1px] sm:p-5',
        hidden && 'hidden',
      )}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        ref={modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="release-title"
        className="flex h-[90dvh] w-full max-w-6xl flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-[var(--shadow-lg)]"
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3 sm:px-5">
          <h2 id="release-title" className="text-[16px] font-semibold text-ink">Tạo bộ mã đề</h2>
          <div className="flex shrink-0 items-center gap-2">
            {!published ? (
              <button type="button" onClick={onQuickPrint} className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[12.5px] font-medium text-ink-2 hover:bg-surface-2">
                <Printer className="size-3.5" aria-hidden /> Xuất đề gốc
              </button>
            ) : null}
            <button type="button" onClick={onClose} aria-label="Đóng bộ mã đề"
              className="grid size-8 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface-3 hover:text-ink">
              <X className="size-4" />
            </button>
          </div>
        </header>

        {/* Main Workspace Body */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-4 lg:overflow-hidden">
          {published ? (
            <div className="flex min-h-0 flex-1 flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-ok/30 bg-ok-soft px-4 py-3 text-[13px] text-ink">
                <div>
                  <strong className="font-semibold text-ok">
                    Đã chốt bộ in: {published.title}
                  </strong>
                  <p className="mt-0.5 text-[12px] text-ink-2">
                    Đợt chấm và phiếu OMR có mã QR riêng cho từng mã đề đã sẵn sàng.
                  </p>
                </div>
                <a
                  href={basePath(`/exam-releases/${published.id}`)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-ok px-3 text-[12.5px] font-semibold text-white hover:opacity-95"
                >
                  <span>Mở bộ in &amp; chụp chấm</span>
                  <ExternalLink className="size-3.5" />
                </a>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['exam', 'key', 'sheet'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setArtifact(k);
                      setReady(false);
                    }}
                    className={cn(
                      'h-8 rounded-md border px-3 text-[12.5px] font-medium transition-colors',
                      artifact === k
                        ? 'border-accent bg-accent-soft font-semibold text-accent'
                        : 'border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink',
                    )}
                  >
                    {k === 'exam'
                      ? 'Đề thi các mã'
                      : k === 'key'
                        ? 'Đáp án & barem'
                        : 'Phiếu tô trắc nghiệm'}
                  </button>
                ))}
              </div>

              {printPending ? (
                <div className="grid min-h-0 flex-1 place-items-center text-[13px] text-ink-3">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin text-accent" /> Đang dựng bản in…
                  </span>
                </div>
              ) : (
                <iframe
                  ref={frame}
                  title="Bộ in đã chốt"
                  sandbox="allow-same-origin allow-modals"
                  srcDoc={printHtml}
                  onLoad={() => setReady(true)}
                  className="min-h-0 flex-1 w-full rounded-md border border-line bg-surface"
                />
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-4 lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[356px_minmax(0,1fr)]">
              <div className="space-y-3 text-[13px] lg:min-h-0 lg:overflow-y-auto">
                <div className="rounded-md border border-line bg-surface p-4">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="release-code-count" className="font-semibold text-ink">Số mã đề</label>
                    <select id="release-code-count" disabled={configBusy}
                      value={validCodes ? parsedCodes.length : ''} onChange={event => {
                        const count = Number(event.target.value);
                        if (count) changeCodeCount(count);
                      }}
                      className="h-9 rounded-md border border-line-strong bg-surface px-2.5 font-medium text-ink">
                      {!validCodes ? <option value="">Chọn số mã</option> : null}
                      {CODE_COUNTS.map(count => <option key={count} value={count}>{count} mã</option>)}
                    </select>
                  </div>
                  {validCodes ? <p className="mt-2 break-words text-[12px] text-ink-3">{parsedCodes.join(' · ')}</p> : null}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                    <p className="text-[12px] text-ink-2 first-letter:uppercase">{singleOriginal ? 'Giữ nguyên đề gốc' : shuffleSummary || 'Giữ nguyên thứ tự'}</p>
                    <button type="button" aria-expanded={advancedOpen} aria-controls="release-shuffle-settings"
                      onClick={() => setAdvancedOpen(open => !open)}
                      className="inline-flex items-center gap-1.5 rounded px-1 py-1 text-[12px] font-semibold text-accent hover:bg-accent-soft">
                      <SlidersHorizontal className="size-3.5" aria-hidden /> Chỉnh cách trộn
                      {advancedOpen ? <ChevronDown className="size-3.5" aria-hidden /> : <ChevronRight className="size-3.5" aria-hidden />}
                    </button>
                  </div>
                </div>

                {advancedOpen ? (
                  <fieldset id="release-shuffle-settings" disabled={configBusy} className="min-w-0 space-y-3 rounded-md border border-line bg-surface-2 p-3">
                    <label className="block text-[12px] font-medium text-ink-2">
                      Các mã đề
                      <input value={codes} aria-invalid={!validCodes} onChange={event => {
                        setCodes(event.target.value);
                        invalidate();
                      }} placeholder="101, 102, 103, 104"
                        className="mt-1 h-9 w-full rounded-md border border-line bg-surface px-2.5 text-[13px] text-ink outline-none focus:border-accent" />
                    </label>
                    {!validCodes ? (
                      <p className="text-[12px] text-danger">Nhập 1–30 mã riêng biệt, mỗi mã tối đa 24 ký tự gồm chữ, số, gạch ngang hoặc gạch dưới.</p>
                    ) : null}
                    {parsedCodes.length === 1 ? (
                      <label className="flex items-center gap-2 text-[12px]">
                        <input type="checkbox" checked={keepSingleOriginal} onChange={event => {
                          setKeepSingleOriginal(event.target.checked);
                          invalidate();
                        }} />
                        Giữ nguyên đề khi chỉ có một mã
                      </label>
                    ) : null}
                    {!singleOriginal ? (
                      <>
                        {source.sections.length ? (
                          <div className="divide-y divide-line rounded-md border border-line bg-surface">
                            {source.sections.map(({ section, label, count }) => {
                              const current = rulesFor(section);
                              const inPart = source.questions.filter(q => q.section === section);
                              const choices = inPart.some(q => q.hasChoices) || /trắc nghiệm|lựa chọn/i.test(label);
                              const statements = inPart.some(q => q.hasStatements) || /đúng\s*\/?\s*sai/i.test(label);
                              const options = [
                                ['questions', 'Trộn câu'],
                                ...(choices ? [['choices', 'Đảo A–D'] as const] : []),
                                ...(statements ? [['statements', 'Đảo a–d'] as const] : []),
                              ] as const;
                              return (
                                <fieldset key={section} className="min-w-0 px-2.5 pb-2 pt-1.5">
                                  <legend className="max-w-full truncate px-0.5 text-[12px] font-semibold text-ink" title={label}>{label}</legend>
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11.5px]">
                                    <span className="text-ink-3">{count} câu</span>
                                    {options.map(([field, caption]) => (
                                      <label key={field} className="inline-flex cursor-pointer items-center gap-1.5">
                                        <input type="checkbox" checked={current[field]} onChange={event => {
                                          setSectionRules(prev => [...prev.filter(rule => rule.section !== section), { ...current, [field]: event.target.checked }]);
                                          invalidate();
                                        }} />
                                        {caption}
                                      </label>
                                    ))}
                                  </div>
                                </fieldset>
                              );
                            })}
                          </div>
                        ) : <div className="space-y-1.5 pt-0.5">
                          <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-ink">
                            <input
                              type="checkbox"
                              checked={shuffleQuestions}
                              onChange={(e) => {
                                setShuffleQuestions(e.target.checked);
                                invalidate();
                              }}
                            />
                            <span>Xáo thứ tự câu trong cùng từng phần</span>
                          </label>
                          <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-ink">
                            <input
                              type="checkbox"
                              checked={shuffleOptions}
                              onChange={(e) => {
                                setShuffleOptions(e.target.checked);
                                invalidate();
                              }}
                            />
                            <span>Xáo phương án A–D / ý a–d &amp; tự cập nhật đáp án</span>
                          </label>
                        </div>}
                        <div className="grid gap-1.5 text-[12px]">
                          <label className="flex cursor-pointer items-center gap-2">
                            <input type="checkbox" checked={keepFirstOriginal} onChange={event => { setKeepFirstOriginal(event.target.checked); invalidate(); }} />
                            Giữ nguyên nội dung và thứ tự mã đầu
                          </label>
                          <label className="flex cursor-pointer items-center gap-2">
                            <input type="checkbox" checked={reducePositionOverlap} onChange={event => { setReducePositionOverlap(event.target.checked); invalidate(); }} />
                            Giảm trùng vị trí câu giữa các mã
                          </label>
                          <label className="flex cursor-pointer items-center gap-2">
                            <input type="checkbox" checked={balanceChoices} disabled={!hasUsableKey} onChange={event => { setBalanceChoices(event.target.checked); invalidate(); }} />
                            Cân bằng đáp án A–D khi có barem
                          </label>
                        </div>

                        {replacementQuestions.length > 0 ? (
                          <details className="rounded-md border border-line bg-surface px-2.5 py-2">
                            <summary className="cursor-pointer text-[12px] font-semibold text-ink">
                              Câu thay thế {replacementSelections.length ? `· ${replacementSelections.length} câu gốc` : ''}
                            </summary>
                            <div className="mt-2 space-y-2 text-[12px]">
                              <p className="text-ink-3">Áp dụng cho câu A–D độc lập. Thầy cô duyệt từng câu theo mã trước khi tạo đề.</p>
                              <label className="flex items-center gap-1.5 font-medium text-ink">
                                <input type="checkbox" checked={bankAll} onChange={event => { setBankAll(event.target.checked); invalidate(); }} />
                                Câu tương đồng cho cả bộ
                              </label>
                              <div className="max-h-36 space-y-1 overflow-y-auto">
                                {replacementQuestions.map(q => (
                                  <label key={q.no} className="flex flex-wrap items-center justify-between gap-1 text-ink-2">
                                    <span>{q.label}</span>
                                    <select aria-label={`Cách thay ${q.label}`} className="w-40 max-w-full rounded border border-line bg-surface px-1.5 py-1"
                                      value={replacementModes[q.no] ?? 'default'}
                                      onChange={event => {
                                        const mode = event.target.value as ReleaseReplacementMode | 'original' | 'default';
                                        setReplacementModes(previous => {
                                          const next = { ...previous };
                                          if (mode === 'default') delete next[q.no];
                                          else next[q.no] = mode;
                                          return next;
                                        });
                                        invalidate();
                                      }}>
                                      <option value="default">{bankAll ? 'Theo bộ · Tìm từ kho' : 'Theo bộ · Giữ câu gốc'}</option>
                                      <option value="original">Giữ câu gốc</option>
                                      <option value="bank">Câu tương đồng từ kho</option>
                                      {q.hasNumericData ? <option value="ai-numbers">Đổi số liệu bằng AI</option> : null}
                                    </select>
                                    {q.numericIssue ? <span className="basis-full text-[11px] text-ink-3">{q.numericIssue}</span> : null}
                                  </label>
                                ))}
                              </div>
                              {replacementSelections.some(row => row.mode === 'bank') ? (
                                <label className="flex items-center gap-1.5 text-ink-2">
                                  <input type="checkbox" checked={solveBank} onChange={event => { setSolveBank(event.target.checked); invalidate(); }} />
                                  Nhờ AI giải câu từ kho còn thiếu đáp án
                                </label>
                              ) : null}
                              {numericVariantCount || solveBank ? <p className="text-ink-3">AI dùng credit khi có kết quả. Mỗi lượt xử lý tối đa {MAX_NUMERIC_VARIANTS} câu tính trên các mã.</p> : null}
                              {numericVariantCount > MAX_NUMERIC_VARIANTS ? <p className="text-warn">Đang chọn {numericVariantCount} lượt đổi số liệu. Hãy giảm số câu hoặc số mã.</p> : null}
                              <div className="flex flex-wrap items-center gap-2">
                                <button type="button" onClick={() => void prepareReplacements()} disabled={!canPrepare}
                                  className="inline-flex items-center gap-1.5 rounded border border-line-strong px-2 py-1 font-medium text-ink hover:bg-surface-2 disabled:opacity-40">
                                  {busy === 'replacements' ? <Loader2 className="size-3.5 animate-spin" /> : null}
                                  {busy === 'replacements' ? 'Đang tìm và kiểm tra câu…' : reviewRows ? 'Tìm gợi ý lại' : 'Tìm và kiểm tra câu'}
                                </button>
                                {reviewRows && !reviewingReplacements ? (
                                  <button type="button" onClick={() => setShowReplacementReview(true)} className="font-medium text-accent hover:underline">Xem lại câu thay thế</button>
                                ) : null}
                              </div>
                              {reviewRows ? <p className="text-ink-3">{chosenReplacements.length} câu thay đã chọn{pendingReplacements ? ` · ${pendingReplacements} câu chờ duyệt` : ''}</p> : null}
                            </div>
                          </details>
                        ) : null}


                        <details open={needsGrouping ? true : undefined} className="rounded-md border border-line bg-surface px-2.5 py-2">
                          <summary className="cursor-pointer text-[12px] font-semibold text-ink">Ghim câu và nhóm ngữ liệu</summary>
                            <div className="mt-2.5 space-y-2 text-[12px]">
                              <div className="space-y-1.5">
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <span className="font-medium text-ink">Nhóm câu chung ngữ liệu</span>
                                  {source.suggestedGroups && source.suggestedGroups.length > 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setGroups(source.suggestedGroups!.map((g) => g.questionNos));
                                        setPinned((prev) => {
                                          const next = new Set(prev);
                                          source.suggestedGroups!.forEach((g) => {
                                            if (g.pinned) g.questionNos.forEach((n) => next.add(n));
                                          });
                                          return [...next];
                                        });
                                        invalidate();
                                      }}
                                      className="rounded-sm border border-accent/40 bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent hover:bg-accent hover:text-white"
                                    >
                                      Tự động gom {source.suggestedGroups.length} nhóm ngữ liệu
                                    </button>
                                  ) : null}
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <select aria-label="Câu đầu của nhóm" className="min-w-0 rounded border border-line bg-surface px-1.5 py-1"
                                    value={groupStart ?? ''} onChange={event => {
                                      setGroupStart(event.target.value ? Number(event.target.value) : null);
                                      setGroupEnd(null);
                                    }}>
                                    <option value="">Từ câu</option>
                                    {source.questions.map(q => <option key={q.no} value={q.no}>{q.label}</option>)}
                                  </select>
                                  <select aria-label="Câu cuối của nhóm" className="min-w-0 rounded border border-line bg-surface px-1.5 py-1"
                                    value={groupEnd ?? ''} disabled={groupStart === null}
                                    onChange={event => setGroupEnd(event.target.value ? Number(event.target.value) : null)}>
                                    <option value="">Đến câu</option>
                                    {source.questions.filter(q => groupStart !== null && q.no >= groupStart && q.section === source.questions.find(first => first.no === groupStart)?.section)
                                      .map(q => <option key={q.no} value={q.no}>{q.label}</option>)}
                                  </select>
                                </div>
                                <button type="button" disabled={!selectedGroup.length || selectedGroup.some(q => groups.some(ids => ids.includes(q.no)))}
                                  className="rounded border border-line bg-surface px-2 py-1 font-medium text-ink hover:bg-surface-3 disabled:opacity-40"
                                  onClick={() => {
                                    setGroups(prev => [...prev, selectedGroup.map(q => q.no)]);
                                    setGroupStart(null);
                                    setGroupEnd(null);
                                    invalidate();
                                  }}>Thêm nhóm</button>
                                {groups.map(ids => (
                                  <div key={ids.join(',')} className="flex justify-between gap-2 rounded border border-line bg-surface px-2 py-1">
                                    <span>{ids.map(id => source.questions.find(q => q.no === id)?.label).join(' · ')}</span>
                                    <button type="button" onClick={() => { setGroups(prev => prev.filter(group => group !== ids)); invalidate(); }}
                                      className="shrink-0 text-accent hover:underline">Bỏ nhóm</button>
                                  </div>
                                ))}
                              </div>
                              <div className="max-h-36 divide-y divide-line overflow-auto rounded border border-line bg-surface">
                                {source.questions.map(q => (
                                  <div key={q.no} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2 py-1.5">
                                    <span className="mr-auto font-medium">{q.label}</span>
                                    <label className="flex items-center gap-1">
                                      <input type="checkbox" checked={pinned.includes(q.no)}
                                        aria-label={`Ghim vị trí ${q.label}`}
                                        onChange={event => {
                                          setPinned(prev => event.target.checked ? [...prev, q.no] : prev.filter(no => no !== q.no));
                                          invalidate();
                                        }} />
                                      Ghim vị trí
                                    </label>
                                    {q.hasChoices || q.hasStatements ? <label className="flex items-center gap-1">
                                      <input type="checkbox" checked={pinnedOptions.includes(q.no)}
                                        aria-label={`Giữ phương án ${q.label}`}
                                        onChange={event => {
                                          setPinnedOptions(prev => event.target.checked ? [...prev, q.no] : prev.filter(no => no !== q.no));
                                          invalidate();
                                        }} />
                                      Giữ phương án
                                    </label> : null}
                                  </div>
                                ))}
                              </div>
                            </div>
                        </details>
                        {source.questions.length ? (
                          <label className="flex cursor-pointer items-start gap-2 text-[11.5px] text-ink-3">
                            <input className="mt-0.5" type="checkbox" checked={generalInstructions} onChange={event => {
                              setGeneralInstructions(event.target.checked);
                              invalidate();
                            }} />
                            Các đoạn dẫn chưa gán nhóm là hướng dẫn chung của phần.
                          </label>
                        ) : null}
                        {source.questions.some(q => q.hasChoices) ? (
                          <details className="border-t border-line pt-2">
                            <summary className="cursor-pointer text-[12px] font-medium text-ink">Mẫu biến thể Toán</summary>
                            <p className="my-1.5 text-[11.5px] text-ink-3">Mẫu thay cả câu trong các mã được trộn. Đề gốc giữ nguyên.</p>
                            <div className="max-h-40 space-y-1 overflow-auto">
                              {source.questions.filter(q => q.hasChoices).map(q => (
                                <label key={q.no} className="flex items-center justify-between gap-2 text-[11.5px]">
                                  <span>{q.label}</span>
                                  <select className="min-w-0 rounded border border-line bg-surface px-1.5 py-1"
                                    value={recipes.find(r => r.questionNo === q.no)?.recipeId ?? ''}
                                    onChange={event => {
                                      const recipeId = event.target.value as RecipeId | '';
                                      setRecipes(prev => [...prev.filter(r => r.questionNo !== q.no), ...(recipeId ? [{ questionNo: q.no, recipeId }] : [])]);
                                      invalidate();
                                    }}>
                                    <option value="">Giữ câu gốc</option>
                                    {Object.entries(RECIPE_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                                  </select>
                                </label>
                              ))}
                            </div>
                          </details>
                        ) : null}
                      </>
                    ) : null}
                    {preview && !singleOriginal ? (
                      <button type="button" disabled={!canGenerate} onClick={() => void generate({ withAnswers: !!previewInput, newSeed: crypto.randomUUID() })}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-2.5 font-medium text-ink hover:bg-surface-3 disabled:opacity-40">
                        <Shuffle className="size-3.5" aria-hidden /> Tạo lượt trộn khác
                      </button>
                    ) : null}
                  </fieldset>
                ) : null}

                {preview || gradingOpen ? (
                  <div className="rounded-md border border-line bg-surface">
                    <button type="button" aria-expanded={gradingOpen} aria-controls="release-grading-settings"
                      onClick={() => setGradingOpen(open => !open)}
                      className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left font-medium text-ink-2 hover:bg-surface-2">
                      Đáp án và chấm bài
                      {gradingOpen ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                    </button>
                    {gradingOpen ? (
                      <div id="release-grading-settings" className="space-y-3 border-t border-line p-3">
                        {status === 'current' && keyQuestions.length > 0 ? (
                          <div className="flex items-center justify-between gap-2 rounded-md border border-line bg-surface-2 px-3 py-2 text-[12px]">
                            <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-ink">
                              <CheckCircle2 className="size-3.5 shrink-0 text-ok" />
                              <span className="truncate">
                                Đáp án đã khớp · <strong>{keyQuestions.length} câu · {totalKeyPoints}đ</strong>
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => setRubricOpen(true)}
                              className="shrink-0 text-[12px] font-medium text-accent hover:underline"
                            >
                              Sửa
                            </button>
                          </div>
                        ) : (
                          <div className="rounded-md border border-warn-line bg-warn-soft/40 p-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[12.5px] font-semibold text-ink">
                                Đáp án &amp; Thang điểm
                              </span>
                              <span className="rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn">
                                {status === 'stale' ? 'Cần cập nhật' : status === 'unverified' ? 'Chưa xác nhận' : 'Chưa có'}
                              </span>
                            </div>

                            {status === 'missing' ? (
                              <p role="status" className="mt-1.5 text-[12px] leading-snug text-ink-3">
                                Chưa có đáp án liên kết. Bạn có thể tạo và tải đề học sinh. Thêm barem để xuất đáp án hoặc tạo đợt chấm.
                              </p>
                            ) : status === 'stale' ? (
                              <p role="status" className="mt-1.5 text-[12px] leading-snug text-warn">
                                Đề thi đã thay đổi. Cập nhật barem để dùng với các mã mới.
                              </p>
                            ) : null}

                            {status === 'unverified' ? (
                              <label className="mt-2 flex items-start gap-2 rounded-sm border border-warn-line bg-surface p-2 text-[11.5px] text-warn">
                                <input
                                  type="checkbox"
                                  checked={legacyReviewed}
                                  onChange={(e) => {
                                    setLegacyReviewed(e.target.checked);
                                    invalidateAnswers();
                                  }}
                                  className="mt-0.5"
                                />
                                <span>Tôi đã đối chiếu barem cũ chưa có dấu phiên bản với đề hiện tại.</span>
                              </label>
                            ) : null}

                            <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                disabled={!!busy}
                                onClick={() => void handleGenerateAiKey()}
                                className="inline-flex h-8 items-center justify-center gap-1 rounded-md bg-accent px-2 text-[12px] font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
                              >
                                {busy === 'ai-key' ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Sparkles className="size-3.5" />
                                )}
                                <span>{busy === 'ai-key' ? 'Đang giải…' : 'Tạo bằng AI'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setRubricOpen(true)}
                                className="inline-flex h-8 items-center justify-center rounded-md border border-line-strong bg-surface px-2 text-[12px] font-medium text-ink hover:bg-surface-3"
                              >
                                Nhập barem ({keyQuestions.length || detectedCount} câu)
                              </button>
                            </div>
                          </div>
                        )}

                        <label className="block text-[12px] font-medium text-ink-2">
                            Lớp học
                            <select
                              aria-label="Gắn lớp học"
                              value={classId}
                              disabled={!!busy}
                              onChange={(e) => {
                                setClassId(e.target.value);
                                idempotency.current = crypto.randomUUID();
                              }}
                              className="mt-1 h-8 w-full rounded-md border border-line bg-surface px-2 text-[12.5px] text-ink outline-none focus:border-accent"
                            >
                              <option value="">Không gắn lớp</option>
                              {savedClasses.map((c) => (
                                <option key={c.id} value={c.id}>
                                  Lớp {c.name} ({c.studentCount} học sinh)
                                </option>
                              ))}
                            </select>
                        </label>

                        {previewInput ? (
                          <>
                            <button type="button" disabled={pdfBusy || !!busy} onClick={() => void downloadBundlePdf('key')}
                              className="block h-8 rounded-md border border-line-strong px-2.5 text-[12px] font-medium text-ink hover:bg-surface-2 disabled:opacity-40">
                              Tải đáp án PDF
                            </button>
                            <label className="flex cursor-pointer items-start gap-2 text-[12px] text-ink-2">
                              <input type="checkbox" className="mt-0.5" checked={reviewed} onChange={event => setReviewed(event.target.checked)} />
                              Tôi đã rà soát tất cả mã đề và đáp án
                            </label>
                            <button type="button" disabled={!reviewed || !!busy || pdfBusy} onClick={() => void publish()}
                              className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-line-strong px-2.5 text-[12px] font-semibold text-ink hover:bg-surface-2 disabled:opacity-40">
                              {busy === 'publish' ? <Loader2 className="size-3.5 animate-spin" /> : null}
                              Chốt bộ in &amp; tạo đợt chấm
                            </button>
                          </>
                        ) : (
                          <button type="button" disabled={!canGenerate || !hasUsableKey} onClick={() => void generate({ withAnswers: true })}
                            className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-line-strong px-2.5 text-[12px] font-semibold text-ink hover:bg-surface-2 disabled:opacity-40">
                            {busy === 'preview' ? <Loader2 className="size-3.5 animate-spin" /> : null}
                            Xem trước mã đề kèm đáp án
                          </button>
                        )}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {releases.length > 0 ? (
                  <details className="rounded-md border border-line bg-surface p-2.5 text-[12px]">
                    <summary className="cursor-pointer font-medium text-ink-2">
                      Bộ mã đề đã chốt trước đây ({releases.length})
                    </summary>
                    <ul className="mt-1.5 max-h-24 space-y-1 overflow-y-auto">
                      {releases.map((r) => (
                        <li key={r.id} className="flex items-center justify-between gap-2">
                          <a
                            href={basePath(`/exam-releases/${r.id}`)}
                            className="truncate font-medium text-accent hover:underline"
                          >
                            {r.title}
                          </a>
                          <span className="shrink-0 text-[11px] text-ink-4">
                            {new Date(r.createdAt).toLocaleDateString('vi-VN')}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </div>

              {/* RIGHT LIVE PREVIEW PANE */}
              <div ref={previewPanel} tabIndex={-1} aria-label="Xem trước đề" className="flex h-[460px] min-w-0 flex-col overflow-hidden rounded-md border border-line bg-surface-2 lg:h-auto lg:min-h-0">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-3 py-2">
                  {reviewingReplacements ? (
                    <>
                      <h3 className="text-[13px] font-semibold text-ink">Duyệt câu thay thế</h3>
                      <button type="button" onClick={() => setShowReplacementReview(false)}
                        className="text-[12px] font-medium text-accent hover:underline">Xem {preview ? 'các mã đề' : 'đề gốc'}</button>
                    </>
                  ) : preview ? (
                    <>
                      <div className="flex flex-wrap items-center gap-1">
                        {preview.variants.map((v) => (
                          <button
                            key={v.code}
                            type="button"
                            aria-pressed={selectedCode === v.code}
                            onClick={() => {
                              setSelectedCode(v.code);
                              setReady(false);
                            }}
                            className={cn(
                              'h-7 rounded-sm px-2.5 text-[12px] font-semibold transition-colors',
                              selectedCode === v.code
                                ? 'bg-accent text-white'
                                : 'bg-surface-2 text-ink-2 hover:bg-surface-3 hover:text-ink',
                            )}
                          >
                            Mã {v.code}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="flex shrink-0 rounded-sm bg-surface-2 p-0.5 text-[11.5px]">
                          <button
                            type="button"
                            onClick={() => setPreviewView('paper')}
                            className={cn(
                              'whitespace-nowrap rounded-sm px-2 py-0.5 font-medium',
                              previewView === 'paper'
                                ? 'bg-surface text-ink shadow-[var(--shadow-xs)]'
                                : 'text-ink-3 hover:text-ink',
                            )}
                          >
                            Đề thi
                          </button>
                          {previewInput ? <button
                            type="button"
                            onClick={() => setPreviewView('key')}
                            className={cn(
                              'whitespace-nowrap rounded-sm px-2 py-0.5 font-medium disabled:opacity-40',
                              previewView === 'key'
                                ? 'bg-surface text-ink shadow-[var(--shadow-xs)]'
                                : 'text-ink-3 hover:text-ink',
                            )}
                          >
                            Đáp án &amp; Barem
                          </button> : null}
                          <button
                            type="button"
                            onClick={() => setPreviewView('mapping')}
                            className={cn(
                              'whitespace-nowrap rounded-sm px-2 py-0.5 font-medium',
                              previewView === 'mapping'
                                ? 'bg-surface text-ink shadow-[var(--shadow-xs)]'
                                : 'text-ink-3 hover:text-ink',
                            )}
                          >
                            Đối chiếu
                          </button>
                        </div>

                        {variant ? (
                          <button
                            type="button"
                            onClick={() => {
                              const isKey = previewView === 'key';
                              void downloadDocx({
                                title: `${snapshot.title} — ${isKey ? 'Đáp án ' : ''}Mã đề ${variant.code}`,
                                html: isKey ? variantKeyHtml : studentVariantHtml(variant.code, variant.examHtml),
                                settings: snapshot.docSettings,
                                showPageNumbers: snapshot.docSettings?.showPageNumbers ?? true,
                                footerPrefix: `${isKey ? 'Đáp án ' : ''}Mã đề ${variant.code}`,
                                filename: safeDocxFilename(
                                  `${snapshot.title} - ${isKey ? 'Dap an ' : ''}Ma de ${variant.code}`,
                                ),
                              }).catch(() => setError('Không tạo được tệp Word (.docx).'));
                            }}
                            className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-sm border border-line-strong bg-surface px-2 text-[11.5px] font-medium text-ink hover:bg-surface-2"
                          >
                            <FileDown className="size-3.5 shrink-0" />
                            <span>
                              {previewView === 'key'
                                ? `Word đáp án ${variant.code}`
                                : `Word mã ${variant.code}`}
                            </span>
                          </button>
                        ) : null}
                      </div>
                    </>
                  ) : (
                    <div className="flex w-full items-center justify-between gap-2 text-[12px]">
                      <span className="font-medium text-ink-2">
                        Đề gốc
                      </span>
                    </div>
                  )}
                </div>

                {!reviewingReplacements && variant && variant.answerKey.length > 0
                  ? (() => {
                      const counts: Record<string, number> = { A: 0, B: 0, C: 0, D: 0 };
                      let totalMc = 0;
                      for (const q of variant.answerKey) {
                        const ans = (q.answer ?? '').trim().toUpperCase();
                        if ((q.type === 'mc' || (!q.type && !q.steps?.length && !q.statements)) && ans in counts) {
                          counts[ans] += 1;
                          totalMc += 1;
                        }
                      }
                      if (!totalMc) return null;
                      return (
                        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface-2/70 px-3 py-1 text-[11px] text-ink-3">
                          <span>Phân bố đáp án mã {variant.code}:</span>
                          {(['A', 'B', 'C', 'D'] as const).map((letter) => (
                            <span key={letter} className="rounded-sm border border-line bg-surface px-1.5 py-0.5 font-mono text-ink-2 tabular-nums">
                              <b>{letter}</b>: {counts[letter]}
                            </span>
                          ))}
                        </div>
                      );
                    })()
                  : null}

                {!reviewingReplacements && previewWarnings.length > 0 ? (
                  <div className="border-b border-warn-line bg-warn-soft px-3 py-1.5 text-[11.5px] text-warn">
                    {previewWarnings.join(' · ')}
                  </div>
                ) : null}

                {reviewingReplacements ? (
                  <ReleaseReplacementReview
                    key={replacementReview?.config}
                    suggestions={reviewRows}
                    sources={source.questions}
                    decisions={replacementDecisions}
                    onDecision={(key, value) => {
                      setReplacementDecisions(previous => {
                        const next = { ...previous };
                        if (value) next[key] = value;
                        else delete next[key];
                        return next;
                      });
                      invalidate();
                    }}
                    onKeepPending={() => {
                      setReplacementDecisions(previous => {
                        const next = { ...previous };
                        for (const row of reviewRows) if (row.candidate && !next[replacementKey(row)]) next[replacementKey(row)] = { use: false };
                        return next;
                      });
                      invalidate();
                    }}
                  />
                ) : <div className="min-h-0 flex-1 overflow-auto">
                  {preview && previewView === 'mapping' && variant ? (
                    <div className="space-y-4 p-3 sm:p-4">
                      <label className="flex flex-wrap items-center gap-2 text-[12px] font-medium text-ink">
                        Đối chiếu câu gốc
                        <select className="max-w-full rounded-md border border-line bg-surface px-2 py-1.5 text-[12px]"
                          value={compareQuestion ?? ''}
                          onChange={event => setCompareQuestion(event.target.value ? Number(event.target.value) : null)}>
                          <option value="">Toàn bộ câu của mã đang chọn</option>
                          {preview.questions.map(q => <option key={q.no} value={q.no}>{q.label}</option>)}
                        </select>
                      </label>
                      {compareQuestion !== null ? (
                        <div className="divide-y divide-line rounded-md border border-line bg-surface">
                          {preview.variants.map(v => {
                            const index = v.mapping.findIndex(row => row.sourceNo === compareQuestion);
                            const row = v.mapping[index];
                            if (!row) return null;
                            return (
                              <div key={v.code} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 px-3 py-2.5 text-[12px]">
                                <div className="min-w-0">
                                  <p className="font-semibold text-ink">Mã {v.code} · {row.printedLabel ?? `Câu ${row.printedNo}`}</p>
                                  {row.questionText ? <p className="mt-1 break-words text-ink-2" dangerouslySetInnerHTML={{ __html: renderMathInHtml(escapeHtml(row.questionText)) }} /> : null}
                                  {row.recipe?.explanation ? <p className="mt-1 text-ink-3" dangerouslySetInnerHTML={{ __html: renderMathInHtml(escapeHtml(row.recipe.explanation)) }} /> : null}
                                  {row.replacement ? (
                                    <div className="mt-1 space-y-1 text-ink-3">
                                      <p className="font-medium text-ink-2">{row.replacement.mode === 'bank' ? 'Câu tương đồng từ kho' : 'Đổi số liệu bằng AI'}</p>
                                      {row.replacement.note ? <p>{row.replacement.note}</p> : null}
                                      {row.replacement.explanation ? <p dangerouslySetInnerHTML={{ __html: renderMathInHtml(escapeHtml(row.replacement.explanation)) }} /> : null}
                                    </div>
                                  ) : null}
                                  {row.optionOrder ? <p className="mt-1 text-ink-3">{row.replacement || row.recipe ? 'Thứ tự phương án câu thay' : 'Thứ tự gốc'} {row.optionOrder.join(' · ')}</p> : null}
                                </div>
                                {v.answerKey[index]?.answer ? <span className="self-start rounded border border-line px-1.5 py-0.5 font-semibold text-ink">Đáp án {v.answerKey[index].answer}</span> : null}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                      <table className="w-full border-collapse text-left text-[12.5px]">
                        <thead>
                          <tr className="border-b border-line text-ink-3">
                            <th className="py-2 pr-3 font-semibold">Câu gốc → Mã {variant.code}</th>
                            <th className="py-2 pr-3 font-semibold">Hoán vị phương án</th>
                            <th className="py-2 font-semibold">Đáp án mới</th>
                          </tr>
                        </thead>
                        <tbody>
                          {variant.mapping.map((m, idx) => {
                            const ansItem = variant.answerKey[idx];
                            const labelText = ansItem?.sectionNo
                              ? `Phần ${ansItem.sectionNo} · Câu ${ansItem.displayNo ?? m.printedNo}`
                              : `Câu ${m.printedNo}`;
                            return (
                              <tr key={m.sourceNo} className="border-b border-line/70">
                                <td className="py-1.5 pr-3 font-medium text-ink">
                                  {preview.questions.find(q => q.no === m.sourceNo)?.label ?? `Câu ${m.sourceNo}`} → <strong>{labelText}</strong>
                                </td>
                                <td className="py-1.5 pr-3 text-ink-2">
                                  {m.optionOrder?.join(' · ') ?? 'Giữ nguyên'}
                                </td>
                                <td
                                  className="py-1.5 font-semibold text-accent"
                                  dangerouslySetInnerHTML={{
                                    __html: ansItem?.answer
                                      ? renderMathInHtml(escapeHtml(ansItem.answer))
                                      : '—',
                                  }}
                                />
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                      )}
                    </div>
                  ) : (
                    <iframe
                      ref={frame}
                      title={preview ? 'Xem trước mã đề' : 'Xem trước đề gốc'}
                      sandbox="allow-same-origin allow-modals"
                      srcDoc={previewHtml}
                      onLoad={() => setReady(true)}
                      className="h-full w-full bg-surface"
                    />
                  )}
                </div>}
              </div>
            </div>
          )}
        </div>

        <footer className="shrink-0 border-t border-line bg-surface px-4 py-3 sm:px-5">
          {error ? (
            <div role="alert" className="mb-2 rounded-md bg-danger-soft px-3 py-2 text-[12px] leading-snug text-danger">{error}</div>
          ) : null}
          {answersChangedOrder && !published ? (
            <p role="status" className="mb-2 rounded-md bg-warn-soft px-3 py-2 text-[12px] text-warn">
              Bản có đáp án thay đổi thứ tự so với bản xem trước. Hãy tải lại đề nếu đã tải bản trước.
            </p>
          ) : null}
          {published ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {artifact !== 'sheet' ? (
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => {
                    const bodyHtml = frame.current?.contentDocument?.body?.innerHTML ?? '';
                    if (!bodyHtml.trim()) {
                      setError('Chưa tải xong nội dung để xuất Word.');
                      return;
                    }
                    void downloadDocx({
                      title: `${published.title}${artifact === 'key' ? ' — Đáp án' : ''}`,
                      html: bodyHtml,
                      settings: snapshot.docSettings,
                      showPageNumbers: snapshot.docSettings?.showPageNumbers ?? true,
                    }).catch(() => setError('Không tạo được tệp Word (.docx).'));
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3.5 text-[13px] font-medium text-ink hover:bg-surface-3 disabled:opacity-40"
                >
                  <FileDown className="size-4" />
                  <span>Tải Word (.docx)</span>
                </button>
              ) : null}
              <button
                type="button"
                disabled={!ready || !printHtml || pdfBusy}
                onClick={() => {
                  if (!printHtml) return;
                  const suffix =
                    artifact === 'key' ? ' — Đáp án' : artifact === 'sheet' ? ' — Phiếu OMR' : '';
                  setPdfBusy(true);
                  setError('');
                  void downloadPdf({
                    title: `${published.title}${suffix}`,
                    html: printHtml,
                    showPageNumbers:
                      artifact === 'sheet' ? false : (snapshot.docSettings?.showPageNumbers ?? true),
                    fontFamily: snapshot.docSettings
                      ? printFontStackForChoice(snapshot.docSettings.font)
                      : undefined,
                  })
                    .catch((err) =>
                      setError(err instanceof Error ? err.message : 'Không tạo được tệp PDF.'),
                    )
                    .finally(() => setPdfBusy(false));
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 text-[13px] font-semibold text-white hover:bg-accent-hover disabled:opacity-40"
              >
                {pdfBusy ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />}
                <span>{pdfBusy ? 'Đang tạo PDF...' : 'Tải PDF'}</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {replacementSelections.length > 0 && (!reviewRows || pendingReplacements > 0) ? (
                <button type="button" className="text-[12px] font-medium text-accent hover:underline" onClick={() => {
                  setAdvancedOpen(true);
                  if (reviewRows) setShowReplacementReview(true);
                }}>
                  {reviewRows ? 'Duyệt câu thay thế' : 'Mở thiết lập câu thay thế'}
                </button>
              ) : null}
              {preview ? (
                <>
                  <Dropdown
                    align="end"
                    placement="above"
                    className="w-64 p-1"
                    trigger={({ toggle }) => (
                      <button
                        type="button"
                        disabled={!!busy || pdfBusy}
                        onClick={toggle}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[12px] font-medium text-ink hover:bg-surface-2 disabled:opacity-40"
                      >
                        {busy === 'zip' ? <Loader2 className="size-4 animate-spin" /> : <FolderArchive className="size-4 text-accent" />}
                        <span>{busy === 'zip' && zipProgress ? `Đang nén (${zipProgress})…` : 'ZIP / Excel đáp án'}</span>
                        <ChevronDown className="size-3.5 text-ink-3" />
                      </button>
                    )}
                  >
                    {(close) => (
                      <div className="space-y-0.5 text-[12.5px]">
                        <button
                          type="button"
                          onClick={() => { close(); void downloadBundleZip('docx'); }}
                          className="flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-ink hover:bg-surface-2"
                        >
                          <FolderArchive className="size-3.5 text-accent" />
                          <span>ZIP tách từng file Word (.docx)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { close(); void downloadBundleZip('pdf'); }}
                          className="flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-ink hover:bg-surface-2"
                        >
                          <FolderArchive className="size-3.5 text-ink-3" />
                          <span>ZIP tách từng file PDF (.pdf)</span>
                        </button>
                        {preview.variants.some((v) => v.answerKey.length > 0) ? (
                          <>
                            <button
                              type="button"
                              onClick={() => { close(); void downloadBundleWord('key'); }}
                              className="flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-ink hover:bg-surface-2"
                            >
                              <FileDown className="size-3.5 text-ink-3" />
                              <span>Word cả bộ đáp án (.docx)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => { close(); void downloadBundlePdf('key'); }}
                              className="flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-ink hover:bg-surface-2"
                            >
                              <FileDown className="size-3.5 text-ink-3" />
                              <span>PDF cả bộ đáp án (.pdf)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => { close(); downloadMasterKeyExcel(); }}
                              className="flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-ok hover:bg-surface-2"
                            >
                              <FileSpreadsheet className="size-3.5" />
                              <span>Excel bảng đáp án tổng hợp (.xlsx)</span>
                            </button>
                          </>
                        ) : null}
                      </div>
                    )}
                  </Dropdown>
                  <button type="button" disabled={!!busy || pdfBusy} onClick={() => void downloadBundleWord('exam')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line px-3 text-[12px] font-medium text-ink hover:bg-surface-2 disabled:opacity-40">
                    {busy === 'docx' ? <Loader2 className="size-4 animate-spin" /> : null}
                    Word cả bộ đề
                  </button>
                  <button type="button" disabled={pdfBusy || !!busy} onClick={() => void downloadBundlePdf('exam')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 text-[13px] font-semibold text-white hover:bg-accent-hover disabled:opacity-40">
                    {pdfBusy ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />}
                    {pdfBusy ? 'Đang tạo PDF…' : 'Tải đề'}
                  </button>
                </>
              ) : (
                <button type="button" disabled={!canGenerate} onClick={() => void generate()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 text-[13px] font-semibold text-white hover:bg-accent-hover disabled:opacity-40">
                  {busy === 'preview' ? <Loader2 className="size-4 animate-spin" /> : null}
                  {validCodes ? `Xem trước ${parsedCodes.length} mã đề` : 'Xem trước mã đề'}
                </button>
              )}
            </div>
          )}
        </footer>
      </section>

      <RubricEditorDialog
        open={rubricOpen}
        initialQuestions={keyQuestions}
        examTitle={snapshot.title}
        examHtml={snapshot.content}
        onClose={() => setRubricOpen(false)}
        onSave={(qs) => {
          setEditedQuestions(qs);
          onSaveAnswerKey?.(qs);
          invalidateAnswers();
        }}
      />
    </div>
  );
}
