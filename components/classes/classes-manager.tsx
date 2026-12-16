'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardList, Download, FileSpreadsheet, Loader2, Pencil, Plus, Trash2, Upload, Users } from 'lucide-react';
import { AppFrame } from '@/components/shell/app-frame';
import { ShellHeader } from '@/components/shell/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { useAuth } from '@/lib/auth-context';
import { basePath } from '@/lib/api-url';
import {
  classifyScoreRank,
  downloadClassRosterXlsx,
  downloadRosterTemplateCsv,
  downloadRosterTemplateXlsx,
  downloadXlsxSheet,
  formatRosterPreviewText,
  parseRosterFile,
  parseRosterLines,
} from '@/lib/roster';
import { SUBJECTS, subjectLabel } from '@/lib/site';

type ClassSummary = {
  id: string;
  name: string;
  subject: string | null;
  grade: number | null;
  studentCount: number;
};

type StudentRow = { id: string; code: string | null; name: string; sort_index: number };
type ClassDetail = {
  id: string;
  name: string;
  subject: string | null;
  grade: number | null;
  academicYear: string | null;
  students: StudentRow[];
};

type GradebookSession = {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  totalPoints: number;
};

type GradebookScore = {
  sessionId: string;
  studentId: string | null;
  studentCode: string | null;
  studentName: string | null;
  totalScore: number | null;
  status: string;
};

type ClassGradebook = {
  sessions: GradebookSession[];
  scores: GradebookScore[];
};

