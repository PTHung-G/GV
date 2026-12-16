/**
 * Per-document presentation, print layout & AI context preferences (`Thiết lập đề`).
 * Cached in localStorage for instant render and synced to `/api/doc-settings` when signed in.
 */

export type DocFontChoice = 'times' | 'serif' | 'sans';
export type DocSizeChoice = '14' | '15' | '16.5';
export type DocLeadingChoice = '1.55' | '1.7' | '1.9';
export type DocOrientation = 'portrait' | 'landscape';

export type DocMarginsMm = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type DocSettings = {
  font: DocFontChoice;
  fontSize: DocSizeChoice;
  lineHeight: DocLeadingChoice;
  margins: DocMarginsMm;
  orientation: DocOrientation;
  showPageNumbers: boolean;
  showRuler: boolean;
  watermark: string;
  footerPrefix: string;
  aiInstructions: string;
  headerOrg: string;
  headerSchool: string;
  headerExamName: string;
  headerSubject: string;
  headerDuration: string;
  headerCode: string;
};

export const DEFAULT_SETTINGS_DOC_ID = '__default__';

/** Standard Vietnam MOET / Decree 30/2020/NĐ-CP A4 margins (mm) — shared across screen, PDF & Word. */
export const DEFAULT_DOC_MARGINS: DocMarginsMm = {
  top: 20,
  right: 15,
  bottom: 20,
  left: 20,
};

export const MARGIN_PRESETS: Array<{ id: string; label: string; margins: DocMarginsMm }> = [
  { id: 'moet', label: 'Chuẩn Bộ GD', margins: { top: 20, right: 15, bottom: 20, left: 20 } },
  { id: 'narrow', label: 'Lề hẹp (12mm)', margins: { top: 12, right: 12, bottom: 14, left: 12 } },
  { id: 'binding', label: 'Đóng gáy', margins: { top: 20, right: 15, bottom: 20, left: 25 } },
];

export const DEFAULT_DOC_SETTINGS: DocSettings = {
  font: 'times',
  fontSize: '16.5',
  lineHeight: '1.55',
  margins: { ...DEFAULT_DOC_MARGINS },
  orientation: 'portrait',
  showPageNumbers: true,
  showRuler: false,
  watermark: '',
  footerPrefix: '',
  aiInstructions: '',
  headerOrg: 'SỞ GIÁO DỤC VÀ ĐÀO TẠO',
  headerSchool: 'TRƯỜNG THPT CHUYÊN',
  headerExamName: 'ĐỀ KIỂM TRA ĐỊNH KỲ NĂM HỌC 2025 – 2026',
  headerSubject: 'Môn: TOÁN – Lớp 12',
  headerDuration: '90 phút',
  headerCode: '101',
};

const STORAGE_PREFIX = 'sdt.docSettings.v1.';
const DEFAULT_STORAGE_KEY = 'sdt.docSettings.default.v1';

function clampMargin(val: unknown, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(8, Math.min(40, Math.round(n)));
}

export function normalizeDocSettings(raw: Partial<DocSettings> | Record<string, unknown> | null | undefined): DocSettings {
  const parsed = (raw && typeof raw === 'object' ? raw : {}) as Partial<DocSettings>;
  const rawMargins = (parsed.margins && typeof parsed.margins === 'object'
    ? parsed.margins
    : {}) as Partial<DocMarginsMm>;

  return {
    font: parsed.font === 'serif' || parsed.font === 'sans' || parsed.font === 'times' ? parsed.font : 'times',
    fontSize:
      parsed.fontSize === '14' || parsed.fontSize === '15' || parsed.fontSize === '16.5'
        ? parsed.fontSize
        : '16.5',
    lineHeight:
      parsed.lineHeight === '1.55' || parsed.lineHeight === '1.7' || parsed.lineHeight === '1.9'
        ? parsed.lineHeight
        : '1.55',
    margins: {
      top: clampMargin(rawMargins.top, DEFAULT_DOC_MARGINS.top),
      right: clampMargin(rawMargins.right, DEFAULT_DOC_MARGINS.right),
      bottom: clampMargin(rawMargins.bottom, DEFAULT_DOC_MARGINS.bottom),
      left: clampMargin(rawMargins.left, DEFAULT_DOC_MARGINS.left),
    },
    orientation: parsed.orientation === 'landscape' ? 'landscape' : 'portrait',
    showPageNumbers: typeof parsed.showPageNumbers === 'boolean' ? parsed.showPageNumbers : true,
    showRuler: typeof parsed.showRuler === 'boolean' ? parsed.showRuler : false,
    watermark: typeof parsed.watermark === 'string' ? parsed.watermark.slice(0, 60) : '',
    footerPrefix: typeof parsed.footerPrefix === 'string' ? parsed.footerPrefix.slice(0, 60) : '',
    aiInstructions: typeof parsed.aiInstructions === 'string' ? parsed.aiInstructions.slice(0, 600) : '',
    headerOrg: typeof parsed.headerOrg === 'string' ? parsed.headerOrg.slice(0, 140) : DEFAULT_DOC_SETTINGS.headerOrg,
    headerSchool:
      typeof parsed.headerSchool === 'string' ? parsed.headerSchool.slice(0, 140) : DEFAULT_DOC_SETTINGS.headerSchool,
    headerExamName:
      typeof parsed.headerExamName === 'string'
        ? parsed.headerExamName.slice(0, 160)
        : DEFAULT_DOC_SETTINGS.headerExamName,
    headerSubject:
      typeof parsed.headerSubject === 'string' ? parsed.headerSubject.slice(0, 140) : DEFAULT_DOC_SETTINGS.headerSubject,
    headerDuration:
      typeof parsed.headerDuration === 'string'
        ? parsed.headerDuration.slice(0, 80)
        : DEFAULT_DOC_SETTINGS.headerDuration,
    headerCode: typeof parsed.headerCode === 'string' ? parsed.headerCode.slice(0, 24) : DEFAULT_DOC_SETTINGS.headerCode,
  };
}

