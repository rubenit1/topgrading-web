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
};

export const getApplication = (id: number) => api.get<Application>(`/application/${id}`);

/** El máximo que acepta el endpoint. Si llegan exactamente estas, hay más y la pantalla lo dice. */
export const PAGE_SIZE = 100;

export const listApplicationsByVacancy = (vacancyId: number) =>
  api.get<Application[]>(`/application?vacancyId=${vacancyId}&pageSize=${PAGE_SIZE}`);