export function ClassesManager() {
  const { user, ready, openDialog } = useAuth();
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ClassDetail | null>(null);
  const [activeTab, setActiveTab] = useState<'roster' | 'gradebook'>('roster');
  const [gradebook, setGradebook] = useState<ClassGradebook | null>(null);
  const [gradebookLoading, setGradebookLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newGrade, setNewGrade] = useState('');
  const [newRosterText, setNewRosterText] = useState('');
  const [fileError, setFileError] = useState('');
  const pasteFileRef = useRef<HTMLInputElement>(null);
  const createFileRef = useRef<HTMLInputElement>(null);

  const [renameOpen, setRenameOpen] = useState(false);
  const [renameVal, setRenameVal] = useState('');
  const [deleteClassOpen, setDeleteClassOpen] = useState(false);

  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [autoSbd, setAutoSbd] = useState(true);

  const pastePreview = useMemo(() => parseRosterLines(pasteText), [pasteText]);
  const createPreview = useMemo(() => parseRosterLines(newRosterText), [newRosterText]);

  const handleRosterFile = async (file: File, target: 'paste' | 'create') => {
    setFileError('');
    try {
      const parsed = await parseRosterFile(file);
      if (!parsed.length) {
        setFileError('Không tìm thấy dòng danh sách hợp lệ trong tệp vừa chọn.');
        return;
      }
      const formatted = formatRosterPreviewText(parsed);
      if (target === 'paste') setPasteText(formatted);
      else setNewRosterText(formatted);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Không đọc được tệp Excel / CSV.');
    }
  };

  const [quickCode, setQuickCode] = useState('');
  const [quickName, setQuickName] = useState('');
  const [editingStudent, setEditingStudent] = useState<{ id: string; code: string; name: string } | null>(null);

  const loadList = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      const r = await fetch(basePath('/api/classes'), { cache: 'no-store' });
      const d = (await r.json()) as { classes?: ClassSummary[]; error?: string };
      if (!r.ok) throw new Error(d.error || 'Không tải được danh sách lớp.');
      const list = d.classes ?? [];
      setClasses(list);
      setSelectedId((prev) => (prev && list.some((c) => c.id === prev) ? prev : list[0]?.id ?? null));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không kết nối được máy chủ.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  const loadDetail = useCallback(
    async (id: string) => {
      if (!user) return;
      try {
        const r = await fetch(basePath(`/api/classes/${id}`), { cache: 'no-store' });
        const d = (await r.json()) as { class?: ClassDetail; error?: string };
        if (!r.ok) throw new Error(d.error || 'Không tải được chi tiết lớp.');
        setDetail(d.class ?? null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Không tải được học sinh.');
      }
    },
    [user],
  );

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedId) {
      void loadDetail(selectedId);
      setGradebook(null);
      setGradebookLoading(true);
      let active = true;
      fetch(basePath(`/api/classes/${selectedId}/gradebook`), { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: ClassGradebook | null) => {
          if (active && d) setGradebook(d);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setGradebookLoading(false);
        });
      return () => {
        active = false;
      };
    }
    setDetail(null);
    setGradebook(null);
  }, [selectedId, loadDetail]);

  const gradebookMatrix = useMemo(() => {
    if (!detail || !gradebook) return null;
    const sessions = gradebook.sessions;
    const byStudent = new Map<string, Map<string, { score: number; status: string }>>();
    const byCode = new Map<string, string>();
    const byName = new Map<string, string>();
    for (const st of detail.students) {
      byStudent.set(st.id, new Map());
      if (st.code?.trim()) byCode.set(st.code.trim().toLowerCase(), st.id);
      byName.set(st.name.trim().toLowerCase(), st.id);
    }
    for (const sc of gradebook.scores) {
      if (sc.totalScore === null || !Number.isFinite(sc.totalScore)) continue;
      const targetStudentId =
        (sc.studentId && byStudent.has(sc.studentId) ? sc.studentId : null) ??
        (sc.studentCode ? byCode.get(sc.studentCode.trim().toLowerCase()) ?? null : null) ??
        (sc.studentName ? byName.get(sc.studentName.trim().toLowerCase()) ?? null : null);
      if (targetStudentId) {
        const existing = byStudent.get(targetStudentId)!.get(sc.sessionId);
        // Prefer confirmed marks over provisional ones if a student has multiple rows.
        if (!existing || (existing.status !== 'confirmed' && sc.status === 'confirmed')) {
          byStudent.get(targetStudentId)!.set(sc.sessionId, { score: sc.totalScore, status: sc.status });
        }
      }
    }

    const hasMixedScales = sessions.some((s) => s.totalPoints > 0 && Math.abs(s.totalPoints - 10) > 0.001);
    const hasDraft = gradebook.scores.some((sc) => sc.totalScore !== null && sc.status !== 'confirmed');

    const rows = detail.students.map((st) => {
      const scoreMap = byStudent.get(st.id) ?? new Map<string, { score: number; status: string }>();
      const normalized = sessions
        .map((s) => {
          const entry = scoreMap.get(s.id);
          if (!entry) return undefined;
          const scale = s.totalPoints > 0 ? s.totalPoints : 10;
          return (entry.score / scale) * 10;
        })
        .filter((v): v is number => v !== undefined);
      const avg = normalized.length
        ? Math.round((normalized.reduce((a, b) => a + b, 0) / normalized.length) * 100) / 100
        : null;
      return { student: st, scoreMap, avg };
    });

    const sessionAverages = sessions.map((s) => {
      const vals = rows
        .map((r) => r.scoreMap.get(s.id)?.score)
        .filter((v): v is number => v !== undefined);
      return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100 : null;
    });

    const overallVals = rows.map((r) => r.avg).filter((v): v is number => v !== null);
    const overallAvg = overallVals.length
      ? Math.round((overallVals.reduce((a, b) => a + b, 0) / overallVals.length) * 100) / 100
      : null;

    return { sessions, rows, sessionAverages, overallAvg, hasMixedScales, hasDraft };
  }, [detail, gradebook]);

  const exportGradebookXlsx = () => {
    if (!detail || !gradebookMatrix) return;
    const fmt = (n: number | null | undefined) =>
      n === null || n === undefined ? '' : String(n).replace('.', ',');
    const header = [
      'STT',
      'SBD',
      'Họ và tên',
      ...gradebookMatrix.sessions.map((s) => s.title),
      'Điểm TB',
      'Xếp loại',
    ];
    const body = gradebookMatrix.rows.map((r, idx) => [
      String(idx + 1),
      r.student.code ?? '',
      r.student.name,
      ...gradebookMatrix.sessions.map((s) => fmt(r.scoreMap.get(s.id)?.score)),
      fmt(r.avg),
      classifyScoreRank(r.avg, 10),
    ]);
    const footer = [
      '',
      '',
      'Trung bình cả lớp',
      ...gradebookMatrix.sessionAverages.map((a) => fmt(a)),
      fmt(gradebookMatrix.overallAvg),
      '',
    ];
    const safeName =
      detail.name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .replace(/[^a-zA-Z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .toLowerCase() || 'lop';
    downloadXlsxSheet({
      rows: [header, ...body, footer],
      sheetName: `SoDiem_${safeName}`.slice(0, 31),
      filename: `so-diem-lop-${safeName}.xlsx`,
      colWidths: [6, 12, 28, ...gradebookMatrix.sessions.map(() => 16), 12, 12],
    });
  };

  const createClass = async () => {
    if (!newName.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await fetch(basePath('/api/classes'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim(),
          subject: newSubject || null,
          grade: newGrade ? Number(newGrade) : null,
          students: parseRosterLines(newRosterText),
        }),
      });
      const d = (await r.json()) as { class?: ClassDetail; error?: string };
      if (!r.ok || !d.class) throw new Error(d.error || 'Không tạo được lớp.');
      setCreateOpen(false);
      setNewName('');
      setNewRosterText('');
      await loadList();
      setSelectedId(d.class.id);
      setDetail(d.class);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tạo được lớp.');
    } finally {
      setBusy(false);
    }
  };

  const addQuickStudent = async () => {
    if (!detail || !quickName.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await fetch(basePath(`/api/classes/${detail.id}/students`), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          students: [{ code: quickCode.trim() || null, name: quickName.trim() }],
          autoAssignSbd: !quickCode.trim(),
        }),
      });
      const d = (await r.json()) as { class?: ClassDetail; error?: string };
      if (!r.ok || !d.class) throw new Error(d.error || 'Không thêm được học sinh.');
      setDetail(d.class);
      setQuickCode('');
      setQuickName('');
      void loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thêm được học sinh.');
    } finally {
      setBusy(false);
    }
  };

  const importPaste = async () => {
    if (!detail || busy) return;
    const students = parseRosterLines(pasteText);
    if (!students.length) return;
    setBusy(true);
    setError('');
    try {
      const r = await fetch(basePath(`/api/classes/${detail.id}/students`), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ students, autoAssignSbd: autoSbd }),
      });
      const d = (await r.json()) as { class?: ClassDetail; error?: string };
      if (!r.ok || !d.class) throw new Error(d.error || 'Không nhập được danh sách.');
      setDetail(d.class);
      setPasteOpen(false);
      setPasteText('');
      void loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không nhập được danh sách.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppFrame>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-surface-2">
        <ShellHeader
          title="Quản lý lớp học"
          subtitle="Lưu danh sách lớp & SBD để in phiếu chuẩn có QR riêng từng học sinh"
          icon={<Users className="size-4" />}
          actions={
            user ? (
              <Button variant="blue" size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="size-4" />
                Tạo lớp mới
              </Button>
            ) : null
          }
        />

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {!ready ? (
            <div className="flex justify-center py-12">
              <Loader2 className="size-5 animate-spin text-ink-4" />
            </div>
          ) : !user ? (
            <section className="mx-auto max-w-md rounded-lg border border-line bg-surface p-8 text-center">
              <h1 className="text-lg font-semibold text-ink">Quản lý lớp học</h1>
              <p className="mt-2 text-sm text-ink-3">
                Đăng nhập để tạo và lưu danh sách lớp học, SBD / mã sinh viên phục vụ trộn mã đề và chấm OMR tự động.
              </p>
              <Button variant="blue" className="mt-4" onClick={() => openDialog('Đăng nhập để quản lý lớp học')}>
                Đăng nhập
              </Button>
            </section>
          ) : (
            <div className="mx-auto max-w-6xl space-y-4">
              {error ? (
                <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
                  {error}
                </p>
              ) : null}

              <div className="grid items-start gap-4 md:grid-cols-[260px_minmax(0,1fr)]">
                <aside className="rounded-lg border border-line bg-surface p-3">
                  <div className="mb-2 flex items-center justify-between px-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-ink-4">
                      Các lớp ({classes.length})
                    </span>
                    {loading ? <Loader2 className="size-3.5 animate-spin text-ink-4" /> : null}
                  </div>
                  <div className="space-y-1">
                    {classes.map((cls) => (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => setSelectedId(cls.id)}
                        className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm ${
                          selectedId === cls.id
                            ? 'bg-accent-soft font-semibold text-accent'
                            : 'text-ink-2 hover:bg-surface-2'
                        }`}
                      >
                        <span className="truncate">{cls.name}</span>
                        <span className="text-xs text-ink-4">{cls.studentCount}</span>
                      </button>
                    ))}
                    {!classes.length && !loading ? (
                      <p className="px-2 py-4 text-xs text-ink-4">
                        Chưa có lớp nào. Bấm “Tạo lớp mới” để bắt đầu.
                      </p>
                    ) : null}
                  </div>
                </aside>

                <section className="rounded-lg border border-line bg-surface p-4">
                  {!detail ? (
                    <div className="py-12 text-center text-sm text-ink-3">
                      Chọn một lớp trong danh sách hoặc tạo lớp mới để quản lý danh sách học sinh / học viên.
                    </div>
                  ) : (
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                        <div>
                          <h1 className="text-lg font-semibold text-ink">Lớp {detail.name}</h1>
                          <p className="text-xs text-ink-3">
                            {detail.students.length} học sinh / học viên
                            {detail.subject ? ` · ${subjectLabel(detail.subject)}` : ''}
                            {detail.grade ? ` · Khối ${detail.grade}` : ''}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setFileError('');
                              setPasteOpen(true);
                            }}
                          >
                            <Upload className="size-3.5" />
                            Nhập CSV / Excel
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => downloadRosterTemplateXlsx()}
                            title="Tải tệp Excel mẫu gồm cột SBD / Mã SV và Họ và tên"
                          >
                            <FileSpreadsheet className="size-3.5 text-ok" />
                            Tải mẫu Excel
                          </Button>
                          {detail.students.length > 0 ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => downloadClassRosterXlsx(detail.name, detail.students)}
                              title="Xuất danh sách lớp hiện tại ra tệp Excel (.xlsx)"
                            >
                              <Download className="size-3.5" />
                              Xuất Excel
                            </Button>
                          ) : null}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setRenameVal(detail.name);
                              setRenameOpen(true);
                            }}
                          >
                            <Pencil className="size-3.5" />
                            Đổi tên
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setDeleteClassOpen(true)}
                          >
                            <Trash2 className="size-3.5 text-danger" />
                            Xoá lớp
                          </Button>
                        </div>
                      </div>

                      {/* Roster vs Cumulative Gradebook tabs */}
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setActiveTab('roster')}
                            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[12.5px] font-medium transition-colors ${
                              activeTab === 'roster'
                                ? 'bg-accent-soft font-semibold text-accent'
                                : 'text-ink-3 hover:bg-surface-2 hover:text-ink'
                            }`}
                          >
                            <Users className="size-3.5" />
                            <span>Danh sách ({detail.students.length})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveTab('gradebook')}
                            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[12.5px] font-medium transition-colors ${
                              activeTab === 'gradebook'
                                ? 'bg-accent-soft font-semibold text-accent'
                                : 'text-ink-3 hover:bg-surface-2 hover:text-ink'
                            }`}
                          >
                            <ClipboardList className="size-3.5" />
                            <span>Sổ điểm lớp ({gradebook?.sessions.length ?? 0} đợt)</span>
                          </button>
                        </div>
                        {activeTab === 'gradebook' && gradebookMatrix && gradebookMatrix.sessions.length > 0 ? (
                          <Button variant="outline" size="sm" onClick={exportGradebookXlsx}>
                            <FileSpreadsheet className="size-3.5 text-ok" />
                            Xuất Sổ điểm (.xlsx)
                          </Button>
                        ) : null}
                      </div>

                      {activeTab === 'gradebook' ? (
                        <div className="mt-4">
                          {gradebookLoading ? (
                            <div className="flex justify-center py-12">
                              <Loader2 className="size-5 animate-spin text-ink-4" />
                            </div>
                          ) : !gradebookMatrix || gradebookMatrix.sessions.length === 0 ? (
                            <div className="rounded-lg border border-dashed border-line-strong bg-surface-2 px-4 py-10 text-center">
                              <p className="text-sm font-semibold text-ink">Chưa có đợt chấm nào gắn với lớp {detail.name}</p>
                              <p className="mt-1 text-xs text-ink-3">
                                Khi tạo đợt chấm mới và chọn lớp này, điểm từng bài kiểm tra sẽ tự động tổng hợp vào sổ điểm học kỳ.
                              </p>
                              <Link
                                href="/grading/new"
                                className="mt-3 inline-flex h-8 items-center rounded-md bg-accent px-3.5 text-xs font-semibold text-white hover:bg-accent-hover"
                              >
                                Tạo đợt chấm mới →
                              </Link>
                            </div>
                          ) : (
                            <div className="overflow-x-auto rounded-md border border-line">
                              <table className="w-full border-collapse text-[13px]">
                                <thead>
                                  <tr className="bg-surface-2 text-left text-xs text-ink-3">
                                    <th className="w-10 border-b border-line px-2.5 py-2">#</th>
                                    <th className="w-20 border-b border-line px-2.5 py-2">SBD</th>
                                    <th className="min-w-[160px] border-b border-line px-2.5 py-2">Họ và tên</th>
                                    {gradebookMatrix.sessions.map((s) => (
                                      <th
                                        key={s.id}
                                        className="min-w-[110px] border-b border-line px-2.5 py-2 text-right"
                                      >
                                        <Link
                                          href={`/grading/${s.id}`}
                                          className="block truncate font-medium text-accent hover:underline"
                                          title={s.title}
                                        >
                                          {s.title}
                                        </Link>
                                        <span className="text-[10.5px] font-normal text-ink-4">
                                          {new Date(s.createdAt).toLocaleDateString('vi-VN')}
                                        </span>
                                      </th>
                                    ))}
                                    <th className="w-24 border-b border-line px-2.5 py-2 text-right font-semibold text-ink">
                                      Điểm TB
                                      {gradebookMatrix.hasMixedScales ? (
                                        <span className="block text-[10px] font-normal text-ink-4">quy đổi /10</span>
                                      ) : null}
                                    </th>
                                    <th className="w-24 border-b border-line px-2.5 py-2 text-right">Xếp loại</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {gradebookMatrix.rows.map((row, idx) => {
                                    const rank = classifyScoreRank(row.avg, 10);
                                    return (
                                      <tr key={row.student.id} className="hover:bg-surface-2">
                                        <td className="border-b border-surface-3 px-2.5 py-2 text-xs text-ink-4">
                                          {idx + 1}
                                        </td>
                                        <td className="border-b border-surface-3 px-2.5 py-2 font-mono text-xs text-ink-3">
                                          {row.student.code || '—'}
                                        </td>
                                        <td className="border-b border-surface-3 px-2.5 py-2 font-medium text-ink">
                                          {row.student.name}
                                        </td>
                                        {gradebookMatrix.sessions.map((s) => {
                                          const entry = row.scoreMap.get(s.id);
                                          const isDraft = entry !== undefined && entry.status !== 'confirmed';
                                          return (
                                            <td
                                              key={s.id}
                                              title={isDraft ? 'Điểm dự kiến (chưa duyệt)' : undefined}
                                              className={`border-b border-surface-3 px-2.5 py-2 text-right tabular-nums ${
                                                isDraft ? 'text-ink-3 italic' : 'text-ink-2'
                                              }`}
                                            >
                                              {entry !== undefined ? `${String(entry.score).replace('.', ',')}${isDraft ? '*' : ''}` : '—'}
                                            </td>
                                          );
                                        })}
                                        <td className="border-b border-surface-3 px-2.5 py-2 text-right font-semibold tabular-nums text-ink">
                                          {row.avg !== null ? String(row.avg).replace('.', ',') : '—'}
                                        </td>
                                        <td className="border-b border-surface-3 px-2.5 py-2 text-right text-xs">
                                          {rank ? (
                                            <span
                                              className={
                                                rank === 'Giỏi'
                                                  ? 'rounded bg-ok-soft px-1.5 py-0.5 font-semibold text-ok'
                                                  : rank === 'Chưa đạt'
                                                    ? 'rounded bg-warn-soft px-1.5 py-0.5 font-semibold text-warn'
                                                    : 'rounded bg-surface-3 px-1.5 py-0.5 font-medium text-ink-2'
                                              }
                                            >
                                              {rank}
                                            </span>
                                          ) : (
                                            '—'
                                          )}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                                <tfoot>
                                  <tr className="bg-surface-2 font-semibold text-ink">
                                    <td colSpan={3} className="px-2.5 py-2 text-xs uppercase tracking-wide text-ink-3">
                                      Trung bình cả lớp
                                    </td>
                                    {gradebookMatrix.sessionAverages.map((avg, idx) => (
                                      <td key={idx} className="px-2.5 py-2 text-right tabular-nums">
                                        {avg !== null ? String(avg).replace('.', ',') : '—'}
                                      </td>
                                    ))}
                                    <td className="px-2.5 py-2 text-right tabular-nums text-accent">
                                      {gradebookMatrix.overallAvg !== null
                                        ? String(gradebookMatrix.overallAvg).replace('.', ',')
                                        : '—'}
                                    </td>
                                    <td className="px-2.5 py-2" />
                                  </tr>
                                </tfoot>
                              </table>
                            </div>
                          )}
                        </div>
                      ) : (
                        <>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Input
                          value={quickCode}
                          onChange={(e) => setQuickCode(e.target.value)}
                          placeholder="SBD (bỏ trống tự đánh)"
                          className="h-9 w-44 text-sm"
                        />
                        <Input
                          value={quickName}
                          onChange={(e) => setQuickName(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && void addQuickStudent()}
                          placeholder="Họ và tên học sinh…"
                          className="h-9 min-w-[200px] flex-1 text-sm"
                        />
                        <Button
                          variant="blue"
                          size="sm"
                          disabled={busy || !quickName.trim()}
                          onClick={() => void addQuickStudent()}
                        >
                          <Plus className="size-3.5" />
                          Thêm học sinh
                        </Button>
                      </div>

                      <div className="mt-4 overflow-x-auto rounded-md border border-line">
                        <table className="w-full border-collapse text-sm">
                          <thead>
                            <tr className="bg-surface-2 text-left text-xs text-ink-3">
                              <th className="w-14 border-b border-line px-3 py-2">#</th>
                              <th className="w-32 border-b border-line px-3 py-2">SBD / Mã</th>
                              <th className="border-b border-line px-3 py-2">Họ và tên</th>
                              <th className="w-24 border-b border-line px-3 py-2 text-right">Thao tác</th>
                            </tr>
                          </thead>
                          <tbody>
                            {detail.students.map((st, idx) => {
                              const isEditing = editingStudent?.id === st.id;
                              return (
                                <tr key={st.id} className="hover:bg-surface-2">
                                  <td className="border-b border-surface-3 px-3 py-2 text-xs text-ink-4">
                                    {idx + 1}
                                  </td>
                                  <td className="border-b border-surface-3 px-3 py-1.5 font-mono text-xs">
                                    {isEditing ? (
                                      <input
                                        value={editingStudent.code}
                                        onChange={(e) =>
                                          setEditingStudent({ ...editingStudent, code: e.target.value })
                                        }
                                        className="w-24 rounded-sm border border-line px-1.5 py-1 text-xs"
                                      />
                                    ) : (
                                      st.code || '—'
                                    )}
                                  </td>
                                  <td className="border-b border-surface-3 px-3 py-1.5">
                                    {isEditing ? (
                                      <input
                                        value={editingStudent.name}
                                        onChange={(e) =>
                                          setEditingStudent({ ...editingStudent, name: e.target.value })
                                        }
                                        className="w-full rounded-sm border border-line px-2 py-1 text-sm"
                                      />
                                    ) : (
                                      st.name
                                    )}
                                  </td>
                                  <td className="border-b border-surface-3 px-3 py-1.5 text-right">
                                    {isEditing ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setError('');
                                          void fetch(basePath(`/api/classes/${detail.id}/students`), {
                                            method: 'PATCH',
                                            headers: { 'content-type': 'application/json' },
                                            body: JSON.stringify({
                                              studentId: st.id,
                                              code: editingStudent.code.trim() || null,
                                              name: editingStudent.name.trim(),
                                            }),
                                          })
                                            .then(async (r) => {
                                              const d = (await r.json().catch(() => null)) as { class?: ClassDetail; error?: string } | null;
                                              if (!r.ok) {
                                                setError(d?.error || 'Không cập nhật được thông tin học sinh.');
                                                return;
                                              }
                                              if (d?.class) setDetail(d.class);
                                              setEditingStudent(null);
                                            })
                                            .catch(() => setError('Không kết nối được máy chủ.'));
                                        }}
                                        className="text-xs font-medium text-accent hover:underline"
                                      >
                                        Lưu
                                      </button>
                                    ) : (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          aria-label={`Sửa ${st.name}`}
                                          onClick={() =>
                                            setEditingStudent({ id: st.id, code: st.code ?? '', name: st.name })
                                          }
                                          className="rounded-sm p-1 text-ink-4 hover:text-ink"
                                        >
                                          <Pencil className="size-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          aria-label={`Xoá ${st.name}`}
                                          onClick={() => {
                                            setError('');
                                            void fetch(
                                              basePath(`/api/classes/${detail.id}/students?studentId=${encodeURIComponent(st.id)}`),
                                              { method: 'DELETE' },
                                            )
                                              .then(async (r) => {
                                                const d = (await r.json().catch(() => null)) as { class?: ClassDetail; error?: string } | null;
                                                if (!r.ok) {
                                                  setError(d?.error || 'Không xoá được học sinh.');
                                                  return;
                                                }
                                                if (d?.class) setDetail(d.class);
                                                void loadList();
                                              })
                                              .catch(() => setError('Không kết nối được máy chủ.'));
                                          }}
                                          className="rounded-sm p-1 text-ink-4 hover:text-danger"
                                        >
                                          <Trash2 className="size-3.5" />
                                        </button>
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                            {!detail.students.length ? (
                              <tr>
                                <td colSpan={4} className="px-3 py-8 text-center text-xs text-ink-4">
                                  Lớp chưa có học sinh. Nhập tên bên trên hoặc dán danh sách từ Excel.
                                </td>
                              </tr>
                            ) : null}
                          </tbody>
                        </table>
                      </div>
                        </>
                      )}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}
        </div>
      </div>

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} labelledBy="cls-create-title" className="max-w-md p-5">
        <h2 id="cls-create-title" className="text-base font-semibold text-ink">
          Tạo lớp học mới
        </h2>
        <div className="mt-3 space-y-3 text-sm">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-2">Tên lớp / Nhóm học phần</span>
            <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Ví dụ: 9A1, K65-CNTT..." />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-2">Môn / Học phần (tuỳ chọn)</span>
              <input
                list="class-subject-options"
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="VD: Toán, Kinh tế vi mô…"
                className="h-9 w-full rounded-md border border-line bg-surface px-2.5 text-sm text-ink outline-none focus:border-accent"
              />
              <datalist id="class-subject-options">
                {SUBJECTS.map((s) => (
                  <option key={s.id} value={s.label} />
                ))}
              </datalist>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-2">Khối lớp (tuỳ chọn)</span>
              <Input
                value={newGrade}
                onChange={(e) => setNewGrade(e.target.value.replace(/\D/g, '').slice(0, 2))}
                placeholder="1–12 hoặc để trống"
              />
            </label>
          </div>
          <div>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-xs font-medium text-ink-2">
                Danh sách ban đầu (tuỳ chọn)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => downloadRosterTemplateXlsx()}
                  className="inline-flex h-6 items-center gap-1 rounded-sm border border-line bg-surface-2 px-2 text-[11px] font-medium text-ink-2 hover:bg-surface-3 hover:text-ink"
                >
                  <FileSpreadsheet className="size-3 text-ok" /> Mẫu Excel
                </button>
                <button
                  type="button"
                  onClick={() => createFileRef.current?.click()}
                  className="inline-flex h-6 items-center gap-1 rounded-sm border border-line bg-surface-2 px-2 text-[11px] font-medium text-ink-2 hover:bg-surface-3 hover:text-ink"
                >
                  <Upload className="size-3" /> Chọn tệp
                </button>
                <input
                  ref={createFileRef}
                  type="file"
                  accept=".xlsx,.csv,.tsv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void handleRosterFile(f, 'create');
                  }}
                />
              </div>
            </div>
            <textarea
              value={newRosterText}
              onChange={(e) => setNewRosterText(e.target.value)}
              rows={5}
              placeholder={'09001 Nguyễn Văn An\n09002 Trần Minh Anh'}
              className="w-full rounded-md border border-line bg-surface p-2 font-mono text-xs text-ink outline-none focus:border-accent"
            />
            {createPreview.length > 0 ? (
              <p className="mt-1 text-[11.5px] text-ok">
                Đã nhận diện {createPreview.length} học sinh / học viên (tự bỏ dòng tiêu đề nếu có).
              </p>
            ) : null}
          </div>
        </div>
        {fileError ? <p role="alert" className="mt-2 text-xs text-danger">{fileError}</p> : null}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => setCreateOpen(false)}>
            Huỷ
          </Button>
          <Button variant="blue" size="sm" disabled={busy || !newName.trim()} onClick={() => void createClass()}>
            Tạo lớp
          </Button>
        </div>
      </Dialog>

      <Dialog open={pasteOpen} onClose={() => setPasteOpen(false)} labelledBy="cls-paste-title" className="max-w-lg p-5">
        <h2 id="cls-paste-title" className="text-base font-semibold text-ink">
          Nhập danh sách từ Excel / CSV
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-ink-3">
          Tải tệp mẫu để điền đúng cột (<b>SBD / Mã SV</b>, <b>Họ và tên</b>), chọn trực tiếp tệp <code>.xlsx</code> / <code>.csv</code> từ máy, hoặc sao chép và dán trực tiếp từ Excel.
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-line bg-surface-2 p-2.5">
          <input
            ref={pasteFileRef}
            type="file"
            accept=".xlsx,.csv,.tsv,.txt"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void handleRosterFile(f, 'paste');
            }}
          />
          <Button
            variant="blue"
            size="sm"
            type="button"
            onClick={() => pasteFileRef.current?.click()}
          >
            <Upload className="size-3.5" />
            Chọn tệp .xlsx / .csv
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={() => downloadRosterTemplateXlsx()}
          >
            <FileSpreadsheet className="size-3.5 text-ok" />
            Tải mẫu Excel (.xlsx)
          </Button>
          <Button
            variant="ghost"
            size="sm"
            type="button"
            onClick={() => downloadRosterTemplateCsv()}
          >
            <Download className="size-3.5" />
            Mẫu CSV
          </Button>
        </div>

        {fileError ? (
          <p role="alert" className="mt-2 rounded-md bg-danger-soft px-2.5 py-1.5 text-xs text-danger">
            {fileError}
          </p>
        ) : null}

        <textarea
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
          rows={7}
          placeholder={'Hoặc dán trực tiếp từng dòng từ Excel:\n09001\tNguyễn Văn An\n09002, Trần Minh Anh\nhoặc chỉ họ tên (hỗ trợ cả 3 cột STT · Mã SV · Họ tên)'}
          className="mt-3 w-full rounded-md border border-line bg-surface p-2.5 font-mono text-xs text-ink outline-none focus:border-accent"
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-xs text-ink-2">
            <input type="checkbox" checked={autoSbd} onChange={(e) => setAutoSbd(e.target.checked)} />
            Tự đánh SBD theo thứ tự cho dòng chưa có mã
          </label>
          {pastePreview.length > 0 ? (
            <span className="rounded-sm bg-ok-soft px-2 py-0.5 text-[11.5px] font-medium text-ok tabular-nums">
              Nhận diện {pastePreview.length} người
            </span>
          ) : null}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => setPasteOpen(false)}>
            Huỷ
          </Button>
          <Button variant="blue" size="sm" disabled={busy || !pastePreview.length} onClick={() => void importPaste()}>
            Nhập {pastePreview.length > 0 ? `${pastePreview.length} người ` : ''}vào lớp
          </Button>
        </div>
      </Dialog>

      <Dialog open={renameOpen} onClose={() => setRenameOpen(false)} labelledBy="cls-rename-title" className="max-w-sm p-5">
        <h2 id="cls-rename-title" className="text-base font-semibold text-ink">
          Đổi tên lớp
        </h2>
        <Input value={renameVal} onChange={(e) => setRenameVal(e.target.value)} className="mt-3" />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => setRenameOpen(false)}>
            Huỷ
          </Button>
          <Button
            variant="blue"
            size="sm"
            disabled={busy || !renameVal.trim()}
            onClick={() => {
              if (!detail) return;
              setError('');
              void fetch(basePath(`/api/classes/${detail.id}`), {
                method: 'PATCH',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ name: renameVal.trim() }),
              })
                .then(async (r) => {
                  const d = (await r.json().catch(() => null)) as { class?: ClassDetail; error?: string } | null;
                  if (!r.ok) {
                    setError(d?.error || 'Không đổi được tên lớp.');
                    return;
                  }
                  if (d?.class) setDetail(d.class);
                  setRenameOpen(false);
                  void loadList();
                })
                .catch(() => setError('Không kết nối được máy chủ.'));
            }}
          >
            Lưu
          </Button>
        </div>
      </Dialog>

      <Dialog open={deleteClassOpen} onClose={() => setDeleteClassOpen(false)} labelledBy="cls-del-title" className="max-w-sm p-5">
        <h2 id="cls-del-title" className="text-base font-semibold text-ink">
          Xoá lớp {detail?.name}
        </h2>
        <p className="mt-2 text-sm text-ink-2">
          Lớp sẽ bị xoá khỏi danh sách tái sử dụng; các bài làm và điểm đã chấm ở đợt cũ vẫn được giữ nguyên.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => setDeleteClassOpen(false)}>
            Huỷ
          </Button>
          <Button
            variant="blue"
            size="sm"
            onClick={() => {
              if (!detail) return;
              setError('');
              void fetch(basePath(`/api/classes/${detail.id}`), { method: 'DELETE' })
                .then(async (r) => {
                  const d = (await r.json().catch(() => null)) as { error?: string } | null;
                  if (!r.ok) {
                    setError(d?.error || 'Không xoá được lớp học.');
                    setDeleteClassOpen(false);
                    return;
                  }
                  setDeleteClassOpen(false);
                  setSelectedId(null);
                  void loadList();
                })
                .catch(() => setError('Không kết nối được máy chủ.'));
            }}
          >
            Xoá lớp
          </Button>
        </div>
      </Dialog>
    </AppFrame>
  );
}