export function loadDocSettings(docId: string): DocSettings {
  if (typeof window === 'undefined') return DEFAULT_DOC_SETTINGS;
  try {
    const defRaw = window.localStorage.getItem(DEFAULT_STORAGE_KEY);
    const docRaw = docId ? window.localStorage.getItem(`${STORAGE_PREFIX}${docId}`) : null;
    if (!defRaw && !docRaw) return DEFAULT_DOC_SETTINGS;
    const defParsed = defRaw ? (JSON.parse(defRaw) as Partial<DocSettings>) : {};
    const docParsed = docRaw ? (JSON.parse(docRaw) as Partial<DocSettings>) : {};
    return normalizeDocSettings({ ...defParsed, ...docParsed });
  } catch {
    return DEFAULT_DOC_SETTINGS;
  }
}

export function saveDocSettings(docId: string, settings: DocSettings, saveAsDefault = false): void {
  if (typeof window === 'undefined') return;
  try {
    const json = JSON.stringify(settings);
    if (docId) window.localStorage.setItem(`${STORAGE_PREFIX}${docId}`, json);
    if (saveAsDefault) window.localStorage.setItem(DEFAULT_STORAGE_KEY, json);
  } catch {
    /* ignore storage quota */
  }
}

export async function fetchDocSettingsFromServer(
  docId: string,
  basePathFn: (p: string) => string = (p) => p,
): Promise<DocSettings | null> {
  if (typeof window === 'undefined' || !docId) return null;
  try {
    const res = await fetch(basePathFn(`/api/doc-settings?docId=${encodeURIComponent(docId)}`), {
      credentials: 'include',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { settings?: Partial<DocSettings> | null };
    if (!data?.settings) return null;
    const normalized = normalizeDocSettings(data.settings);
    saveDocSettings(docId, normalized);
    return normalized;
  } catch {
    return null;
  }
}

export async function syncDocSettingsToServer(
  docId: string,
  settings: DocSettings,
  options: { saveAsDefault?: boolean; basePathFn?: (p: string) => string } = {},
): Promise<boolean> {
  if (typeof window === 'undefined' || !docId) return false;
  const basePathFn = options.basePathFn ?? ((p) => p);
  try {
    const res = await fetch(basePathFn('/api/doc-settings'), {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        docId,
        settings,
        saveAsDefault: Boolean(options.saveAsDefault),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function mmToPx(mm: number): number {
  return Math.round(((mm * 96) / 25.4) * 100) / 100;
}

export function mmToTwips(mm: number): number {
  return Math.round((mm * 1440) / 25.4);
}

export function fontStackForChoice(choice: DocFontChoice): string {
  if (choice === 'sans') return 'var(--font-sans)';
  if (choice === 'serif') return 'Georgia, Cambria, "Times New Roman", serif';
  return '"Times New Roman", Times, serif';
}

export function printFontStackForChoice(choice: DocFontChoice): string {
  if (choice === 'sans') return 'Inter, Arial, "Helvetica Neue", sans-serif';
  if (choice === 'serif') return 'Georgia, Cambria, "Times New Roman", serif';
  return '"Times New Roman", Times, "Liberation Serif", serif';
}

export function wordFontNameForChoice(choice: DocFontChoice): string {
  if (choice === 'sans') return 'Arial';
  if (choice === 'serif') return 'Georgia';
  return 'Times New Roman';
}

/** Maps editor display px choice to authentic print/Word pt (16.5px ≈ 13pt MOET standard). */
export function fontSizePtForChoice(choice: DocSizeChoice): number {
  if (choice === '14') return 11;
  if (choice === '15') return 12;
  return 13;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Builds a clean 2-column Vietnamese Ministry of Education exam header HTML block. */
export function buildExamHeaderHtml(s: DocSettings): string {
  const org = escapeHtml(s.headerOrg.trim());
  const school = escapeHtml(s.headerSchool.trim());
  const examName = escapeHtml(s.headerExamName.trim() || 'ĐỀ KIỂM TRA');
  const subject = escapeHtml(s.headerSubject.trim());
  const duration = escapeHtml(s.headerDuration.trim());
  const code = escapeHtml(s.headerCode.trim());

  const leftCol = [
    org ? `<p>${org}</p>` : '',
    school ? `<p><b>${school}</b></p>` : '',
    '<p><i>ĐỀ CHÍNH THỨC</i></p>',
  ]
    .filter(Boolean)
    .join('');

  const rightCol = [
    `<p><b>${examName}</b></p>`,
    subject ? `<p><b>${subject}</b></p>` : '',
    duration ? `<p><i>Thời gian làm bài: ${duration}, không kể thời gian phát đề</i></p>` : '',
    code ? `<p><span class="doc-boxed"><b>Mã đề: ${code}</b></span></p>` : '',
  ]
    .filter(Boolean)
    .join('');

  return `<div class="doc-header"><div class="doc-header-col">${leftCol}</div><div class="doc-header-col">${rightCol}</div></div>`;
}
