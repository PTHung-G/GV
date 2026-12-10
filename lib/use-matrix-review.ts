'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ExamDoc } from './docs-store';
import { basePath } from './api-url';
import { readScorePlan, slotKey } from './exam-score-plan';
import type { MatrixBinding, SemanticCheck } from './exam-matrix';
import { splitEmbeddedAnswerKey } from './exam-answer-split';
import { matrixScanData } from './matrix-scan';

type Change = {
  key: string;
  signature: string;
  text: string;
  images: string[];
  topic: string;
  outcome: string;
  level: string;
  form: string;
};
export function useMatrixReview(
  identity: string,
  docId: string,
  owner: string | undefined,
  binding: MatrixBinding | undefined,
  update: (
    id: string,
    patch: (doc: ExamDoc) => Partial<ExamDoc> | null,
  ) => void,
) {
  const active = useRef<AbortController | null>(null);
  const inFlight = useRef(new Set<string>()),
    latest = useRef(new Map<string, string>());
  const [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    inFlight.current = new Set();
    latest.current = new Map();
    setBusy(false);
    setNotice('');
    return () => controller.abort();
  }, [identity, binding?.template.id, binding?.template.revision]);
  const review = useCallback(
    async (before: string, after: string, whole = false) => {
      const signal = active.current?.signal;
      if (!owner) {
        setNotice('Đăng nhập để rà nội dung bằng AI.');
        return;
      }
      if (!binding || !signal || signal.aborted) return;
      const { template } = binding;
      const read = (s: string, images = false) =>
        readScorePlan(splitEmbeddedAnswerKey(s).cleanExamHtml, true, images)
          .questions;
      const old = new Map(read(before).map((q) => [slotKey(q), q.signature]));
      const questions = read(after, true),
        counts = new Map<string, number>();
      for (const q of questions) {
        const k = slotKey(q);
        counts.set(k, 1 + (counts.get(k) ?? 0));
      }
      const pending = inFlight.current,
        versions = latest.current;
      const items: Change[] = [];
      for (const q of questions) {
        const key = slotKey(q);
        if (!q.signature) continue;
        versions.set(key, q.signature);
        const row = template.matrix.rows.find(
          (r) =>
            r.section === q.sectionNo &&
            r.first <= q.displayNo &&
            r.last >= q.displayNo,
        );
        const known = binding.checks?.[key];
        if (
          !row ||
          !q.excerpt ||
          counts.get(key) !== 1 ||
          (!whole && old.get(key) === q.signature) ||
          binding.approved[key] === q.signature ||
          (known?.signature === q.signature &&
            (!whole || known.status !== 'unknown')) ||
          pending.has(key + '/' + q.signature)
        )
          continue;
        items.push({
          key,
          signature: q.signature,
          text: [q.sectionTitle, q.excerpt].filter(Boolean).join('\n'),
          images: q.images ?? [],
          topic: row.topic,
          outcome: row.outcome,
          level: row.level,
          form: row.form,
        });
      }
      if (!items.length) {
        if (whole && !pending.size)
          setNotice(
            'Không có câu mới đủ điều kiện để rà. Xem các mục đối chiếu bên dưới.',
          );
        return;
      }
      items.forEach((i) => pending.add(i.key + '/' + i.signature));
      setBusy(true);
      let done = 0;
      function persist(checks: Record<string, SemanticCheck>) {
        if (signal!.aborted) return;
        update(docId, (doc) => {
          const b = doc.matrixBinding;
          if (
            b?.template.id !== template.id ||
            b.template.revision !== template.revision
          )
            return null;
          const current = Object.fromEntries(
            Object.entries(checks).filter(
              ([key, c]) => versions.get(key) === c.signature,
            ),
          );
          return Object.keys(current).length
            ? { matrixBinding: { ...b, checks: { ...b.checks, ...current } } }
            : null;
        });
      }
      try {
        const queue = items.slice();
        while (queue.length) {
          signal.throwIfAborted();
          const batch = [queue.shift()!];
          while (
            batch.length < 8 &&
            !batch[0].images.length &&
            queue[0] &&
            !queue[0].images.length
          )
            batch.push(queue.shift()!);
          setNotice('Đang rà ' + done + '/' + items.length + ' câu…');
          const checks: Record<string, SemanticCheck> = {};
          const request = [];
          for (const item of batch) {
            try {
              if (item.text.length > 18000)
                throw Error(
                  'Ngữ liệu vượt giới hạn 18.000 ký tự; cần giáo viên đối chiếu.',
                );
              if (item.images.length > 3)
                throw Error('Câu có hơn ba ảnh; cần giáo viên đối chiếu.');
              const scans = await Promise.all(
                item.images.map((src) => matrixScanData(src, signal)),
              );
              request.push({
                key: item.key,
                text: item.text.replace(
                  /\[Hình v1-\d+-[a-f0-9]+:/g,
                  '[Hình — mô tả từ đề:',
                ),
                topic: item.topic,
                outcome: item.outcome,
                form: item.form,
                level: item.level,
                ...(scans.length ? { scans } : {}),
              });
            } catch (e) {
              checks[item.key] = {
                signature: item.signature,
                status: 'unknown',
                reason:
                  e instanceof Error ? e.message : 'Không đọc được ảnh gốc.',
              };
            }
          }
          if (request.length) {
            const res = await fetch(basePath('/api/exam-matrices/review'), {
              method: 'POST',
              signal,
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(request),
            });
            const data = await res.json();
            if (!res.ok) throw Error(data.error || 'Không hoàn tất đối chiếu.');
            for (const item of batch) {
              const result = data.find(
                (v: { key: string }) => v.key === item.key,
              );
              if (result)
                checks[item.key] = {
                  signature: item.signature,
                  reason: result.reason,
                  status: result.status,
                };
            }
          }
          persist(checks);
          done += batch.length;
        }
        if (!signal.aborted)
          setNotice(
            whole ? 'Đã cập nhật kết quả đối chiếu cho ' + done + ' câu.' : '',
          );
      } catch (e) {
        if (!signal.aborted)
          setNotice(
            'Đã rà ' +
              done +
              '/' +
              items.length +
              ' câu. ' +
              (e instanceof Error ? e.message : 'Vui lòng thử lại.'),
          );
      } finally {
        items.forEach((i) => pending.delete(i.key + '/' + i.signature));
        if (!signal.aborted) setBusy(pending.size > 0);
      }
    },
    [owner, binding, docId, update],
  );
  return { review, notice, busy };
}
