import { api } from './client';
import type { CatalogItem } from './snapshot';

/** One process the candidate takes part in. Usually one; a returning candidate may have more. */
export type MyApplication = {
  applicationId: number;
  vacancyId: number;
  positionName: string;
  clientName: string;
  statusCode: string;
  submittedAt: string | null;
  /** False once submitted: the wizard turns read-only. */
  writable: boolean;
};

export type FormEducation = {
  id: number | null;
  educationLevelId: number;
  levelName: string;
  required: boolean;
  /** Del catálogo. Excluyente con `institution` en los niveles universitarios. */
  universityId: number | null;
  universityName: string | null;
  /** Texto libre: siempre en Diversificado (los colegios no tienen catálogo), y en "Otra". */
  institution: string | null;
  programName: string | null;
  educationStatusId: number | null;
  statusName: string | null;
  needsTerm: boolean | null;
  /** 'S' semestre | 'T' trimestre. Va con termNumber: o los dos, o ninguno. */
  termRegime: string | null;
  termNumber: number | null;
};

export type FormJob = {
  id: number;
  sortOrder: number;
  companyName: string;
  positionName: string;
  startDate: string;
  endDate: string | null;
  monthlySalary: number;
  leavingReasonCode: string;
  supervisorRatingCode: string;
  supervisorName: string;
  supervisorTitle: string;
  supervisorPhone: string | null;
  supervisorEmail: string | null;
};

export type TermsVersion = {
  id: number;
  version: string;
  title: string;
  body: string;
  publishedAt: string;
};

/**
 * Everything the candidate has answered, plus what still blocks sending it. The blockers are
 * computed by the server so nothing is discovered only after pressing the button.
 */
export type FormReview = {
  education: FormEducation[];
  jobs: FormJob[];
  salaryExpectation: number | null;
  hasPhoto: boolean;
  photoUrl?: string | null;
  consentGiven: boolean;
  termsAccepted: boolean;
  termsVersion: string | null;
  blockers: string[];
  canSubmit: boolean;
};

export type SaveJobBody = {
  companyName: string;
  positionName: string;
  startDate: string;
  endDate: string | null;
  monthlySalary: number;
  leavingReasonCode: string;
  supervisorRatingCode: string;
  supervisorName: string;
  supervisorTitle: string;
  supervisorPhone: string | null;
  supervisorEmail: string | null;
};

export const formKeys = {
  applications: ['form', 'applications'] as const,
  review: (applicationId: number) => ['form', applicationId] as const,
  terms: ['form', 'terms'] as const,
  catalog: (name: string) => ['catalog', name] as const,
};

export const getMyApplications = () => api.get<MyApplication[]>('/form/applications');

export const getReview = (applicationId: number) => api.get<FormReview>(`/form/${applicationId}`);

export const getCurrentTerms = () => api.get<TermsVersion>('/form/terms/current');

export type SaveEducationBody = {
  educationLevelId: number;
  /** Uno de los dos, nunca ambos: universidad del catálogo, o institución escrita a mano. */
  universityId: number | null;
  institution: string | null;
  programName: string;
  educationStatusId: number | null;
  termRegime: string | null;
  termNumber: number | null;
};

export const saveEducation = (applicationId: number, body: SaveEducationBody) =>
  api.put<{ message: string }>(`/form/${applicationId}/education`, body);

export const clearEducation = (applicationId: number, levelId: number) =>
  api.delete<{ message: string }>(`/form/${applicationId}/education/${levelId}`);

/** Idempotent by design: saving the same page twice leaves the same row. */
export const saveJob = (applicationId: number, sortOrder: number, body: SaveJobBody) =>
  api.put<{ message: string }>(`/form/${applicationId}/jobs/${sortOrder}`, body);

export const deleteJob = (applicationId: number, sortOrder: number) =>
  api.delete<{ message: string }>(`/form/${applicationId}/jobs/${sortOrder}`);

export const saveSalaryExpectation = (
  applicationId: number,
  body: { salaryExpectation: number | null },
) => api.put<{ message: string }>(`/form/${applicationId}/salary-expectation`, body);

export const acceptConsent = (applicationId: number, body?: { termsVersionId?: number }) =>
  api.post<{ message: string }>(`/form/${applicationId}/consent`, body);

export const uploadPhoto = (applicationId: number, file: File) => {
  const data = new FormData();
  data.append('file', file);
  return api.put<{ message: string; photoUrl?: string }>(`/form/${applicationId}/photo`, data);
};

export const deletePhoto = (applicationId: number) =>
  api.delete<{ message: string }>(`/form/${applicationId}/photo`);

export const formPhotoUrl = (applicationId: number, token?: string | null) =>
  token ? `/api/form/${applicationId}/photo?token=${encodeURIComponent(token)}` : `/api/form/${applicationId}/photo`;

export const submitForm = (applicationId: number) =>
  api.post<{ message: string }>(`/form/${applicationId}/submit`);

export const getFormCatalog = (name: string) => api.get<CatalogItem[]>(`/catalog/${name}`);


