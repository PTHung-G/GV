export type CuratedQuestionType = 'mc' | 'ds' | 'p3' | 'essay';

export type CuratedCognitive = 'nb' | 'th' | 'vd' | 'vdc';

export type CuratedSubjectSummary = {
  slug: string;
  grade: number | string;
  name: string;
  cluster: string;
  subjectId: string;
  questionCount: number;
  figureCount: number;
  bundleCount: number;
  byType: Record<CuratedQuestionType, number>;
  byCognitive: Record<string, number>;
};

export type CuratedTreeNode = {
  id: string;
  parentId: string | null;
  level: number;
  path: string;
  name: string;
  isLeaf: boolean;
  swapMode?: 'single' | 'bundle';
  questionCount: number;
};

export type CuratedSubjectTree = {
  treeId: string;
  subjectSlug: string;
  subject: string;
  grade: number | string;
  nodes: CuratedTreeNode[];
};

export type CuratedQuestion = {
  uid: string;
  subjectSlug: string;
  grade: number | string;
  subjectName: string;
  cluster: string;
  type: CuratedQuestionType;
  points: number | null;
  context: string | null;
  stem: string;
  options: string[] | null;
  subQuestions: string[] | null;
  figureUrl: string | null;
  needsFigure: boolean;
  difficulty: number | null;
  cognitive: CuratedCognitive | string | null;
  primaryNode: string | null;
  primaryNodeName: string | null;
  level2Node: string | null;
  level2NodeName: string | null;
  level1Node: string | null;
  level1NodeName: string | null;
  bundleId: string | null;
  bundleSize: number | null;
  similarCount: number;
  answer: string | null;
  solution: string | null;
};

export type CuratedSimilarEntry = {
  uid: string;
  difficulty: number | null;
  primaryNode: string | null;
  matchTier: string;
  score: number;
};

export type CuratedSimilarCandidate = CuratedQuestion & {
  matchTier: string;
  score: number;
  reason?: string;
};

export type CuratedCatalog = {
  generatedAt: string;
  available: boolean;
  stats: {
    subjectCount: number;
    questionCount: number;
    treeNodeCount: number;
    l3NodeCount: number;
    bundleCount: number;
    figureCount: number;
  };
  subjects: CuratedSubjectSummary[];
};
