'use client';

import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { basePath } from '@/lib/api-url';
import {
  TableProperties,
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  CloudOff,
  Command,
  Download,
  FileCheck2,
  FileDown,
  FileText,
  FileUp,
  GraduationCap,
  Hash,
  History,
  Loader2,
  MessageSquareText,
  MoreHorizontal,
  Gamepad2,
  PanelLeft,
  Presentation,
  Printer,
  Scissors,
  Search,
  Settings2,
  Share2,
  Sparkles,
  SpellCheck,
  SplitSquareHorizontal,
} from 'lucide-react';
import { useDoc, useDocs } from '@/lib/docs-store';
import { useAuth } from '@/lib/auth-context';
import { sanitize } from '@/lib/editor-model';
import { splitEmbeddedAnswerKey } from '@/lib/exam-answer-split';
import { healStructuredDom, reconcileStructure, type StructuredExam } from '@/lib/structured-exam';
import { useEditorHistory, type HistorySnapshot } from '@/lib/editor-history';
import { cleanPastedHtml } from '@/lib/editor-paste';
import { downloadDocx } from '@/lib/docx-export';
import { importDocxFile } from '@/lib/docx-import';
import { auditExamHealth } from '@/lib/exam-review';
import type { AnswerKeyChatContext } from '@/lib/server/chat-exam-types';
import {
  DEFAULT_DOC_SETTINGS,
  fetchDocSettingsFromServer,
  fontStackForChoice,
  loadDocSettings,
  mmToPx,
  printFontStackForChoice,
  saveDocSettings,
  syncDocSettingsToServer,
  type DocSettings,
} from '@/lib/doc-settings';
import {
  QUESTION_PLACEHOLDER_TEXT,
  QUESTION_PLACEHOLDER_TEXT_EN,
  buildQuestionTemplateHtml,
  detectExamLanguage,
  inferSectionQuestionKind,
} from '@/lib/question-templates';
import {
  isSectionBlock,
  nextQuestionNumberAfter,
  realSurfaceBlocks,
  renumberExamQuestions,
  resolveQuestionUnit,
} from '@/lib/question-unit';
import { parseAnswerKeyHtml } from '@/lib/grading/answer-key-html';
import type { FigureSpec } from '@/lib/geometry/spec';
import { Dialog } from '@/components/ui/dialog';
import { Dropdown } from '@/components/ui/dropdown';
import { escapeHtml, renderMath, renderMathInHtml } from '@/lib/math';
import { downloadPdf } from '@/lib/pdf-download';
import { CONTENT_HEIGHT, PAGE, layoutChoiceGrids } from '@/lib/layout';
import { splitAcrossPages, unsplitText } from '@/lib/split-text';
import { EditorToolbar } from './editor-toolbar';
import { EditorOutline } from './editor-outline';
import { AiPanel } from './ai-panel';
import { FigureDialog, type StudioTab } from './figure-dialog';
import type { MathVisualMode } from './math-visual-panel';
import { FindReplaceBar } from './find-replace-bar';
import { A4Ruler } from './a4-ruler';
import { VersionHistoryDialog } from './version-history-dialog';
import { MathPopover, type MathTarget } from './math-popover';
import { EmptyDocPromptCard } from './empty-doc-prompt-card';
import { InlineAiMenu, type InlineAiTarget } from './inline-ai-menu';
import { BlockGutterHandle, type SwapSimilarTarget } from './block-gutter-handle';
import { FigureInspectorOverlay } from './figure-inspector-overlay';
import { SimilarSwapPopover } from './similar-swap-popover';
import { QuickBankPopover } from './quick-bank-popover';
import { SlashCommandPopover, type CanvasSlashActionKind } from './slash-command-popover';
import { ExamReviewPopover } from './exam-review-popover';
import { DocSettingsDialog } from './doc-settings-dialog';
import { SourceReferencePane, type ReferenceSourcePage } from './source-reference-pane';
import { CommandPalette } from './command-palette';
import { FloatingAskBar } from './floating-ask-bar';
import { cn } from '@/lib/utils';
import { examContentHash } from '@/lib/exam-revision';
import { renderAnswerKeyHtml } from '@/lib/grading/answer-key-render';
import type { AnswerKeyQuestion } from '@/lib/grading/rubric';
import { MatrixQuestionNotes,matrixContextFor } from './matrix-question-notes';
import { MatrixDialog } from './matrix-dialog';
import { useMatrixReview } from '@/lib/use-matrix-review';
import { auditMatrix } from '@/lib/matrix-audit';
import { matrixInstructions } from '@/lib/exam-matrix';
import { SUBJECTS, subjectLabel } from '@/lib/site';
import { ExportDialog } from './export-dialog';
import { PresentationOverlay } from './presentation-overlay';
import { ShareDialog } from './share-dialog';
import { ReleaseDialog } from './release-dialog';
import { RubricEditorDialog } from './rubric-editor-dialog';
import { BankPickerDialog, type PickedBankNote } from './bank-picker-dialog';
import { exportPrintHtml, type ExportSnapshot } from '@/lib/editor-export';
import { SaveToQuestionBank } from '@/components/question-bank/save-to-question-bank';

type SaveState = 'idle' | 'saving' | 'saved';

const A4_WIDTH = 793.7; // 210mm at 96dpi
const A4_HEIGHT = 1122.5; // 297mm at 96dpi
const A4_PAGE_GAP = 24; // visual desk gap separating physical A4 sheets on screen

