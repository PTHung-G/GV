import { mkdtemp, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import eng from '@tesseract.js-data/eng';
import vie from '@tesseract.js-data/vie';
import { createWorker, OEM } from 'tesseract.js';
import { Semaphore } from './rate-limit';

const gate = new Semaphore(1);

export function validScan(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    value.length > 4_200_000 ||
    !/^data:image\/png;base64,iVBORw0KGgo/.test(value)
  )
    return false;
  const header = Buffer.from(value.slice(22, 66), 'base64');
  if (header.length < 24 || header.toString('ascii', 12, 16) !== 'IHDR')
    return false;
  const width = header.readUInt32BE(16),
    height = header.readUInt32BE(20);
  return width > 0 && height > 0 && width <= 2000 && height <= 2000;
}
export async function readMatrixScans(scans: string[], signal: AbortSignal) {
  return gate.run(async () => {
    signal.throwIfAborted();
    const dir = await mkdtemp(path.join(tmpdir(), 'matrix-ocr-'));
    let worker: Awaited<ReturnType<typeof createWorker>> | undefined;
    try {
      for (const lang of [vie, eng]) {
        const name = lang.code + '.traineddata.gz';
        await copyFile(
          path.join(path.dirname(lang.langPath), '4.0.0_best_int', name),
          path.join(dir, name),
        );
      }
      worker = await createWorker('vie+eng', OEM.LSTM_ONLY, {
        langPath: dir,
        cacheMethod: 'none',
        errorHandler: () => {},
      });
      const results = [];
      for (const scan of scans) {
        signal.throwIfAborted();
        const { data } = await worker.recognize(
          Buffer.from(scan.slice(22), 'base64'),
        );
        if (data.confidence < 55 || data.text.trim().length < 3) return null;
        results.push(data.text.trim().slice(0, 5000));
      }
      return results;
    } finally {
      await worker?.terminate();
      await rm(dir, { recursive: true, force: true });
    }
  });
}
