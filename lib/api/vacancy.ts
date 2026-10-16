import { api } from './client';

export type Vacancy = {
  id: number;
  clientId: number;
  clientName: string;
  positionName: string;
  /** Null desde V022: las vacantes nuevas se crean eligiendo competencias, sin plantilla. */
  positionTemplateId: number | null;
  templateName: string | null;
  recruiterId: number;
  recruiterName: string;
  competencyCount: number;
  applicationCount: number;
  open: boolean;
  active: boolean;
  createdAt: string;
  clientActive: boolean;
  /** Comercial, no funcional: nunca llega al candidato ni al cliente (ver VACANCY_READ). */
  salaryMin: number;
  salaryMax: number;
  closeReasonId: number | null;
  closeReasonName: string | null;
  finalSalary: number | null;
};

/** Un motivo de cierre del catálogo `VACANCY_CLOSE_REASON`. */
export type VacancyCloseReason = { id: number; name: string; requiresSalary: boolean };

export type VacancyCompetency = {
  competencyId: number;
  number: number;
  name: string;
  categoryName: string;
  /** Already scored: removing it would destroy an evaluation the recruiter already recorded. */
  scored: boolean;
};

export type CultureQuestion = { id: number; questionText: string; sortOrder: number; frozen: boolean };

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

/** Lo que devuelve `/user/recruiters`: lo justo para poblar un desplegable de asignación. */
export type StaffOption = { id: number; fullName: string };

export const vacancyKeys = {
  list: (open: boolean | null, clientId: number | null) => ['vacancy', { open, clientId }] as const,
  one: (id: number) => ['vacancy', id] as const,
  competencies: (id: number) => ['vacancy', id, 'competencies'] as const,
  cultureQuestions: (id: number) => ['vacancy', id, 'culturequestions'] as const,
  closeReasons: ['catalog', 'VACANCY_CLOSE_REASON'] as const,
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
  /**
   * Lo que evalúa la vacante, elegido al crearla. Es el mismo conjunto que después se edita con
   * `setVacancyCompetencies`. La API todavía acepta `positionTemplateId` en su lugar, pero la
   * interfaz ya no lo ofrece.
   */
  competencyIds: number[];
  recruiterId: number;
  /** Se pide al crear y no cambia después, mismo tratamiento que el cliente. */
  salaryMin: number;
  salaryMax: number;
}) => api.post<{ id: number; message: string }>('/vacancy', body);

/**
 * Abrir no pide nada: `closeReasonId`/`finalSalary` se ignoran y el servidor limpia ambos. Cerrar
 * exige `closeReasonId`; si ese motivo tiene `requiresSalary`, exige además `finalSalary` — y lo
 * rechaza si el motivo no lo pide (`fn_crud_vacancy`, opción O).
 */
export const setVacancyOpen = (
  id: number,
  open: boolean,
  closeReasonId?: number,
  finalSalary?: number,
) => api.put<{ message: string }>(`/vacancy/${id}/open`, { open, closeReasonId, finalSalary });

type CatalogItem = { code: string; name: string; extra: string | null; sortOrder: number | null };

/** El catálogo nunca llega al candidato: vive detrás de `StaffOnly` en `CatalogController`. */
export const listVacancyCloseReasons = () =>
  api.get<CatalogItem[]>('/catalog/VACANCY_CLOSE_REASON').then((items) =>
    items
      .map((item): VacancyCloseReason => ({
        id: Number(item.code),
        name: item.name,
        requiresSalary: item.extra === 'true',
      }))
      .sort((a, b) => a.id - b.id),
  );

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

/**
 * `/user/recruiters`, no `/user`: el endpoint dedicado filtra por rol RECRUITER y por cuenta
 * activa, y proyecta solo id y nombre. Con el listado general el desplegable ofrecía además
 * administradores y cuentas dadas de baja, así que una persona con una cuenta vieja desactivada
 * aparecía dos veces para elegir y el menú de Usuarios no lo reflejaba.
 */
export const listRecruiters = () => api.get<StaffOption[]>('/user/recruiters');
