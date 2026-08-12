import { api } from './client';

export type Competency = {
  id: number;
  number: number;
  name: string;
  definition: string;
  categoryName: string;
  trainabilityCode: string | null;
  trainabilityName: string | null;
  questionCount: number;
  active: boolean;
};

export type CompetencyQuestion = {
  id: number;
  competencyId: number;
  questionText: string;
  sortOrder: number;
  active: boolean;
};

export const catalogKeys = {
  competencies: (includeInactive: boolean) => ['competency', { includeInactive }] as const,
  questions: (competencyId: number) => ['competency', competencyId, 'questions'] as const,
  clients: ['client', 'admin'] as const,
};

export const listCompetencies = (includeInactive = false) =>
  api.get<Competency[]>(`/competency?includeInactive=${includeInactive}`);

export const getQuestions = (competencyId: number) =>
  api.get<CompetencyQuestion[]>(`/competency/${competencyId}/questions`);

export const createCompetency = (body: {
  number: number;
  name: string;
  definition: string;
  categoryName: string;
  trainabilityCode: string | null;
}) => api.post<{ id: number; message: string }>('/competency', body);

export const updateCompetency = (
  id: number,
  body: Partial<{
    number: number;
    name: string;
    definition: string;
    categoryName: string;
    trainabilityCode: string | null;
  }>,
) => api.put<{ message: string }>(`/competency/${id}`, body);

export const deactivateCompetency = (id: number) =>
  api.delete<{ message: string }>(`/competency/${id}`);

export const reactivateCompetency = (id: number) =>
  api.post<{ message: string }>(`/competency/${id}/reactivate`);

export const addQuestion = (competencyId: number, questionText: string) =>
  api.post<{ id: number; message: string }>(`/competency/${competencyId}/questions`, { questionText });

export const updateQuestion = (questionId: number, questionText: string) =>
  api.put<{ message: string }>(`/competency/questions/${questionId}`, { questionText });

export const deactivateQuestion = (questionId: number) =>
  api.delete<{ message: string }>(`/competency/questions/${questionId}`);
