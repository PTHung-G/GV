import type { AnswerKeyQuestion, Rubric } from "../grading/rubric";
export type { AnswerKeyQuestion, Rubric } from "../grading/rubric";
export type RecipeId = "square-root" | "linear-equation" | "rational-addition";
export type ReleaseReplacementMode = "bank" | "ai-numbers";
export type ReleaseReplacement = {
  code: string;
  questionNo: number;
  mode: ReleaseReplacementMode;
  stem: string;
  options: string[];
  answer: string;
  explanation: string;
  teacherAnswer?: string;
  bankUid?: string;
  note?: string;
  proof: string;
};
export type ReleaseSuggestion = {
  code: string;
  questionNo: number;
  candidate?: ReleaseReplacement;
  reason?: string;
};
export type ReleaseSuggestionRequest = Pick<ReleaseInput, "sourceExamId" | "content" | "title" | "codes" | "keepFirstOriginal"> & {
  selections: Array<{ questionNo: number; mode: ReleaseReplacementMode }>;
  solveBank?: boolean;
};
export type SectionShuffle = {
  section: number;
  questions: boolean;
  choices: boolean;
  statements: boolean;
};
export type ReleaseInput = {
  sourceExamId: string;
  title: string;
  content: string;
  answerKey: AnswerKeyQuestion[];
  sourceContentHash?: string;
  reviewed: boolean;
  codes: string[];
  seed: string;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  sections?: SectionShuffle[];
  keepFirstOriginal?: boolean;
  reducePositionOverlap?: boolean;
  balanceChoices?: boolean;
  globalInstructionsReviewed?: boolean;
  groups?: Array<{ questionNos: number[]; pinned?: boolean }>;
  pinnedQuestionNos?: number[];
  pinnedOptionNos?: number[];
  recipes?: Array<{ questionNo: number; recipeId: RecipeId }>;
  replacements?: ReleaseReplacement[];
  classId?: string | null;
};
export type RecipeProvenance = {
  id: string;
  version: number;
  params: Record<string, number>;
  verified: boolean;
  explanation?: string;
};
export type BuiltVariant<Draft extends boolean = false> = {
  code: string;
  examHtml: string;
  answerKey: AnswerKeyQuestion[];
  rubric: Draft extends true ? Rubric | null : Rubric;
  mapping: Array<{
    sourceNo: number;
    printedNo: number;
    printedLabel?: string;
    questionText?: string;
    optionOrder?: string[];
    recipe?: RecipeProvenance;
    replacement?: Pick<ReleaseReplacement, "mode" | "bankUid" | "explanation" | "note">;
  }>;
};
export type ReleaseBuild<Draft extends boolean = false> = {
  algorithmVersion: 1;
  warnings: string[];
  variants: BuiltVariant<Draft>[];
  questions: Array<{
    no: number;
    label: string;
    canShuffleOptions: boolean;
    warnings: string[];
  }>;
};
