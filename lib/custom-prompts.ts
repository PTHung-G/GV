/**
 * Teacher-authored Saved Slash Prompts (`Lệnh AI cá nhân` — Jenni Saved Prompts).
 */

export type CustomSlashPrompt = {
  id: string;
  command: string;
  label: string;
  prompt: string;
};

const STORAGE_KEY = 'sdt.customPrompts.v1';
const CHANGE_EVENT = 'sdt:custom-prompts-changed';

export function normalizeSlashCommand(raw: string): string {
  const slug = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return `/${slug || 'lenh-moi'}`;
}

export function loadCustomPrompts(): CustomSlashPrompt[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is CustomSlashPrompt =>
          Boolean(
            item &&
              typeof item.id === 'string' &&
              typeof item.command === 'string' &&
              typeof item.label === 'string' &&
              typeof item.prompt === 'string',
          ),
      )
      .slice(0, 30);
  } catch {
    return [];
  }
}

export function saveCustomPrompts(list: CustomSlashPrompt[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 30)));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  } catch {
    /* ignore */
  }
}

export function addCustomPrompt(input: {
  command: string;
  label: string;
  prompt: string;
}): CustomSlashPrompt[] {
  const current = loadCustomPrompts();
  const cmd = normalizeSlashCommand(input.command || input.label);
  const nextItem: CustomSlashPrompt = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    command: cmd,
    label: input.label.trim().slice(0, 80) || cmd,
    prompt: input.prompt.trim().slice(0, 800),
  };
  const next = [nextItem, ...current.filter((p) => p.command !== cmd)];
  saveCustomPrompts(next);
  return next;
}

export function removeCustomPrompt(id: string): CustomSlashPrompt[] {
  const next = loadCustomPrompts().filter((p) => p.id !== id);
  saveCustomPrompts(next);
  return next;
}

export function subscribeCustomPrompts(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}