export function EditorWorkspace({ docId }: { docId: string }) {
  const { doc, ready, update } = useDoc(docId);
  const { docs, create, saveStatus } = useDocs();
  const { user } = useAuth();
  const router = useRouter();
  const pageRef = useRef<HTMLDivElement>(null);
  const selectedGameBlocks = useRef<number[]>([]);
  function captureGameSelection() {
    const surface = pageRef.current;
    const selection = window.getSelection();
    const range = selection?.rangeCount && !selection.isCollapsed ? selection.getRangeAt(0) : null;
    if (!surface || !range || !surface.contains(range.commonAncestorContainer)) {
      selectedGameBlocks.current = [];
      return;
    }
    const blocks = realSurfaceBlocks(surface);
    selectedGameBlocks.current = Array.from(new Set(blocks.flatMap((block, index) => {
      if (!range.intersectsNode(block)) return [];
      const unit = resolveQuestionUnit(surface, block);
      return [unit.isQuestion ? blocks.indexOf(unit.lead) : index];
    })));
  }
  const sheetRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const docxMenuInputRef = useRef<HTMLInputElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firstLoad = useRef(true);
  const isComposingRef = useRef(false);
  const artifactRef = useRef<StructuredExam | undefined>(undefined);
  const history = useEditorHistory(600);
  const [structure, setStructure] = useState<StructuredExam | undefined>(undefined);
  const identity = `${user?.id ?? 'guest'}:${docId}`;
  const identityRef = useRef(identity);
  identityRef.current = identity;

  const [title, setTitle] = useState('');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [zoom, setZoom] = useState(100);
  const [outlineOpen, setOutlineOpen] = useState(true);
  const [aiOpen, setAiOpen] = useState(true);
  const [selectedLibraryIds, setSelectedLibraryIds] = useState<string[]>([]);
  const [libraryRefreshTick, setLibraryRefreshTick] = useState(0);
  const [canvasMode, setCanvasMode] = useState<'a4' | 'focus'>('a4');
  const [emptyPromptDismissed, setEmptyPromptDismissed] = useState(false);
  const [externalAiTarget, setExternalAiTarget] = useState<InlineAiTarget | null>(null);
  const [swapTarget, setSwapTarget] = useState<SwapSimilarTarget | null>(null);
  const [swapNotice, setSwapNotice] = useState<{ label: string; html: string } | null>(null);
  const [quickBank, setQuickBank] = useState<{
    open: boolean;
    top: number;
    left: number;
    fromAt?: HTMLElement | null;
  }>({
    open: false,
    top: 160,
    left: 240,
    fromAt: null,
  });
  const [slashMenu, setSlashMenu] = useState<{
    open: boolean;
    query: string;
    top: number;
    left: number;
    blockEl: HTMLElement | null;
  }>({
    open: false,
    query: '',
    top: 160,
    left: 240,
    blockEl: null,
  });
  const [selectedSnippet, setSelectedSnippet] = useState<string | null>(null);
  const [pendingPrompt, setPendingPrompt] = useState<{ id: string; text: string } | null>(null);
  const [composerFocusRequest, setComposerFocusRequest] = useState(0);
  const [ocrTrigger, setOcrTrigger] = useState(0);
  const [spacerCount, setSpacerCount] = useState(0);
  const [exportSnapshot, setExportSnapshot] = useState<ExportSnapshot | null>(null);
  const [quickPrint, setQuickPrint] = useState(true);
  const [releaseVisited, setReleaseVisited] = useState(false);
  const closeExport = useCallback(() => setExportSnapshot(null), []);
  const [figureOpen, setFigureOpen] = useState(false);
  const [figureInit, setFigureInit] = useState<{ tab?: StudioTab; mathMode?: MathVisualMode }>({});
  const [findBar, setFindBar] = useState<{ open: boolean; replace: boolean }>({ open: false, replace: false });
  const [versionHistoryOpen, setVersionHistoryOpen] = useState(false);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [editorNotice, setEditorNotice] = useState<{ kind: 'warn' | 'error' | 'info'; message: string } | null>(null);
  const [pdfExporting, setPdfExporting] = useState(false);
  const jumpHighlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settingsSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [editingFigure, setEditingFigure] = useState<{ el: HTMLElement; spec: FigureSpec } | null>(
    null,
  );
  const [selectedFigureEl, setSelectedFigureEl] = useState<HTMLElement | null>(null);
  const [rubricOpen, setRubricOpen] = useState(false);
  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const [bankNotes, setBankNotes] = useState<PickedBankNote[]>([]);
  const [wordCountOpen, setWordCountOpen] = useState(false);
  const [confirmCompleteOpen, setConfirmCompleteOpen] = useState(false);
  const [spellCheckOn, setSpellCheckOn] = useState(false);
  const [matrixOpen, setMatrixOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [docSettings, setDocSettings] = useState<DocSettings>(DEFAULT_DOC_SETTINGS);
  const [referenceOpen, setReferenceOpen] = useState(false);
  const [referencePages, setReferencePages] = useState<ReferenceSourcePage[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [presentationOpen, setPresentationOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [canvasWidth, setCanvasWidth] = useState(0);
  const [sheetHeight, setSheetHeight] = useState(A4_HEIGHT);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const sync = () => setCanvasWidth(el.clientWidth);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready, doc?.id]);

  useEffect(() => {
    const el = sheetRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const sync = () => setSheetHeight(Math.max(A4_HEIGHT, el.offsetHeight));
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready, doc?.id]);

  const userScale = zoom / 100;
  const fitScale =
    canvasWidth > 0 ? Math.min(1, Math.max(0.42, (canvasWidth - 28) / A4_WIDTH)) : 1;
  const effectiveScale = zoom > 100 ? userScale : Math.min(userScale, fitScale);
  const effectiveZoom = Math.round(effectiveScale * 100);

  useEffect(() => {
    setEmptyPromptDismissed(false);
    setSwapTarget(null);
    setSwapNotice(null);
    setSlashMenu((prev) => ({ ...prev, open: false, blockEl: null }));
    setDocSettings(loadDocSettings(docId));
    try {
      const pending = window.sessionStorage.getItem('sdt.importWarnings');
      if (pending) {
        window.sessionStorage.removeItem('sdt.importWarnings');
        const parsed = JSON.parse(pending);
        if (Array.isArray(parsed)) setImportWarnings(parsed.map(String));
      } else {
        setImportWarnings([]);
      }
    } catch {
      setImportWarnings([]);
    }
  }, [docId]);

  useEffect(() => {
    if (!user || !docId) return;
    let active = true;
    void fetchDocSettingsFromServer(docId, basePath).then((remote) => {
      if (active && remote) setDocSettings(remote);
    });
    return () => {
      active = false;
    };
  }, [user, docId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindBar({ open: true, replace: false });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setFindBar({ open: true, replace: true });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const mode = window.localStorage.getItem('sdt.editor.canvasMode');
      if (mode === 'a4' || mode === 'focus') setCanvasMode(mode);
    } catch {
      /* storage unavailable */
    }
    if (window.innerWidth < 768) {
      setOutlineOpen(false);
    }
    if (window.innerWidth < 1100) {
      setAiOpen(false);
    }
    if (window.innerWidth <= 860) {
      const fitted = Math.max(
        45,
        Math.min(100, Math.floor(((window.innerWidth - 32) / A4_WIDTH) * 100)),
      );
      setZoom(fitted);
    }
  }, []);

  const [html, setHtml] = useState('');
  const [baseline, setBaseline] = useState('');
  const [mathTarget, setMathTarget] = useState<MathTarget | null>(null);
  const [answerKey, setAnswerKey] = useState<{
    state: 'idle' | 'loading' | 'done' | 'error';
    questions: Array<{ label: string; answer: string }>;
    message?: string;
  }>({ state: 'idle', questions: [] });

  const parentId = doc?.kind === 'answer-key' ? (doc.parentId ?? docId) : docId;
  const keyDocs = docs.filter((d) => d.kind === 'answer-key' && d.parentId === parentId);
  const saveToBankRef = useRef<(() => void) | null>(null);
  const triggerQuickBankSync = (rawExamHtml: string) => {
    if (!doc || doc.kind === 'answer-key' || !rawExamHtml.trim()) return;
    const matchedKey = keyDocs[0];
    void fetch(basePath('/api/question-bank/auto-sync'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        docId: doc.id,
        title: title.trim() || doc.title,
        rawHtml: splitEmbeddedAnswerKey(rawExamHtml).cleanExamHtml,
        answerKeyQuestions: matchedKey?.answerKeyQuestions,
      }),
    }).catch(() => {});
  };
  const tabs = [
    {
      id: parentId,
      label: 'Đề thi (Học sinh)',
      kind: 'exam' as const,
    },
    ...keyDocs.map((d) => ({
      id: d.id,
      label: 'Đáp án & Barem',
      kind: 'answer-key' as const,
    })),
  ];
  const hasAnswerKey = keyDocs.length > 0;
  const sourceExam = docs.find((item) => item.id === parentId);
  const activeKey = doc?.kind === 'answer-key' ? doc : keyDocs[0];
  const isAnswerKeyDoc = doc?.kind === 'answer-key';
  const cleanSourceExamContent = useMemo(
    () => (sourceExam ? splitEmbeddedAnswerKey(sourceExam.content).cleanExamHtml : ''),
    [sourceExam],
  );
  const keyNeedsReview =
    !!activeKey &&
    (!activeKey.sourceContentHash ||
      !sourceExam ||
      (activeKey.sourceContentHash !== examContentHash(sourceExam.content) &&
        activeKey.sourceContentHash !== examContentHash(cleanSourceExamContent)));
  const embeddedSplit = useMemo(
    () =>
      isAnswerKeyDoc
        ? { hasEmbeddedKey: false, cleanExamHtml: html, extractedKeyHtml: '' }
        : splitEmbeddedAnswerKey(html),
    [html, isAnswerKeyDoc],
  );
  const matrixBinding = sourceExam?.matrixBinding;
  const {review: reviewChangedQuestions,notice:matrixNotice,busy:matrixReviewBusy} = useMatrixReview(identity,parentId,user?.id,matrixBinding,update);

  const examInstructions = [docSettings.aiInstructions, matrixBinding && matrixInstructions(matrixBinding.template.matrix)].filter(Boolean).join('\n\n');
  const presentationAnswerKey = useMemo(() => {
    if (activeKey?.answerKeyQuestions?.length) return activeKey.answerKeyQuestions;
    if (activeKey?.content) return parseAnswerKeyHtml(activeKey.content);
    return [];
  }, [activeKey]);

  const matrixFindings = useMemo(() => {
    if (!matrixBinding) return [];
    const rubric = isAnswerKeyDoc ? parseAnswerKeyHtml(html) : activeKey && !keyNeedsReview ? presentationAnswerKey : undefined;
    return auditMatrix(isAnswerKeyDoc ? cleanSourceExamContent : embeddedSplit.cleanExamHtml,matrixBinding,rubric);
  }, [matrixBinding, isAnswerKeyDoc, html, activeKey, keyNeedsReview, presentationAnswerKey,cleanSourceExamContent,embeddedSplit.cleanExamHtml]);
  const deferredHtml = useDeferredValue(html);
  const reviewReport = useMemo(
    () =>
      isAnswerKeyDoc
        ? { questionCount: 0, totalExplicitPoints: null, issues: [] }
        : auditExamHealth({
            html: deferredHtml,
            hasAnswerKey,
            keyNeedsReview,
            answerKeyCount:
              hasAnswerKey && presentationAnswerKey.length > 0
                ? presentationAnswerKey.length
                : undefined,
          }),
    [deferredHtml, hasAnswerKey, keyNeedsReview, isAnswerKeyDoc, presentationAnswerKey.length],
  );
  const warnIssueCount = useMemo(
    () => reviewReport.issues.filter((i) => i.severity === 'warn').length,
    [reviewReport.issues],
  );

  const paginate = useCallback(
    (target: HTMLElement) => {
      target.querySelectorAll('[data-page-spacer]').forEach((el) => el.remove());
      unsplitText(target);

      if (canvasMode === 'focus') {
        setSpacerCount(0);
        return;
      }

      const budget = CONTENT_HEIGHT;

      splitAcrossPages(target, budget, (block, text) => {
        const clone = block.cloneNode(false) as HTMLElement;
        clone.textContent = text;
        return clone;
      });

      const blocks = Array.from(target.children) as HTMLElement[];
      if (!blocks.length) {
        setSpacerCount(0);
        return;
      }

      void target.offsetHeight;
      const heights = blocks.map((b) => b.getBoundingClientRect().height);
      let used = 0;
      let pageNum = 1;
      const createdSpacers: HTMLElement[] = [];

      for (let i = 0; i < blocks.length; i++) {
        const isManualBreak = blocks[i].classList.contains('page-break');
        const h = heights[i];
        if (isManualBreak || (used > 0 && used + h > budget)) {
          let start = i;
          if (!isManualBreak && blocks[i].matches('figure.doc-figure')) {
            let j = i - 1;
            while (j >= 0 && blocks[j].hasAttribute('data-page-spacer')) j -= 1;
            const lead = j >= 0 ? blocks[j] : null;
            if (lead && lead.tagName === 'P' && heights[j] <= budget * 0.3 && heights[j] + h <= budget) {
              start = j;
            }
          }

          // Subtract any kept-with-figure lead blocks so the spacer fills the true remainder of the previous page.
          let keptHeight = 0;
          for (let k = start; k < i; k += 1) keptHeight += heights[k];
          const usedBeforeStart = Math.max(0, used - keptHeight);
          const remainder = Math.max(0, budget - usedBeforeStart);

          const prevPage = pageNum;
          pageNum += 1;

          const spacer = document.createElement('div');
          spacer.setAttribute('data-page-spacer', String(pageNum));
          spacer.setAttribute('data-page-prev', String(prevPage));
          spacer.setAttribute('contenteditable', 'false');
          spacer.setAttribute('aria-hidden', 'true');
          spacer.style.setProperty('--spacer-rem', `${remainder.toFixed(2)}px`);
          spacer.style.setProperty('--spacer-pad-bottom', `${PAGE.padBottom}px`);
          spacer.style.setProperty('--spacer-gap', `${A4_PAGE_GAP}px`);
          spacer.style.setProperty('--spacer-pad-top', `${PAGE.padTop}px`);
          spacer.style.height = `${(remainder + PAGE.padBottom + A4_PAGE_GAP + PAGE.padTop).toFixed(2)}px`;
          blocks[start].before(spacer);
          createdSpacers.push(spacer);

          used = isManualBreak ? 0 : keptHeight;
        }
        if (!isManualBreak) used += h;
      }

      const totalPages = pageNum;
      for (const sp of createdSpacers) {
        sp.setAttribute('data-page-total', String(totalPages));
      }
      setSpacerCount(createdSpacers.length);
    },
    [canvasMode],
  );

  const paint = useCallback((target: HTMLElement, stored: string) => {
    target.innerHTML = stored;
    for (const el of Array.from(target.querySelectorAll<HTMLElement>('span.doc-math'))) {
      const latex = el.dataset.latex;
      if (latex) el.replaceWith(document.createTextNode(latex));
    }
    target.innerHTML = renderMathInHtml(target.innerHTML);
    for (const el of Array.from(target.querySelectorAll<HTMLElement>('span.doc-math'))) {
      el.setAttribute('contenteditable', 'false');
      const tex = el.querySelector('annotation[encoding="application/x-tex"]')?.textContent ?? '';
      el.dataset.latex = el.classList.contains('doc-math-display') ? `$$${tex}$$` : `$${tex}$`;
    }
    for (const fig of Array.from(target.querySelectorAll<HTMLElement>('figure.doc-figure'))) {
      fig.setAttribute('contenteditable', 'false');
      const cap = fig.querySelector<HTMLElement>('figcaption');
      if (cap) {
        cap.setAttribute('contenteditable', 'true');
        cap.setAttribute('spellcheck', 'false');
      }
    }
    layoutChoiceGrids(target);
  }, []);

  const relayout = useCallback(() => {
    if (isComposingRef.current) return;
    const el = pageRef.current;
    if (!el) return;
    layoutChoiceGrids(el);
    paginate(el);
  }, [paginate]);

  const unmath = useCallback((root: HTMLElement) => {
    const clone = root.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('[data-page-spacer], [data-temp-new]').forEach((el) => el.remove());
    unsplitText(clone);
    for (const el of Array.from(clone.querySelectorAll<HTMLElement>('span.doc-math'))) {
      if (el.dataset.latex) el.replaceWith(document.createTextNode(el.dataset.latex));
    }
    for (const el of Array.from(clone.querySelectorAll<HTMLElement>('figure.doc-figure, figure.doc-figure figcaption'))) {
      el.removeAttribute('contenteditable');
      el.removeAttribute('spellcheck');
    }
    clone.normalize();
    return clone.innerHTML;
  }, []);

  const layoutRaf = useRef<number | null>(null);
  const layoutTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (layoutTimer.current) clearTimeout(layoutTimer.current);
    if (layoutRaf.current) cancelAnimationFrame(layoutRaf.current);
    layoutTimer.current = setTimeout(() => {
      if (isComposingRef.current) return;
      layoutRaf.current = requestAnimationFrame(() => relayout());
    }, 180);
    return () => {
      if (layoutTimer.current) clearTimeout(layoutTimer.current);
      if (layoutRaf.current) cancelAnimationFrame(layoutRaf.current);
    };
  }, [html, zoom, relayout]);

  const seededFor = useRef<string | null>(null);
  const paintedBaselineRef = useRef<string | null>(null);
  const paintedNodeRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!ready || !doc || seededFor.current === identity) return;
    seededFor.current = identity;
    firstLoad.current = false;
    setTitle(doc.title);
    const next = sanitize(doc.content);
    artifactRef.current = reconcileStructure(next, doc.structure) ?? undefined;
    setStructure(artifactRef.current);
    setHtml(next);
    setBaseline(next);
    history.reset({ html: next, structure: artifactRef.current });
    if (pageRef.current) {
      paint(pageRef.current, next);
      paintedNodeRef.current = pageRef.current;
      paintedBaselineRef.current = sanitize(unmath(pageRef.current));
    } else {
      paintedNodeRef.current = null;
      paintedBaselineRef.current = null;
    }
  }, [ready, doc, identity, paint, unmath, history.reset]);

  // Repaint synchronously if `#doc-surface` ever remounts while the workspace stays alive.
  useLayoutEffect(() => {
    const el = pageRef.current;
    if (!ready || !doc || !el || seededFor.current !== identity) return;
    if (paintedNodeRef.current !== el) {
      const source = sanitize(html || doc.content);
      paint(el, source);
      paintedNodeRef.current = el;
      if (paintedBaselineRef.current === null) {
        paintedBaselineRef.current = sanitize(unmath(el));
      }
      relayout();
    }
  }, [ready, doc, identity, html, paint, unmath, relayout]);

  const liveRef = useRef({ doc, title, baseline, update, identity });
  liveRef.current = { doc, title, baseline, update, identity };
  const capture = useCallback(
    (healSplit = false) => {
      if (!pageRef.current) return '';
      if (healSplit) {
        const healed = healStructuredDom(
          pageRef.current,
          artifactRef.current,
          () => unmath(pageRef.current!),
        );
        artifactRef.current = healed;
        setStructure(healed);
        return unmath(pageRef.current);
      }
      const raw = unmath(pageRef.current);
      const nextStruct = reconcileStructure(raw, artifactRef.current) ?? undefined;
      artifactRef.current = nextStruct;
      setStructure(nextStruct);
      return raw;
    },
    [unmath],
  );

  const flush = useCallback(() => {
    const live = liveRef.current;
    if (
      !pageRef.current ||
      !live.doc ||
      seededFor.current !== live.identity ||
      identityRef.current !== live.identity ||
      paintedNodeRef.current !== pageRef.current
    )
      return;
    const next = capture();
    const nextStructure = reconcileStructure(next, artifactRef.current) ?? undefined;
    const nextTitle = live.title.trim() || live.doc.title;
    const unchangedContent =
      next === live.baseline ||
      (paintedBaselineRef.current !== null &&
        sanitize(next) === paintedBaselineRef.current &&
        live.baseline === sanitize(live.doc.content));
    if (
      unchangedContent &&
      nextTitle === live.doc.title &&
      JSON.stringify(nextStructure) === JSON.stringify(live.doc.structure)
    )
      return;
    setSaveState('saving');
    let keyPatch: {
      answerKeyQuestions?: AnswerKeyQuestion[] | undefined;
      sourceContentHash?: string | undefined;
    } = {};
    if (live.doc.kind === 'answer-key' && next !== live.baseline) {
      const parsed = parseAnswerKeyHtml(next);
      keyPatch = parsed.length
        ? { answerKeyQuestions: parsed }
        : { answerKeyQuestions: undefined, sourceContentHash: undefined };
    }
    live.update(live.doc.id, {
      content: next,
      structure: nextStructure,
      title: nextTitle,
      ...keyPatch,
    });
    liveRef.current = { ...live, baseline: next };
    setBaseline(next);
    setHtml(next);
    setTimeout(() => setSaveState('saved'), 280);
  }, [capture]);

  const applySnapshot = useCallback(
    (snap: HistorySnapshot | null) => {
      const el = pageRef.current;
      if (!snap || !el || !doc) return;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      const next = sanitize(snap.html);
      artifactRef.current = reconcileStructure(next, snap.structure) ?? undefined;
      setStructure(artifactRef.current);
      paint(el, next);
      setHtml(next);
      setBaseline(next);
      liveRef.current = { ...liveRef.current, baseline: next };
      update(doc.id, {
        content: next,
        structure: artifactRef.current,
        title: title.trim() || doc.title,
      });
      relayout();
    },
    [doc, paint, relayout, title, update],
  );

  useEffect(() => {
    if (!swapNotice) return;
    if (swapNotice.html !== html) {
      setSwapNotice(null);
      return;
    }
    const timeout = window.setTimeout(() => setSwapNotice(null), 8000);
    return () => window.clearTimeout(timeout);
  }, [html, swapNotice]);

  const handleUndo = useCallback(() => {
    setSwapNotice(null);
    const snap = history.undo();
    if (snap) applySnapshot(snap);
  }, [applySnapshot, history]);

  const handleRedo = useCallback(() => {
    const snap = history.redo();
    if (snap) applySnapshot(snap);
  }, [applySnapshot, history]);

  const scheduleSave = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(flush, 700);
  }, [flush]);

  /** Commits a DOM mutation inside `#doc-surface` into KaTeX + History + Autosave. */
  const commitSurfaceDom = useCallback(
    (shouldRenumber = false) => {
      const el = pageRef.current;
      if (!el) return;
      if (shouldRenumber) renumberExamQuestions(el);
      const nextRaw = unmath(el);
      paint(el, nextRaw);
      const saved = capture();
      setHtml(saved);
      history.pushSnapshot({ html: saved, structure: artifactRef.current });
      scheduleSave();
      relayout();
      return saved;
    },
    [capture, history, paint, relayout, scheduleSave, unmath],
  );

  const handleRenumberAll = useCallback(() => {
    const el = pageRef.current;
    if (!el) return;
    history.pushSnapshot({ html: capture(), structure: artifactRef.current });
    const changed = renumberExamQuestions(el);
    if (changed > 0) {
      commitSurfaceDom(false);
    }
  }, [capture, commitSurfaceDom, history]);

  const applyGenerated = (
    incoming: string,
    incomingStructure: StructuredExam | undefined,
    replace: boolean,
  ) => {
    const el = pageRef.current;
    if (!el || !doc || seededFor.current !== identity) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const current = capture();
    history.pushSnapshot({ html: current, structure: artifactRef.current });
    if (
      replace &&
      user &&
      doc.id &&
      current.replace(/<[^>]+>/g, '').trim().length >= 20
    ) {
      void fetch(basePath(`/api/documents/${encodeURIComponent(doc.id)}/versions`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim() || doc.title,
          content: current,
          label: 'Trước khi AI soạn lại',
        }),
      }).catch(() => {
        /* non-blocking backup snapshot */
      });
    }
    const rawClean = sanitize(incoming);
    const splitGen = isAnswerKeyDoc
      ? { hasEmbeddedKey: false, cleanExamHtml: rawClean, extractedKeyHtml: '' }
      : splitEmbeddedAnswerKey(rawClean);
    const clean = splitGen.hasEmbeddedKey ? splitGen.cleanExamHtml : rawClean;
    const incomingArtifact = reconcileStructure(clean, incomingStructure);
    const existingArtifact = reconcileStructure(current, artifactRef.current);
    const next = replace ? clean : current + clean;
    let candidate = incomingArtifact ?? undefined;
    if (!replace && current.trim()) {
      candidate =
        existingArtifact && incomingArtifact
          ? {
              version: 1,
              blocks: [...existingArtifact.blocks, ...incomingArtifact.blocks],
              questions: [...existingArtifact.questions, ...incomingArtifact.questions],
            }
          : undefined;
    }
    artifactRef.current = reconcileStructure(next, candidate) ?? undefined;
    setStructure(artifactRef.current);
    paint(el, next);
    const content = unmath(el);
    if(!isAnswerKeyDoc)void reviewChangedQuestions(current,content);
    artifactRef.current = reconcileStructure(content, artifactRef.current) ?? undefined;
    setStructure(artifactRef.current);
    setHtml(content);
    setBaseline(content);
    liveRef.current = { ...liveRef.current, baseline: content };
    history.pushSnapshot({ html: content, structure: artifactRef.current });
    update(doc.id, {
      content,
      structure: artifactRef.current,
      title: title.trim() || doc.title,
    });
  };

  const replaceMath = useCallback(
    (el: HTMLElement, latex: string, display: boolean) => {
      const page = pageRef.current;
      if (!page) return;
      history.pushSnapshot({ html: capture(), structure: artifactRef.current });
      const span = document.createElement('span');
      span.className = display ? 'doc-math doc-math-display' : 'doc-math';
      span.setAttribute('contenteditable', 'false');
      span.dataset.latex = display ? `$$${latex}$$` : `$${latex}$`;
      span.innerHTML = renderMath(latex, display);
      el.replaceWith(span);
      const next = capture();
      setHtml(next);
      history.pushSnapshot({ html: next, structure: artifactRef.current });
      scheduleSave();
      relayout();
    },
    [capture, history, relayout, scheduleSave],
  );

  const openMathEditor = useCallback(
    (el: HTMLElement, opts?: { isNew?: boolean; initialLatex?: string; display?: boolean }) => {
      const rawLatex =
        opts?.initialLatex ?? (el.dataset.latex ?? '').replace(/^\$\$?|\$\$?$/g, '').trim();
      const rect = el.getBoundingClientRect();
      const width = 416;
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
      const top = Math.min(rect.bottom + 8, window.innerHeight - 360);
      setMathTarget({
        el,
        latex: rawLatex,
        display: opts?.display ?? el.classList.contains('doc-math-display'),
        isNew: opts?.isNew,
        top,
        left,
      });
    },
    [],
  );

  const generateAnswerKey = useCallback(async (chatContext?: AnswerKeyChatContext) => {
    const examDoc = isAnswerKeyDoc ? sourceExam : doc;
    if (!examDoc) return;
    const rawExamSource =
      !isAnswerKeyDoc && pageRef.current ? unmath(pageRef.current) : examDoc.content;
    const sourceContent = splitEmbeddedAnswerKey(rawExamSource).cleanExamHtml;
    const sourceHash = examContentHash(sourceContent);
    const targetExamId = examDoc.id;
    const sourceIdentity = identity;
    setAnswerKey({ state: 'loading', questions: [] });
    flush();
    try {
      const res = await fetch(basePath('/api/exam-answer-key'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          exam: {
            title: isAnswerKeyDoc ? examDoc.title : title.trim() || examDoc.title,
            content: sourceContent,
          },
          chatContext,
        }),
      });
      const data = (await res.json()) as {
        codes?: Array<{
          questions?: AnswerKeyQuestion[];
        }>;
        message?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? data.message ?? 'Không tạo được đáp án.');
      if (identityRef.current !== sourceIdentity || seededFor.current !== sourceIdentity) {
        return;
      }
      if (
        !isAnswerKeyDoc &&
        pageRef.current &&
        examContentHash(splitEmbeddedAnswerKey(unmath(pageRef.current)).cleanExamHtml) !==
          sourceHash
      ) {
        throw new Error(
          'Đề đã thay đổi trong khi AI đang xử lý. Kết quả cũ không được lưu; hãy tạo lại đáp án.',
        );
      }
      const questions: AnswerKeyQuestion[] = data.codes?.[0]?.questions ?? [];
      if (!questions.length) throw new Error('Mô hình không trả về đáp án nào.');
      setAnswerKey({ state: 'done', questions });

      const section = document.createElement('div');
      section.innerHTML = renderAnswerKeyHtml(questions, document);
      section.innerHTML = renderMathInHtml(section.innerHTML);
      for (const el of Array.from(section.querySelectorAll<HTMLElement>('span.doc-math'))) {
        const tex = el.querySelector('annotation[encoding="application/x-tex"]')?.textContent ?? '';
        el.dataset.latex = el.classList.contains('doc-math-display') ? `$$${tex}$$` : `$${tex}$`;
      }
      layoutChoiceGrids(section);
      const keyHtml = section.innerHTML;

      const existing = docs.find((d) => d.kind === 'answer-key' && d.parentId === targetExamId);
      if (existing) {
        update(existing.id, {
          content: keyHtml,
          answerKeyQuestions: questions,
          sourceContentHash: sourceHash,
          updatedAt: new Date().toISOString(),
        });
        if (isAnswerKeyDoc && pageRef.current && doc?.id === existing.id) {
          paint(pageRef.current, keyHtml);
          const rawKey = unmath(pageRef.current);
          setHtml(rawKey);
          setBaseline(rawKey);
          liveRef.current = { ...liveRef.current, baseline: rawKey };
        }
      } else {
        create({
          title: `Đáp án – ${isAnswerKeyDoc ? examDoc.title : title.trim() || examDoc.title}`,
          content: keyHtml,
          answerKeyQuestions: questions,
          sourceContentHash: sourceHash,
          kind: 'answer-key',
          parentId: targetExamId,
          subject: examDoc.subject,
          grade: examDoc.grade,
        });
      }
    } catch (err) {
      setAnswerKey({
        state: 'error',
        questions: [],
        message: err instanceof Error ? err.message : 'Không tạo được đáp án.',
      });
    }
  }, [create, doc, docs, isAnswerKeyDoc, paint, sourceExam, title, update, unmath, flush, identity]);

  useEffect(() => {
    const onBeforeUnload = () => flush();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flush]);

  useEffect(() => {
    if (!doc || firstLoad.current) return;
    if (title !== doc.title) scheduleSave();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title]);

  useLayoutEffect(() => {
    if (!doc || saveState !== 'idle') return;
    const t = setTimeout(() => setSaveState('idle'), 2400);
    return () => clearTimeout(t);
  }, [saveState, doc]);

  const handleApplyInlineAi = useCallback(
    ({
      target,
      newHtml,
      mode,
    }: {
      target: InlineAiTarget;
      newHtml: string;
      mode: 'replace' | 'insert-after';
    }) => {
      const el = pageRef.current;
      if (!el) return;
      if(target.unitBlocks?.length && target.unitBlocks.some(block=>!el.contains(block))) {
        setEditorNotice({
          kind: 'warn',
          message: 'Câu đã thay đổi kể từ khi mở bản xem trước. Hãy chọn lại câu và tạo bản sửa mới.',
        });
        return;
      }
      const before = capture();
      history.pushSnapshot({ html: before, structure: artifactRef.current });
      const clean = sanitize(newHtml);
      const tpl = document.createElement('template');
      tpl.innerHTML = clean;

      const connectedUnit = (target.unitBlocks ?? []).filter(
        (b) => b.isConnected && el.contains(b),
      );
      if (!connectedUnit.length && target.blockEl?.isConnected && el.contains(target.blockEl)) {
        connectedUnit.push(target.blockEl);
      }

      if (connectedUnit.length) {
        if (mode === 'replace') {
          const blockId = connectedUnit.length === 1 ? connectedUnit[0].getAttribute('data-sdt-block') : null;
          if (blockId && tpl.content.children.length === 1) {
            tpl.content.firstElementChild?.setAttribute('data-sdt-block', blockId);
          }
          connectedUnit[0].before(tpl.content);
          for (const b of connectedUnit) b.remove();
        } else {
          connectedUnit[connectedUnit.length - 1].after(tpl.content);
        }
      } else if (target.range && el.contains(target.range.commonAncestorContainer)) {
        const range = target.range;
        if (mode === 'replace') {
          range.deleteContents();
          range.insertNode(tpl.content);
        } else {
          range.collapse(false);
          range.insertNode(tpl.content);
        }
      } else {
        el.insertAdjacentHTML('beforeend', clean);
      }

      const after = commitSurfaceDom(mode === 'insert-after');
      if(after!==undefined && !isAnswerKeyDoc) void reviewChangedQuestions(before,after);
    },
    [capture, commitSurfaceDom, history, reviewChangedQuestions,isAnswerKeyDoc],
  );

  const handleInsertAfterBlock = useCallback(
    (block: HTMLElement, snippet: string, autoRenumber = false) => {
      const el = pageRef.current;
      if (!el || !block.isConnected || !el.contains(block)) return;
      history.pushSnapshot({ html: capture(), structure: artifactRef.current });
      const tpl = document.createElement('template');
      tpl.innerHTML = sanitize(snippet);
      block.after(tpl.content);
      commitSurfaceDom(autoRenumber);
    },
    [capture, commitSurfaceDom, history],
  );

  const handleReplaceUnitHtml = useCallback(
    (unitBlocks: HTMLElement[], snippet: string) => {
      const el = pageRef.current;
      const valid = unitBlocks.filter((b) => b.isConnected && el?.contains(b));
      if (!el || !valid.length) return;
      history.pushSnapshot({ html: capture(), structure: artifactRef.current });
      const tpl = document.createElement('template');
      tpl.innerHTML = sanitize(snippet);
      const scroll = scrollRef.current;
      const previousTop = scroll?.scrollTop;
      valid[0].before(tpl.content);
      for (const b of valid) b.remove();
      const saved = commitSurfaceDom(true);
      if (scroll && previousTop !== undefined) scroll.scrollTop = previousTop;
      return saved;
    },
    [capture, commitSurfaceDom, history],
  );

  const handleDuplicateUnit = useCallback(
    (unitBlocks: HTMLElement[]) => {
      const el = pageRef.current;
      const valid = unitBlocks.filter((b) => b.isConnected && el?.contains(b));
      if (!el || !valid.length) return;
      history.pushSnapshot({ html: capture(), structure: artifactRef.current });
      const frag = document.createDocumentFragment();
      for (const b of valid) {
        const clone = b.cloneNode(true) as HTMLElement;
        clone.removeAttribute('data-sdt-block');
        for (const sub of Array.from(clone.querySelectorAll('[data-sdt-block]'))) {
          sub.removeAttribute('data-sdt-block');
        }
        frag.appendChild(clone);
      }
      valid[valid.length - 1].after(frag);
      commitSurfaceDom(true);
    },
    [capture, commitSurfaceDom, history],
  );

  const handleMoveUnit = useCallback(
    (unitBlocks: HTMLElement[], direction: 'up' | 'down') => {
      const el = pageRef.current;
      const valid = unitBlocks.filter((b) => b.isConnected && el?.contains(b));
      if (!el || !valid.length) return;
      const all = realSurfaceBlocks(el);
      const firstIdx = all.indexOf(valid[0]);
      const lastIdx = all.indexOf(valid[valid.length - 1]);
      if (firstIdx === -1 || lastIdx === -1) return;

      if (direction === 'up') {
        if (firstIdx === 0) return;
        const prevBlock = all[firstIdx - 1];
        const prevUnit = resolveQuestionUnit(el, prevBlock);
        const anchor = prevUnit.blocks[0];
        history.pushSnapshot({ html: capture(), structure: artifactRef.current });
        for (const b of valid) anchor.before(b);
        commitSurfaceDom(true);
      } else {
        if (lastIdx >= all.length - 1) return;
        const nextBlock = all[lastIdx + 1];
        const nextUnit = resolveQuestionUnit(el, nextBlock);
        const anchor = nextUnit.blocks[nextUnit.blocks.length - 1];
        history.pushSnapshot({ html: capture(), structure: artifactRef.current });
        const frag = document.createDocumentFragment();
        for (const b of valid) frag.appendChild(b);
        anchor.after(frag);
        commitSurfaceDom(true);
      }
    },
    [capture, commitSurfaceDom, history],
  );

  const handleDeleteUnit = useCallback(
    (unitBlocks: HTMLElement[]) => {
      const el = pageRef.current;
      const valid = unitBlocks.filter((b) => b.isConnected && el?.contains(b));
      if (!el || !valid.length) return;
      history.pushSnapshot({ html: capture(), structure: artifactRef.current });
      for (const b of valid) b.remove();
      if (realSurfaceBlocks(el).length === 0) {
        el.innerHTML = '<p><br></p>';
      }
      commitSurfaceDom(true);
    },
    [capture, commitSurfaceDom, history],
  );

  const handleReorderUnit = useCallback(
    (draggedBlocks: HTMLElement[], anchorBlock: HTMLElement, placement: 'before' | 'after') => {
      const el = pageRef.current;
      const valid = draggedBlocks.filter((b) => b.isConnected && el?.contains(b));
      if (!el || !valid.length || !anchorBlock.isConnected || !el.contains(anchorBlock)) return;
      if (valid.includes(anchorBlock)) return;

      history.pushSnapshot({ html: capture(), structure: artifactRef.current });
      const frag = document.createDocumentFragment();
      for (const b of valid) frag.appendChild(b);
      if (placement === 'before') anchorBlock.before(frag);
      else anchorBlock.after(frag);
      commitSurfaceDom(true);
    },
    [capture, commitSurfaceDom, history],
  );

  const handleAddReferenceFiles = useCallback((files: File[]) => {
    const valid = files.filter((f) => f.type.startsWith('image/')).slice(0, 8);
    if (!valid.length) return;
    setReferenceOpen(true);
    for (const file of valid) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result ?? '');
        if (!dataUrl) return;
        setReferencePages((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            dataUrl,
          },
        ]);
      };
      reader.readAsDataURL(file);
    }
  }, []);

  const handleApplyExamHeader = useCallback(
    (headerHtml: string) => {
      const el = pageRef.current;
      if (!el) return;
      history.pushSnapshot({ html: capture(), structure: artifactRef.current });
      const existingHeader = el.querySelector(':scope > .doc-header');
      const tpl = document.createElement('template');
      tpl.innerHTML = sanitize(headerHtml);
      if (existingHeader) {
        existingHeader.replaceWith(tpl.content);
      } else {
        el.prepend(tpl.content);
      }
      commitSurfaceDom(false);
    },
    [capture, commitSurfaceDom, history],
  );

  const triggerPromptViaPanel = useCallback((promptText: string) => {
    setAiOpen(true);
    setPendingPrompt({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, text: promptText });
  }, []);

  useEffect(() => {
    if (!editorNotice || editorNotice.kind === 'error') return;
    const t = setTimeout(() => setEditorNotice(null), 6000);
    return () => clearTimeout(t);
  }, [editorNotice]);

  useEffect(
    () => () => {
      if (jumpHighlightTimerRef.current) clearTimeout(jumpHighlightTimerRef.current);
    },
    [],
  );

  const consumedInitialPromptRef = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || !doc || consumedInitialPromptRef.current === doc.id) return;
    const params = new URLSearchParams(window.location.search);
    let stored = '';
    try {
      const key = `sdt.initialPrompt.${doc.id}`;
      stored = window.sessionStorage.getItem(key)?.trim() ?? '';
      if (stored) window.sessionStorage.removeItem(key);
    } catch {
      /* ignore */
    }
    const queryPrompt = params.get('initialPrompt')?.trim() ?? '';
    const initial = stored || queryPrompt;
    consumedInitialPromptRef.current = doc.id;
    if (!initial) return;
    if (queryPrompt) {
      params.delete('initialPrompt');
      const qs = params.toString();
      const cleanUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
      window.history.replaceState(null, '', cleanUrl);
    }
    setEmptyPromptDismissed(true);
    triggerPromptViaPanel(initial);
  }, [ready, doc, triggerPromptViaPanel]);

  if (!ready) {
    return (
      <div className="grid flex-1 place-items-center text-ink-4">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="grid flex-1 place-items-center bg-surface-2">
        <div className="text-center">
          <p className="font-display text-2xl font-medium">Không mở được đề</p>
          <p className="mt-2 text-[14px] text-ink-3">
            Đề này chưa có trong máy bạn, hoặc đã bị xoá.
          </p>
          <Link
            href="/my-exams"
            className="mt-5 inline-flex h-10 items-center rounded-md bg-accent px-4 text-[14px] font-semibold text-white hover:bg-accent-hover"
          >
            Xem kho đề của tôi
          </Link>
        </div>
      </div>
    );
  }

  const openExport = (mode: "quick" | "release" = "quick") => {
    const exam = isAnswerKeyDoc ? sourceExam : doc;
    if (!exam) return;
    const liveContent = pageRef.current ? sanitize(unmath(pageRef.current)) : doc.content;
    const rawExamHtml = isAnswerKeyDoc ? exam.content : liveContent;
    const splitResult = splitEmbeddedAnswerKey(rawExamHtml);
    const cleanExamContent = splitResult.hasEmbeddedKey ? splitResult.cleanExamHtml : rawExamHtml;
    const key = activeKey;
    const keyContent = isAnswerKeyDoc ? liveContent : key?.content;
    const uneditedSinceLoad =
      !isAnswerKeyDoc &&
      paintedBaselineRef.current !== null &&
      liveContent === paintedBaselineRef.current;
    const effectiveKeyHash =
      key?.sourceContentHash &&
      (key.sourceContentHash === examContentHash(exam.content) ||
        key.sourceContentHash === examContentHash(cleanExamContent))
        ? examContentHash(cleanExamContent)
        : uneditedSinceLoad &&
            key?.sourceContentHash &&
            key.sourceContentHash === examContentHash(exam.content)
          ? examContentHash(cleanExamContent)
          : key?.sourceContentHash;
    flush();
    setQuickPrint(mode === "quick");
    setReleaseVisited(mode === "release");
    setExportSnapshot({
      sourceExamId: exam.id,
      title: isAnswerKeyDoc ? exam.title : title.trim() || exam.title,
      content: cleanExamContent,
      subject: exam.subject,
      docSettings,
      answerKey:
        key && keyContent
          ? {
              content: keyContent,
              sourceContentHash: effectiveKeyHash,
              answerKeyQuestions:
                isAnswerKeyDoc && liveContent !== baseline ? undefined : key.answerKeyQuestions,
            }
          : undefined,
    });
  };

  const handleDetachEmbeddedKey = () => {
    const el = pageRef.current;
    if (!el || !doc || isAnswerKeyDoc || !embeddedSplit.hasEmbeddedKey) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const current = capture();
    history.pushSnapshot({ html: current, structure: artifactRef.current });

    const cleanedExam = sanitize(embeddedSplit.cleanExamHtml);
    paint(el, cleanedExam);
    const savedExam = unmath(el);
    artifactRef.current = reconcileStructure(savedExam, artifactRef.current) ?? undefined;
    setStructure(artifactRef.current);
    setHtml(savedExam);
    setBaseline(savedExam);
    liveRef.current = { ...liveRef.current, baseline: savedExam };
    history.pushSnapshot({ html: savedExam, structure: artifactRef.current });
    update(doc.id, {
      content: savedExam,
      structure: artifactRef.current,
      title: title.trim() || doc.title,
    });
    relayout();

    const parsedQuestions = parseAnswerKeyHtml(embeddedSplit.extractedKeyHtml);
    const hasCompletePoints =
      parsedQuestions.length > 0 && parsedQuestions.every((q) => Boolean(q.points?.trim()));
    if (hasCompletePoints) {
      saveStructuredKey(parsedQuestions);
    } else {
      const sourceHash = examContentHash(savedExam);
      const existing = activeKey;
      if (existing) {
        update(existing.id, {
          content: sanitize(embeddedSplit.extractedKeyHtml),
          sourceContentHash: sourceHash,
          updatedAt: new Date().toISOString(),
        });
      } else {
        create({
          title: `Đáp án – ${title.trim() || doc.title}`,
          content: sanitize(embeddedSplit.extractedKeyHtml),
          sourceContentHash: sourceHash,
          kind: 'answer-key',
          parentId: doc.id,
          subject: doc.subject,
          grade: doc.grade,
        });
      }
      void generateAnswerKey();
    }
  };

  const insertSnippet = (snippet: string) => {
    const el = pageRef.current;
    if (!el) return;
    history.pushSnapshot({ html: capture(), structure: artifactRef.current });
    const sel = window.getSelection();
    const caretInside =
      !!sel && sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).commonAncestorContainer);
    if (caretInside) {
      el.focus();
      document.execCommand('insertHTML', false, snippet);
    } else {
      el.insertAdjacentHTML('beforeend', snippet);
    }
    commitSurfaceDom(false);
  };

  const insertMathAtCaret = (displayMode = false) => {
    const el = pageRef.current;
    if (!el) return;
    const sel = window.getSelection();
    const caretInside =
      !!sel && sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).commonAncestorContainer);

    const selectedText = caretInside ? (sel?.toString() ?? '').trim() : '';
    const initialLatex = selectedText.replace(/^\$\$?|\$\$?$/g, '').trim();
    const isNew = !initialLatex;

    if (!isNew) {
      history.pushSnapshot({ html: capture(), structure: artifactRef.current });
    }

    const span = document.createElement('span');
    span.className = displayMode ? 'doc-math doc-math-display' : 'doc-math';
    span.setAttribute('contenteditable', 'false');
    if (isNew) span.dataset.tempNew = '1';
    const seedTex = initialLatex || '\\square';
    span.dataset.latex = displayMode ? `$$${seedTex}$$` : `$${seedTex}$`;
    span.innerHTML = renderMath(seedTex, displayMode);

    if (caretInside && sel) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(span);
      range.setStartAfter(span);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    } else {
      const p = document.createElement('p');
      p.appendChild(span);
      el.appendChild(p);
    }

    if (!isNew) {
      const next = capture();
      setHtml(next);
      history.pushSnapshot({ html: next, structure: artifactRef.current });
      scheduleSave();
    }

    openMathEditor(span, { isNew, initialLatex, display: displayMode });
  };

  const applyTemplate = (tplHtml: string, nextTitleOverride?: string) => {
    const el = pageRef.current;
    if (!el || !doc) return;
    history.pushSnapshot({ html: capture(), structure: artifactRef.current });
    artifactRef.current = undefined;
    setStructure(undefined);
    const clean = sanitize(tplHtml);
    paint(el, clean);
    const savedHtml = unmath(el);
    const finalTitle = nextTitleOverride?.trim() || title.trim() || doc.title;
    if (nextTitleOverride?.trim()) setTitle(nextTitleOverride.trim());
    setHtml(savedHtml);
    setBaseline(savedHtml);
    liveRef.current = { ...liveRef.current, baseline: savedHtml, title: finalTitle };
    history.pushSnapshot({ html: savedHtml, structure: undefined });
    update(doc.id, { content: savedHtml, structure: undefined, title: finalTitle });
  };

  const handleImportDocx = async (file: File) => {
    try {
      const imported = await importDocxFile(file);
      const isCurrentBlank =
        !html.replace(/<[^>]+>/g, '').trim() && !/<(img|figure|table|svg)\b/i.test(html);
      if (isCurrentBlank && !isAnswerKeyDoc) {
        applyTemplate(imported.html, imported.title);
        setEmptyPromptDismissed(true);
        setImportWarnings(imported.warnings ?? []);
      } else {
        flush();
        if (imported.warnings?.length) {
          try {
            window.sessionStorage.setItem('sdt.importWarnings', JSON.stringify(imported.warnings));
          } catch {
            /* ignore */
          }
        }
        const newId = create({
          title: imported.title,
          content: imported.html,
          subject: '',
          grade: null,
        });
        router.push(`/doc/${newId}`);
      }
    } catch (err) {
      setEditorNotice({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Không đọc được tệp Word (.docx).',
      });
    }
  };

  const handleSelectCanvasSlash = (kind: CanvasSlashActionKind) => {
    const el = pageRef.current;
    const slashBlock = slashMenu.blockEl;
    setSlashMenu((prev) => ({ ...prev, open: false, blockEl: null }));
    if (!el) return;

    const allBlocks = realSurfaceBlocks(el);
    const idx = slashBlock ? allBlocks.indexOf(slashBlock) : -1;
    const prevBlock = idx > 0 ? allBlocks[idx - 1] : null;
    const nextNum = nextQuestionNumberAfter(el, prevBlock);

    const replaceSlashBlockWithHtml = (snippet: string, shouldRenumber = false) => {
      history.pushSnapshot({ html: capture(), structure: artifactRef.current });
      const tpl = document.createElement('template');
      tpl.innerHTML = sanitize(snippet);
      if (slashBlock && slashBlock.isConnected && el.contains(slashBlock)) {
        slashBlock.replaceWith(tpl.content);
      } else {
        el.insertAdjacentHTML('beforeend', sanitize(snippet));
      }
      commitSurfaceDom(shouldRenumber);
    };

    const clearSlashBlockAndPlaceCaret = () => {
      if (slashBlock && slashBlock.isConnected && el.contains(slashBlock)) {
        slashBlock.innerHTML = '<br>';
        const r = document.createRange();
        r.setStart(slashBlock, 0);
        r.collapse(true);
        const s = window.getSelection();
        s?.removeAllRanges();
        s?.addRange(r);
      }
    };

    const examLang = detectExamLanguage(html, doc.subject);

    switch (kind) {
      case 'ai':
        clearSlashBlockAndPlaceCaret();
        if (slashBlock && slashBlock.isConnected) {
          const rect = slashBlock.getBoundingClientRect();
          setExternalAiTarget({
            html: '<p></p>',
            text: title || 'Đề đang soạn',
            wordCount: 0,
            top: Math.min(rect.bottom + 8, window.innerHeight - 380),
            left: Math.max(12, Math.min(rect.left, window.innerWidth - 420)),
            blockEl: slashBlock,
          });
        } else {
          triggerPromptViaPanel('Soạn tiếp 1 câu hỏi phù hợp cho đề đang mở.');
        }
        break;
      case 'mc':
        replaceSlashBlockWithHtml(buildQuestionTemplateHtml('mc', nextNum, examLang), true);
        break;
      case 'en-mc':
        replaceSlashBlockWithHtml(buildQuestionTemplateHtml('mc', nextNum, 'en'), true);
        break;
      case 'tf':
        replaceSlashBlockWithHtml(buildQuestionTemplateHtml('tf', nextNum, examLang), true);
        break;
      case 'short':
        replaceSlashBlockWithHtml(buildQuestionTemplateHtml('short', nextNum, examLang), true);
        break;
      case 'essay':
        replaceSlashBlockWithHtml(buildQuestionTemplateHtml('essay', nextNum, examLang), true);
        break;
      case 'context':
        replaceSlashBlockWithHtml(buildQuestionTemplateHtml('context', nextNum, examLang));
        break;
      case 'dotted':
        replaceSlashBlockWithHtml(buildQuestionTemplateHtml('dotted', nextNum, examLang));
        break;
      case 'math-inline':
        clearSlashBlockAndPlaceCaret();
        insertMathAtCaret(false);
        break;
      case 'math-display':
        clearSlashBlockAndPlaceCaret();
        insertMathAtCaret(true);
        break;
      case 'figure':
        clearSlashBlockAndPlaceCaret();
        setEditingFigure(null);
        setFigureOpen(true);
        break;
      case 'table':
        replaceSlashBlockWithHtml(
          '<table><tbody><tr><th>Cột 1</th><th>Cột 2</th><th>Cột 3</th></tr><tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table><p><br></p>',
        );
        break;
      case 'section':
        replaceSlashBlockWithHtml(
          `${buildQuestionTemplateHtml('section', 1, examLang)}${buildQuestionTemplateHtml('mc', 1, examLang)}`,
          true,
        );
        break;
      case 'page-break':
        replaceSlashBlockWithHtml('<p class="page-break">&nbsp;</p><p><br></p>');
        break;
    }
  };

  /**
   * Alt+Enter detects the active exam section above the caret,
   * inserts the matching unified question template, auto-renumbers, and selects
   * the placeholder text so the teacher can type immediately.
   */
  const handleSmartAddQuestion = () => {
    const el = pageRef.current;
    if (!el) return;
    const blocks = realSurfaceBlocks(el);
    const sel = window.getSelection();
    let anchorBlock: HTMLElement | null = null;
    if (sel && sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).startContainer)) {
      let node: HTMLElement | null =
        sel.getRangeAt(0).startContainer.nodeType === Node.ELEMENT_NODE
          ? (sel.getRangeAt(0).startContainer as HTMLElement)
          : sel.getRangeAt(0).startContainer.parentElement;
      while (node && node.parentElement !== el) node = node.parentElement;
      if (node && !node.hasAttribute('data-page-spacer')) {
        const unit = resolveQuestionUnit(el, node);
        anchorBlock = unit.blocks[unit.blocks.length - 1] ?? node;
      }
    }

    // If no caret inside surface, insert right before the closing "HẾT" / "THE END" line or at the end
    if (!anchorBlock && blocks.length > 0) {
      const endLineIdx = blocks.findIndex((b) =>
        /—+\s*(?:HẾT|THE\s+END)\s*—+|\bTHE\s+END\b|Thí sinh không được sử dụng tài liệu/i.test(
          (b.textContent ?? '').trim(),
        ),
      );
      anchorBlock = endLineIdx > 0 ? blocks[endLineIdx - 1] : blocks[blocks.length - 1];
    }

    // Walk backward from anchorBlock to find the active section heading
    const anchorIdx = anchorBlock ? blocks.indexOf(anchorBlock) : blocks.length - 1;
    let sectionHeading = '';
    for (let i = anchorIdx; i >= 0; i -= 1) {
      if (isSectionBlock(blocks[i]) && /^(?:PHẦN|PART|SECTION)\s+/i.test((blocks[i].textContent ?? '').trim())) {
        sectionHeading = blocks[i].textContent ?? '';
        break;
      }
    }

    const qKind = inferSectionQuestionKind(sectionHeading);
    const nextNum = nextQuestionNumberAfter(el, anchorBlock);
    const examLang = detectExamLanguage(html, doc.subject);
    const snippet = buildQuestionTemplateHtml(qKind, nextNum, examLang);

    history.pushSnapshot({ html: capture(), structure: artifactRef.current });
    const tpl = document.createElement('template');
    tpl.innerHTML = sanitize(snippet);
    const insertedLead = tpl.content.firstElementChild as HTMLElement | null;

    if (anchorBlock && anchorBlock.isConnected && el.contains(anchorBlock)) {
      anchorBlock.after(tpl.content);
    } else {
      el.appendChild(tpl.content);
    }
    commitSurfaceDom(true);

    // Select placeholder text so teacher can start typing right away
    if (insertedLead && insertedLead.isConnected) {
      insertedLead.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      const walker = document.createTreeWalker(insertedLead, NodeFilter.SHOW_TEXT);
      let textNode = walker.nextNode() as Text | null;
      const placeholderText =
        examLang === 'en' ? QUESTION_PLACEHOLDER_TEXT_EN : QUESTION_PLACEHOLDER_TEXT;
      while (textNode) {
        const pos = textNode.data.indexOf(placeholderText);
        if (pos >= 0) {
          const r = document.createRange();
          r.setStart(textNode, pos);
          r.setEnd(textNode, pos + placeholderText.length);
          const s = window.getSelection();
          el.focus();
          s?.removeAllRanges();
          s?.addRange(r);
          break;
        }
        textNode = walker.nextNode() as Text | null;
      }
    }
  };

  const saveStructuredKey = (questions: AnswerKeyQuestion[]) => {
    const exam = isAnswerKeyDoc ? sourceExam : doc;
    if (!exam) return;
    const liveExamHtml = pageRef.current ? sanitize(unmath(pageRef.current)) : exam.content;
    const examHtml = isAnswerKeyDoc
      ? exam.content
      : paintedBaselineRef.current !== null && liveExamHtml === paintedBaselineRef.current
        ? exam.content
        : liveExamHtml;
    const sourceHash = examContentHash(examHtml);
    const section = document.createElement('div');
    section.innerHTML = renderAnswerKeyHtml(questions, document);
    section.innerHTML = renderMathInHtml(section.innerHTML);
    for (const span of Array.from(section.querySelectorAll<HTMLElement>('span.doc-math'))) {
      const tex = span.querySelector('annotation[encoding="application/x-tex"]')?.textContent ?? '';
      span.setAttribute('contenteditable', 'false');
      span.dataset.latex = span.classList.contains('doc-math-display') ? `$$${tex}$$` : `$${tex}$`;
    }
    layoutChoiceGrids(section);
    const keyHtml = section.innerHTML;
    const existing = activeKey;
    if (existing) {
      update(existing.id, {
        content: keyHtml,
        answerKeyQuestions: questions,
        sourceContentHash: sourceHash,
        updatedAt: new Date().toISOString(),
      });
      if (isAnswerKeyDoc && pageRef.current) {
        paint(pageRef.current, keyHtml);
        setHtml(unmath(pageRef.current));
        setBaseline(unmath(pageRef.current));
      }
      setExportSnapshot((prev) =>
        prev
          ? {
              ...prev,
              answerKey: {
                content: keyHtml,
                sourceContentHash: sourceHash,
                answerKeyQuestions: questions,
              },
            }
          : null,
      );
    } else {
      create({
        title: `Đáp án – ${exam.title}`,
        content: keyHtml,
        answerKeyQuestions: questions,
        sourceContentHash: sourceHash,
        kind: 'answer-key',
        parentId: exam.id,
        subject: exam.subject,
        grade: exam.grade,
      });
      setExportSnapshot((prev) =>
        prev
          ? {
              ...prev,
              answerKey: {
                content: keyHtml,
                sourceContentHash: sourceHash,
                answerKeyQuestions: questions,
              },
            }
          : null,
      );
    }
  };

  const handleRasterImageFile = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxW = 1100;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let hasAlpha = false;
        if (file.type === 'image/png' || file.type === 'image/webp') {
          try {
            const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
            for (let i = 3; i < pixels.length; i += 16) {
              if (pixels[i] < 250) {
                hasAlpha = true;
                break;
              }
            }
          } catch {
            hasAlpha = true;
          }
        }
        const dataUrl = hasAlpha
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', 0.85);
        insertSnippet(
          `<figure class="doc-figure" contenteditable="false"><img src="${dataUrl}" alt="${escapeHtml(file.name)}" /></figure><p><br></p>`,
        );
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  const wordStats = (() => {
    const plain = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const words = plain ? plain.split(' ').length : 0;
    const chars = plain.replace(/\s+/g, '').length;
    const questions = isAnswerKeyDoc
      ? (html.match(/\b(?:Câu|Bài|Question)\s+\d+/gi) ?? []).length
      : reviewReport.questionCount;
    return {
      words,
      chars,
      questions,
      pages: Math.max(spacerCount + 1, (html.match(/page-break/g) ?? []).length + 1),
    };
  })();

  const isDocBlank =
    !html.replace(/<[^>]+>/g, '').trim() && !/<(img|figure|table|svg)\b/i.test(html);
  const showEmptyPrompt = !isAnswerKeyDoc && !emptyPromptDismissed && !aiBusy && isDocBlank;
  const showDraftingSkeleton = !isAnswerKeyDoc && aiBusy && isDocBlank;

  return (
    <>
      {matrixOpen && <MatrixDialog key={identity} binding={matrixBinding} findings={matrixFindings} notice={matrixNotice} reviewing={matrixReviewBusy} owner={user?.id} subject={subjectLabel(doc.subject)} grade={doc.grade ? String(doc.grade) : ''}
        onBind={binding=>update(parentId,{matrixBinding:binding})}
        onReview={()=>void reviewChangedQuestions('',isAnswerKeyDoc?cleanSourceExamContent:capture(),true)}
        onCreate={template=>{
          flush();
          const m=template.matrix;
          const g=Number(m.grade);
          const id=create({title:m.title, subject:SUBJECTS.find(s=>s.label===m.subject.trim())?.id??m.subject, grade:Number.isInteger(g)&&g>=1&&g<=12?g:null, matrixBinding:{template,approved:{}}});
          setMatrixOpen(false);
          router.push(`/doc/${id}?initialPrompt=${encodeURIComponent('Soạn một đề kiểm tra hoàn chỉnh theo ma trận và bản đặc tả đã gắn. Ghi rõ điểm từng câu.')}`);
        }}
        onClose={()=>setMatrixOpen(false)} />}
      {exportSnapshot ? (
        <>
          {releaseVisited ? (
            <ReleaseDialog
              snapshot={exportSnapshot}
              hidden={quickPrint}
              onSaveAnswerKey={saveStructuredKey}
              onClose={closeExport}
              onQuickPrint={() => setQuickPrint(true)}
            />
          ) : null}
          {quickPrint ? (
            <ExportDialog
              snapshot={exportSnapshot}
              onSaveAnswerKey={saveStructuredKey}
              onSwitchToShuffle={() => {
                setReleaseVisited(true);
                setQuickPrint(false);
              }}
              onClose={closeExport}
            />
          ) : null}
        </>
      ) : null}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) handleRasterImageFile(f);
        }}
      />
      <input
        ref={docxMenuInputRef}
        type="file"
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleImportDocx(f);
        }}
      />

      {/* TRUE JENNI 3-PANE WORKSPACE: [Left Sidebar] — [Center Editor Column] — [Right AI Drawer] */}
      <div className="print-flow relative flex min-h-0 flex-1 overflow-hidden bg-surface">
        {outlineOpen ? (
          <button
            type="button"
            aria-label="Đóng thanh bên trái"
            onClick={() => setOutlineOpen(false)}
            className="no-print fixed inset-0 z-30 bg-ink/20 md:hidden"
          />
        ) : null}
        {aiOpen ? (
          <button
            type="button"
            aria-label="Đóng trợ lý AI"
            onClick={() => setAiOpen(false)}
            className="no-print fixed inset-0 z-30 bg-ink/20 lg:hidden"
          />
        ) : null}

        {/* COLUMN 1: Left Workspace Sidebar */}
        {outlineOpen && (
          <>
            <div
              onClick={() => setOutlineOpen(false)}
              aria-hidden="true"
              className="no-print fixed inset-0 z-30 bg-ink/30 backdrop-blur-[1px] md:hidden"
            />
            <EditorOutline
            docId={doc.id}
            docTitle={title}
            docSubject={doc.subject}
            docGrade={doc.grade}
            html={html}
            onClose={() => setOutlineOpen(false)}
            onFlush={flush}
            onApplyTemplate={(tpl) => applyTemplate(tpl)}
            onInsertHtml={insertSnippet}
            onImportDocxFile={handleImportDocx}
            onAttachBankNote={(note) => {
              setBankNotes((prev) => (prev.some((n) => n.id === note.id) ? prev : [...prev, note]));
              setAiOpen(true);
            }}
            selectedLibraryIds={selectedLibraryIds}
            onToggleLibraryFile={(id) => {
              setSelectedLibraryIds((prev) => {
                const exists = prev.includes(id);
                if (!exists) setAiOpen(true);
                return exists ? prev.filter((item) => item !== id) : [...prev, id];
              });
            }}
            libraryRefreshTick={libraryRefreshTick}
            onLibraryFilesChanged={() => setLibraryRefreshTick((t) => t + 1)}
          />
          </>
        )}

        {/* OPTIONAL SPLIT-VIEW SOURCE REFERENCE PANE (Jenni PDF/Image Split) */}
        {referenceOpen && (
          <SourceReferencePane
            pages={referencePages}
            onAddFiles={handleAddReferenceFiles}
            onRemovePage={(id) => setReferencePages((prev) => prev.filter((p) => p.id !== id))}
            onOcrCurrentPage={async (page) => {
              const comma = page.dataUrl.indexOf(',');
              const base64 = comma >= 0 ? page.dataUrl.slice(comma + 1) : page.dataUrl;
              const res = await fetch(basePath('/api/exam-image'), {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ images: [{ data: base64, mimeType: 'image/png' }] }),
              });
              const json = (await res.json()) as { exam?: { content?: string } };
              if (res.ok && json.exam?.content?.trim()) {
                insertSnippet(json.exam.content);
              }
            }}
            onClose={() => setReferenceOpen(false)}
          />
        )}

        {/* COLUMN 2: Center Focused Document Column */}
        <div className="print-flow relative flex min-w-0 flex-1 flex-col bg-surface">
          {/* Crisp Single-Row 48px Document Header */}
          <header className="no-print editor-header flex h-12 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface px-3">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              {!outlineOpen ? (
                <button
                  type="button"
                  aria-label="Hiện dàn ý và mẫu chèn"
                  title="Mở thanh tài liệu bên trái"
                  onClick={() => setOutlineOpen(true)}
                  className="grid size-7 shrink-0 place-items-center rounded-md text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
                >
                  <PanelLeft className="size-4" />
                </button>
              ) : null}

              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-label="Tên đề"
                title="Tên đề (cũng là tên file khi xuất)"
                placeholder="Đề chưa đặt tên"
                className="h-7 w-auto min-w-24 max-w-[min(320px,46vw)] field-sizing-content truncate rounded-md border border-transparent px-1.5 text-[14.5px] font-medium text-ink outline-none transition-colors hover:border-line focus:border-accent focus:bg-surface"
              />

              <span
                className="hidden shrink-0 items-center gap-1 text-[11.5px] text-ink-4 sm:inline-flex"
                aria-live="polite"
              >
                {saveState === 'saving' || saveStatus === 'saving' || saveStatus === 'loading' ? (
                  <>
                    <CloudOff className="size-3" /> Đang lưu…
                  </>
                ) : saveStatus === 'saved' ? (
                  <>
                    <Check className="size-3 text-ok" />
                    <span>Đã lưu vào tài khoản</span>
                  </>
                ) : (
                  <>
                    <CloudOff className="size-3" />
                    <span>{saveStatus === 'error' ? 'Chưa đồng bộ' : 'Chỉ ở trình duyệt này'}</span>
                  </>
                )}
              </span>

              {doc?.contentStatus === 'preview' ? (
                <button
                  type="button"
                  onClick={() => setConfirmCompleteOpen(true)}
                  className="hidden shrink-0 rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-medium text-warn hover:underline xl:inline-flex"
                >
                  Bản nháp — Xác nhận hoàn chỉnh
                </button>
              ) : null}
            </div>

            {/* Clean Jenni Right Header Actions: Quick Command + Review + Ghost Save Bank + Primary Export + More */}
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                aria-label="Mở bảng lệnh nhanh (Ctrl+K)"
                title="Bảng lệnh nhanh & Lệnh / cá nhân (Ctrl+K)"
                onClick={() => setPaletteOpen(true)}
                className="hidden h-8 shrink-0 items-center gap-1 rounded-md border border-line bg-surface-2 px-2 text-[11.5px] font-medium text-ink-3 transition-colors hover:bg-surface-3 hover:text-ink xl:inline-flex"
              >
                <Command className="size-3" aria-hidden />
                <span>K</span>
              </button>
              {(!isAnswerKeyDoc || matrixBinding) && <button type="button" aria-label={`Ma trận và bản đặc tả${matrixFindings.length ? ' · '+matrixFindings.length+' mục cần xem' : ''}`} onClick={()=>setMatrixOpen(true)}
                className={cn('inline-flex h-8 items-center gap-1.5 rounded-md border px-2 text-xs font-medium', matrixFindings.length ? 'border-warn-line bg-warn-soft text-warn' : 'border-line hover:bg-surface-2')}>
                <TableProperties className="size-4"/><span className="hidden md:inline">Ma trận</span>{matrixFindings.length>0&&<span aria-live="polite">{matrixFindings.length}</span>}
              </button>}
              {!isAnswerKeyDoc ? (
                <Dropdown
                  align="end"
                  className="w-[320px]"
                  trigger={({ toggle }) => (
                    <button
                      type="button"
                      data-exam-review-trigger=""
                      aria-label="Soát lỗi đề thi"
                      title="Kiểm tra thứ tự câu, phương án, công thức và đáp án"
                      onClick={toggle}
                      className={cn(
                        'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2 text-[12px] font-medium transition-colors',
                        warnIssueCount > 0
                          ? 'border-warn-line bg-warn-soft/50 text-warn hover:bg-warn-soft'
                          : 'border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink',
                      )}
                    >
                      {warnIssueCount > 0 ? (
                        <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
                      ) : (
                        <CheckCircle2 className="size-3.5 shrink-0 text-ok" aria-hidden />
                      )}
                      <span className="hidden md:inline">Soát đề</span>
                      {warnIssueCount > 0 ? (
                        <span className="rounded-full bg-warn/15 px-1.5 text-[10.5px] font-semibold">
                          {warnIssueCount}
                        </span>
                      ) : null}
                    </button>
                  )}
                >
                  {(close) => (
                    <ExamReviewPopover
                      report={reviewReport}
                      onJumpToBlock={(blockIndex) => {
                        const el = pageRef.current;
                        if (!el) return;
                        const target = realSurfaceBlocks(el)[blockIndex];
                        if (!target) return;
                        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
                        el.querySelectorAll('.doc-jump-highlight').forEach((n) =>
                          n.classList.remove('doc-jump-highlight'),
                        );
                        target.classList.add('doc-jump-highlight');
                        if (jumpHighlightTimerRef.current) clearTimeout(jumpHighlightTimerRef.current);
                        jumpHighlightTimerRef.current = setTimeout(() => {
                          target.classList.remove('doc-jump-highlight');
                        }, 1500);
                      }}
                      onRenumberAll={handleRenumberAll}
                      onAskAiReview={() =>
                        triggerPromptViaPanel(
                          'Rà soát toàn bộ đề đang mở theo đúng môn học: kiểm tra lỗi diễn đạt, chính tả, công thức/ký hiệu, kiến thức chuyên môn, đáp án nhiễu và tính hợp lý của thang điểm.',
                        )
                      }
                      onClose={close}
                    />
                  )}
                </Dropdown>
              ) : null}

              {!isAnswerKeyDoc ? (
                <SaveToQuestionBank
                  docId={doc.id}
                  title={title}
                  structure={structure}
                  capture={capture}
                  keyDocs={keyDocs}
                  hideTrigger
                  openRef={saveToBankRef}
                />
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setRubricOpen(true)}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-accent-soft px-2.5 text-[12.5px] font-semibold text-accent transition-colors hover:bg-accent hover:text-white"
                  >
                    <span>Chỉnh đáp án &amp; thang điểm</span>
                  </button>
                  <button
                    type="button"
                    disabled={answerKey.state === 'loading'}
                    onClick={() => void generateAnswerKey()}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[12.5px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-50"
                  >
                    {answerKey.state === 'loading' ? (
                      <Loader2 className="size-3.5 animate-spin text-accent" />
                    ) : (
                      <Sparkles className="size-3.5 text-accent" />
                    )}
                    <span>{answerKey.state === 'loading' ? 'Đang giải…' : 'Giải lại bằng AI'}</span>
                  </button>
                </>
              )}

              {!aiOpen ? (
                <button
                  type="button"
                  aria-label="Hiện trợ lý AI"
                  title="Mở ngăn Trợ lý AI"
                  onClick={() => setAiOpen(true)}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[12.5px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
                >
                  <MessageSquareText className="size-3.5 text-accent" aria-hidden />
                  <span className="hidden sm:inline">Trợ lý AI</span>
                </button>
              ) : null}

              {!isAnswerKeyDoc && !isDocBlank ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      flush();
                      setShareOpen(true);
                    }}
                    title="Chia sẻ link nội bộ cho Tổ chuyên môn góp ý hoặc nhân bản"
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[12.5px] font-medium text-ink-2 transition-colors hover:border-accent/40 hover:bg-surface-2 hover:text-ink"
                  >
                    <Share2 className="size-3.5 text-accent" aria-hidden />
                    <span className="hidden lg:inline">Chia sẻ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      flush();
                      setPresentationOpen(true);
                    }}
                    title="Chế độ chữa bài / Trình chiếu toàn màn hình cho lớp học"
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[12.5px] font-medium text-ink-2 transition-colors hover:border-accent/40 hover:bg-surface-2 hover:text-ink"
                  >
                    <Presentation className="size-3.5 text-accent" aria-hidden />
                    <span className="hidden md:inline">Chữa bài</span>
                  </button>
                </>
              ) : null}

              <button
                type="button"
                onClick={() => openExport()}
                title="Xem trước và tải đề"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-accent px-3 text-[12.5px] font-semibold text-white transition-colors hover:bg-accent-hover"
              >
                <Download className="size-3.5" aria-hidden />
                <span>Tải đề</span>
              </button>

              <Dropdown
                align="end"
                className="w-[236px]"
                trigger={({ toggle }) => (
                  <button
                    type="button"
                    aria-label="Tuỳ chọn tài liệu"
                    title="Tuỳ chọn khác"
                    onPointerDown={captureGameSelection}
                    onKeyDown={(event) => {
                      if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key)) captureGameSelection();
                    }}
                    onClick={toggle}
                    className="grid size-8 shrink-0 place-items-center rounded-md text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
                  >
                    <MoreHorizontal className="size-4" />
                  </button>
                )}
              >
                {(close) => (
                  <div className="space-y-0.5 text-[12.5px]">
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
                      onClick={() => {
                        const selected = selectedGameBlocks.current;
                        const sourceId = isAnswerKeyDoc ? sourceExam?.id : docId;
                        close();
                        flush();
                        if (!sourceId) return;
                        const params = new URLSearchParams({ doc: sourceId });
                        if (!isAnswerKeyDoc && selected.length) params.set('blocks', selected.join(','));
                        router.push('/games?' + params);
                      }}
                    >
                      <Gamepad2 className="size-3.5 text-accent" aria-hidden /> Tạo trò từ đề này
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        flush();
                        setShareOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
                    >
                      <Share2 className="size-3.5 text-accent" aria-hidden /> Chia sẻ Tổ chuyên môn
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        flush();
                        setPresentationOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
                    >
                      <Presentation className="size-3.5 text-accent" aria-hidden /> Chế độ chữa bài / Trình chiếu
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        openExport("release");
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-surface-2"
                    >
                      <Printer className="size-3.5" aria-hidden /> Tạo bộ mã đề
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        setSettingsOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
                    >
                      <Settings2 className="size-3.5 text-accent" /> Thiết lập đề &amp; tiêu đề 2 cột
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        setReferenceOpen((v) => !v);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
                    >
                      <SplitSquareHorizontal className="size-3.5 text-accent" /> Đối chiếu ảnh đề gốc
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        setPaletteOpen(true);
                      }}
                      className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
                    >
                      <span className="flex items-center gap-2">
                        <Command className="size-3.5 text-ink-3" /> Bảng lệnh &amp; Lệnh / riêng
                      </span>
                      <kbd className="font-mono text-[10.5px] text-ink-4">Ctrl+K</kbd>
                    </button>
                    <div className="my-1 border-t border-line" />
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        docxMenuInputRef.current?.click();
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
                    >
                      <FileUp className="size-3.5 text-accent" /> Nhập từ tệp Word (.docx)
                    </button>
                    <Link
                      href="/chuyen-doi"
                      onClick={() => {
                        flush();
                        close();
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
                    >
                      <FileUp className="size-3.5 text-ink-3" /> Chuyển PDF / Ảnh → Đề
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        const liveHtml = pageRef.current ? sanitize(unmath(pageRef.current)) : html;
                        triggerQuickBankSync(liveHtml);
                        void downloadDocx({
                          title: title.trim() || doc.title,
                          html: liveHtml,
                          settings: docSettings,
                          showPageNumbers: docSettings.showPageNumbers,
                        });
                        close();
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
                    >
                      <FileDown className="size-3.5 text-ink-3" /> Xuất nhanh Word (.docx)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFindBar({ open: true, replace: true });
                        close();
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
                    >
                      <Search className="size-3.5 text-ink-3" /> Tìm &amp; thay thế (Ctrl+H)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVersionHistoryOpen(true);
                        close();
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
                    >
                      <History className="size-3.5 text-ink-3" /> Lịch sử phiên bản
                    </button>
                    {!isAnswerKeyDoc ? (
                      <button
                        type="button"
                        onClick={() => {
                          close();
                          const guideTitle = `Đề cương ôn tập — ${title.trim() || doc.title}`;
                          const liveText = (pageRef.current ? pageRef.current.innerText : html.replace(/<[^>]+>/g, ' '))
                            .replace(/\s+/g, ' ')
                            .trim()
                            .slice(0, 6000);
                          flush();
                          const newId = create({
                            title: guideTitle,
                            subject: doc.subject,
                            grade: doc.grade,
                          });
                          const prompt = `Dựa trên đề thi "${title.trim() || doc.title}" bên dưới, hãy soạn một ĐỀ CƯƠNG ÔN TẬP hoàn chỉnh cho học sinh gồm: (I) Tóm tắt kiến thức & công thức trọng tâm, (II) Các dạng bài tập cốt lõi kèm ví dụ minh họa có lời giải, (III) Bài tập tự luyện tương đương (đổi số liệu, không chép nguyên đề gốc).\n\nNội dung đề gốc:\n${liveText}`;
                          let stored = false;
                          try {
                            window.sessionStorage.setItem(`sdt.initialPrompt.${newId}`, prompt);
                            stored = true;
                          } catch {
                            /* fallback to query param */
                          }
                          router.push(
                            stored ? `/doc/${newId}` : `/doc/${newId}?initialPrompt=${encodeURIComponent(prompt.slice(0, 1800))}`,
                          );
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
                      >
                        <BookOpen className="size-3.5 text-accent" /> Tạo đề cương ôn tập
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        handleRenumberAll();
                        close();
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
                    >
                      <Hash className="size-3.5 text-ink-3" /> Đánh lại số Câu 1..N
                    </button>
                    <button
                      type="button"
                      disabled={pdfExporting}
                      onClick={() => {
                        close();
                        if (pdfExporting) return;
                        const liveHtml = pageRef.current ? sanitize(unmath(pageRef.current)) : html;
                        triggerQuickBankSync(liveHtml);
                        const docTitle = title.trim() || doc.title;
                        const printHtml = exportPrintHtml(docTitle, liveHtml, { settings: docSettings });
                        setPdfExporting(true);
                        void downloadPdf({
                          title: docTitle,
                          html: printHtml,
                          showPageNumbers: docSettings.showPageNumbers,
                          footerPrefix: docSettings.footerPrefix,
                          fontFamily: printFontStackForChoice(docSettings.font),
                        })
                          .catch((err) => {
                            setEditorNotice({
                              kind: 'error',
                              message: err instanceof Error ? err.message : 'Không tải được tệp PDF.',
                            });
                          })
                          .finally(() => setPdfExporting(false));
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink disabled:opacity-50"
                    >
                      {pdfExporting ? (
                        <Loader2 className="size-3.5 animate-spin text-accent" />
                      ) : (
                        <FileDown className="size-3.5 text-ink-3" />
                      )}{' '}
                      {pdfExporting ? 'Đang tạo PDF…' : 'Tải PDF (Ctrl+P)'}
                    </button>
                    {!isAnswerKeyDoc ? (
                      <button
                        type="button"
                        onClick={() => {
                          close();
                          saveToBankRef.current?.();
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
                      >
                        <FileCheck2 className="size-3.5 text-ink-3" /> Lưu vào kho câu
                      </button>
                    ) : null}
                    <Link
                      href={`/grading/new?examId=${encodeURIComponent(parentId)}`}
                      onClick={() => {
                        flush();
                        close();
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
                    >
                      <GraduationCap className="size-3.5 text-ink-3" /> Tạo đợt chấm từ đề này
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setWordCountOpen(true);
                        close();
                      }}
                      className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
                    >
                      <span>Thống kê tài liệu</span>
                      <span className="text-[11px] text-ink-4">{wordStats.words} từ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSpellCheckOn((v) => !v);
                        close();
                      }}
                      className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-ink-2 hover:bg-surface-3 hover:text-ink"
                    >
                      <span className="flex items-center gap-2">
                        <SpellCheck className="size-3.5 text-ink-3" /> Kiểm tra chính tả
                      </span>
                      <span className="text-[11px] font-medium text-accent">
                        {spellCheckOn ? 'Bật' : 'Tắt'}
                      </span>
                    </button>

                    <div className="my-1 border-t border-line pt-1.5">
                      <p className="px-2.5 pb-1 text-[10.5px] font-semibold tracking-wide text-ink-4 uppercase">
                        Thu phóng ({zoom}%)
                      </p>
                      <div className="grid grid-cols-4 gap-1 px-1">
                        {[75, 90, 100, 125].map((z) => (
                          <button
                            key={z}
                            type="button"
                            onClick={() => {
                              setZoom(z);
                              close();
                            }}
                            className={cn(
                              'h-6 rounded-sm text-[11.5px] font-medium transition-colors',
                              zoom === z
                                ? 'bg-accent text-white'
                                : 'bg-surface-2 text-ink-2 hover:bg-surface-3 hover:text-ink',
                            )}
                          >
                            {z}%
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </Dropdown>
            </div>
          </header>

          {/* Minimalist Jenni Formatting & AI Toolbar */}
          <EditorToolbar
            onUndo={handleUndo}
            onRedo={handleRedo}
            canUndo={history.canUndo}
            canRedo={history.canRedo}
            onInsertInlineMath={() => insertMathAtCaret(false)}
            onInsertDisplayMath={() => insertMathAtCaret(true)}
            onUploadImage={() => imageInputRef.current?.click()}
            onInsert={insertSnippet}
            onOpenFigure={() => {
              setEditingFigure(null);
              setFigureInit({ tab: 'ai' });
              setFigureOpen(true);
            }}
            onOpenMathVisual={(mode) => {
              setEditingFigure(null);
              setFigureInit({ tab: 'math', mathMode: mode });
              setFigureOpen(true);
            }}
            onOpenQuickBank={() => {
              const toolbarRect = document.querySelector('[role="toolbar"]')?.getBoundingClientRect();
              setQuickBank({
                open: true,
                top: toolbarRect ? toolbarRect.bottom + 8 : 96,
                left: Math.max(24, Math.min(window.innerWidth / 2 - 190, window.innerWidth - 410)),
                fromAt: null,
              });
            }}
            canvasMode={canvasMode}
            onCanvasModeChange={(mode) => {
              setCanvasMode(mode);
              try {
                window.localStorage.setItem('sdt.editor.canvasMode', mode);
              } catch {
                /* ignore */
              }
            }}
            referenceOpen={referenceOpen}
            onToggleReference={() => setReferenceOpen((v) => !v)}
            onOpenSettings={() => setSettingsOpen(true)}
            onPageBreak={() => insertSnippet('<p class="page-break">&nbsp;</p><p><br></p>')}
            onExportPdf={() => {
              if (pdfExporting) return;
              const liveHtml = pageRef.current ? sanitize(unmath(pageRef.current)) : html;
              triggerQuickBankSync(liveHtml);
              const docTitle = title.trim() || doc.title;
              const printHtml = exportPrintHtml(docTitle, liveHtml, { settings: docSettings });
              setPdfExporting(true);
              void downloadPdf({
                title: docTitle,
                html: printHtml,
                showPageNumbers: docSettings.showPageNumbers,
                footerPrefix: docSettings.footerPrefix,
                fontFamily: printFontStackForChoice(docSettings.font),
              })
                .catch((err) => {
                  setEditorNotice({
                    kind: 'error',
                    message: err instanceof Error ? err.message : 'Không tải được tệp PDF.',
                  });
                })
                .finally(() => setPdfExporting(false));
            }}
          />

          {/* Dedicated 2-Document Switcher: [1. Đề thi (Học sinh)]  <->  [2. Đáp án & Barem (Giáo viên)] */}
          {/* Auto-Split Alert if an older/imported student exam still contains an embedded answer key */}
          {!isAnswerKeyDoc && embeddedSplit.hasEmbeddedKey ? (
            <div
              role="status"
              className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-warn-line bg-warn-soft px-4 py-1.5 text-[12px] text-warn"
            >
              <span>
                Phát hiện phần <strong>Hướng dẫn chấm / Đáp án</strong> đang nằm chung ở cuối tờ đề của học sinh.
              </span>
              <button
                type="button"
                onClick={handleDetachEmbeddedKey}
                className="inline-flex h-6 items-center gap-1 rounded-sm bg-warn px-2.5 text-[11.5px] font-semibold text-white hover:opacity-90"
              >
                <Scissors className="size-3" aria-hidden />
                <span>Tách sang tab Đáp án &amp; Barem</span>
              </button>
            </div>
          ) : null}

          {/* Focused Document Canvas */}
          <div
            ref={scrollRef}
            className={cn(
              'print-area relative z-0 min-h-0 flex-1 overflow-auto',
              canvasMode === 'focus' ? 'bg-surface' : 'bg-surface-2',
            )}
          >
            <FindReplaceBar
              open={findBar.open}
              showReplaceInitial={findBar.replace}
              surfaceRef={pageRef}
              onMutate={() => {
                if (!pageRef.current) return;
                const next = capture();
                setHtml(next);
                history.pushSnapshot({ html: next, structure: artifactRef.current });
                scheduleSave();
              }}
              onClose={() => setFindBar((prev) => ({ ...prev, open: false }))}
            />
            {editorNotice ? (
              <div
                role={editorNotice.kind === 'error' ? 'alert' : 'status'}
                className={cn(
                  'no-print mx-auto mt-3 flex max-w-3xl items-center justify-between gap-3 rounded-lg border px-3.5 py-2 text-[12px]',
                  editorNotice.kind === 'error'
                    ? 'border-danger/30 bg-danger-soft text-danger'
                    : editorNotice.kind === 'warn'
                      ? 'border-warn-line bg-warn-soft text-warn'
                      : 'border-accent/30 bg-accent-soft text-accent',
                )}
              >
                <span>{editorNotice.message}</span>
                <button
                  type="button"
                  onClick={() => setEditorNotice(null)}
                  className="shrink-0 rounded-sm px-1.5 py-0.5 text-[11px] font-semibold hover:bg-black/5"
                >
                  Đóng
                </button>
              </div>
            ) : null}
            {importWarnings.length > 0 ? (
              <div className="no-print mx-auto mt-3 flex max-w-3xl items-start justify-between gap-3 rounded-lg border border-warn-line bg-warn-soft px-3.5 py-2 text-[12px] text-warn">
                <div className="space-y-0.5">
                  <p className="font-semibold">Lưu ý khi nhập từ tệp Word:</p>
                  <ul className="list-disc pl-4">
                    {importWarnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => setImportWarnings([])}
                  className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold hover:bg-warn/10"
                >
                  Đóng
                </button>
              </div>
            ) : null}
            <div
              className={cn(
                'print-plain flex justify-center px-3',
                canvasMode === 'focus' ? 'pt-4 pb-32' : 'pt-6 pb-32',
              )}
            >
              <div
                className="print-plain shrink-0"
                style={{
                  width: Math.round(A4_WIDTH * effectiveScale),
                  minHeight: Math.round(
                    Math.max(
                      canvasMode === 'a4'
                        ? (spacerCount + 1) * A4_HEIGHT + spacerCount * A4_PAGE_GAP
                        : A4_HEIGHT,
                      sheetHeight,
                    ) * effectiveScale,
                  ),
                }}
              >
              {canvasMode === 'a4' ? (
                <div
                  data-a4-dimensions-bar=""
                  className="no-print mb-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 px-0.5 text-[11px] text-ink-4 select-none"
                >
                  <span className="font-medium whitespace-nowrap text-ink-3">
                    Khổ A4 {docSettings.orientation === 'landscape' ? 'ngang · 297 × 210' : 'dọc · 210 × 297'} mm
                  </span>
                  <span className="whitespace-nowrap">
                    Lề: {docSettings.margins.top}/{docSettings.margins.right}/{docSettings.margins.bottom}/{docSettings.margins.left} mm ·{' '}
                    <b className="font-semibold text-ink-2">{spacerCount + 1} trang</b>
                  </span>
                </div>
              ) : null}
              {canvasMode === 'a4' && docSettings.showRuler ? (
                <div
                  className="no-print overflow-hidden"
                  style={{
                    width: Math.round((docSettings.orientation === 'landscape' ? A4_HEIGHT : A4_WIDTH) * effectiveScale),
                    height: Math.round(20 * effectiveScale),
                  }}
                >
                  <div style={{ transform: `scale(${effectiveScale})`, transformOrigin: 'top left' }}>
                    <A4Ruler
                      widthPx={docSettings.orientation === 'landscape' ? A4_HEIGHT : A4_WIDTH}
                      widthMm={docSettings.orientation === 'landscape' ? 297 : 210}
                      marginLeftMm={docSettings.margins.left}
                      marginRightMm={docSettings.margins.right}
                    />
                  </div>
                </div>
              ) : null}
              <div className="relative">
              {showDraftingSkeleton ? (
                <div
                  role="status"
                  aria-live="polite"
                  data-ai-canvas-skeleton=""
                  className="pointer-events-none absolute inset-x-8 top-12 z-20 mx-auto max-w-[660px] rounded-xl border border-line/80 bg-surface/95 p-6 shadow-xs backdrop-blur-[1px]"
                >
                  <div className="mb-4 flex items-center gap-2 text-[13px] font-semibold text-accent">
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                    <span>Trợ lý AI đang soạn đề chuẩn A4…</span>
                  </div>
                  <div className="space-y-4 animate-pulse">
                    <div className="grid grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <div className="h-3 w-3/4 rounded bg-surface-3" />
                        <div className="h-2.5 w-1/2 rounded bg-surface-3/80" />
                      </div>
                      <div className="space-y-2">
                        <div className="ml-auto h-3 w-4/5 rounded bg-surface-3" />
                        <div className="ml-auto h-2.5 w-3/5 rounded bg-surface-3/80" />
                      </div>
                    </div>
                    <div className="mx-auto h-4 w-2/5 rounded bg-surface-3" />
                    <div className="space-y-2.5 pt-2">
                      <div className="h-3 w-full rounded bg-surface-3" />
                      <div className="h-3 w-11/12 rounded bg-surface-3/80" />
                      <div className="grid grid-cols-4 gap-3 pt-1">
                        <div className="h-2.5 rounded bg-surface-3/70" />
                        <div className="h-2.5 rounded bg-surface-3/70" />
                        <div className="h-2.5 rounded bg-surface-3/70" />
                        <div className="h-2.5 rounded bg-surface-3/70" />
                      </div>
                    </div>
                    <div className="space-y-2.5 pt-2">
                      <div className="h-3 w-5/6 rounded bg-surface-3" />
                      <div className="h-3 w-3/4 rounded bg-surface-3/80" />
                    </div>
                  </div>
                </div>
              ) : null}
              {showEmptyPrompt ? (
                <EmptyDocPromptCard
                  onOpenAi={!aiOpen ? () => {
                    setAiOpen(true);
                    setComposerFocusRequest((value) => value + 1);
                  } : undefined}
                  onOpenBank={() => setBankPickerOpen(true)}
                  onOpenOcr={() => {
                    setAiOpen(true);
                    setOcrTrigger((c) => c + 1);
                  }}
                  onImportDocxFile={handleImportDocx}
                  onApplyTemplate={(tpl) => {
                    applyTemplate(tpl);
                    setEmptyPromptDismissed(true);
                  }}
                  onDismiss={() => {
                    setEmptyPromptDismissed(true);
                    requestAnimationFrame(() => pageRef.current?.focus({ preventScroll: true }));
                  }}
                />
              ) : null}
              <div
                ref={sheetRef}
                data-canvas-mode={canvasMode}
                className={cn(
                  'doc-sheet relative shrink-0 bg-surface',
                  canvasMode === 'focus'
                    ? 'border border-transparent shadow-none'
                    : 'border border-line/70 shadow-[var(--shadow-sm)]',
                )}
                style={
                  {
                    width: docSettings.orientation === 'landscape' ? A4_HEIGHT : A4_WIDTH,
                    minWidth: docSettings.orientation === 'landscape' ? A4_HEIGHT : A4_WIDTH,
                    minHeight:
                      canvasMode === 'a4'
                        ? (spacerCount + 1) * (docSettings.orientation === 'landscape' ? A4_WIDTH : A4_HEIGHT) + spacerCount * A4_PAGE_GAP
                        : docSettings.orientation === 'landscape' ? A4_WIDTH : A4_HEIGHT,
                    transform: `scale(${effectiveScale})`,
                    transformOrigin: 'top left',
                    '--doc-font': fontStackForChoice(docSettings.font),
                    '--doc-focus-font': fontStackForChoice(docSettings.font),
                    '--doc-size': `${docSettings.fontSize}px`,
                    '--doc-leading': docSettings.lineHeight,
                  } as React.CSSProperties
                }
              >
                {docSettings.watermark.trim() ? (
                  <div
                    aria-hidden
                    className="no-print pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden select-none"
                  >
                    <span className="-rotate-[35deg] text-[68px] font-bold tracking-widest text-ink/[0.06] uppercase whitespace-nowrap">
                      {docSettings.watermark.trim()}
                    </span>
                  </div>
                ) : null}
                <BlockGutterHandle
                  surfaceRef={pageRef}
                  sheetRef={sheetRef}
                  zoom={effectiveZoom}
                  onInsertAfterBlock={handleInsertAfterBlock}
                  onOpenAiForBlock={(target) => {
                    setSwapTarget(null);
                    setExternalAiTarget(target);
                  }}
                  onSwapSimilarUnit={
                    isAnswerKeyDoc
                      ? undefined
                      : (target) => {
                          setExternalAiTarget(null);
                          setSwapTarget(target);
                        }
                  }
                  onDuplicateUnit={handleDuplicateUnit}
                  onMoveUnit={handleMoveUnit}
                  onReorderUnit={handleReorderUnit}
                  onDeleteUnit={handleDeleteUnit}
                  onRenumber={handleRenumberAll}
                />

                {matrixBinding && !isAnswerKeyDoc && <MatrixQuestionNotes surfaceRef={pageRef} html={html} binding={matrixBinding} findings={matrixFindings} onFix={setExternalAiTarget} />}
                <FigureInspectorOverlay
                  surfaceRef={pageRef}
                  sheetRef={sheetRef}
                  zoom={effectiveZoom}
                  selectedFigure={selectedFigureEl}
                  onClearSelection={() => setSelectedFigureEl(null)}
                  onEditSpec={(figEl) => {
                    try {
                      const spec = JSON.parse(figEl.getAttribute('data-figure') ?? '') as FigureSpec;
                      setEditingFigure({ el: figEl, spec });
                      setFigureOpen(true);
                    } catch {
                      /* ignore malformed spec */
                    }
                  }}
                  onBeforeMutate={() =>
                    history.pushSnapshot({ html: capture(), structure: artifactRef.current })
                  }
                  onCommitChange={() => {
                    if (!pageRef.current) return;
                    const saved = capture();
                    setHtml(saved);
                    history.pushSnapshot({ html: saved, structure: artifactRef.current });
                    scheduleSave();
                    relayout();
                  }}
                />

                <div
                  ref={pageRef}
                  id="doc-surface"
                  contentEditable
                  suppressContentEditableWarning
                  spellCheck={spellCheckOn}
                  role="textbox"
                  aria-multiline="true"
                  aria-label="Nội dung đề"
                  data-placeholder={showEmptyPrompt ? undefined : 'Bắt đầu soạn đề (hoặc gõ / để chèn nhanh câu hỏi, công thức)…'}
                  onFocus={showEmptyPrompt ? () => setEmptyPromptDismissed(true) : undefined}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.target as HTMLElement | null)?.closest?.('figcaption')) {
                      e.preventDefault();
                      (e.target as HTMLElement).blur();
                      return;
                    }
                    if (e.altKey && e.key === 'Enter' && !isAnswerKeyDoc) {
                      e.preventDefault();
                      handleSmartAddQuestion();
                      return;
                    }
                    // Pressing Enter at start/end of a heading (H1/H2/H3) always creates a clean <p>
                    // instead of cloning an italic/bold heading tag (e.g. accidental <h3>Câu 8.</h3>).
                    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && !isComposingRef.current) {
                      const sel = window.getSelection();
                      const surface = pageRef.current;
                      if (sel && sel.isCollapsed && sel.rangeCount > 0 && surface) {
                        const range = sel.getRangeAt(0);
                        let block: HTMLElement | null =
                          range.startContainer.nodeType === Node.ELEMENT_NODE
                            ? (range.startContainer as HTMLElement)
                            : range.startContainer.parentElement;
                        while (block && block.parentElement !== surface) block = block.parentElement;
                        if (block && (block.tagName === 'H1' || block.tagName === 'H2' || block.tagName === 'H3')) {
                          const headRange = document.createRange();
                          headRange.selectNodeContents(block);
                          headRange.setEnd(range.startContainer, range.startOffset);
                          const atStart = headRange.toString().trim().length === 0;

                          const tailRange = document.createRange();
                          tailRange.selectNodeContents(block);
                          tailRange.setStart(range.endContainer, range.endOffset);
                          const atEnd = tailRange.toString().trim().length === 0;

                          if (atStart || atEnd) {
                            e.preventDefault();
                            const p = document.createElement('p');
                            p.innerHTML = '<br>';
                            if (atStart) block.before(p);
                            else block.after(p);
                            const nextRange = document.createRange();
                            nextRange.setStart(p, 0);
                            nextRange.collapse(true);
                            sel.removeAllRanges();
                            sel.addRange(nextRange);
                            commitSurfaceDom(false);
                            return;
                          }
                        }
                      }
                    }
                  }}
                  onCompositionStart={() => {
                    isComposingRef.current = true;
                  }}
                  onCompositionEnd={() => {
                    isComposingRef.current = false;
                    if (pageRef.current) {
                      const next = capture();
                      setHtml(next);
                      history.recordTyping(() => ({ html: next, structure: artifactRef.current }));
                    }
                    scheduleSave();
                  }}
                  onPaste={(e) => {
                    const files = Array.from(e.clipboardData?.files ?? []);
                    const imgFile = files.find((f) => f.type.startsWith('image/'));
                    if (imgFile) {
                      e.preventDefault();
                      handleRasterImageFile(imgFile);
                      return;
                    }
                    const htmlClip = e.clipboardData?.getData('text/html') ?? '';
                    const textClip = e.clipboardData?.getData('text/plain') ?? '';
                    if (!htmlClip && !textClip) return;
                    e.preventDefault();
                    const cleaned = cleanPastedHtml(htmlClip, textClip);
                    if (cleaned) insertSnippet(cleaned);
                  }}
                  onClick={(e) => {
                    const target = e.target as HTMLElement | null;
                    const mathEl = target?.closest?.('span.doc-math') as HTMLElement | null;
                    if (mathEl && pageRef.current?.contains(mathEl)) {
                      setSelectedFigureEl(null);
                      openMathEditor(mathEl);
                      return;
                    }
                    if (target?.closest?.('figcaption')) {
                      setSelectedFigureEl(null);
                      return;
                    }
                    const figEl = target?.closest?.('figure.doc-figure, figure') as HTMLElement | null;
                    if (figEl && pageRef.current?.contains(figEl)) {
                      setSelectedFigureEl(figEl);
                      return;
                    }
                    setSelectedFigureEl(null);
                  }}
                  onInput={(e) => {
                    if (isComposingRef.current) return;
                    if (pageRef.current) {
                      const nativeEvt = e.nativeEvent as InputEvent | undefined;
                      const inputType = nativeEvt?.inputType;
                      const sel = window.getSelection();
                      let activeBlock: HTMLElement | null = null;
                      let caretRect: DOMRect | null = null;

                      if (sel && sel.rangeCount > 0) {
                        const range = sel.getRangeAt(0);
                        caretRect = range.getBoundingClientRect();
                        activeBlock =
                          range.startContainer.nodeType === Node.ELEMENT_NODE
                            ? (range.startContainer as HTMLElement)
                            : range.startContainer.parentElement;
                        while (activeBlock && activeBlock.parentElement !== pageRef.current) {
                          activeBlock = activeBlock.parentElement;
                        }
                      }

                      const blockTrimmed = (activeBlock?.textContent ?? '').trim();

                      // `@` Quick Bank trigger
                      if (nativeEvt?.data === '@' && activeBlock && blockTrimmed === '@') {
                        const blkRect = activeBlock.getBoundingClientRect();
                        setQuickBank({
                          open: true,
                          top: (caretRect && caretRect.height > 0 ? caretRect.bottom : blkRect.bottom) + 6,
                          left: caretRect && caretRect.height > 0 ? caretRect.left : blkRect.left,
                          fromAt: activeBlock,
                        });
                      }

                      // In-Canvas `/` Slash Command trigger
                      const slashMatch = blockTrimmed.match(/^\/([^\s/]{0,24})$/);
                      if (activeBlock && slashMatch && !isAnswerKeyDoc) {
                        const blkRect = activeBlock.getBoundingClientRect();
                        setSlashMenu({
                          open: true,
                          query: slashMatch[1] ?? '',
                          top: (caretRect && caretRect.height > 0 ? caretRect.bottom : blkRect.bottom) + 6,
                          left: caretRect && caretRect.height > 0 ? caretRect.left : blkRect.left,
                          blockEl: activeBlock,
                        });
                      } else if (slashMenu.open) {
                        setSlashMenu((prev) => ({ ...prev, open: false, blockEl: null }));
                      }

                      const next = capture(
                        inputType === 'insertParagraph' || inputType === 'insertLineBreak',
                      );
                      setHtml(next);
                      history.recordTyping(() => ({ html: next, structure: artifactRef.current }));
                    }
                    scheduleSave();
                  }}
                  onBlur={flush}
                  className="doc-page doc-surface relative z-[1] min-h-[1122px] outline-none"
                  style={{
                    padding: `${mmToPx(docSettings.margins.top)}px ${mmToPx(docSettings.margins.right)}px ${mmToPx(docSettings.margins.bottom)}px ${mmToPx(docSettings.margins.left)}px`,
                  }}
                />
                {canvasMode === 'a4' && docSettings.showPageNumbers ? (
                  <div
                    aria-hidden
                    className="no-print pointer-events-none absolute right-0 bottom-5 left-0 text-center font-sans text-[11px] font-medium text-ink-4 select-none"
                  >
                    {docSettings.footerPrefix.trim() ? `${docSettings.footerPrefix.trim()} — ` : ''}
                    Trang {spacerCount + 1} / {spacerCount + 1}
                  </div>
                ) : null}
              </div>
              </div>
              </div>
            </div>

            {!isAnswerKeyDoc && !aiOpen ? (
              <FloatingAskBar
                onSubmitPrompt={triggerPromptViaPanel}
                onOpenAiPanel={() => setAiOpen(true)}
              />
            ) : null}
          </div>

          {/* Excel-style Bottom Sheet Tab Bar (horizontally scrollable) */}
          <footer className="no-print flex h-9 shrink-0 items-stretch border-t border-line bg-surface-2 text-[12px] select-none">
            <div
              onWheel={(e) => {
                if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                  e.currentTarget.scrollLeft += e.deltaY;
                }
              }}
              className="flex min-w-0 flex-1 items-stretch overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <nav aria-label="Các trang của đề" className="flex shrink-0 items-stretch">
                {tabs.map((tab) => {
                  const active = tab.id === docId;
                  const isKeyTab = tab.kind === 'answer-key';
                  return (
                    <Link
                      key={tab.id}
                      href={`/doc/${tab.id}`}
                      onClick={() => flush()}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'inline-flex items-center gap-1.5 border-r border-line/80 px-2.5 text-[11.5px] whitespace-nowrap transition-colors sm:px-3.5 sm:text-[12px]',
                        active
                          ? '-mt-px border-t-2 border-t-accent bg-surface font-semibold text-ink'
                          : 'font-medium text-ink-3 hover:bg-surface/60 hover:text-ink',
                      )}
                    >
                      {isKeyTab ? (
                        <FileCheck2
                          className={cn('size-3.5 shrink-0', active ? 'text-ok' : 'text-ink-3')}
                          aria-hidden
                        />
                      ) : (
                        <FileText
                          className={cn('size-3.5 shrink-0', active ? 'text-accent' : 'text-ink-3')}
                          aria-hidden
                        />
                      )}
                      <span>{tab.label}</span>
                      {isKeyTab ? (
                        <span
                          className={cn(
                            'rounded-full px-1.5 py-px text-[10px] font-semibold',
                            keyNeedsReview ? 'bg-warn-soft text-warn' : 'bg-ok-soft text-ok',
                          )}
                        >
                          {keyNeedsReview ? 'Cần cập nhật' : 'Đã khớp'}
                        </span>
                      ) : null}
                    </Link>
                  );
                })}

                {!hasAnswerKey && !isAnswerKeyDoc ? (
                  <button
                    type="button"
                    onClick={() => void generateAnswerKey()}
                    disabled={answerKey.state === 'loading'}
                    className="inline-flex items-center gap-1 border-r border-line/80 px-2.5 text-[11.5px] font-medium whitespace-nowrap text-accent transition-colors hover:bg-surface/70 disabled:opacity-50 sm:px-3 sm:text-[12px]"
                  >
                    {answerKey.state === 'loading' ? (
                      <>
                        <Loader2 className="size-3 animate-spin" />
                        <span>Đang giải đề…</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="size-3" aria-hidden />
                        <span>+ Tạo đáp án &amp; barem</span>
                      </>
                    )}
                  </button>
                ) : null}
              </nav>

              {answerKey.state === 'error' ? (
                <div className="flex shrink-0 items-center px-2.5">
                  <span role="alert" className="whitespace-nowrap text-[11.5px] text-danger">
                    {answerKey.message}
                  </span>
                </div>
              ) : null}
            </div>

            <span
              className="flex shrink-0 items-center border-l border-line bg-surface-2 px-2 text-[11px] whitespace-nowrap text-ink-4 tabular-nums sm:px-3 sm:text-[11.5px]"
              aria-live="polite"
            >
              <PageStats
                html={html}
                spacerCount={spacerCount}
                questionCount={!isAnswerKeyDoc ? reviewReport.questionCount : undefined}
                totalPoints={!isAnswerKeyDoc ? reviewReport.totalExplicitPoints : null}
              />
            </span>
          </footer>
        </div>

        {/* COLUMN 3: Right AI Chat Drawer */}
        <div className={aiOpen ? 'contents' : 'hidden'}>
          <div
            onClick={() => setAiOpen(false)}
            aria-hidden="true"
            className="no-print fixed inset-0 z-30 bg-ink/30 backdrop-blur-[1px] lg:hidden"
          />
          <AiPanel
            docId={doc.id}
            examTitle={title}
            examContent={html}
            readCanvas={() => ({ content: capture(), structure: artifactRef.current })}
            aiInstructions={examInstructions}
            onClose={() => setAiOpen(false)}
            onApply={(insert, incomingStructure) => applyGenerated(insert, incomingStructure, false)}
            onAutoGenerateAnswerKey={(chatContext) => void generateAnswerKey(chatContext)}
            onOpenRelease={() => openExport("release")}
            onInsertSingleUnit={(unitHtml) => insertSnippet(unitHtml)}
            onOpenFigure={() => {
              setEditingFigure(null);
              setFigureInit({ tab: 'ai' });
              setFigureOpen(true);
            }}
            onOpenBank={() => setBankPickerOpen(true)}
            bankNotes={bankNotes}
            onRemoveBankNote={(id) => setBankNotes((prev) => prev.filter((n) => n.id !== id))}
            selectedLibraryIds={selectedLibraryIds}
            onChangeSelectedLibraryIds={setSelectedLibraryIds}
            libraryRefreshTick={libraryRefreshTick}
            onLibraryFilesChanged={() => setLibraryRefreshTick((t) => t + 1)}
            onReplace={(next, incomingStructure) => applyGenerated(next, incomingStructure, true)}
            selectedSnippet={selectedSnippet}
            onClearSelectedSnippet={() => setSelectedSnippet(null)}
            pendingPrompt={pendingPrompt}
            onConsumedPendingPrompt={() => setPendingPrompt(null)}
            ocrTrigger={ocrTrigger}
            composerFocusRequest={composerFocusRequest}
            onBusyChange={setAiBusy}
          />
        </div>
      </div>

      {mathTarget && (
        <MathPopover
          target={mathTarget}
          onSave={(latex, display) => {
            const el = mathTarget.el;
            setMathTarget(null);
            if (!latex.trim()) {
              if (!mathTarget.isNew) {
                history.pushSnapshot({ html: capture(), structure: artifactRef.current });
              }
              const parentP = el.parentElement;
              el.remove();
              if (
                mathTarget.isNew &&
                parentP &&
                parentP.tagName === 'P' &&
                parentP.parentElement === pageRef.current &&
                !(parentP.textContent ?? '').trim() &&
                parentP.children.length === 0
              ) {
                parentP.remove();
              }
              if (pageRef.current && !mathTarget.isNew) {
                const next = capture();
                setHtml(next);
                history.pushSnapshot({ html: next, structure: artifactRef.current });
                scheduleSave();
                relayout();
              }
              return;
            }
            replaceMath(el, latex, display);
          }}
          onDelete={() => {
            if (!mathTarget.isNew) {
              history.pushSnapshot({ html: capture(), structure: artifactRef.current });
            }
            mathTarget.el.remove();
            setMathTarget(null);
            if (pageRef.current) {
              const next = capture();
              setHtml(next);
              if (!mathTarget.isNew) {
                history.pushSnapshot({ html: next, structure: artifactRef.current });
                scheduleSave();
              }
              relayout();
            }
          }}
          onClose={() => {
            const el = mathTarget.el;
            const wasNew = mathTarget.isNew;
            setMathTarget(null);
            if (wasNew && el.isConnected) {
              const parent = el.parentElement;
              el.remove();
              if (
                parent &&
                parent.tagName === 'P' &&
                parent.parentElement === pageRef.current &&
                !(parent.textContent ?? '').trim() &&
                parent.children.length === 0
              ) {
                parent.remove();
              } else {
                parent?.normalize();
              }
            }
          }}
        />
      )}

      <InlineAiMenu
        surfaceRef={pageRef}
        sheetRef={sheetRef}
        zoom={effectiveZoom}
        examTitle={title}
        aiInstructions={examInstructions}
        externalTarget={externalAiTarget}
        onClearExternalTarget={() => setExternalAiTarget(null)}
        onFormat={(cmd, val) => {
          pageRef.current?.focus();
          document.execCommand(cmd, false, val);
          if (pageRef.current) setHtml(capture());
          scheduleSave();
        }}
        onInsertMath={() => insertMathAtCaret(false)}
        onAskInChat={(snippet) => {
          setSelectedSnippet(snippet);
          setAiOpen(true);
        }}
        onApplyEdit={handleApplyInlineAi}
      />

      {swapNotice && swapNotice.html === html ? (
        <div className="no-print fixed inset-x-3 bottom-14 z-40 mx-auto flex w-fit items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm shadow-[var(--shadow-md)]">
          <span role="status">Đã thay {swapNotice.label}</span>
          <button type="button" className="min-h-9 rounded-md px-2 font-semibold text-accent hover:bg-accent-soft" onClick={handleUndo}>
            Hoàn tác
          </button>
        </div>
      ) : null}

      {swapTarget ? (
        <SimilarSwapPopover
          target={swapTarget}
          docTitle={title}
          docSubject={doc.subject}
          docGrade={doc.grade}
          existingUids={Array.from(
            pageRef.current?.querySelectorAll<HTMLElement>('[data-bank-uid]') ?? [],
          )
            .map((el) => el.getAttribute('data-bank-uid') ?? '')
            .filter(Boolean)}
          onReplace={(blocks, replacement) => {
            const before=capture();
            const saved = handleReplaceUnitHtml(blocks, replacement);
            if(saved!==undefined) void reviewChangedQuestions(before,saved);
            if (saved !== undefined) setSwapNotice({ label: swapTarget.label, html: saved });
          }}
          onInsertAfter={(afterBlock, snippet) => handleInsertAfterBlock(afterBlock, snippet, true)}
          onFallbackAi={() => {
            const cur = swapTarget;
            setSwapTarget(null);
            setExternalAiTarget({
              referenceText: matrixBinding ? matrixContextFor(pageRef.current,cur.leadEl,capture()) : undefined,
              initialInstruction:'Tạo một câu tương tự, giữ đúng ngữ liệu, yêu cầu cần đạt, mức độ và điểm của câu gốc.',
              html: cur.html,
              text: cur.text,
              wordCount: cur.text.split(/\s+/).filter(Boolean).length,
              top: Math.min(cur.top, window.innerHeight - 380),
              left: Math.max(12, Math.min(cur.left, window.innerWidth - 420)),
              blockEl: cur.leadEl,
              unitBlocks: cur.blocks,
            });
          }}
          onClose={() => setSwapTarget(null)}
        />
      ) : null}

      <QuickBankPopover
        open={quickBank.open}
        top={quickBank.top}
        left={quickBank.left}
        onClose={() => setQuickBank((prev) => ({ ...prev, open: false, fromAt: null }))}
        onSelectHtml={(snippet) => {
          const el = pageRef.current;
          const atBlock = quickBank.fromAt;
          if (el && atBlock && atBlock.isConnected && (atBlock.textContent ?? '').trim() === '@') {
            history.pushSnapshot({ html: capture(), structure: artifactRef.current });
            const tpl = document.createElement('template');
            tpl.innerHTML = sanitize(snippet);
            atBlock.replaceWith(tpl.content);
            commitSurfaceDom(false);
          } else {
            insertSnippet(snippet);
          }
          setQuickBank((prev) => ({ ...prev, open: false, fromAt: null }));
        }}
      />

      <SlashCommandPopover
        open={slashMenu.open}
        query={slashMenu.query}
        top={slashMenu.top}
        left={slashMenu.left}
        onSelect={handleSelectCanvasSlash}
        onSelectCustomPrompt={(promptText) => {
          const slashBlock = slashMenu.blockEl;
          setSlashMenu((prev) => ({ ...prev, open: false, blockEl: null }));
          if (slashBlock && slashBlock.isConnected && pageRef.current?.contains(slashBlock)) {
            slashBlock.remove();
            if (pageRef.current && realSurfaceBlocks(pageRef.current).length === 0) {
              pageRef.current.innerHTML = '<p><br></p>';
            }
            if (pageRef.current) setHtml(capture());
          }
          triggerPromptViaPanel(promptText);
        }}
        onClose={() => setSlashMenu((prev) => ({ ...prev, open: false, blockEl: null }))}
      />

      <DocSettingsDialog
        open={settingsOpen}
        settings={docSettings}
        onChange={(next) => {
          setDocSettings(next);
          saveDocSettings(docId, next);
          if (user) {
            if (settingsSyncTimerRef.current) clearTimeout(settingsSyncTimerRef.current);
            settingsSyncTimerRef.current = setTimeout(() => {
              void syncDocSettingsToServer(docId, next, { basePathFn: basePath });
            }, 500);
          }
        }}
        onSaveAsDefault={async (next) => {
          saveDocSettings(docId, next, true);
          if (user) {
            await syncDocSettingsToServer(docId, next, { saveAsDefault: true, basePathFn: basePath });
          }
        }}
        onApplyExamHeader={handleApplyExamHeader}
        onClose={() => setSettingsOpen(false)}
      />

      <VersionHistoryDialog
        open={versionHistoryOpen}
        docId={docId}
        currentTitle={title.trim() || doc.title}
        currentContent={pageRef.current ? sanitize(unmath(pageRef.current)) : html}
        isSignedIn={Boolean(user)}
        onRestore={(restoredTitle, restoredContent) => {
          applyTemplate(restoredContent, restoredTitle);
        }}
        onClose={() => setVersionHistoryOpen(false)}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        docs={docs}
        currentDocId={docId}
        onNavigateDoc={(id) => {
          flush();
          router.push(`/doc/${id}`);
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleReferencePane={() => setReferenceOpen((v) => !v)}
        onRenumberQuestions={handleRenumberAll}
        onGenerateAnswerKey={() => void generateAnswerKey()}
        onOpenExport={openExport}
        onExportDocx={() => {
          const liveHtml = pageRef.current ? sanitize(unmath(pageRef.current)) : html;
          void downloadDocx({
            title: title.trim() || doc.title,
            html: liveHtml,
            settings: docSettings,
            showPageNumbers: docSettings.showPageNumbers,
          });
        }}
        onImportDocx={() => docxMenuInputRef.current?.click()}
        onToggleFocusCanvas={() => {
          const next = canvasMode === 'a4' ? 'focus' : 'a4';
          setCanvasMode(next);
          try {
            window.localStorage.setItem('sdt.editor.canvasMode', next);
          } catch {
            /* ignore */
          }
        }}
        onRunCustomPrompt={triggerPromptViaPanel}
      />

      <FigureDialog
        open={figureOpen}
        initialSpec={editingFigure?.spec ?? null}
        initialTab={figureInit.tab}
        initialMathMode={figureInit.mathMode}
        onClose={() => {
          setFigureOpen(false);
          setEditingFigure(null);
        }}
        onInsert={(snippet) => {
          const el = pageRef.current;
          if (!el) return;
          history.pushSnapshot({ html: capture(), structure: artifactRef.current });
          if (editingFigure?.el && editingFigure.el.isConnected) {
            const tpl = document.createElement('template');
            tpl.innerHTML = snippet;
            const replacement = tpl.content.querySelector('figure');
            if (replacement) {
              replacement.setAttribute('contenteditable', 'false');
              editingFigure.el.replaceWith(replacement);
            } else {
              editingFigure.el.replaceWith(tpl.content);
            }
          } else {
            const selection = window.getSelection();
            const caretInside =
              !!selection &&
              selection.rangeCount > 0 &&
              el.contains(selection.getRangeAt(0).commonAncestorContainer);
            if (caretInside) {
              el.focus();
              document.execCommand('insertHTML', false, snippet);
            } else {
              el.insertAdjacentHTML('beforeend', snippet);
            }
          }
          setEditingFigure(null);
          const next = capture();
          setHtml(next);
          history.pushSnapshot({ html: next, structure: artifactRef.current });
          scheduleSave();
          relayout();
        }}
      />

      <BankPickerDialog
        open={bankPickerOpen}
        onClose={() => setBankPickerOpen(false)}
        onInsertHtml={(fragment) => insertSnippet(fragment)}
        onAttachNotes={(notes) => {
          setBankNotes((prev) => {
            const seen = new Set(prev.map((n) => n.id));
            return [...prev, ...notes.filter((n) => !seen.has(n.id))];
          });
          setAiOpen(true);
        }}
      />

      <Dialog open={wordCountOpen} onClose={() => setWordCountOpen(false)} labelledBy="word-count-title">
        <h3 id="word-count-title" className="text-[16px] font-semibold text-ink">
          Thống kê tài liệu
        </h3>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-[13.5px]">
          <div className="rounded-md bg-surface-2 p-2.5">
            <dt className="text-ink-3">Số trang A4</dt>
            <dd className="mt-0.5 text-lg font-semibold text-ink">{wordStats.pages}</dd>
          </div>
          <div className="rounded-md bg-surface-2 p-2.5">
            <dt className="text-ink-3">Số từ</dt>
            <dd className="mt-0.5 text-lg font-semibold text-ink">
              {new Intl.NumberFormat('vi-VN').format(wordStats.words)}
            </dd>
          </div>
          <div className="rounded-md bg-surface-2 p-2.5">
            <dt className="text-ink-3">Số ký tự</dt>
            <dd className="mt-0.5 text-lg font-semibold text-ink">
              {new Intl.NumberFormat('vi-VN').format(wordStats.chars)}
            </dd>
          </div>
          <div className="rounded-md bg-surface-2 p-2.5">
            <dt className="text-ink-3">Câu / Bài nhận diện</dt>
            <dd className="mt-0.5 text-lg font-semibold text-ink">{wordStats.questions}</dd>
          </div>
        </dl>
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => setWordCountOpen(false)}
            className="h-8 rounded-md bg-accent px-3.5 text-[13px] font-medium text-white"
          >
            Đóng
          </button>
        </div>
      </Dialog>

      <Dialog
        open={confirmCompleteOpen}
        onClose={() => setConfirmCompleteOpen(false)}
        labelledBy="complete-confirm-title"
      >
        <h3 id="complete-confirm-title" className="text-[15.5px] font-semibold text-ink">
          Xác nhận đề đã hoàn chỉnh?
        </h3>
        <p className="mt-2 text-[13.5px] text-ink-2">
          Bạn đã bổ sung và kiểm tra toàn bộ câu hỏi trong đề này (không còn là bản xem trước)?
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmCompleteOpen(false)}
            className="h-8 rounded-md px-3 text-[13px] font-medium text-ink-2 hover:bg-surface-3"
          >
            Huỷ
          </button>
          <button
            type="button"
            onClick={() => {
              update(docId, { contentStatus: 'complete' });
              setConfirmCompleteOpen(false);
            }}
            className="h-8 rounded-md bg-accent px-3.5 text-[13px] font-medium text-white"
          >
            Xác nhận đầy đủ
          </button>
        </div>
      </Dialog>

      <RubricEditorDialog
        open={rubricOpen}
        initialQuestions={
          activeKey?.answerKeyQuestions?.length
            ? activeKey.answerKeyQuestions
            : activeKey?.content
              ? parseAnswerKeyHtml(activeKey.content)
              : []
        }
        examHtml={isAnswerKeyDoc ? sourceExam?.content : html}
        onClose={() => setRubricOpen(false)}
        onSave={saveStructuredKey}
      />

      <PresentationOverlay
        open={presentationOpen}
        onClose={() => setPresentationOpen(false)}
        title={title.trim() || doc.title}
        examHtml={isAnswerKeyDoc ? (sourceExam?.content ?? '') : html}
        answerKeyQuestions={presentationAnswerKey}
        onGenerateAnswerKey={!isAnswerKeyDoc ? () => void generateAnswerKey() : undefined}
      />

      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        docId={parentId}
        docTitle={title.trim() || doc.title}
        hasAnswerKey={hasAnswerKey}
      />
    </>
  );
}

function PageStats({
  html,
  spacerCount = 0,
  questionCount,
  totalPoints,
}: {
  html: string;
  spacerCount?: number;
  questionCount?: number;
  totalPoints?: number | null;
}) {
  const [stats, setStats] = useState({ pages: 1, words: 0 });
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    const words = (tpl.content.textContent ?? '').trim().split(/\s+/).filter(Boolean).length;
    const breaks = tpl.content.querySelectorAll('.page-break').length;
    setStats({ pages: Math.max(breaks, spacerCount) + 1, words });
  }, [html, spacerCount]);
  return (
    <>
      {stats.pages} trang · {new Intl.NumberFormat('vi-VN').format(stats.words)} từ
      {typeof questionCount === 'number' && questionCount > 0 ? ` · ${questionCount} câu` : ''}
      {typeof totalPoints === 'number' ? ` · ${String(totalPoints).replace('.', ',')}đ` : ''}
    </>
  );
}
