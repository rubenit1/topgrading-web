import { api } from './client';

export type Application = {
  id: number;
  candidateId: number;
  candidateName: string;
  nationalId: string;
  vacancyId: number;
  positionName: string;
  clientName: string;
  statusCode: string;
  statusName: string;
  submittedAt: string | null;
  flagCount: number;
  createdAt: string;
};

export const applicationKeys = {
  one: (id: number) => ['application', id] as const,
  byVacancy: (vacancyId: number) => ['application', 'vacancy', vacancyId] as const,
  list: (params: {
    vacancyId?: number;
    candidateId?: number;
    recruiterId?: number | null;
    submitted?: boolean;
    statusCode?: string;
    page?: number;
    pageSize?: number;
  }) => ['application', 'list', params] as const,
};

export const getApplication = (id: number) => api.get<Application>(`/application/${id}`);

/** El máximo que acepta el endpoint. Si llegan exactamente estas, hay más y la pantalla lo dice. */
export const PAGE_SIZE = 100;

export const listApplicationsByVacancy = (vacancyId: number) =>
  api.get<Application[]>(`/application?vacancyId=${vacancyId}&pageSize=${PAGE_SIZE}`);

export function listApplications(
  params: {
    vacancyId?: number;
    candidateId?: number;
    recruiterId?: number | null;
    submitted?: boolean;
    statusCode?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  const query = new URLSearchParams();
  if (params.vacancyId != null) query.set('vacancyId', String(params.vacancyId));
  if (params.candidateId != null) query.set('candidateId', String(params.candidateId));
  if (params.recruiterId != null) query.set('recruiterId', String(params.recruiterId));
  if (params.submitted != null) query.set('submitted', String(params.submitted));
  if (params.statusCode) query.set('statusCode', params.statusCode);
  if (params.page != null) query.set('page', String(params.page));
  query.set('pageSize', String(params.pageSize ?? PAGE_SIZE));

  return api.get<Application[]>(`/application?${query}`);
}
