import type { ReleaseReplacement } from './types';
import { checkReleaseData, equivalentNumericChoices, releaseDataForModel, scanReleaseData, writeReleaseData } from './numeric-values';

export const MAX_NUMERIC_VARIANTS = 12;
export const RELEASE_CODE_RE = /^[A-Za-z0-9_-]{1,24}$/;

export function releaseQuestionText(value: string) {
  return value.normalize('NFC').replace(/\s+/gu, ' ').trim();
}

export function releaseQuestionIdentity(value: string) {
  return releaseQuestionText(value).toLocaleLowerCase('vi');
}

export function validReplacementText(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 &&
    value.length <= maxLength && !/[\u0000-\u001f\u007f]/u.test(value) &&
    !/<\/?[a-z][^>]*>/iu.test(value);
}

export function validReplacementOptions(value: unknown, stem = ''): value is string[] {
  return Array.isArray(value) && value.length === 4 &&
    value.every(option => validReplacementText(option, 400)) &&
    new Set(value.map(option => releaseQuestionIdentity(option).replace(/^\$(.+)\$$/u, '$1').trim())).size === 4 &&
    !equivalentNumericChoices(value, stem);
}

export function validReleaseReplacement(value: unknown): value is ReleaseReplacement {
  if (!value || typeof value !== 'object') return false;
  const row = value as ReleaseReplacement;
  return typeof row.code === 'string' && RELEASE_CODE_RE.test(row.code) &&
    Number.isSafeInteger(row.questionNo) && row.questionNo > 0 &&
    (row.mode === 'bank' || row.mode === 'ai-numbers') &&
    validReplacementText(row.stem, 1200) && validReplacementOptions(row.options, row.stem) &&
    typeof row.answer === 'string' && (/^[A-D]$/.test(row.answer) || (row.mode === 'bank' && row.answer === '')) &&
    (row.explanation === '' || validReplacementText(row.explanation, 1200)) &&
    (row.teacherAnswer === undefined || (row.mode === 'bank' && typeof row.teacherAnswer === 'string' && /^[A-D]$/.test(row.teacherAnswer))) &&
    (row.mode === 'bank' ? validReplacementText(row.bankUid, 250) : row.bankUid === undefined) &&
    (row.note === undefined || validReplacementText(row.note, 350)) &&
    typeof row.proof === 'string' && /^[\w-]{43}$/.test(row.proof);
}

export function containsNumericData(stem: string) {
  return scanReleaseData(stem).slots.length > 0;
}

export function numericReleaseIssue(stem: string) {
  return scanReleaseData(stem).issue;
}

export { checkReleaseData as matchesNumericVariation, releaseDataForModel as numericReleaseData, writeReleaseData as applyNumericReleaseData };

export function replacementKey(row: Pick<ReleaseReplacement, 'code' | 'questionNo'>) {
  return `${row.code}:${row.questionNo}`;
}

export function approvedReplacementAnswer(row: ReleaseReplacement) {
  return row.teacherAnswer ?? row.answer;
}
