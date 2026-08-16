import { api } from './client';

export type DashboardIndicators = {
  openVacancies: number;
  activeApplications: number;
  awaitingForm: number;
  awaitingEvaluation: number;
  flagged: number;
  decidedLast30Days: number;
  /** After how many days without a response a candidate is considered stale. */
  staleThresholdDays: number;
};

export type PipelineStage = {
  statusCode: string;
  statusName: string;
  sortOrder: number;
  applicationCount: number;
};

export type FlaggedApplication = {
  applicationId: number;
  candidateName: string;
  positionName: string;
  clientName: string;
  statusCode: string;
  statusName: string;
  submittedAt: string | null;
  flagCount: number;
  /** Arreglo, no cadena: la API dejó de mandar 'A, B' cuando se corrigió el catálogo. */
  flagCodes: string[];
  totalCount: number;
};

export const dashboardKeys = {
  indicators: (recruiterId?: number | null) => ['dashboard', 'indicators', recruiterId] as const,
  pipeline: (recruiterId?: number | null) => ['dashboard', 'pipeline', recruiterId] as const,
  flagged: (page: number, pageSize: number, recruiterId?: number | null) =>
    ['dashboard', 'flagged', page, pageSize, recruiterId] as const,
};

export const getIndicators = (recruiterId?: number | null) => {
  const query = new URLSearchParams();
  if (recruiterId != null) query.set('recruiterId', String(recruiterId));
  const qStr = query.toString();
  return api.get<DashboardIndicators>(`/dashboard${qStr ? `?${qStr}` : ''}`);
};

export const getPipeline = (recruiterId?: number | null) => {
  const query = new URLSearchParams();
  if (recruiterId != null) query.set('recruiterId', String(recruiterId));
  const qStr = query.toString();
  return api.get<PipelineStage[]>(`/dashboard/pipeline${qStr ? `?${qStr}` : ''}`);
};

export const getFlagged = (page = 1, pageSize = 20, recruiterId?: number | null) => {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (recruiterId != null) query.set('recruiterId', String(recruiterId));
  return api.get<FlaggedApplication[]>(`/dashboard/flagged?${query}`);
};

/** What each automatic flag means, in the recruiter's words rather than the code's. */
export const flagLabels: Record<string, string> = {
  EMPLOYMENT_GAP: 'Brecha laboral',
  DATE_OVERLAP: 'Fechas traslapadas',
  MULTIPLE_CURRENT_JOBS: 'Varios empleos vigentes',
};
