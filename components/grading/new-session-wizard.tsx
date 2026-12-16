'use client';

/**
 * Creating a grading session in three guided steps:
 *   1. Pick an exam (from My Exams or external text / photo OCR / .docx)
 *   2. Confirm & adjust the rubric (supports MC, True/False 4-part, Short Answer, Essay)
 *   3. Attach class roster & sheet mode
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  FileUp,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/lib/auth-context';
import { useDocs, type ExamDoc } from '@/lib/docs-store';
import { basePath } from '@/lib/api-url';
import { gradingApi, GradingApiError } from '@/lib/grading-client';
import { parseAnswerKeyHtml } from '@/lib/grading/answer-key-html';
import { importDocxFile } from '@/lib/docx-import';
import { AppFrame } from '@/components/shell/app-frame';
import { ShellHeader } from '@/components/shell/app-shell';
import { examContentHash } from '@/lib/exam-revision';
import {
  normalizeRubric,
  normalizeShortValue,
  parseTfStatements,
  type AnswerKeyQuestion,
  type TfStatements,
} from '@/lib/grading/rubric';
import {
  downloadRosterTemplateXlsx,
  formatRosterPreviewText,
  parseRosterFile,
  parseRosterLines,
} from '@/lib/roster';
import { cn } from '@/lib/utils';

import { AnswerKeyReview } from '@/components/editor/answer-key-review';

type EditableStep = { key: string; text: string; points: string };

type EditableQuestion = { uid?: string; reviewNotes?: string[] } & (
  | {
      no: number;
      type: 'mc';
      points: string;
      answer: string;
      label?: string;
      sectionNo?: number;
      displayNo?: number;
    }
  | {
      no: number;
      type: 'tf';
      points: string;
      statements: TfStatements;
      scoringRule?: 'moet-2025' | 'equal';
      label?: string;
      sectionNo?: number;
      displayNo?: number;
    }
  | {
      no: number;
      type: 'short';
      points: string;
      answer: string;
      label?: string;
      sectionNo?: number;
      displayNo?: number;
    }
  | {
      no: number;
      type: 'essay';
      points: string;
      steps: EditableStep[];
      label?: string;
      answer?: string;
      sectionNo?: number;
      displayNo?: number;
    });

function parsePoints(value: string): number | null {
  const cleaned = value.replace(/\s/g, '').replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function formatPointsInput(num: number): string {
  const rounded = Math.round(num * 100) / 100;
  return String(rounded).replace('.', ',');
}

function numberFromLabel(label: string | undefined, fallback: number): number {
  const match = /(\d+)/.exec(label ?? '');
  return match ? Number(match[1]) : fallback;
}

let wizardQuestionSeq = 0;
function nextQuestionUid(): string {
  wizardQuestionSeq += 1;
  return `wq-${wizardQuestionSeq}`;
}

function buildPresetQuestions(presetId: 'thpt-toan' | 'thpt-khtn' | 'mc-20' | 'mc-40' | 'mc-50'): EditableQuestion[] {
  const out: EditableQuestion[] = [];
  const pushMc = (count: number, pts: string, sectionNo?: number) => {
    for (let i = 1; i <= count; i += 1) {
      out.push({
        uid: nextQuestionUid(),
        no: out.length + 1,
        type: 'mc',
        points: pts,
        answer: 'A',
        ...(sectionNo ? { sectionNo, displayNo: i } : {}),
      });
    }
  };
  const pushTf = (count: number, pts: string, sectionNo: number) => {
    for (let i = 1; i <= count; i += 1) {
      out.push({
        uid: nextQuestionUid(),
        no: out.length + 1,
        type: 'tf',
        points: pts,
        statements: { a: true, b: false, c: true, d: false },
        scoringRule: 'moet-2025',
        sectionNo,
        displayNo: i,
      });
    }
  };
  const pushShort = (count: number, pts: string, sectionNo: number) => {
    for (let i = 1; i <= count; i += 1) {
      out.push({
        uid: nextQuestionUid(),
        no: out.length + 1,
        type: 'short',
        points: pts,
        answer: '',
        sectionNo,
        displayNo: i,
      });
    }
  };
  if (presetId === 'thpt-toan') {
    pushMc(12, '0,25', 1);
    pushTf(4, '1', 2);
    pushShort(6, '0,5', 3);
  } else if (presetId === 'thpt-khtn') {
    pushMc(18, '0,25', 1);
    pushTf(4, '1', 2);
    pushShort(6, '0,25', 3);
  } else if (presetId === 'mc-20') {
    pushMc(20, '0,5');
  } else if (presetId === 'mc-40') {
    pushMc(40, '0,25');
  } else {
    pushMc(50, '0,2');
  }
  return out;
}

function parseQuickAnswerString(raw: string): Map<number, string> {
  const map = new Map<number, string>();
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) return map;
  const pairRe = /(\d+)\s*[.):\-]?\s*([ABCD])(?![A-Z])/g;
  let m: RegExpExecArray | null;
  while ((m = pairRe.exec(trimmed)) !== null) {
    const no = Number(m[1]);
    if (no >= 1 && no <= 200) map.set(no, m[2]);
  }
  if (map.size > 0) return map;
  const letters = trimmed.replace(/[^ABCD]/g, '');
  for (let i = 0; i < Math.min(letters.length, 200); i += 1) {
    map.set(i + 1, letters[i]);
  }
  return map;
}

/** Converts AnswerKeyQuestion[] into editable rows while preserving all 4 THPT 2025 question types. */
function toEditable(questions: AnswerKeyQuestion[]): EditableQuestion[] {
  return questions.map((question, index) => {
    const hasExplicitSection = typeof question.sectionNo === 'number' && question.sectionNo > 0;
    const no = hasExplicitSection ? index + 1 : numberFromLabel(question.label, index + 1);
    const steps = (question.steps ?? []).filter((step) => step.text?.trim());
    const answer = String(question.answer ?? '').trim();
    const points = (question.points ?? '').replace('.', ',');
    const meta = {
      uid: nextQuestionUid(),
      reviewNotes: question.reviewNotes,
      label: question.label,
      ...(question.sectionNo ? { sectionNo: question.sectionNo } : {}),
      ...(question.displayNo ? { displayNo: question.displayNo } : {}),
    };

    const tfStatements =
      question.type === 'tf' || (!question.type && !steps.length && question.statements)
        ? parseTfStatements(question.statements ?? answer)
        : !question.type &&
            !steps.length &&
            /^[ĐDSTF]{4}$/i.test(answer.replace(/[^ĐDSTF]/gi, '')) &&
            answer.replace(/[^ĐDSTF]/gi, '').length === 4
          ? parseTfStatements(answer)
          : null;

    if (tfStatements) {
      return {
        no,
        type: 'tf',
        points,
        statements: tfStatements,
        scoringRule: question.scoringRule ?? 'moet-2025',
        ...meta,
      };
    }

    if (question.type === 'short') {
      return {
        no,
        type: 'short',
        points,
        answer: normalizeShortValue(answer),
        ...meta,
      };
    }

    const isMc =
      question.type === 'mc' ||
      (question.type !== 'essay' && steps.length === 0 && /^[A-Da-d]$/.test(answer));

    if (isMc) {
      return {
        no,
        type: 'mc',
        points,
        answer: answer.toUpperCase(),
        ...meta,
      };
    }

    const rawSteps = steps.length
      ? steps.map((step, stepIndex) => ({
          key: `s${stepIndex + 1}`,
          text: step.text ?? '',
          points: (step.points ?? '').replace('.', ','),
        }))
      : [{ key: 's1', text: '', points }];

    return {
      no,
      type: 'essay',
      points,
      steps: rawSteps,
      answer,
      ...meta,
    };
  });
}

