'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  fields,
  readMatrixTables,
  bestHeader,
  tableMapping,
  headerTree,
  hasLevelColumns,
  mapColumns,
  convertTable,
  type Mapping,
  type MatrixTable,
} from '@/lib/matrix-import';
import type { SpecRow } from '@/lib/exam-matrix';
const input = 'rounded border border-line bg-surface px-2 py-1 text-sm';
export function MatrixImportPanel({
  onImport,
}: {
  onImport: (title: string, rows: SpecRow[]) => boolean;
}) {
  const [tables, setTables] = useState<MatrixTable[]>([]),
    [table, setTable] = useState(0),
    [header, setHeader] = useState(0);
  const [mapping, setMapping] = useState<Mapping>(() => mapColumns([])),
    [name, setName] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  function pick(ts: MatrixTable[], i: number, h = bestHeader(ts[i]).index) {
    setTable(i);
    setHeader(h);
    setMapping(tableMapping(ts[i], h));
    setError('');
  }
  const selected = tables[table];
  const columnNames = selected
    ? headerTree(selected, header).map((path) => [...new Set(path)].join(' / '))
    : [];
  return (
    <div className="space-y-2">
      <label className="inline-flex cursor-pointer items-center rounded-md border border-line px-3 py-1.5 text-sm font-medium focus-within:ring-2">
        {busy ? 'Đang đọc tệp…' : 'Nhập Word / Excel'}
        <input
          type="file"
          accept=".docx,.xlsx"
          aria-label="Nhập ma trận từ Word hoặc Excel"
          className="sr-only"
          disabled={busy}
          onChange={async (e) => {
            const f = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (!f) return;
            setBusy(true);
            setError('');
            setTables([]);
            try {
              const ts = await readMatrixTables(f);
              const scores = ts.map((t) => bestHeader(t).score);
              const i = scores.indexOf(Math.max(...scores));
              setTables(ts);
              setName(f.name.replace(/\.(docx|xlsx)$/i, ''));
              pick(ts, i);
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Không đọc được tệp.');
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {selected && (
        <section className="space-y-3 rounded border border-line bg-surface-2 p-3">
          <strong className="text-sm">{name} · Xem trước dữ liệu gốc</strong>
          <div className="flex flex-wrap gap-3">
            <label className="text-xs">
              Bảng / trang tính{' '}
              <select
                className={input}
                value={table}
                onChange={(e) => pick(tables, Number(e.target.value))}
              >
                {tables.map((t, i) => (
                  <option key={i} value={i}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs">
              Dòng tiêu đề{' '}
              <input
                type="number"
                className={input + ' w-16'}
                min={1}
                max={selected.rows.length - 1}
                value={header + 1}
                onChange={(e) => {
                  const n = e.target.valueAsNumber - 1;
                  if (
                    Number.isInteger(n) &&
                    n >= 0 &&
                    n < selected.rows.length - 1
                  )
                    pick(tables, table, n);
                }}
              />
            </label>
          </div>
          {hasLevelColumns(selected, header) &&
            mapping.level < 0 &&
            mapping.first < 0 &&
            mapping.position < 0 && (
              <p className="text-xs text-ink-3">
                Các cột mức độ được đọc theo số lượng câu. Bản nháp sẽ đánh số
                liên tiếp trong mỗi phần. Hãy rà lại số câu và bổ sung điểm,
                dạng câu, yêu cầu còn thiếu.
              </p>
            )}
          <div className="max-h-52 overflow-auto">
            <table className="min-w-full text-left text-xs">
              <tbody>
                {selected.rows.slice(header, header + 121).map((r, i) => (
                  <tr key={i}>
                    {Array.from(r, (v, j) => (
                      <td
                        key={j}
                        className={
                          'border border-line p-1 ' +
                          (!i ? 'font-semibold' : '')
                        }
                      >
                        {i === 0 ? columnNames[j] : v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details
            open={Object.values(mapping).filter((v) => v >= 0).length < 4}
          >
            <summary className="cursor-pointer text-sm">
              Ghép cột với bản đặc tả
            </summary>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(Object.keys(fields) as (keyof Mapping)[]).map((k) => (
                <label key={k} className="grid text-xs">
                  {fields[k]}
                  <select
                    className={input}
                    value={mapping[k]}
                    onChange={(e) =>
                      setMapping({ ...mapping, [k]: Number(e.target.value) })
                    }
                  >
                    <option value={-1}>Chưa ghép</option>
                    {Array.from(
                      {
                        length: Math.max(
                          ...selected.rows
                            .slice(header, header + 10)
                            .map((r) => r.length),
                        ),
                      },
                      (_, j) => (
                        <option value={j} key={j}>
                          {j + 1 + '. ' + (columnNames[j] ?? '')}
                        </option>
                      ),
                    )}
                  </select>
                </label>
              ))}
            </div>
          </details>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => {
                try {
                  if (!Object.values(mapping).some((v) => v >= 0))
                    throw Error('Chọn ít nhất một cột dữ liệu.');
                  const rows = convertTable(selected, header, mapping);
                  if (!rows.length) throw Error('Bảng chưa có dòng dữ liệu.');
                  if (onImport(name, rows)) setTables([]);
                } catch (e) {
                  setError(
                    e instanceof Error ? e.message : 'Không nhập được bảng.',
                  );
                }
              }}
            >
              Đưa vào bản nháp
            </Button>
            <Button variant="ghost" onClick={() => setTables([])}>
              Hủy nhập
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
