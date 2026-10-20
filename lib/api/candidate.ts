import { api } from './client';

/** The person. Persists across processes; the DPI is what makes a returning candidate the same one. */
export type Candidate = {
  id: number;
  /** El documento completo. Sólo lo devuelve la lectura individual, que queda auditada. */
  nationalId: string;
  fullName: string;
  email: string;
  applicationCount: number;
  /** Processes still open for them to fill in. */
  openCount: number;
  lastActivityAt: string | null;
  active: boolean;
};

/**
 * Una fila del listado. Trae **sólo los últimos cuatro dígitos** del DPI, lo justo para distinguir
 * a dos personas de nombre parecido: un listado paginado con documentos completos entregaría el de
 * todo el banco de una sola llamada. Es un tipo aparte de `Candidate` a propósito, para que no se
 * pueda pintar por descuido como si fuera el documento entero.
 */
export type CandidateListItem = Omit<Candidate, 'nationalId'> & {
  nationalIdLast4: string;
};

export type EnrolResult = {
  candidateId: number;
  applicationId: number;
  /** Si se creó la persona tipeada. Falso: el DPI ya era de alguien y se la inscribió a ella. */
  isNewPerson: boolean;
  /** El nombre guardado de quien quedó inscrito, que no es el tipeado si la persona ya existía. */
  fullName: string;
  /**
   * Si se generó una contraseña: persona nueva, o una existente que nunca entró y cuya temporal
   * venció. Una persona que ya entraba conserva la suya y esto es falso.
   */
  credentialsIssued: boolean;
  /** Si el correo con esa contraseña salió de verdad. Generada y no enviada pide un reenvío. */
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

// El parámetro se llama `q` porque así lo liga el controller (CandidateController.Search). Se
// llamó `search` durante un tiempo y el binder de ASP.NET simplemente no encontraba nada que ligar:
// el término se perdía en el camino y la búsqueda devolvía los primeros 50 del banco escribiera lo
// que escribiera la reclutadora, sin error en ningún lado. Los tests de integración no lo veían
// porque arman la URL a mano con el nombre correcto en vez de llamar a esta función.
export function searchCandidates(term: string) {
  const query = new URLSearchParams({ pageSize: '50' });
  if (term.trim()) query.set('q', term.trim());

  return api.get<CandidateListItem[]>(`/candidate?${query}`);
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
