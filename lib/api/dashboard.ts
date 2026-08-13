import { api } from './client';

export type DashboardIndicators = {
  openVacancies: number;
  activeApplications: number;
  awaitingForm: number;
  awaitingEvaluation: number;
  flagged: number;
  decidedLast30Days: number;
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
  indicators: ['dashboard', 'indicators'] as const,
  pipeline: ['dashboard', 'pipeline'] as const,
  flagged: (page: number, pageSize: number) => ['dashboard', 'flagged', page, pageSize] as const,
};

export const getIndicators = () => api.get<DashboardIndicators>('/dashboard');

export const getPipeline = () => api.get<PipelineStage[]>('/dashboard/pipeline');

export const getFlagged = (page = 1, pageSize = 20) =>
  api.get<FlaggedApplication[]>(`/dashboard/flagged?page=${page}&pageSize=${pageSize}`);

/** What each automatic flag means, in the recruiter's words rather than the code's. */
export const flagLabels: Record<string, string> = {
  EMPLOYMENT_GAP: 'Brecha laboral',
  DATE_OVERLAP: 'Fechas traslapadas',
  MULTIPLE_CURRENT_JOBS: 'Varios empleos vigentes',
};
