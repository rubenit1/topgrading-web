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
  permissions: (userId: number) => ['user', userId, 'permissions'] as const,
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

export type PermissionMatrixItem = {
  permissionId: number;
  code: string;
  name: string;
  description: string | null;
  category: string;
  sortOrder: number;
  fromRole: boolean;
  grantedOverride: boolean | null;
  effective: boolean;
};

export type SavePermissionOverride = {
  permissionId: number;
  granted: boolean | null;
};

export const getUserPermissions = (userId: number) =>
  api.get<PermissionMatrixItem[]>(`/user/${userId}/permissions`);

export const saveUserPermissions = (userId: number, overrides: SavePermissionOverride[]) =>
  api.put<{ message: string }>(`/user/${userId}/permissions`, { overrides });

export const roleLabels: Record<string, string> = {
  ADMIN: 'Admin',
  RECRUITER: 'Reclutadora',
  CANDIDATE: 'Candidato',
};
