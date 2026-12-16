'use client';
import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { MatrixImportPanel } from './matrix-import-panel';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { basePath } from '@/lib/api-url';
import {
  matrixError,
  matrixForms,
  matrixLevels,
  numberLabel,
  totals,
  validTemplate,
  type ExamMatrix,
  type MatrixBinding,
  type MatrixTemplate,
  type SpecRow,
} from '@/lib/exam-matrix';
import { levelBreakdown, MATRIX_PRESETS } from '@/lib/matrix-presets';
import type { MatrixFinding } from '@/lib/matrix-audit';

const input =
  'w-full rounded-md border border-line bg-surface px-2 py-1.5 text-sm text-ink';
const newRow = (first = 1, section = 1): SpecRow => ({
  section,
  first,
  last: first,
  topic: '',
  outcome: '',
  form: 'Trắc nghiệm',
  level: 'Nhận biết',
  points: 1,
});
const guestKey = 'sdt.guest.exam-matrices.v1';
function guestTemplates(): MatrixTemplate[] {
  try {
    const list = JSON.parse(localStorage.getItem(guestKey) ?? '[]');
    if (!Array.isArray(list) || !list.every(validTemplate))
      throw new Error('Không đọc được kho ma trận trên trình duyệt.');
    return list;
  } catch (e) {
    if (e instanceof Error && e.message.includes('Không đọc được')) throw e;
    throw new Error('Không truy cập được bộ nhớ trình duyệt.');
  }
}
export function MatrixDialog({
  binding,
  findings,
  notice,
  reviewing,
  owner,
  grade,
  subject,
  inline = false,
  onBind,
  onCreate,
  onReview,
  onClose,
}: {
  binding?: MatrixBinding;
  findings: MatrixFinding[];
  notice: string;
  reviewing: boolean;
  owner?: string;
  grade: string;
  subject: string;
  inline?: boolean;
  onBind?: (binding?: MatrixBinding) => void;
  onCreate: (template: MatrixTemplate) => void;
  onReview?: () => void;
  onClose: () => void;
}) {
  function blank(): MatrixTemplate {
    return {
      id: crypto.randomUUID(),
      revision: 0,
      matrix: { title: '', subject, grade, rows: [newRow()] },
    };
  }
  const [draft, setDraft] = useState<MatrixTemplate>(
    () => binding?.template ?? blank(),
  );
  const [list, setList] = useState<MatrixTemplate[]>([]);
  const [tab, setTab] = useState<'edit' | 'audit'>(binding ? 'audit' : 'edit');
  const [dirty, setDirty] = useState(false);
  const [dirtyByUser, setDirtyByUser] = useState(false);
  const [pendingDiscard, setPendingDiscard] = useState<(() => void) | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [aiGenOpen, setAiGenOpen] = useState(false);
  const [aiTopics, setAiTopics] = useState('');
  const [aiStandard, setAiStandard] = useState<'cv7991' | 'thpt2025' | 'tt27'>('cv7991');
  const [aiDuration, setAiDuration] = useState('45 phút');
  const [aiGenBusy, setAiGenBusy] = useState(false);
  useEffect(() => {
    let live = true;
    async function load() {
      if (!owner) return guestTemplates();
      const res = await fetch(basePath('/api/exam-matrices'), {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      return data as MatrixTemplate[];
    }
    load()
      .then((data) => {
        if (live) setList(data);
      })
      .catch((e) => {
        if (live) setError(e.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [owner]);
  const { matrix: m } = draft;
  const count = totals(m);
  const breakdown = levelBreakdown(m);

  async function generateByAi() {
    if (!m.subject.trim() || !m.grade.trim() || !aiTopics.trim()) {
      setError('Điền Môn, Lớp và danh sách chủ đề/chương trước khi nhờ AI tạo ma trận.');
      return;
    }
    if (dirtyByUser) {
      setPendingDiscard(() => () => void generateByAiNow());
      return;
    }
    await generateByAiNow();
  }
  async function generateByAiNow() {
    setAiGenBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch(basePath('/api/exam-matrices/generate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: m.title.trim() || undefined,
          subject: m.subject.trim(),
          grade: m.grade.trim(),
          duration: aiDuration,
          topics: aiTopics.trim(),
          standard: aiStandard,
          totalPoints: 10,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { matrix?: ExamMatrix; error?: string; message?: string };
      if (!res.ok || !data.matrix) {
        throw new Error(data.message || data.error || 'AI chưa tạo được ma trận.');
      }
      setDraft({ ...blank(), matrix: data.matrix });
      setDirty(true);
      setDirtyByUser(false);
      setAiGenOpen(false);
      setMessage('AI đã dựng xong ma trận & bản đặc tả. Kiểm tra lại số câu/điểm rồi bấm Lưu mẫu.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tạo được ma trận bằng AI.');
    } finally {
      setAiGenBusy(false);
    }
  }
  function change(matrix: typeof m) {
    setDraft({ ...draft, matrix });
    setDirty(true);
    setDirtyByUser(true);
    setMessage('');
    setError('');
  }
  function rowChange(i: number, patch: Partial<SpecRow>) {
    change({
      ...m,
      rows: m.rows.map((r, j) => (i === j ? { ...r, ...patch } : r)),
    });
  }
  function guardDiscard(action: () => void) {
    if (!dirtyByUser) {
      action();
      return;
    }
    setPendingDiscard(() => action);
  }
  function choose(t: MatrixTemplate) {
    guardDiscard(() => {
      setDraft(t);
      setDirty(false);
      setDirtyByUser(false);
      setTab('edit');
      setError('');
      setMessage('');
    });
  }
  async function save(): Promise<MatrixTemplate> {
    const problem = matrixError(m);
    if (problem) throw new Error(problem);
    if (!dirty && draft.revision) return draft;
    let saved: MatrixTemplate;
    if (owner) {
      const res = await fetch(basePath('/api/exam-matrices'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, ownerId: owner }),
      });
      saved = await res.json();
      if (!res.ok)
        throw new Error((saved as unknown as { error: string }).error);
    } else {
      const items = guestTemplates();
      if (
        (items.find((t) => t.id === draft.id)?.revision ?? 0) !== draft.revision
      )
        throw new Error('Mẫu đã thay đổi ở cửa sổ khác. Hãy mở lại.');
      saved = { ...draft, revision: draft.revision + 1 };
      try {
        localStorage.setItem(
          guestKey,
          JSON.stringify([saved, ...items.filter((t) => t.id !== saved.id)]),
        );
      } catch {
        throw new Error('Bộ nhớ trình duyệt đã đầy — không lưu thêm được ma trận.');
      }
    }
    setList((items) => [saved, ...items.filter((t) => t.id !== saved.id)]);
    setDraft(saved);
    setDirty(false);
    setDirtyByUser(false);
    return saved;
  }
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Thao tác chưa hoàn tất.');
    } finally {
      setBusy(false);
    }
  }
  const bodyContent = (
    <>
      <header className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 id="matrix-title" className="text-lg font-semibold">
            Ma trận và bản đặc tả
          </h2>
          {inline ? (
            <p className="text-xs text-ink-3">
              Hỗ trợ chuẩn CV 7991 (40/30/30), THPT 2025 và Thông tư 27 · Xuất Word bảng gộp nhiều tầng chuẩn Bộ GD.
            </p>
          ) : null}
        </div>
        {!inline ? (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => guardDiscard(onClose)}
          >
            Đóng
          </Button>
        ) : null}
      </header>
      <div className="mb-4 flex gap-2 border-b border-line pb-3">
        <Button
          variant={tab === 'edit' ? 'secondary' : 'ghost'}
          onClick={() => setTab('edit')}
        >
          Soạn ma trận
        </Button>
        {binding && (
          <Button
            variant={tab === 'audit' ? 'secondary' : 'ghost'}
            onClick={() => setTab('audit')}
          >
            Đối chiếu đề ({findings.length})
          </Button>
        )}
      </div>
      {pendingDiscard ? (
        <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-xs text-warn">
          <span>Bỏ các thay đổi chưa lưu của ma trận hiện tại?</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const fn = pendingDiscard;
                setPendingDiscard(null);
                fn();
              }}
              className="rounded-sm bg-warn px-2.5 py-1 font-semibold text-white"
            >
              Bỏ thay đổi
            </button>
            <button
              type="button"
              onClick={() => setPendingDiscard(null)}
              className="rounded-sm border border-line bg-surface px-2.5 py-1 text-ink-2"
            >
              Giữ lại
            </button>
          </div>
        </div>
      ) : null}
      {error && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="mb-3 text-sm text-ok">
          {message}
        </p>
      )}
      {notice && (
        <p role="status" className="mb-2 text-sm text-ink-3">
          {notice}
        </p>
      )}
      {tab === 'audit' && binding ? (
        <>
          <h3 className="font-semibold">{binding.template.matrix.title}</h3>
          <p className="mb-3 text-sm text-ink-3">
            {binding.template.matrix.subject} · Lớp{' '}
            {binding.template.matrix.grade} · Bản {binding.template.revision}
          </p>
          {!findings.length && (
            <p className="py-4 text-ok">
              Đủ câu, khớp điểm và nội dung từng câu đã được đối chiếu.
            </p>
          )}
          <ul className="divide-y divide-line">
            {findings.map((f, i) => (
              <li
                key={i}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <strong>{f.label}</strong>
                  <p>{f.message}</p>
                  {f.excerpt && (
                    <details className="mt-1 text-xs text-ink-3">
                      <summary className="cursor-pointer">
                        Xem nội dung câu
                      </summary>
                      <p className="whitespace-pre-line">{f.excerpt}</p>
                    </details>
                  )}
                </div>
                {f.key && f.signature && onBind && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      onBind({
                        ...binding,
                        approved: {
                          ...binding.approved,
                          [f.key!]: f.signature!,
                        },
                      })
                    }
                  >
                    Xác nhận nội dung
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            {onReview ? (
              <Button
                variant="outline"
                disabled={reviewing} onClick={onReview}
              >
                {reviewing?'Đang rà nội dung…':'Nhờ AI rà nội dung'}
              </Button>
            ) : null}
            {onBind ? (
              <Button
                variant="ghost"
                onClick={() =>
                  guardDiscard(() => {
                    onBind(undefined);
                    onClose();
                  })
                }
              >
                Gỡ khỏi đề
              </Button>
            ) : null}
          </div>
        </>
      ) : (
        <fieldset disabled={busy || aiGenBusy} className="space-y-4">
          {/* Official MOET starter presets + AI generator toggle */}
          <div className="rounded-lg border border-line bg-surface-2/60 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink-2">Mẫu chuẩn Bộ GD-ĐT (10 điểm):</span>
              <Button
                type="button"
                size="sm"
                variant={aiGenOpen ? 'secondary' : 'outline'}
                onClick={() => setAiGenOpen((v) => !v)}
              >
                <Sparkles className="mr-1 size-3.5 text-accent" />
                AI tự sinh ma trận
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {MATRIX_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  onClick={() =>
                    guardDiscard(() => {
                      setDraft({
                        ...blank(),
                        matrix: preset.build(m.subject, m.grade),
                      });
                      setDirty(true);
                      setDirtyByUser(false);
                      setMessage(`Đã nạp mẫu "${preset.label}". Bạn có thể sửa tên chủ đề và yêu cầu cần đạt.`);
                      setError('');
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:border-accent/60 hover:bg-accent-soft/40"
                >
                  <span>{preset.label}</span>
                  <span className="rounded bg-surface-2 px-1 py-0.5 text-[10px] text-ink-3">{preset.badge}</span>
                </button>
              ))}
            </div>
            {aiGenOpen ? (
              <div className="mt-2 space-y-2 rounded-md border border-accent/30 bg-surface p-3">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-2">
                  <label className="text-xs font-medium">
                    Khung chuẩn
                    <select
                      className={input}
                      value={aiStandard}
                      onChange={(e) => setAiStandard(e.target.value as 'cv7991' | 'thpt2025' | 'tt27')}
                    >
                      <option value="cv7991">CV 7991 (40% NB · 30% TH · 30% VD)</option>
                      <option value="thpt2025">Cấu trúc TN THPT 2025 (12 TN · 4 Đ/S · 6 TLN)</option>
                      <option value="tt27">Thông tư 27 · Tiểu học (Mức 1–2–3)</option>
                    </select>
                  </label>
                  <label className="text-xs font-medium">
                    Thời gian làm bài
                    <input
                      className={input}
                      value={aiDuration}
                      onChange={(e) => setAiDuration(e.target.value)}
                      placeholder="VD: 45 phút / 90 phút"
                    />
                  </label>
                </div>
                <label className="block text-xs font-medium">
                  Các chương / chủ đề &amp; phạm vi kiến thức
                  <textarea
                    rows={2}
                    className={`${input} mt-0.5 resize-none`}
                    value={aiTopics}
                    onChange={(e) => setAiTopics(e.target.value)}
                    placeholder="VD: Chương 1: Ứng dụng đạo hàm (đơn điệu, cực trị, GTLN-GTNN, tiệm cận); Chương 2: Vectơ trong không gian…"
                  />
                </label>
                <div className="flex justify-end gap-2">
                  <Button type="button" size="sm" variant="ghost" onClick={() => setAiGenOpen(false)}>
                    Đóng
                  </Button>
                  <Button type="button" size="sm" disabled={aiGenBusy} onClick={() => void generateByAi()}>
                    {aiGenBusy ? 'AI đang dựng ma trận…' : 'Tạo ma trận bằng AI'}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>

          <MatrixImportPanel onImport={(title, rows) => {
            guardDiscard(() => {
              setDraft({ ...blank(), matrix: { title, subject: m.subject, grade: m.grade, rows } });
              setDirty(true);
              setDirtyByUser(false);
              setMessage('Đã nhập vào bản nháp. Kiểm tra từng dòng trước khi lưu mẫu.');
              setError('');
            });
            return !dirtyByUser;
          }}/>
          <div className="flex items-end gap-2">
            <label className="flex-1 text-xs font-medium">
              Kho ma trận {owner ? 'của tôi' : 'trên trình duyệt này'}
              <select
                className={input}
                disabled={loading}
                value={
                  list.some(
                    (t) => t.id === draft.id && t.revision === draft.revision,
                  )
                    ? draft.id
                    : ''
                }
                onChange={(e) => {
                  const t = list.find((t) => t.id === e.target.value);
                  if (t) choose(t);
                }}
              >
                <option value="">Chọn mẫu đã lưu…</option>
                {list.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.matrix.title} · bản {t.revision}
                  </option>
                ))}
              </select>
            </label>
            <Button variant="outline" onClick={() => choose(blank())}>
              Tạo mới
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-[2fr_1fr_6rem]">
            {(['title', 'subject', 'grade'] as const).map((key, i) => (
              <label key={key} className="text-xs font-medium">
                {['Tên ma trận', 'Môn', 'Lớp'][i]}
                <input
                  className={input}
                  value={m[key]}
                  onChange={(e) => change({ ...m, [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
          {m.rows.map((r, i) => (
            <div
              className="space-y-2 rounded-lg border border-line p-3"
              key={i}
            >
              <div className="flex items-center justify-between">
                <strong className="text-sm">Dòng {i + 1}</strong>{r.importNote && <span className="text-xs text-warn">{r.importNote}</span>}
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={m.rows.length === 1}
                  onClick={() =>
                    change({ ...m, rows: m.rows.filter((_, j) => i !== j) })
                  }
                >
                  Xóa dòng
                </Button>
              </div>
              <div className="grid gap-2 sm:grid-cols-[1fr_2fr]">
                <label className="text-xs">
                  Chủ đề
                  <input
                    className={input}
                    value={r.topic}
                    onChange={(e) => rowChange(i, { topic: e.target.value })}
                  />
                </label>
                <label className="text-xs">
                  Yêu cầu cần đạt
                  <input
                    className={input}
                    value={r.outcome}
                    onChange={(e) => rowChange(i, { outcome: e.target.value })}
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {(['section', 'first', 'last', 'points'] as const).map(
                  (k, j) => (
                    <label key={k} className="text-xs">
                      {['Phần¹', 'Từ câu', 'Đến câu', 'Điểm/câu'][j]}
                      <input
                        type="number"
                        className={input}
                        min={k === 'section' || k === 'points' ? 0 : 1}
                        step={k === 'points' ? 0.001 : 1}
                        value={Number.isFinite(r[k]) ? r[k] : ''}
                        onChange={(e) =>
                          rowChange(i, { [k]: e.target.valueAsNumber })
                        }
                      />
                    </label>
                  ),
                )}
                <label className="text-xs">
                  Dạng câu
                  <select
                    className={input}
                    value={r.form}
                    onChange={(e) =>
                      rowChange(i, { form: e.target.value as SpecRow['form'] })
                    }
                  >
                    <option value="" disabled>Chọn dạng câu</option>{matrixForms.map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs">
                  Mức độ
                  <select
                    className={input}
                    value={r.level}
                    onChange={(e) =>
                      rowChange(i, {
                        level: e.target.value as SpecRow['level'],
                      })
                    }
                  >
                    <option value="" disabled>Chọn mức độ</option>{matrixLevels.map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              variant="outline"
              onClick={() => {
                const r = m.rows.at(-1)!;
                change({
                  ...m,
                  rows: [...m.rows, newRow(r.last + 1, r.section)],
                });
              }}
            >
              Thêm dòng
            </Button>
            <span className="text-sm font-medium">
              {Number.isFinite(count.points) && Number.isFinite(count.count) ? (
                <>
                  {count.count} câu · {numberLabel(count.points)} điểm
                  {Math.abs(count.points - 10) > 0.01 ? (
                    <span className="ml-2 rounded-sm bg-warn-soft px-1.5 py-0.5 text-xs font-medium text-warn">
                      Chưa đủ/lệch 10đ
                    </span>
                  ) : null}
                </>
              ) : (
                ''
              )}
            </span>
          </div>
          {breakdown.length > 0 ? (
            <div className="space-y-1.5">
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-surface-3">
                {breakdown.map((b, idx) => (
                  <div
                    key={b.level}
                    className={
                      idx === 0
                        ? 'bg-ok'
                        : idx === 1
                          ? 'bg-accent'
                          : idx === 2
                            ? 'bg-warn'
                            : 'bg-danger'
                    }
                    style={{ width: `${Math.max(0, b.pct)}%` }}
                    title={`${b.level}: ${numberLabel(b.pct)}%`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11.5px]">
                {breakdown.map((b) => (
                  <span
                    key={b.level}
                    className="rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-ink-2"
                  >
                    <b>{b.level}:</b> {b.count} câu · {numberLabel(b.points)}đ ({numberLabel(b.pct)}%)
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          <p className="text-xs text-ink-3">
            ¹ Phần tính theo thứ tự trên đề. Điền 0 nếu đề không chia phần.
          </p>
          {owner && (
            <p className="text-xs text-ink-3">
              Khi AI soạn hoặc sửa đề đã gắn ma trận, hệ thống dùng Credit AI để
              rà nội dung các câu vừa thay đổi. Đối chiếu điểm miễn phí.
            </p>
          )}
          <div className="flex flex-wrap gap-2 border-t border-line pt-3">
            <Button
              variant="outline"
              onClick={() =>
                void run(async () => {
                  await save();
                  setMessage('Đã lưu vào kho ma trận.');
                })
              }
            >
              Lưu mẫu
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                void run(async () => {
                  const err = matrixError(m);
                  if (err) throw Error(err);
                  await (await import('@/lib/matrix-word')).downloadMatrix(m);
                })
              }
            >
              Xuất Word
            </Button>
            {onBind ? (
              <Button
                variant="outline"
                onClick={() =>
                  void run(async () => {
                    const t = await save();
                    const same =
                      binding?.template.id === t.id &&
                      binding.template.revision === t.revision;
                    onBind(same ? binding : { template: t, approved: {} });
                    setTab('audit');
                  })
                }
              >
                Áp dụng cho đề này
              </Button>
            ) : null}
            <Button
              onClick={() => void run(async () => onCreate(await save()))}
            >
              Soạn đề mới từ ma trận
            </Button>
          </div>
        </fieldset>
      )}
    </>
  );

  if (inline) {
    return <div className="rounded-lg border border-line bg-surface p-5 shadow-[var(--shadow-xs)]">{bodyContent}</div>;
  }

  return (
    <Dialog
      open
      onClose={() => {
        if (!busy) guardDiscard(onClose);
      }}
      labelledBy="matrix-title"
      className="max-w-4xl"
    >
      {bodyContent}
    </Dialog>
  );
}
