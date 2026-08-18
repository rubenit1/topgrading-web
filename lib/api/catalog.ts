import { api } from './client';
import type { Client } from './vacancy';

export type { Client };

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

export type ClientMonthlyHistory = {
  month: string;
  candidateCount: number;
  vacancyCount: number;
  hiredCount: number;
};

export type ClientInput = {
  name: string;
  contactName?: string | null;
  contactPhone1?: string | null;
  contactPhone2?: string | null;
  email?: string | null;
  nit?: string | null;
};

export type University = {
  id: number;
  name: string;
  active: boolean;
};

/**
 * Qué estados de estudio admite cada nivel. No es una lista plana: Diversificado no acepta
 * "Pensum cerrado" porque un colegio no tiene pensum, y el esquema lo impide con una FK compuesta
 * contra este mismo mapeo. El desplegable se arma por nivel a partir de esto, así que la pantalla
 * no puede ofrecer una combinación que la base vaya a rechazar.
 */
export type EducationLevelStatus = {
  educationLevelId: number;
  educationStatusId: number;
  statusName: string;
  /** Cursando y En pausa piden en qué semestre o trimestre va; los demás no. */
  needsTerm: boolean;
  sortOrder: number;
};

export const catalogKeys = {
  competencies: (includeInactive: boolean) => ['competency', { includeInactive }] as const,
  questions: (competencyId: number) => ['competency', competencyId, 'questions'] as const,
  clients: (page: number, pageSize: number) => ['client', 'list', { page, pageSize }] as const,
  client: (id: number) => ['client', id] as const,
  clientMonthly: (id: number, months?: number) => ['client', id, 'monthly', months ?? 12] as const,
  universities: () => ['university', 'list'] as const,
  educationLevelStatuses: () => ['catalog', 'education-level-statuses'] as const,
};

export const listUniversities = () => api.get<University[]>('/university');

/** Todos los niveles en una sola llamada: el wizard los necesita juntos para armar sus selects. */
export const listEducationLevelStatuses = () =>
  api.get<EducationLevelStatus[]>('/catalog/education-levels/statuses');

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

export const listClients = (page = 1, pageSize = 50) =>
  api.get<Client[]>(`/client?page=${page}&pageSize=${pageSize}`);

export const getClient = (id: number) =>
  api.get<Client>(`/client/${id}`);

export const getClientMonthlyHistory = (id: number, months = 12) =>
  api.get<ClientMonthlyHistory[]>(`/client/${id}/monthly?months=${months}`);

export const createClient = (body: ClientInput) =>
  api.post<{ id: number; message: string }>('/client', body);

export const updateClient = (id: number, body: ClientInput) =>
  api.put<{ message: string }>(`/client/${id}`, body);

export const deactivateClient = (id: number) =>
  api.delete<{ message: string }>(`/client/${id}`);

export const reactivateClient = (id: number) =>
  api.post<{ message: string }>(`/client/${id}/reactivate`);
