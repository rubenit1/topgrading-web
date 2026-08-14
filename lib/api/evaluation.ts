import { api } from './client';

export type EvaluationSummary = {
  competencyTotal: number;
  competencyScored: number;
  competencyAverage: number | null;
  examScore: number | null;
  decisionReason: string | null;
  decidedAt: string | null;
  decidedByName: string | null;
  statusCode: string;
  /** False before the candidate submits and after the decision closes. */
  editable: boolean;
};

export type Interview = {
  jobId: number;
  sortOrder: number;
  companyName: string;
  positionName: string;
  supervisorName: string;
  declaredReasonCode: string;
  successes: string | null;
  failures: string | null;
  supervisorStrengths: string | null;
  supervisorWeaknesses: string | null;
  overallPerformance: string | null;
  realLeavingReason: string | null;
};

export type CompetencyScore = {
  competencyId: number;
  number: number;
  name: string;
  definition: string;
  categoryName: string;
  score: number | null;
  questionCount: number;
};

export type CompetencyAnswer = {
  questionId: number;
  competencyId: number;
  competency: string;
  questionText: string;
  sortOrder: number;
  answerText: string | null;
};

export type CultureAnswer = {
  questionId: number;
  questionText: string;
  sortOrder: number;
  answerText: string | null;
};

export type ReferenceCheck = {
  jobId: number;
  sortOrder: number;
  companyName: string;
  positionName: string;
  startDate: string;
  endDate: string | null;
  declaredSupervisorName: string;
  declaredSupervisorTitle: string;
  declaredSupervisorPhone: string | null;
  declaredSupervisorEmail: string | null;
  declaredRatingCode: string;
  declaredRatingLabel: string;
  declaredRatingColorHex: string;
  referenceCheckId: number | null;
  outcomeCode: string;
  outcomeLabel: string;
  contactedAt: string | null;
  verifiedRatingCode: string | null;
  verifiedRatingLabel: string | null;
  verifiedRatingColorHex: string | null;
  verifiedPosition: string | null;
  verifiedDatesMatch: boolean | null;
  notes: string | null;
  ratingMatches: boolean | null;
  discrepancy: boolean;
};

const base = (applicationId: number) => `/application/${applicationId}/evaluation`;

export const evaluationKeys = {
  summary: (id: number) => ['evaluation', id, 'summary'] as const,
  interviews: (id: number) => ['evaluation', id, 'interviews'] as const,
  referenceChecks: (id: number) => ['evaluation', id, 'referenceChecks'] as const,
  scores: (id: number) => ['evaluation', id, 'scores'] as const,
  answers: (id: number) => ['evaluation', id, 'answers'] as const,
  culture: (id: number) => ['evaluation', id, 'culture'] as const,
};

export const getSummary = (id: number) => api.get<EvaluationSummary>(base(id));
export const getInterviews = (id: number) => api.get<Interview[]>(`${base(id)}/interviews`);
export const getReferenceChecks = (id: number) => api.get<ReferenceCheck[]>(`${base(id)}/reference-checks`);
export const getScores = (id: number) => api.get<CompetencyScore[]>(`${base(id)}/scores`);
export const getAnswers = (id: number) => api.get<CompetencyAnswer[]>(`${base(id)}/answers`);
export const getCulture = (id: number) => api.get<CultureAnswer[]>(`${base(id)}/culture`);

export type InterviewBody = {
  successes?: string | null;
  failures?: string | null;
  supervisorStrengths?: string | null;
  supervisorWeaknesses?: string | null;
  overallPerformance?: string | null;
  realLeavingReason?: string | null;
};

export type SaveReferenceCheckBody = {
  outcomeCode: string;
  contactedAt?: string | null;
  verifiedRatingCode?: string | null;
  verifiedPosition?: string | null;
  verifiedDatesMatch?: boolean | null;
  notes?: string | null;
};

export const saveInterview = (id: number, jobId: number, body: InterviewBody) =>
  api.put<{ message: string }>(`${base(id)}/interviews/${jobId}`, body);

export const saveReferenceCheck = (id: number, jobId: number, body: SaveReferenceCheckBody) =>
  api.put<{ message: string }>(`${base(id)}/reference-checks/${jobId}`, body);

/** Upsert per competency: saving the same sheet twice changes nothing. */
export const saveScores = (id: number, scores: { competencyId: number; score: number }[]) =>
  api.put<{ message: string; scored: number }>(`${base(id)}/scores`, { scores });

export const saveAnswers = (id: number, answers: { questionId: number; answerText: string }[]) =>
  api.put<{ message: string }>(`${base(id)}/answers`, { answers });

export const saveCultureAnswers = (
  id: number,
  answers: { questionId: number; answerText: string }[],
) => api.put<{ message: string }>(`${base(id)}/culture`, { answers });

export const saveExam = (id: number, examScore: number | null) =>
  api.put<{ message: string }>(`${base(id)}/exam`, { examScore });

/** Closes the process. The written reason is mandatory: the platform never labels anyone A/B/C. */
export const decide = (id: number, accepted: boolean, reason: string) =>
  api.post<{ message: string }>(`${base(id)}/decision`, { accepted, reason });
