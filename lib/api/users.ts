import { api } from './client';

export type StaffUser = {
  id: number;
  fullName: string;
  email: string;
  roleCode: 'ADMIN' | 'RECRUITER' | 'CANDIDATE';
  mustChangePassword: boolean;
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string;
};

export const userKeys = {
  list: (roleCode: string | null) => ['user', { roleCode }] as const,
};

export const listUsers = (roleCode?: string | null) =>
  api.get<StaffUser[]>(`/user${roleCode ? `?roleCode=${roleCode}` : ''}`);

/**
 * La contraseña generada nunca vuelve en la respuesta: viaja por correo. Mientras el envío no
 * esté conectado, un alta deja a la persona sin poder entrar — la pantalla lo dice.
 */
export const createUser = (body: { fullName: string; email: string; roleCode: string }) =>
  api.post<{ id: number; message: string }>('/user', body);

export const updateUser = (
  id: number,
  body: { fullName: string; email: string; roleCode?: string | null },
) => api.put<{ message: string }>(`/user/${id}`, body);

export const deactivateUser = (id: number) => api.delete<{ message: string }>(`/user/${id}`);

export const resetUserPassword = (id: number) =>
  api.post<{ message: string }>(`/user/${id}/reset-password`);

export const roleLabels: Record<string, string> = {
  ADMIN: 'Administradora',
  RECRUITER: 'Reclutadora',
  CANDIDATE: 'Candidato',
};
