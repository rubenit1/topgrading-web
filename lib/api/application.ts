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

export const listApplicationsByVacancy = (vacancyId: number) =>
  api.get<Application[]>(`/application?vacancyId=${vacancyId}&pageSize=100`);
