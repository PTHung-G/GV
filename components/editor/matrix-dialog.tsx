'use client';
import { useEffect, useState } from 'react';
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
  type MatrixBinding,
  type MatrixTemplate,
  type SpecRow,
} from '@/lib/exam-matrix';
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
  const list = JSON.parse(localStorage.getItem(guestKey) ?? '[]');
  if (!Array.isArray(list) || !list.every(validTemplate))
    throw new Error('Không đọc được kho ma trận trên trình duyệt.');
  return list;
}
export function MatrixDialog({
  binding,
  findings,
  notice,
  reviewing,
  owner,
  grade,
  subject,
  onBind,
  onCreate,
  onReview,
  onClose,
}: {
  binding?: MatrixBinding;
  findings: MatrixFinding[];
  notice: string;
  reviewing:boolean;
  owner?: string;
  grade: string;
  subject: string;
  onBind: (binding?: MatrixBinding) => void;
  onCreate: (template: MatrixTemplate) => void;
  onReview: () => void;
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
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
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
  function change(matrix: typeof m) {
    setDraft({ ...draft, matrix });
    setDirty(true);
    setMessage('');
    setError('');
  }
  function rowChange(i: number, patch: Partial<SpecRow>) {
    change({
      ...m,
      rows: m.rows.map((r, j) => (i === j ? { ...r, ...patch } : r)),
    });
  }
  function discard() {
    return !dirty || window.confirm('Bỏ thay đổi chưa lưu của ma trận?');
  }
  function choose(t: MatrixTemplate) {
    if (discard()) {
      setDraft(t);
      setDirty(false);
      setTab('edit');
      setError('');
      setMessage('');
    }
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
      localStorage.setItem(
        guestKey,
        JSON.stringify([saved, ...items.filter((t) => t.id !== saved.id)]),
      );
    }
    setList((items) => [saved, ...items.filter((t) => t.id !== saved.id)]);
    setDraft(saved);
    setDirty(false);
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
  return (
    <Dialog
      open
      onClose={() => {
        if (!busy && discard()) onClose();
      }}
      labelledBy="matrix-title"
      className="max-w-4xl"
    >
      <header className="mb-4 flex items-center justify-between gap-2">
        <h2 id="matrix-title" className="text-lg font-semibold">
          Ma trận và bản đặc tả
        </h2>
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => {
            if (discard()) onClose();
          }}
        >
          Đóng
        </Button>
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
                {f.key && f.signature && (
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
            <Button
              variant="outline"
              disabled={reviewing} onClick={onReview}
            >
              {reviewing?'Đang rà nội dung…':'Nhờ AI rà nội dung'}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                if (discard()) {
                  onBind(undefined);
                  onClose();
                }
              }}
            >
              Gỡ khỏi đề
            </Button>
          </div>
        </>
      ) : (
        <fieldset disabled={busy} className="space-y-4">
          <MatrixImportPanel onImport={(title,rows)=>{
            if(!discard())return false;
            setDraft({...blank(),matrix:{title,subject:m.subject,grade:m.grade,rows}});
            setDirty(true);setMessage('Đã nhập vào bản nháp. Kiểm tra từng dòng trước khi lưu mẫu.');setError('');return true;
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
            <span className="text-sm">
              {Number.isFinite(count.points) && Number.isFinite(count.count)
                ? count.count + ' câu · ' + numberLabel(count.points) + ' điểm'
                : ''}
            </span>
          </div>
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
            <Button
              onClick={() => void run(async () => onCreate(await save()))}
            >
              Soạn đề mới từ ma trận
            </Button>
          </div>
        </fieldset>
      )}
    </Dialog>
  );
}
