import { api } from './client';

/** The person. Persists across processes; the DPI is what makes a returning candidate the same one. */
export type Candidate = {
  id: number;
  nationalId: string;
  fullName: string;
  email: string;
  applicationCount: number;
  /** Processes still open for them to fill in. */
  openCount: number;
  lastActivityAt: string | null;
  active: boolean;
};

export type EnrolResult = {
  candidateId: number;
  applicationId: number;
  /** False for a returning candidate: they keep the account and password they already have. */
  credentialsSent: boolean;
  message: string;
};

export const candidateKeys = {
  search: (term: string) => ['candidate', 'search', term] as const,
  one: (id: number) => ['candidate', id] as const,
  processes: (id: number) => ['candidate', id, 'applications'] as const,
};

/** Los procesos de una persona. Persiste entre vacantes; cada proceso arranca de cero. */
export const listCandidateApplications = (candidateId: number) =>
  api.get<import('./application').Application[]>(
    `/application?candidateId=${candidateId}&pageSize=100`,
  );

export function searchCandidates(term: string) {
  const query = new URLSearchParams({ pageSize: '50' });
  if (term.trim()) query.set('search', term.trim());

  return api.get<Candidate[]>(`/candidate?${query}`);
}

export const getCandidate = (id: number) => api.get<Candidate>(`/candidate/${id}`);

export const enrolCandidate = (body: {
  nationalId: string;
  fullName: string;
  email: string;
  vacancyId: number;
}) => api.post<EnrolResult>('/candidate/enrol', body);

export const resendCredentials = (candidateId: number) =>
  api.post<{ message: string }>(`/candidate/${candidateId}/resend-credentials`);

export const updateCandidateContact = (id: number, body: { fullName: string; email: string }) =>
  api.put<{ message: string }>(`/candidate/${id}/contact`, body);

export const changeApplicationStatus = (applicationId: number, statusCode: string) =>
  api.put<{ message: string }>(`/application/${applicationId}/status`, { statusCode });

export type CreateCandidateResult = {
  candidateId: number;
  credentialsSent: boolean;
  message: string;
};

export const createCandidate = (body: {
  nationalId: string;
  fullName: string;
  email: string;
}) => api.post<CreateCandidateResult>('/candidate/create', body);
