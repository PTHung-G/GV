export type ImageSize = '1024x1024' | '1024x1792' | '1792x1024';

export class ImageProviderError extends Error {
  constructor(public readonly status: number, detail: string) {
    super(`HTTP ${status}: ${detail}`);
  }
}

export function isImageEndpoint(baseUrl: string): boolean {
  return /\/images(?:\/generations)?\/?$/i.test(baseUrl);
}

export async function requestProviderImage(input: {
  baseUrl: string;
  provider?: string;
  apiKey: string;
  modelId: string;
  prompt: string;
  size?: ImageSize;
  signal: AbortSignal;
}): Promise<Buffer> {
  const size = input.size ?? '1024x1024';
  const base = input.baseUrl.replace(/\/+$/, '');
  const isOpenRouter = input.provider === 'openrouter' || new URL(base).hostname === 'openrouter.ai';
  const url = isImageEndpoint(base)
    ? base
    : `${base}${isOpenRouter ? '/images' : '/images/generations'}`;
  const isGptImage = /(?:^|\/)gpt-image[.-]/i.test(input.modelId);
  const gptSize = size === '1024x1792' ? '1024x1536' : size === '1792x1024' ? '1536x1024' : size;
  const payload = isOpenRouter
    ? { model: input.modelId, prompt: input.prompt, aspect_ratio: size === '1024x1792' ? '9:16' : size === '1792x1024' ? '16:9' : '1:1' }
    : {
        model: input.modelId, prompt: input.prompt, n: 1,
        size: isGptImage ? gptSize : size,
        ...(isGptImage ? {} : { response_format: 'b64_json' }),
      };
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${input.apiKey}` },
    body: JSON.stringify(payload),
    signal: input.signal,
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 300);
    throw new ImageProviderError(res.status, detail || res.statusText);
  }

  type ImageItem = { b64_json?: string; url?: string; image_url?: { url?: string } };
  const result = (await res.json()) as { data?: ImageItem[]; images?: ImageItem[] };
  const first = result.data?.[0] ?? result.images?.[0];
  const imageUrl = first?.url ?? first?.image_url?.url;
  let image: Buffer;
  if (first?.b64_json) {
    image = Buffer.from(first.b64_json, 'base64');
  } else if (imageUrl?.startsWith('data:image/')) {
    image = Buffer.from(imageUrl.split(',', 2)[1] ?? '', 'base64');
  } else if (imageUrl && /^https?:\/\//i.test(imageUrl)) {
    const parsedUrl = new URL(imageUrl);
    const host = parsedUrl.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^(?:127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(?:1[6-9]|2\d|3[01])\.|::1|fc|fd)/i.test(host)
    ) {
      throw new Error('Địa chỉ ảnh trả về không hợp lệ.');
    }
    const imageResponse = await fetch(imageUrl, { signal: input.signal });
    if (!imageResponse.ok) throw new Error(`Không tải được ảnh trả về (${imageResponse.status}).`);
    const len = Number(imageResponse.headers.get('content-length') ?? '0');
    if (len > 15 * 1024 * 1024) throw new Error('Ảnh trả về vượt quá dung lượng cho phép.');
    image = Buffer.from(await imageResponse.arrayBuffer());
    if (image.byteLength > 15 * 1024 * 1024) throw new Error('Ảnh trả về vượt quá dung lượng cho phép.');
  } else {
    throw new Error('Nhà cung cấp không trả về dữ liệu ảnh.');
  }

  const signature = image.subarray(0, 12).toString('hex');
  const valid = signature.startsWith('89504e470d0a1a0a') || signature.startsWith('ffd8ff') ||
    /^52494646[\da-f]{8}57454250/.test(signature) || /^474946383[79]61/.test(signature);
  if (!valid) throw new Error('Nhà cung cấp trả về tệp ảnh không hợp lệ.');
  return image;
}
