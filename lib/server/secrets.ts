/**
 * Shared AES-256-GCM encryption helpers for sensitive admin secrets
 * (AI provider API keys, Telegram bot tokens, Discord/Slack webhook URLs).
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export const ENV_KEY_SENTINEL = '__ENV__';

let warnedFallbackVault = false;

function vaultKey(forEncrypt = false): Buffer {
  const configured =
    process.env.AI_KEY_ENCRYPTION_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim();
  if (configured) {
    return createHash('sha256').update(configured).digest();
  }
  const legacySeed = process.env.AI_API_KEY?.trim() || 'giaovien-local-ai-key-vault-v1';
  if (process.env.NODE_ENV === 'production') {
    if (forEncrypt) {
      throw new Error('Thiếu AI_KEY_ENCRYPTION_SECRET hoặc SESSION_SECRET trong môi trường production.');
    }
    if (!warnedFallbackVault) {
      warnedFallbackVault = true;
      console.warn('[secrets] Thiếu AI_KEY_ENCRYPTION_SECRET/SESSION_SECRET; hãy cấu hình ngay để bảo vệ khóa API.');
    }
  }
  return createHash('sha256').update(legacySeed).digest();
}

export function encryptSecret(plain: string): string {
  const trimmed = plain.trim();
  if (!trimmed) return '';
  if (trimmed === ENV_KEY_SENTINEL) return ENV_KEY_SENTINEL;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', vaultKey(true), iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(stored: string): string {
  if (!stored) return '';
  if (stored === ENV_KEY_SENTINEL) return (process.env.AI_API_KEY ?? '').trim();
  if (!stored.startsWith('v1:')) return stored;
  const parts = stored.split(':');
  if (parts.length !== 4) return '';
  try {
    const iv = Buffer.from(parts[1], 'base64');
    const tag = Buffer.from(parts[2], 'base64');
    const data = Buffer.from(parts[3], 'base64');
    const decipher = createDecipheriv('aes-256-gcm', vaultKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

export function maskSecret(plain: string): string {
  const trimmed = plain.trim();
  if (!trimmed) return 'Chưa có khóa';
  if (trimmed === ENV_KEY_SENTINEL) {
    const envKey = (process.env.AI_API_KEY ?? '').trim();
    if (!envKey) return 'ENV (chưa đặt AI_API_KEY)';
    return `ENV (${envKey.slice(0, 4)}••••${envKey.slice(-4)})`;
  }
  if (trimmed.length <= 10) return `${trimmed.slice(0, 2)}••••`;
  return `${trimmed.slice(0, 5)}••••${trimmed.slice(-4)}`;
}
