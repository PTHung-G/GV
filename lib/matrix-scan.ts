// Decode only local editor assets; the review endpoint never receives a URL to fetch.
export async function matrixScanData(
  src: string,
  signal: AbortSignal,
): Promise<string> {
  const url = new URL(src, window.location.href);
  if (
    !/^data:image\/(?:png|jpeg|webp);base64,/i.test(src) &&
    !(
      url.origin === location.origin &&
      (url.protocol === 'blob:' ||
        /\/api\/(?:images\/|curated-bank\/assets\/)/.test(url.pathname))
    )
  )
    throw Error('Ảnh ngoài kho tài liệu, hãy tải ảnh lên đề.');
  const res = await fetch(url, {
    signal,
    credentials: 'same-origin',
    redirect: 'error',
  });
  if (!res.ok) throw Error('Không mở được ảnh trong đề.');
  const blob = await res.blob();
  if (blob.size > 12 * 1024 * 1024) throw Error('Ảnh vượt 12 MB.');
  const image = new Image();
  const objectUrl = URL.createObjectURL(blob);
  try {
    image.src = objectUrl;
    await image.decode();
    signal.throwIfAborted();
    if (!image.naturalWidth || !image.naturalHeight)
      throw Error('Ảnh thiếu kích thước.');
    const ratio = Math.min(
      1,
      2000 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('Không mở được ảnh.');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const png = canvas.toDataURL('image/png');
    if (png.length > 4_200_000) throw Error('Ảnh quá lớn để rà tự động.');
    return png;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
