/**
 * Per-document presentation & AI context preferences (`Thiết lập đề` — Jenni Document Settings).
 * Stored locally keyed by `docId` so server document schema validation remains untouched.
 */

export type DocFontChoice = 'times' | 'serif' | 'sans';
export type DocSizeChoice = '14' | '15' | '16.5';
export type DocLeadingChoice = '1.55' | '1.7' | '1.9';

export type DocSettings = {
  font: DocFontChoice;
  fontSize: DocSizeChoice;
  lineHeight: DocLeadingChoice;
  aiInstructions: string;
  headerOrg: string;
  headerSchool: string;
  headerExamName: string;
  headerSubject: string;
  headerDuration: string;
  headerCode: string;
};

export const DEFAULT_DOC_SETTINGS: DocSettings = {
  font: 'times',
  fontSize: '16.5',
  lineHeight: '1.55',
  aiInstructions: '',
  headerOrg: 'SỞ GIÁO DỤC VÀ ĐÀO TẠO',
  headerSchool: 'TRƯỜNG THPT CHUYÊN',
  headerExamName: 'ĐỀ KIỂM TRA ĐỊNH KỲ NĂM HỌC 2025 – 2026',
  headerSubject: 'Môn: TOÁN – Lớp 12',
  headerDuration: '90 phút',
  headerCode: '101',
};

const STORAGE_PREFIX = 'sdt.docSettings.v1.';

export function loadDocSettings(docId: string): DocSettings {
  if (typeof window === 'undefined' || !docId) return DEFAULT_DOC_SETTINGS;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${docId}`);
    if (!raw) return DEFAULT_DOC_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<DocSettings>;
    return {
      font: parsed.font === 'serif' || parsed.font === 'sans' || parsed.font === 'times' ? parsed.font : 'times',
      fontSize: parsed.fontSize === '14' || parsed.fontSize === '15' || parsed.fontSize === '16.5' ? parsed.fontSize : '16.5',
      lineHeight:
        parsed.lineHeight === '1.55' || parsed.lineHeight === '1.7' || parsed.lineHeight === '1.9'
          ? parsed.lineHeight
          : '1.55',
      aiInstructions: typeof parsed.aiInstructions === 'string' ? parsed.aiInstructions.slice(0, 600) : '',
      headerOrg: typeof parsed.headerOrg === 'string' ? parsed.headerOrg : DEFAULT_DOC_SETTINGS.headerOrg,
      headerSchool: typeof parsed.headerSchool === 'string' ? parsed.headerSchool : DEFAULT_DOC_SETTINGS.headerSchool,
      headerExamName:
        typeof parsed.headerExamName === 'string' ? parsed.headerExamName : DEFAULT_DOC_SETTINGS.headerExamName,
      headerSubject:
        typeof parsed.headerSubject === 'string' ? parsed.headerSubject : DEFAULT_DOC_SETTINGS.headerSubject,
      headerDuration:
        typeof parsed.headerDuration === 'string' ? parsed.headerDuration : DEFAULT_DOC_SETTINGS.headerDuration,
      headerCode: typeof parsed.headerCode === 'string' ? parsed.headerCode : DEFAULT_DOC_SETTINGS.headerCode,
    };
  } catch {
    return DEFAULT_DOC_SETTINGS;
  }
}

export function saveDocSettings(docId: string, settings: DocSettings): void {
  if (typeof window === 'undefined' || !docId) return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${docId}`, JSON.stringify(settings));
  } catch {
    /* ignore storage quota */
  }
}

export function fontStackForChoice(choice: DocFontChoice): string {
  if (choice === 'sans') return 'var(--font-sans)';
  if (choice === 'serif') return 'Georgia, Cambria, "Times New Roman", serif';
  return '"Times New Roman", Times, serif';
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