function parseRoster(text: string): Array<{ code?: string; name: string }> {
  return parseRosterLines(text);
}

const STEPS = ['Chọn đề', 'Thang điểm', 'Lớp & cách chấm'];

export function NewSessionWizard() {
  const router = useRouter();
  const { user } = useAuth();
  const { docs, ready } = useDocs();

  const [step, setStep] = useState(0);
  const [exam, setExam] = useState<ExamDoc | null>(null);
  const [preselectedExamId, setPreselectedExamId] = useState<string | null>(null);
  const [source, setSource] = useState<'mine' | 'external'>('mine');
  const [extTitle, setExtTitle] = useState('');
  const [extSubject, setExtSubject] = useState('');
  const [extGrade, setExtGrade] = useState('9');
  const [extContent, setExtContent] = useState('');
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrNote, setOcrNote] = useState('');
  const [questions, setQuestions] = useState<EditableQuestion[]>([]);
  const [generating, setGenerating] = useState(false);
  const [className, setClassName] = useState('');
  const [classId, setClassId] = useState('');
  const [savedClasses, setSavedClasses] = useState<Array<{ id: string; name: string; studentCount: number }>>([]);
  const [classNote, setClassNote] = useState('');
  const [selectedRoster, setSelectedRoster] = useState<Array<{ id: string; code: string | null; name: string }>>([]);
  const [inlineStudentName, setInlineStudentName] = useState('');
  const [inlineStudentCode, setInlineStudentCode] = useState('');

  useEffect(() => {
    if (!user) {
      setSavedClasses([]);
      setClassNote('');
      return;
    }
    let active = true;
    gradingApi
      .get<{ classes: Array<{ id: string; name: string; studentCount: number }> }>('/api/classes')
      .then((data) => {
        if (active) setSavedClasses(data.classes);
      })
      .catch(() => {
        if (active) setClassNote('Không tải được lớp đã lưu. Bạn vẫn có thể nhập lớp mới.');
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!classId) {
      setSelectedRoster([]);
      return;
    }
    let active = true;
    gradingApi
      .get<{ students: Array<{ id: string; code: string | null; name: string }> }>(
        `/api/classes?classId=${encodeURIComponent(classId)}`,
      )
      .then((d) => {
        if (active) setSelectedRoster(d.students ?? []);
      })
      .catch(() => {
        if (active) setSelectedRoster([]);
      });
    return () => {
      active = false;
    };
  }, [classId]);

  const [rosterText, setRosterText] = useState('');
  const [sheetMode, setSheetMode] = useState<'template' | 'manual'>('manual');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [expectedTotal, setExpectedTotal] = useState('');
  const [quickPaste, setQuickPaste] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const [keyWarning, setKeyWarning] = useState('');
  const generation = useRef(0);
  const selectedExam = docs.find((item) => item.id === exam?.id) ?? null;

  const exams = useMemo(() => {
    const valid = docs.filter(
      (doc) => doc.kind !== 'answer-key' && doc.contentStatus !== 'preview' && doc.content.trim().length > 0,
    );
    if (!preselectedExamId) return valid;
    return valid.slice().sort((a, b) => {
      if (a.id === preselectedExamId) return -1;
      if (b.id === preselectedExamId) return 1;
      return 0;
    });
  }, [docs, preselectedExamId]);

  const answerKeyFor = useMemo(() => {
    const map = new Map<string, ExamDoc>();
    for (const doc of docs) {
      if (doc.kind === 'answer-key' && doc.parentId) map.set(doc.parentId, doc);
    }
    return map;
  }, [docs]);

  useEffect(() => {
    if (!ready) return;
    const params = new URLSearchParams(window.location.search);
    const id = params.get('examId') ?? params.get('docId');
    if (!id) return;
    setPreselectedExamId(id);
    const found = docs.find(
      (item) => item.id === id && item.kind !== 'answer-key' && item.contentStatus !== 'preview' && item.content.trim().length > 0,
    );
    if (found) setExam(found);
  }, [ready, docs]);

  const draft = useMemo(() => {
    if (source === 'mine') {
      if (!selectedExam || selectedExam.contentStatus === 'preview') return null;
      return {
        title: selectedExam.title,
        subject: selectedExam.subject ?? null,
        grade: selectedExam.grade ?? null,
        content: selectedExam.content,
        answerKeyHtml: answerKeyFor.get(selectedExam.id)?.content ?? null,
        key: answerKeyFor.get(selectedExam.id),
        sourceExamId: selectedExam.id as string | null,
      };
    }
    const title = extTitle.trim();
    if (!title) return null;
    return {
      title,
      subject: extSubject.trim() || null,
      grade: extGrade.trim() ? Number(extGrade) : null,
      content: extContent,
      answerKeyHtml: null,
      key: undefined,
      sourceExamId: null,
    };
  }, [source, selectedExam, answerKeyFor, extTitle, extSubject, extGrade, extContent]);

  // Only reset rubric state when switching source mode or picking a different saved exam —
  // while binding in-flight AI generation to the full draft fingerprint so editing an
  // external exam title/content while AI is running discards the stale result cleanly.
  const sourceIdentity = source === 'mine' ? `mine:${selectedExam?.id ?? ''}` : 'external';
  const draftFingerprint =
    source === 'mine'
      ? `mine:${selectedExam?.id ?? ''}`
      : `external:${extTitle.trim()}:${extContent.trim()}`;
  const prevSourceIdentityRef = useRef(sourceIdentity);
  const currentSourceIdentityRef = useRef(sourceIdentity);
  currentSourceIdentityRef.current = sourceIdentity;
  const currentDraftFingerprintRef = useRef(draftFingerprint);
  currentDraftFingerprintRef.current = draftFingerprint;

  useEffect(() => {
    if (prevSourceIdentityRef.current === sourceIdentity) return;
    prevSourceIdentityRef.current = sourceIdentity;
    generation.current += 1;
    setGenerating(false);
    setQuestions([]);
    setExpectedTotal('');
    setReviewed(false);
    setKeyWarning('');
    setError('');
  }, [sourceIdentity]);

  // Cancel any in-flight AI draft if external exam title or content changes mid-request
  useEffect(() => {
    if (generating) {
      generation.current += 1;
      setGenerating(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftFingerprint]);

  useEffect(() => {
    setReviewed(false);
  }, [questions]);

  const totalPoints = questions.reduce((sum, question) => sum + (parsePoints(question.points) ?? 0), 0);
  const essayCount = questions.filter((question) => question.type === 'essay').length;
  const mcCount = questions.length - essayCount;

  async function readExamImages(files: File[]) {
    const startIdentity = sourceIdentity;
    setOcrBusy(true);
    setOcrNote('');
    setError('');
    try {
      const images = await Promise.all(
        files.map(
          async (file) =>
            await new Promise<{ data: string; mimeType: string }>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => {
                const result = String(reader.result);
                const comma = result.indexOf(',');
                resolve({ data: result.slice(comma + 1), mimeType: file.type || 'image/jpeg' });
              };
              reader.onerror = () => reject(new Error('read-failed'));
              reader.readAsDataURL(file);
            }),
        ),
      );

      const res = await fetch(basePath('/api/exam-image'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ images, subject: extSubject || undefined }),
      });
      const data = (await res.json().catch(() => null)) as
        | { exam?: { content?: string }; warnings?: string[] }
        | null;

      if (currentSourceIdentityRef.current !== startIdentity) return;
      const content = data?.exam?.content;
      if (!res.ok || !content) {
        setOcrNote('Không đọc được ảnh đề. Thầy/cô dán nội dung đề bằng tay giúp em.');
      } else {
        setExtContent(content);
        setQuestions([]);
        setOcrNote(
          `Đã đọc ${images.length} ảnh. Kiểm tra lại công thức toán trước khi tạo thang điểm.`,
        );
      }
    } catch {
      if (currentSourceIdentityRef.current === startIdentity) {
        setOcrNote('Không đọc được ảnh đề. Thầy/cô dán nội dung đề bằng tay giúp em.');
      }
    } finally {
      setOcrBusy(false);
    }
  }

  async function readExternalDocx(file: File) {
    setOcrBusy(true);
    setOcrNote('');
    setError('');
    try {
      const imported = await importDocxFile(file);
      if (!extTitle.trim() && imported.title) setExtTitle(imported.title);
      const plain = imported.html
        .replace(/<\/(p|h1|h2|h3|li|tr|div)>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      setExtContent(plain || imported.html);
      setQuestions([]);
      setOcrNote(`Đã đọc tệp Word “${file.name}”.`);
    } catch (err) {
      setOcrNote(err instanceof Error ? err.message : 'Không đọc được tệp .docx.');
    } finally {
      setOcrBusy(false);
    }
  }

  function pickExam(doc: ExamDoc) {
    if (exam?.id !== doc.id) {
      setQuestions([]);
      setExpectedTotal('');
      setKeyWarning('');
    }
    setExam(doc);
    setError('');
  }

  function goToRubric() {
    setReviewed(false);
    setError('');
    if (!draft) return;
    if (questions.length === 0 && draft.key) {
      const key = draft.key;
      if (key.sourceContentHash && key.sourceContentHash !== examContentHash(draft.content)) {
        setQuestions([]);
        setKeyWarning('Đề đã đổi sau khi tạo barem. Không dùng đáp án cũ; hãy tạo lại hoặc nhập tay.');
      } else {
        const imported = key.answerKeyQuestions?.length
          ? key.answerKeyQuestions
          : parseAnswerKeyHtml(key.content);
        setQuestions(toEditable(imported));
        setKeyWarning(
          key.answerKeyQuestions?.length && key.sourceContentHash
            ? 'Đã nạp bản nháp có liên kết phiên bản đề. Hãy đối chiếu đủ câu và điểm.'
            : 'Barem cũ chỉ có HTML/chưa xác minh phiên bản. Kiểm tra đủ câu, phần tự luận và điểm trước khi xác nhận; có thể có nội dung chưa đọc được.',
        );
      }
    }
    setStep(1);
  }

  async function generateRubric() {
    if (!draft) return;
    const request = ++generation.current;
    const startFingerprint = draftFingerprint;
    setGenerating(true);
    setReviewed(false);
    setError('');
    try {
      const data = await gradingApi.post<{ codes: Array<{ questions: AnswerKeyQuestion[] }> }>(
        '/api/exam-answer-key',
        { exam: { title: draft.title, content: draft.content } },
      );
      if (generation.current !== request || currentDraftFingerprintRef.current !== startFingerprint) return;
      const generated = data.codes?.[0]?.questions ?? [];
      if (generated.length === 0) {
        setError('AI không trả về câu nào. Hãy thêm câu thủ công.');
      } else {
        setQuestions(toEditable(generated));
        setKeyWarning(
          'Barem này dùng riêng cho đợt chấm. Hãy kiểm tra các câu có dấu Cần duyệt trước khi xác nhận.',
        );
      }
    } catch (err) {
      if (generation.current === request) {
        setError(err instanceof GradingApiError ? err.message : 'Không tạo được đáp án.');
      }
    } finally {
      if (generation.current === request) setGenerating(false);
    }
  }

  function distributePointsEvenly() {
    if (questions.length === 0) return;
    const target = parsePoints(expectedTotal) ?? 10;
    if (!expectedTotal.trim()) setExpectedTotal(formatPointsInput(target));
    const base = Math.floor((target / questions.length) * 100) / 100;
    let remainder = Math.round((target - base * questions.length) * 100);
    setReviewed(false);
    setQuestions((prev) =>
      prev.map((q) => {
        const extra = remainder > 0 ? 0.01 : 0;
        if (remainder > 0) remainder -= 1;
        const pts = formatPointsInput(base + extra);
        if (q.type === 'essay' && q.steps.length === 1) {
          return { ...q, points: pts, steps: [{ ...q.steps[0], points: pts }] };
        }
        return { ...q, points: pts };
      }),
    );
  }

  function updateQuestion(index: number, patch: Partial<EditableQuestion>) {
    setReviewed(false);
    setQuestions((current) =>
      current.map((question, i) => (i === index ? ({ ...question, ...patch } as EditableQuestion) : question)),
    );
  }

  function changeQuestionType(index: number, nextType: EditableQuestion['type']) {
    setReviewed(false);
    setQuestions((current) =>
      current.map((q, i) => {
        if (i !== index) return q;
        const base = { uid: q.uid ?? nextQuestionUid(), reviewNotes: q.reviewNotes, no: q.no, points: q.points, label: q.label, sectionNo: q.sectionNo, displayNo: q.displayNo };
        if (nextType === 'mc') return { ...base, type: 'mc', answer: 'A' };
        if (nextType === 'tf') {
          return {
            ...base,
            type: 'tf',
            statements: { a: true, b: false, c: true, d: false },
            scoringRule: 'moet-2025',
          };
        }
        if (nextType === 'short') return { ...base, type: 'short', answer: '' };
        return { ...base, type: 'essay', steps: [{ key: 's1', text: '', points: q.points }], answer: '' };
      }),
    );
  }

  function addQuestion(type: EditableQuestion['type']) {
    const no = questions.reduce((max, question) => Math.max(max, question.no), 0) + 1;
    setQuestions((current) => {
      const uid = nextQuestionUid();
      if (type === 'mc') return current.concat({ uid, no, type: 'mc', points: '', answer: '' });
      if (type === 'tf') {
        return current.concat({
          uid,
          no,
          type: 'tf',
          points: '1',
          statements: { a: true, b: false, c: true, d: false },
          scoringRule: 'moet-2025',
        });
      }
      if (type === 'short') return current.concat({ uid, no, type: 'short', points: '', answer: '' });
      return current.concat({
        uid,
        no,
        type: 'essay',
        points: '',
        steps: [{ key: 's1', text: '', points: '' }],
      });
    });
  }

  function removeQuestion(index: number) {
    setQuestions((current) => current.filter((_, i) => i !== index));
  }

  function buildRubric() {
    return {
      version: 1 as const,
      questions: questions.map((question) => {
        const points = parsePoints(question.points) ?? 0;
        const meta = {
          ...(question.label ? { label: question.label } : {}),
          ...(question.sectionNo ? { sectionNo: question.sectionNo } : {}),
          ...(question.displayNo ? { displayNo: question.displayNo } : {}),
        };
        if (question.type === 'mc') {
          return {
            no: question.no,
            type: 'mc' as const,
            points,
            answer: question.answer,
            ...meta,
          };
        }
        if (question.type === 'tf') {
          return {
            no: question.no,
            type: 'tf' as const,
            points,
            statements: question.statements,
            scoringRule: question.scoringRule ?? 'moet-2025',
            ...meta,
          };
        }
        if (question.type === 'short') {
          return {
            no: question.no,
            type: 'short' as const,
            points,
            answer: question.answer,
            ...meta,
          };
        }
        return {
          no: question.no,
          type: 'essay' as const,
          points,
          answer: question.answer,
          ...meta,
          steps: question.steps.map((step) => ({
            key: step.key,
            text: step.text,
            points: parsePoints(step.points) ?? 0,
          })),
        };
      }),
    };
  }

  function validateRubric() {
    const expected = parsePoints(expectedTotal);
    if (expected === null || expected <= 0) {
      throw new Error('Nhập tổng điểm mong muốn của đề trước khi xác nhận.');
    }
    if (!reviewed) {
      throw new Error('Hãy xác nhận đã đối chiếu đủ câu, đáp án và điểm.');
    }
    return normalizeRubric(buildRubric(), expected);
  }

  async function create() {
    if (!draft) return;
    setSaving(true);
    setError('');
    try {
      const rubric = validateRubric();
      const session = await gradingApi.post<{ session: { id: string } }>('/api/grading/sessions', {
        examTitle: draft.title,
        subject: draft.subject,
        grade: draft.grade,
        examHtml: draft.content,
        answerKeyHtml: draft.answerKeyHtml,
        sourceExamId: draft.sourceExamId,
        rubric,
        expectedTotal: parsePoints(expectedTotal),
        sheetMode,
        classId: classId || null,
        className: className.trim() || null,
        students: classId ? [] : parseRoster(rosterText),
      });
      router.push(`/grading/${session.session.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tạo được đợt chấm.');
      setSaving(false);
    }
  }

  if (!ready) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="size-5 animate-spin text-ink-4" />
      </div>
    );
  }

  return (
    <AppFrame>
      <ShellHeader title="Đợt chấm mới" subtitle={`Bước ${step + 1}/${STEPS.length} · ${STEPS[step]}`} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl px-6 py-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/grading"
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-3 transition-colors hover:text-ink"
            >
              <ArrowLeft className="size-4" />
              Danh sách đợt chấm
            </Link>

            {draft?.sourceExamId ? (
              <Link
                href={`/doc/${encodeURIComponent(draft.sourceExamId)}`}
                className="text-[12.5px] font-medium text-accent hover:underline"
              >
                Mở lại đề trong trình soạn →
              </Link>
            ) : null}
          </div>

          <h1 className="sr-only">Đợt chấm mới</h1>

          {/* Interactive Stepper */}
          <ol className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-lg border border-line bg-surface px-4 py-3 text-[12.5px]">
            {STEPS.map((label, index) => {
              const completed = index < step;
              const current = index === step;
              const canJump = completed;
              return (
                <li key={label} className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!canJump}
                    onClick={() => {
                      if (canJump) {
                        setError('');
                        setStep(index);
                      }
                    }}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-md px-1.5 py-0.5 transition-colors',
                      canJump ? 'cursor-pointer hover:bg-surface-2' : 'cursor-default',
                    )}
                  >
                    <span
                      className={cn(
                        'grid size-5 shrink-0 place-items-center rounded-sm text-[11px] font-semibold tabular-nums',
                        current
                          ? 'bg-accent text-white'
                          : completed
                            ? 'bg-ok-soft text-ok'
                            : 'bg-surface-3 text-ink-4',
                      )}
                    >
                      {completed ? <Check className="size-3" /> : index + 1}
                    </span>
                    <span
                      aria-current={current ? 'step' : undefined}
                      className={cn(
                        current ? 'font-semibold text-ink' : completed ? 'font-medium text-ink-2' : 'text-ink-4',
                      )}
                    >
                      {label}
                    </span>
                  </button>
                  {index < STEPS.length - 1 ? (
                    <span aria-hidden className="mx-1 h-px w-6 bg-line sm:w-10" />
                  ) : null}
                </li>
              );
            })}
          </ol>

          {error ? (
            <div className="mt-4 rounded-md border border-warn-line bg-warn-soft px-3.5 py-2.5 text-[13px] text-warn">
              {error}
            </div>
          ) : null}

          {/* Step 1: Select Exam */}
          {step === 0 ? (
            <section className="mt-6">
              <h2 className="text-[16px] font-semibold text-ink">Chọn đề thi</h2>
              <p className="mt-1 text-[13px] text-ink-3">
                Chọn đề từ kho của bạn hoặc nhập đề giấy bên ngoài (dán chữ, tệp Word .docx, hoặc chụp ảnh đề).
              </p>

              <div className="mt-3.5 inline-flex rounded-md border border-line bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setSource('mine')}
                  className={cn(
                    'rounded-sm px-3 py-1.5 text-[12.5px] font-medium transition-colors',
                    source === 'mine' ? 'bg-accent text-white' : 'text-ink-3 hover:text-ink',
                  )}
                >
                  Đề của tôi ({exams.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSource('external')}
                  className={cn(
                    'rounded-sm px-3 py-1.5 text-[12.5px] font-medium transition-colors',
                    source === 'external' ? 'bg-accent text-white' : 'text-ink-3 hover:text-ink',
                  )}
                >
                  Đề bên ngoài
                </button>
              </div>

              {source === 'external' ? (
                <div className="mt-4 space-y-3 rounded-lg border border-line bg-surface p-4">
                  <div className="grid gap-2.5 sm:grid-cols-[1fr_130px_90px]">
                    <label className="block">
                      <span className="text-[12px] font-medium text-ink-2">Tên đề</span>
                      <Input
                        value={extTitle}
                        onChange={(event) => setExtTitle(event.target.value)}
                        placeholder="Kiểm tra giữa kỳ I môn Toán 9"
                        className="mt-1 h-9 text-[13.5px]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[12px] font-medium text-ink-2">Môn</span>
                      <Input
                        value={extSubject}
                        onChange={(event) => setExtSubject(event.target.value)}
                        placeholder="Toán"
                        className="mt-1 h-9 text-[13.5px]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[12px] font-medium text-ink-2">Khối</span>
                      <Input
                        type="number"
                        value={extGrade}
                        onChange={(event) => setExtGrade(event.target.value)}
                        className="mt-1 h-9 text-[13.5px]"
                      />
                    </label>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-ink-2">
                        Nội dung đề <span className="font-normal text-ink-4">(tuỳ chọn nếu chỉ nhập bảng đáp án)</span>
                      </span>
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex cursor-pointer items-center gap-1 text-[12px] font-medium text-accent hover:underline">
                          <FileUp className="size-3.5" aria-hidden />
                          Nhập Word (.docx)
                          <input
                            type="file"
                            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                            className="hidden"
                            disabled={ocrBusy}
                            onChange={(event) => {
                              const file = event.target.files?.[0];
                              event.target.value = '';
                              if (file) void readExternalDocx(file);
                            }}
                          />
                        </label>
                        <label className="cursor-pointer text-[12px] font-medium text-accent hover:underline">
                          {ocrBusy ? 'Đang đọc…' : 'Chụp ảnh đề để đọc chữ'}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            multiple
                            className="hidden"
                            disabled={ocrBusy}
                            onChange={(event) => {
                              const files = Array.from(event.target.files ?? []);
                              event.target.value = '';
                              if (files.length) void readExamImages(files);
                            }}
                          />
                        </label>
                      </div>
                    </div>
                    <textarea
                      value={extContent}
                      onChange={(event) => setExtContent(event.target.value)}
                      rows={8}
                      placeholder="Dán nội dung đề, tải tệp Word .docx, hoặc chụp ảnh đề ở trên để máy đọc giúp."
                      className="mt-1.5 w-full rounded-md border border-line-strong bg-surface-2 px-3 py-2 font-mono text-[12.5px] leading-relaxed text-ink outline-none focus:border-accent focus:bg-surface"
                    />
                    {ocrNote ? <p className="mt-1 text-[12px] text-ink-3">{ocrNote}</p> : null}
                  </div>
                </div>
              ) : null}

              {source === 'mine' && exams.length === 0 ? (
                <div className="mt-4 rounded-lg border border-dashed border-line-strong bg-surface p-10 text-center">
                  <p className="text-[14px] font-medium text-ink">Bạn chưa có đề hoàn chỉnh nào trong kho.</p>
                  <p className="mt-1 text-[12.5px] text-ink-3">
                    Soạn đề trên trang A4 trước, hoặc chuyển sang tab “Đề bên ngoài” để chấm ngay đề giấy.
                  </p>
                  <Link href="/my-exams">
                    <Button variant="outline" className="mt-4">
                      Soạn đề trước
                    </Button>
                  </Link>
                </div>
              ) : null}

              {source === 'mine' && exams.length > 0 ? (
                <div className="mt-4 space-y-2">
                  {exams.map((doc) => {
                    const selected = exam?.id === doc.id;
                    const hasKey = answerKeyFor.has(doc.id);
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => pickExam(doc)}
                        className={cn(
                          'flex w-full items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left transition-colors',
                          selected
                            ? 'border-accent bg-accent-soft'
                            : 'border-line bg-surface hover:border-line-strong hover:bg-surface-2',
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-[14px] font-semibold text-ink">{doc.title}</p>
                            {doc.id === preselectedExamId ? (
                              <span className="rounded-sm bg-accent/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-accent">
                                Từ trình soạn
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-[12px] text-ink-3">
                            Lớp {doc.grade ?? '—'} ·{' '}
                            {hasKey ? 'Có barem — cần kiểm tra phiên bản và điểm' : 'Chưa có barem (bước sau AI tạo)'}
                          </p>
                        </div>
                        {selected ? (
                          <span className="shrink-0 rounded-sm bg-accent px-2 py-0.5 text-[11.5px] font-semibold text-white">
                            Đã chọn
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              <div className="mt-6 flex justify-end">
                <Button variant="blue" disabled={!draft} onClick={goToRubric}>
                  Tiếp tục
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </section>
          ) : null}

          {/* Step 2: Confirm Rubric */}
          {step === 1 ? (
            <section className="mt-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-semibold text-ink">Xác nhận thang điểm</h2>
                  <p className="mt-1 text-[13px] text-ink-3">
                    Thang điểm này sẽ được đóng băng cho cả đợt chấm. Sửa trực tiếp đáp án hoặc chia điểm nhanh bên dưới.
                  </p>
                </div>
                <Button
                  variant="outline"
                  onClick={() => void generateRubric()}
                  disabled={generating || !draft?.content?.trim()}
                  title={!draft?.content?.trim() ? 'Cần có nội dung đề để AI trích đáp án' : undefined}
                >
                  {generating ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4 text-accent" />}
                  Tạo bằng AI
                </Button>
              </div>

              {keyWarning ? (
                <p role="status" className="mt-3 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-[12.5px] text-warn">
                  {keyWarning}
                </p>
              ) : null}

              {/* Expected Total + 1-Click Point Helpers */}
              <div className="mt-4 flex flex-wrap items-end gap-2 rounded-lg border border-line bg-surface p-3.5">
                <label className="block text-[12.5px] font-medium text-ink-2">
                  Tổng điểm mong muốn
                  <Input
                    aria-label="Tổng điểm mong muốn"
                    value={expectedTotal}
                    onChange={(event) => {
                      setExpectedTotal(event.target.value);
                      setReviewed(false);
                    }}
                    placeholder="Nhập theo thang điểm của đề (VD: 10)"
                    className="mt-1 h-8.5 w-56 text-[13px]"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setExpectedTotal('10');
                      setReviewed(false);
                    }}
                    className="h-8.5 rounded-md border border-line bg-surface-2 px-2.5 text-[12px] font-medium text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink"
                  >
                    Thang 10
                  </button>
                  {totalPoints > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setExpectedTotal(formatPointsInput(totalPoints));
                        setReviewed(false);
                      }}
                      className="h-8.5 rounded-md border border-line bg-surface-2 px-2.5 text-[12px] font-medium text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink"
                    >
                      Khớp tổng hiện tại ({totalPoints.toFixed(2).replace('.', ',')}đ)
                    </button>
                  ) : null}
                  {questions.length > 0 ? (
                    <button
                      type="button"
                      onClick={distributePointsEvenly}
                      className="h-8.5 rounded-md border border-accent/40 bg-accent-soft px-2.5 text-[12px] font-medium text-accent transition-colors hover:border-accent"
                    >
                      Chia đều cho {questions.length} câu
                    </button>
                  ) : null}
                </div>
                <div className="mt-2 flex w-full flex-wrap items-center gap-1.5 border-t border-line pt-2.5">
                  <span className="mr-1 text-[11.5px] font-medium text-ink-3">Mẫu nhanh:</span>
                  {(
                    [
                      ['thpt-toan', 'THPT 2025 Toán (22 câu)'],
                      ['thpt-khtn', 'THPT 2025 KHTN (28 câu)'],
                      ['mc-40', 'Tiếng Anh / 40 TN'],
                      ['mc-20', '20 TN'],
                      ['mc-50', '50 TN'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setQuestions(buildPresetQuestions(id));
                        setExpectedTotal('10');
                        setReviewed(false);
                      }}
                      className="rounded-sm border border-line bg-surface-2 px-2 py-1 text-[11.5px] font-medium text-ink-2 hover:border-accent hover:bg-accent-soft hover:text-accent"
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="mt-1 flex w-full flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={quickPaste}
                    onChange={(e) => setQuickPaste(e.target.value)}
                    placeholder="Dán nhanh đáp án trắc nghiệm (VD: 1A 2B 3C 4D hoặc ABCDABCD)…"
                    aria-label="Dán nhanh chuỗi đáp án trắc nghiệm"
                    className="h-8 min-w-[220px] flex-1 rounded-md border border-line bg-surface-2 px-2.5 text-[12px] text-ink outline-none focus:border-accent focus:bg-surface"
                  />
                  <button
                    type="button"
                    disabled={!quickPaste.trim()}
                    onClick={() => {
                      const parsed = parseQuickAnswerString(quickPaste);
                      if (parsed.size === 0) {
                        setError('Không đọc được chuỗi đáp án A/B/C/D.');
                        return;
                      }
                      setError('');
                      setReviewed(false);
                      setQuestions((prev) => {
                        const next = [...prev];
                        const existingByNo = new Map(next.map((q, idx) => [q.no, idx]));
                        const maxNo = Math.max(0, ...parsed.keys());
                        const defaultPts = formatPointsInput(10 / Math.max(1, maxNo));
                        for (const [no, ans] of parsed.entries()) {
                          const idx = existingByNo.get(no);
                          if (idx !== undefined && next[idx].type === 'mc') {
                            next[idx] = { ...next[idx], answer: ans };
                          } else if (idx === undefined) {
                            next.push({ uid: nextQuestionUid(), no, type: 'mc', points: defaultPts, answer: ans });
                          }
                        }
                        next.sort((a, b) => a.no - b.no);
                        return next;
                      });
                      setQuickPaste('');
                    }}
                    className="h-8 rounded-md border border-line bg-surface px-2.5 text-[12px] font-medium text-ink hover:bg-surface-2 disabled:opacity-40"
                  >
                    Áp dụng đáp án
                  </button>
                </div>
              </div>

              {questions.length === 0 ? (
                <div className="mt-4 rounded-lg border border-dashed border-line-strong bg-surface p-8 text-center">
                  <p className="text-[13.5px] text-ink-2">
                    Chưa có câu nào trong thang điểm. Bấm “Tạo bằng AI” để trích tự động từ đề hoặc thêm câu thủ công.
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-2">
                  {questions.map((question, index) => (
                    <div key={question.uid ?? index} className="rounded-lg border border-line bg-surface p-3">
                      <AnswerKeyReview notes={question.reviewNotes} onReviewed={() => updateQuestion(index, { reviewNotes: undefined })} />
                      {/* IMPORTANT: Preserve exact DOM sibling order: points Input is last <input> in this header div */}
                      <div className="flex items-center gap-2">
                        <span className="text-[12px] text-ink-4">Câu</span>
                        <Input
                          type="number"
                          value={question.no}
                          onChange={(event) => updateQuestion(index, { no: Number(event.target.value) })}
                          className="h-8 w-14 px-2 text-[13px]"
                        />
                        <select
                          value={question.type}
                          onChange={(event) =>
                            changeQuestionType(index, event.target.value as EditableQuestion['type'])
                          }
                          className="h-8 rounded-sm border border-line-strong bg-surface-2 px-2 text-[12.5px] text-ink"
                        >
                          <option value="mc">Trắc nghiệm (A–D)</option>
                          <option value="tf">Đúng / Sai (4 ý)</option>
                          <option value="short">Trả lời ngắn</option>
                          <option value="essay">Tự luận</option>
                        </select>
                        {question.sectionNo ? (
                          <span className="hidden text-[11px] text-ink-4 sm:inline">
                            Phần {question.sectionNo}
                            {question.displayNo ? ` · Câu ${question.displayNo}` : ''}
                          </span>
                        ) : null}
                        <span className="ml-auto text-[12px] text-ink-4">Điểm</span>
                        <Input
                          value={question.points}
                          onChange={(event) => updateQuestion(index, { points: event.target.value })}
                          placeholder="0,5"
                          className="h-8 w-16 px-2 text-[13px]"
                        />
                        <button
                          type="button"
                          onClick={() => removeQuestion(index)}
                          aria-label="Xoá câu"
                          className="grid size-7 place-items-center rounded-sm text-ink-4 hover:bg-surface-3 hover:text-danger"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>

                      {question.type === 'mc' ? (
                        <div className="mt-2.5 flex items-center gap-1.5">
                          <span className="text-[12px] text-ink-4">Đáp án</span>
                          {['A', 'B', 'C', 'D'].map((letter) => (
                            <button
                              key={letter}
                              type="button"
                              onClick={() => updateQuestion(index, { answer: letter })}
                              className={cn(
                                'grid size-7 place-items-center rounded-sm border text-[12px] font-medium transition-colors',
                                question.answer === letter
                                  ? 'border-accent bg-accent text-white'
                                  : 'border-line-strong bg-surface-2 text-ink-2 hover:bg-surface-3',
                              )}
                            >
                              {letter}
                            </button>
                          ))}
                        </div>
                      ) : question.type === 'tf' ? (
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <span className="text-[12px] text-ink-4">4 mệnh đề:</span>
                          {(['a', 'b', 'c', 'd'] as const).map((sub) => {
                            const val = question.statements[sub];
                            return (
                              <button
                                key={sub}
                                type="button"
                                onClick={() =>
                                  updateQuestion(index, {
                                    statements: { ...question.statements, [sub]: !val },
                                  } as Partial<EditableQuestion>)
                                }
                                className={cn(
                                  'inline-flex h-7 items-center gap-1 rounded-sm border px-2 text-[12px] font-medium transition-colors',
                                  val
                                    ? 'border-ok/40 bg-ok-soft text-ok'
                                    : 'border-danger/40 bg-danger-soft text-danger',
                                )}
                              >
                                <span className="font-mono">{sub})</span>
                                <span>{val ? 'Đúng' : 'Sai'}</span>
                              </button>
                            );
                          })}
                        </div>
                      ) : question.type === 'short' ? (
                        <div className="mt-2.5 flex items-center gap-2">
                          <span className="text-[12px] text-ink-4">Đáp số chuẩn</span>
                          <Input
                            value={question.answer}
                            onChange={(event) => updateQuestion(index, { answer: event.target.value })}
                            placeholder="VD: -2,5 hoặc 120"
                            className="h-8 w-44 px-2 font-mono text-[13px]"
                          />
                        </div>
                      ) : (
                        <div className="mt-2.5 space-y-1.5">
                          {question.steps.map((stepValue, stepIndex) => (
                            /* IMPORTANT: Preserve exact DOM sibling order: step points Input is last <input> in this row div */
                            <div key={stepValue.key} className="flex items-center gap-1.5">
                              <span className="w-6 text-[11px] text-ink-4">{stepIndex + 1}.</span>
                              <Input
                                value={stepValue.text}
                                onChange={(event) => {
                                  const steps = question.steps.map((entry, i) =>
                                    i === stepIndex ? { ...entry, text: event.target.value } : entry,
                                  );
                                  updateQuestion(index, { steps } as Partial<EditableQuestion>);
                                }}
                                className="h-8 flex-1 px-2 text-[13px]"
                                placeholder="Nội dung bước chấm"
                              />
                              <Input
                                value={stepValue.points}
                                onChange={(event) => {
                                  const steps = question.steps.map((entry, i) =>
                                    i === stepIndex ? { ...entry, points: event.target.value } : entry,
                                  );
                                  updateQuestion(index, { steps } as Partial<EditableQuestion>);
                                }}
                                placeholder="Điểm"
                                className="h-8 w-16 px-2 text-[13px]"
                              />
                              <button
                                type="button"
                                aria-label="Xoá bước"
                                onClick={() => {
                                  const steps = question.steps.filter((_, i) => i !== stepIndex);
                                  updateQuestion(index, { steps } as Partial<EditableQuestion>);
                                }}
                                className="grid size-7 place-items-center rounded-sm text-ink-4 hover:bg-surface-3 hover:text-danger"
                              >
                                <X className="size-3.5" />
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              const steps = question.steps.concat({
                                key: `s-${crypto.randomUUID()}`,
                                text: '',
                                points: '',
                              });
                              updateQuestion(index, { steps } as Partial<EditableQuestion>);
                            }}
                            className="text-[12px] font-medium text-accent hover:underline"
                          >
                            + Thêm bước chấm
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => addQuestion('mc')}>
                  <Plus className="size-3.5" />
                  Câu trắc nghiệm
                </Button>
                <Button variant="outline" size="sm" onClick={() => addQuestion('tf')}>
                  <Plus className="size-3.5" />
                  Câu Đúng/Sai
                </Button>
                <Button variant="outline" size="sm" onClick={() => addQuestion('short')}>
                  <Plus className="size-3.5" />
                  Trả lời ngắn
                </Button>
                <Button variant="outline" size="sm" onClick={() => addQuestion('essay')}>
                  <Plus className="size-3.5" />
                  Câu tự luận
                </Button>
                <span className="ml-auto text-[13px] text-ink-3">
                  Tổng: <b className="text-ink">{totalPoints.toFixed(2).replace('.', ',')}</b> điểm ·{' '}
                  {mcCount} TN · {essayCount} TL
                </span>
              </div>

              <label className="mt-4 flex cursor-pointer items-center gap-2 rounded-md border border-line bg-surface px-3.5 py-2.5 text-[13px] text-ink">
                <input
                  type="checkbox"
                  checked={reviewed}
                  onChange={(event) => setReviewed(event.target.checked)}
                  className="size-4 accent-accent"
                />
                <span>Tôi đã đối chiếu đủ câu, đáp án, barem và tổng điểm của đề.</span>
              </label>

              <div className="mt-6 flex justify-between">
                <Button variant="ghost" onClick={() => setStep(0)}>
                  <ArrowLeft className="size-4" />
                  Quay lại
                </Button>
                <Button
                  variant="blue"
                  disabled={questions.length === 0 || totalPoints <= 0}
                  onClick={() => {
                    try {
                      validateRubric();
                      setError('');
                      setStep(2);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Barem chưa hợp lệ.');
                    }
                  }}
                >
                  Tiếp tục
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </section>
          ) : null}

          {/* Step 3: Class & Sheet Mode */}
          {step === 2 ? (
            <section className="mt-6">
              <h2 className="text-[16px] font-semibold text-ink">Lớp và cách chấm</h2>
              <p className="mt-1 text-[13px] text-ink-3">
                Gắn danh sách lớp để máy đối khớp SBD tự động khi quét, hoặc để trống nếu muốn gán tên sau.
              </p>

              <div className="mt-4 grid gap-4 rounded-lg border border-line bg-surface p-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Lớp đã lưu</span>
                  <select
                    aria-label="Lớp đã lưu"
                    value={classId}
                    className="mb-3 h-10 w-full rounded-md border border-line-strong bg-surface-2 px-3 text-sm text-ink"
                    onChange={(event) => {
                      const id = event.target.value;
                      setClassId(id);
                      setClassName(savedClasses.find((item) => item.id === id)?.name ?? '');
                    }}
                  >
                    <option value="">Nhập lớp mới / không chọn lớp</option>
                    {savedClasses.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} · {item.studentCount} học sinh
                      </option>
                    ))}
                  </select>
                  {classNote ? <p className="mb-2 text-xs text-warn">{classNote}</p> : null}
                  {classId ? (
                    <div className="mb-3 rounded-md border border-line bg-surface-2 p-2.5 text-xs">
                      <p className="font-medium text-ink-2">
                        Danh sách hiện tại ({selectedRoster.length} học sinh):
                      </p>
                      <ul className="mt-1 max-h-28 space-y-0.5 overflow-y-auto text-ink-3">
                        {selectedRoster.map((st) => (
                          <li key={st.id}>
                            {st.code ? <span className="mr-1.5 font-mono text-ink-4">{st.code}</span> : null}
                            {st.name}
                          </li>
                        ))}
                      </ul>
                      <div className="mt-2 flex gap-1.5">
                        <Input
                          value={inlineStudentCode}
                          onChange={(e) => setInlineStudentCode(e.target.value)}
                          placeholder="SBD"
                          className="h-8 w-20 text-xs"
                        />
                        <Input
                          value={inlineStudentName}
                          onChange={(e) => setInlineStudentName(e.target.value)}
                          placeholder="Thêm học sinh vào lớp…"
                          className="h-8 flex-1 text-xs"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={!inlineStudentName.trim()}
                          onClick={() => {
                            void gradingApi
                              .post<{
                                class: { students: Array<{ id: string; code: string | null; name: string }> };
                              }>(`/api/classes/${classId}/students`, {
                                students: [
                                  {
                                    code: inlineStudentCode.trim() || null,
                                    name: inlineStudentName.trim(),
                                  },
                                ],
                                autoAssignSbd: !inlineStudentCode.trim(),
                              })
                              .then((d) => {
                                if (d.class?.students) {
                                  setSelectedRoster(d.class.students);
                                  setSavedClasses((prev) =>
                                    prev.map((c) =>
                                      c.id === classId ? { ...c, studentCount: d.class.students.length } : c,
                                    ),
                                  );
                                }
                                setInlineStudentCode('');
                                setInlineStudentName('');
                              });
                          }}
                        >
                          Thêm
                        </Button>
                      </div>
                    </div>
                  ) : null}
                  <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Tên lớp</span>
                  <Input
                    disabled={!!classId}
                    value={className}
                    onChange={(event) => setClassName(event.target.value)}
                    placeholder="Ví dụ: 9A"
                  />
                </label>

                <div>
                  <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Hình thức nộp bài</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSheetMode('manual')}
                      className={cn(
                        'flex-1 rounded-md border px-3 py-2.5 text-left text-[12.5px] transition-colors',
                        sheetMode === 'manual'
                          ? 'border-accent bg-accent-soft'
                          : 'border-line-strong bg-surface-2 hover:bg-surface-3',
                      )}
                    >
                      <b className="block text-ink">Giấy thường</b>
                      <span className="text-ink-3">Chụp ảnh bài đã làm</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSheetMode('template')}
                      className={cn(
                        'flex-1 rounded-md border px-3 py-2.5 text-left text-[12.5px] transition-colors',
                        sheetMode === 'template'
                          ? 'border-accent bg-accent-soft'
                          : 'border-line-strong bg-surface-2 hover:bg-surface-3',
                      )}
                    >
                      <b className="block text-ink">Phiếu chuẩn</b>
                      <span className="text-ink-3">In phiếu OMR trước khi thi</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-4">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] font-medium text-ink-2">
                    Danh sách học sinh / học viên{' '}
                    <span className="font-normal text-ink-4">(không bắt buộc nếu đã chọn lớp)</span>
                  </span>
                  {!classId ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => downloadRosterTemplateXlsx()}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-surface px-2 text-[11.5px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
                      >
                        <Download className="size-3" aria-hidden />
                        Tải mẫu Excel (.xlsx)
                      </button>
                      <label className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-line bg-surface px-2 text-[11.5px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink">
                        <Upload className="size-3" aria-hidden />
                        <span>Chọn tệp Excel / CSV</span>
                        <input
                          type="file"
                          accept=".xlsx,.csv,.tsv,.txt"
                          className="hidden"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            event.target.value = '';
                            if (!file) return;
                            void parseRosterFile(file)
                              .then((parsed) => {
                                if (!parsed.length) {
                                  setError('Không tìm thấy dòng danh sách hợp lệ trong tệp.');
                                  return;
                                }
                                setError('');
                                setRosterText(formatRosterPreviewText(parsed));
                              })
                              .catch((err) =>
                                setError(err instanceof Error ? err.message : 'Không đọc được tệp danh sách.'),
                              );
                          }}
                        />
                      </label>
                    </div>
                  ) : null}
                </div>
                <textarea
                  aria-label="Danh sách học sinh"
                  disabled={!!classId}
                  value={rosterText}
                  onChange={(event) => setRosterText(event.target.value)}
                  rows={6}
                  placeholder={
                    'Mỗi dòng một học sinh / sinh viên:\n09001 Nguyễn Văn An\n09002 Trần Minh Anh\n\nDán từ Excel (có tab) hoặc tải tệp .xlsx / .csv ở trên.'
                  }
                  className="w-full rounded-md border border-line-strong bg-surface px-3 py-2 font-mono text-[13px] text-ink outline-none focus-visible:border-accent disabled:opacity-50"
                />
              </div>

              <p className="mt-2 text-[12px] text-ink-4">
                Mã đứng đầu dòng là SBD học sinh — in kèm vào QR trên phiếu chuẩn để máy nhận đúng bài.
                Bỏ trống vẫn chấm được bình thường (nhãn Bài 001, Bài 002… và gán tên sau).
              </p>

              <div className="mt-6 flex justify-between">
                <Button variant="ghost" onClick={() => setStep(1)}>
                  <ArrowLeft className="size-4" />
                  Quay lại
                </Button>
                <Button variant="blue" onClick={() => void create()} disabled={saving}>
                  {saving ? <Loader2 className="size-4 animate-spin" /> : null}
                  Tạo đợt chấm
                </Button>
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </AppFrame>
  );
}
