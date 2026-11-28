'use client';

/**
 * Optical mark reading in the browser.
 *
 * The photo is already decoded for the preview, so sampling it here costs
 * nothing and keeps the pixel work on the device. Only the resulting marks are
 * sent to the server, which still re-checks them against the frozen rubric.
 */
import {
  applyHomography,
  checkAnchors,
  computeHomography,
  placeSheet,
  readSheet,
  toGray,
  type OmrResult,
  type RgbaImage,
} from './omr';
import type { SheetTemplate } from './sheet-template';

/** High enough resolution for distant/small sheets while keeping browser buffers safe. */
const MAX_EDGE = 3000;

export async function imageFromFile(file: File): Promise<RgbaImage> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Trình duyệt không hỗ trợ đọc ảnh.');

    context.drawImage(bitmap, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height);
    return { data: pixels.data, width, height, channels: 4 };
  } finally {
    bitmap.close?.();
  }
}

export async function imageFromUrl(url: string): Promise<RgbaImage> {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error('Không tải được trang ảnh đã lưu.');
  const blob = await res.blob();
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Trình duyệt không hỗ trợ đọc ảnh.');

    context.drawImage(bitmap, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height);
    return { data: pixels.data, width, height, channels: 4 };
  } finally {
    bitmap.close?.();
  }
}

export async function readSheetFromFile(file: File, template: SheetTemplate): Promise<OmrResult> {
  const image = await imageFromFile(file);
  return readSheet(image, template);
}

/**
 * Probes multiple pages (newly uploaded Files and/or stored page URLs) and selects
 * the page that carries the OMR sheet (`anchorsFound && !anchorsSuspect`).
 */
export async function readBestSheetFromSources(
  sources: Array<File | string>,
  template: SheetTemplate,
): Promise<OmrResult | null> {
  let fallback: OmrResult | null = null;
  for (const source of sources) {
    try {
      const image = typeof source === 'string' ? await imageFromUrl(source) : await imageFromFile(source);
      const res = readSheet(image, template);
      if (res.quality.anchorsFound && !res.quality.anchorsSuspect) {
        return res;
      }
      if (!fallback || (res.quality.anchorsFound && !fallback.quality.anchorsFound)) {
        fallback = res;
      }
    } catch {
      // Ignore undecodable page and keep scanning remaining pages.
    }
  }
  return fallback;
}

/**
 * Probes multiple pages of one paper in order and selects the page that carries
 * the OMR sheet (`anchorsFound && !anchorsSuspect`), falling back to the best
 * candidate when lighting is imperfect.
 */
export async function readBestSheetFromFiles(
  files: File[],
  template: SheetTemplate,
): Promise<OmrResult | null> {
  return readBestSheetFromSources(files, template);
}

/**
 * If the photo contains a distant/skewed OMR sheet (< 78% of frame area) with
 * verified 4 corners, perspective-warp and crop it onto an upright A4 canvas
 * (1654x2339) so 100% of upload pixels go to the sheet itself.
 */
export async function warpSheetFileIfDetected(file: File, template: SheetTemplate): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  try {
    const bitmap = await createImageBitmap(file);
    try {
      const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = width;
      srcCanvas.height = height;
      const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
      if (!srcCtx) return file;
      srcCtx.drawImage(bitmap, 0, 0, width, height);
      const srcPixels = srcCtx.getImageData(0, 0, width, height);
      const image: RgbaImage = { data: srcPixels.data, width, height, channels: 4 };
      const gray = toGray(image);
      const placement = placeSheet(image, gray, template);
      if (!placement.anchors || !checkAnchors(gray, template, placement.anchors, { skipInk: placement.substituted }).ok) {
        return file;
      }

      const xs = placement.anchors.map((p) => p.x);
      const ys = placement.anchors.map((p) => p.y);
      const boxW = Math.max(...xs) - Math.min(...xs);
      const boxH = Math.max(...ys) - Math.min(...ys);
      const areaRatio = (boxW * boxH) / Math.max(1, width * height);
      // Already well-framed: skip unnecessary re-sampling.
      if (areaRatio >= 0.78) return file;

      const h = computeHomography(template.anchors, placement.anchors);
      if (!h) return file;

      const outW = 1654;
      const outH = 2339;
      const sx = outW / template.page.width;
      const sy = outH / template.page.height;
      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW;
      outCanvas.height = outH;
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) return file;

      const outImg = outCtx.createImageData(outW, outH);
      const dst = outImg.data;
      const src = srcPixels.data;
      for (let py = 0; py < outH; py += 1) {
        const ty = py / sy;
        for (let px = 0; px < outW; px += 1) {
          const pt = applyHomography(h, { x: px / sx, y: ty });
          const ix = Math.round(pt.x);
          const iy = Math.round(pt.y);
          const di = (py * outW + px) * 4;
          if (ix >= 0 && ix < width && iy >= 0 && iy < height) {
            const si = (iy * width + ix) * 4;
            dst[di] = src[si];
            dst[di + 1] = src[si + 1];
            dst[di + 2] = src[si + 2];
            dst[di + 3] = 255;
          } else {
            dst[di] = 255;
            dst[di + 1] = 255;
            dst[di + 2] = 255;
            dst[di + 3] = 255;
          }
        }
      }
      outCtx.putImageData(outImg, 0, 0);

      const blob = await new Promise<Blob | null>((resolve) => outCanvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!blob) return file;
      const base = file.name.replace(/\.[^.]+$/, '') || 'sheet';
      return new File([blob], `${base}-warped.jpg`, { type: 'image/jpeg' });
    } finally {
      bitmap.close?.();
    }
  } catch {
    return file;
  }
}

/** Human summary for the capture screen, in Vietnamese. */
export function describeOmr(result: OmrResult): string {
  if (!result.quality.anchorsFound) return 'Không nhận ra phiếu chuẩn, sẽ chấm bằng AI.';

  if (result.quality.anchorsSuspect) {
    const why = result.quality.warnings[0] ?? '4 góc không khớp khổ phiếu.';
    return `Nghi ngờ đọc lệch: ${why} Trang này đã bị đánh dấu cần xem lại.`;
  }

  const read = result.answers.filter((answer) => answer.picked !== null).length;
  const doubtful = result.answers.filter((answer) => answer.flags.length > 0).length;

  const sbd = result.sbd
    ? result.sbd.code
      ? `SBD ${result.sbd.code}. `
      : `Chưa đọc được SBD (${result.sbd.digits}). `
    : '';

  if (read === 0) return `${sbd}Phiếu trống hoặc chưa tô, sẽ chấm bằng AI.`;
  if (doubtful > 0) return `${sbd}Đọc được ${read} câu, ${doubtful} câu cần kiểm tra lại.`;
  return `${sbd}Đọc được ${read} câu trắc nghiệm.`;
}
