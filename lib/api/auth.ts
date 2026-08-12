import { api } from './client';

export type RoleCode = 'ADMIN' | 'RECRUITER' | 'CANDIDATE';

/**
 * What `/auth/login` and `/auth/refresh` answer. The refresh token is deliberately absent: it
 * travels as an `HttpOnly` cookie the API sets and reads, out of reach of this code.
 */
export type Session = {
  accessToken: string;
  expiresInSeconds: number;
  fullName: string;
  role: RoleCode;
  mustChangePassword: boolean;
};

export function login(email: string, password: string): Promise<Session> {
  return api.post<Session>('/auth/login', { email, password });
}

export function refresh(): Promise<Session> {
  return api.post<Session>('/auth/refresh');
}

export function logout(): Promise<void> {
  return api.post<void>('/auth/logout');
}

/** Every session is revoked by design, so the caller must send the user back to the login. */
export function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  return api.post<void>('/auth/change-password', { currentPassword, newPassword });
}

/** Always resolves: answering differently for an unknown address would turn this into an oracle. */
export function forgotPassword(email: string): Promise<void> {
  return api.post<void>('/auth/forgot-password', { email });
}

export function resetPassword(token: string, newPassword: string): Promise<void> {
  return api.post<void>('/auth/reset-password', { token, newPassword });
}
