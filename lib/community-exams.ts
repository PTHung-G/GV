/**
 * Community exam library — 31 full-length Vietnamese K–12 sample exams
 * aligned with MOET 2025 (QĐ 764/BGDĐT), Công văn 7991/BGDĐT, CV 3175 & Thông tư 27.
 */
import type { CommunityExam, RawCommunityExam } from './community-exams/builders';
import { TOAN_EXAMS } from './community-exams/toan';
import { TIENG_ANH_EXAMS } from './community-exams/tieng-anh';
import { KHOA_HOC_EXAMS } from './community-exams/khoa-hoc';
import { XA_HOI_VAN_EXAMS } from './community-exams/xa-hoi-van';
import { TIEU_HOC_EXAMS } from './community-exams/tieu-hoc';

export type { CommunityExam } from './community-exams/builders';

const PALETTE = ['#2383e2', '#0f7b6c', '#d9730d', '#6940a5', '#c14c8a', '#b03a2e'];

/** Order by flagship popularity / grade diversity so the first row shows varied subjects. */
const ALL_RAW: RawCommunityExam[] = [
  ...TOAN_EXAMS,
  ...TIENG_ANH_EXAMS,
  ...KHOA_HOC_EXAMS,
  ...XA_HOI_VAN_EXAMS,
  ...TIEU_HOC_EXAMS,
].sort((a, b) => b.copies - a.copies);

export const COMMUNITY_EXAMS: CommunityExam[] = ALL_RAW.map((exam, index) => ({
  ...exam,
  authorColor: PALETTE[index % PALETTE.length],
}));
