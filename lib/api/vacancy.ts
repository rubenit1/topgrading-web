import { api } from './client';

export type Vacancy = {
  id: number;
  clientId: number;
  clientName: string;
  positionName: string;
  positionTemplateId: number;
  templateName: string;
  recruiterId: number;
  recruiterName: string;
  competencyCount: number;
  applicationCount: number;
  open: boolean;
  active: boolean;
  createdAt: string;
  clientActive: boolean;
};

export type VacancyCompetency = {
  competencyId: number;
  number: number;
  name: string;
  categoryName: string;
  /** Already scored: removing it would destroy an evaluation the recruiter already recorded. */
  scored: boolean;
};

export type CultureQuestion = { id: number; questionText: string; sortOrder: number; frozen?: boolean };

export type Client = {
  id: number;
  name: string;
  contactName?: string | null;
  contactPhone1?: string | null;
  contactPhone2?: string | null;
  email?: string | null;
  nit?: string | null;
  vacancyCount: number;
  openCount: number;
  active: boolean;
  createdAt: string;
  totalCount?: number;
};

export type PositionTemplate = { id: number; code: string; name: string; competencyCount: number };

export type StaffUser = { id: number; fullName: string; email: string; roleCode: string; active: boolean };

export const vacancyKeys = {
  list: (open: boolean | null, clientId: number | null) => ['vacancy', { open, clientId }] as const,
  one: (id: number) => ['vacancy', id] as const,
  competencies: (id: number) => ['vacancy', id, 'competencies'] as const,
  cultureQuestions: (id: number) => ['vacancy', id, 'culturequestions'] as const,
  clients: ['client'] as const,
  templates: ['position-template'] as const,
  recruiters: ['user', 'staff'] as const,
};

export function listVacancies(params: { open?: boolean | null; clientId?: number | null } = {}) {
  const query = new URLSearchParams({ pageSize: '100' });
  if (params.open != null) query.set('open', String(params.open));
  if (params.clientId != null) query.set('clientId', String(params.clientId));

  return api.get<Vacancy[]>(`/vacancy?${query}`);
}

export const getVacancy = (id: number) => api.get<Vacancy>(`/vacancy/${id}`);

export const createVacancy = (body: {
  clientId: number;
  positionName: string;
  positionTemplateId: number;
  recruiterId: number;
}) => api.post<{ id: number; message: string }>('/vacancy', body);

export const setVacancyOpen = (id: number, open: boolean) =>
  api.put<{ message: string }>(`/vacancy/${id}/open`, { open });

export const getVacancyCompetencies = (id: number) =>
  api.get<VacancyCompetency[]>(`/vacancy/${id}/competencies`);

/**
 * Replaces the whole set. At least one is required and a competency that already carries a score
 * cannot be dropped (`42201`).
 *
 * El negocio no puso tope de cantidad, pero el DTO sí: `SetVacancyCompetenciesDto` lleva
 * `MaxLength(60)` y el catálogo son ~50, así que hoy no se alcanza. Si el catálogo creciera, ese
 * límite responde 400 y esta pantalla lo mostraría como fallo genérico.
 */
export const setVacancyCompetencies = (id: number, competencyIds: number[]) =>
  api.put<{ message: string }>(`/vacancy/${id}/competencies`, { competencyIds });

export const getCultureQuestions = (id: number) =>
  api.get<CultureQuestion[]>(`/vacancy/${id}/culturequestions`);

export const setCultureQuestions = (id: number, questions: string[]) =>
  api.put<{ message: string }>(`/vacancy/${id}/culturequestions`, { questions });

export const listClients = () => api.get<Client[]>('/client?pageSize=100');

export const createClient = (name: string) => api.post<{ id: number; message: string }>('/client', { name });

export const listTemplates = () => api.get<PositionTemplate[]>('/positiontemplate');

export const listRecruiters = () => api.get<StaffUser[]>('/user?pageSize=100');
