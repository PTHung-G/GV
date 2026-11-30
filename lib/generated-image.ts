import { basePath } from './api-url';

export const GENERATED_IMAGE_PREFIX = '/api/images/';
export const GENERATED_IMAGE_KEY = /^generated-images\/[a-z0-9_-]+\/[a-f0-9-]{36}\.png$/i;

export function imagePathForKey(key: string): string | null {
  return GENERATED_IMAGE_KEY.test(key) ? basePath(`${GENERATED_IMAGE_PREFIX}${key}`) : null;
}

export function resolveGeneratedImageSrc(src: string): string {
  if (!src.startsWith(GENERATED_IMAGE_PREFIX)) return src;
  return imagePathForKey(src.slice(GENERATED_IMAGE_PREFIX.length)) ?? src;
}
