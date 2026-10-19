import React from 'react';
import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import * as authApi from '@/lib/api/auth';
import type { RoleCode } from '@/lib/api/auth';
import { Perm, type PermCode } from '@/lib/auth/perm';
import * as sessionModule from '@/lib/auth/session';
import { RequireArea } from '@/components/auth/RequireArea';
import { authKeys } from '@/lib/auth/keys';

/**
 * Lo que trae cada rol por defecto, según el sembrado de la API (V015 y V016). Sólo para armar
 * casos de prueba legibles: lo que la pantalla decide sale de la lista que devuelve `/auth/me`,
 * y cada prueba puede quitarle o agregarle permisos como lo haría la Admin en Usuarios.
 */
export const ADMIN_PERMISSIONS: readonly PermCode[] = Object.values(Perm);

export const RECRUITER_PERMISSIONS: readonly PermCode[] = ADMIN_PERMISSIONS.filter(
  (code) =>
    ![
      Perm.userRead,
      Perm.userManage,
      Perm.permissionManage,
      Perm.catalogManage,
      Perm.vacancyDelete,
    ].includes(code as never),
);

export function without(base: readonly PermCode[], ...removed: PermCode[]): PermCode[] {
  return base.filter((code) => !removed.includes(code));
}

/**
 * Una sesión del equipo con exactamente estos permisos. Mockea `useSession` (quién entró) y
 * `GET /auth/me` (qué puede hacer): las pantallas deciden por lo segundo.
 */
export function signInWith(
  permissions: readonly PermCode[] | string[],
  { role = 'RECRUITER', id = 1, fullName = 'Prueba Reclutadora' }: { role?: RoleCode; id?: number; fullName?: string } = {},
) {
  const signOut = vi.fn();

  vi.spyOn(sessionModule, 'useSession').mockReturnValue({
    user: { id, fullName, role, mustChangePassword: false },
    loading: false,
    signIn: vi.fn(),
    signOut,
    clearPasswordChangeRequirement: vi.fn(),
  });

  const me = vi.spyOn(authApi, 'me').mockResolvedValue({
    fullName,
    role,
    mustChangePassword: false,
    permissions: [...permissions],
  });

  return { me, signOut };
}

export function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return { queryClient, ...render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>) };
}

/**
 * Como la monta la aplicación: dentro de la guardia del área del equipo, que no dibuja nada hasta
 * tener los permisos. Así una prueba que afirma que un botón NO está no pasa sólo porque
 * `/auth/me` todavía no contestó.
 */
export function renderInStaffArea(ui: React.ReactElement) {
  return renderWithClient(<RequireArea area="staff">{ui}</RequireArea>);
}

/**
 * Para pruebas que no tratan de permisos: deja la respuesta de `/auth/me` ya cargada en el cliente,
 * como queda en la aplicación después de que la guardia del área la esperó. La pantalla dibuja de
 * una vez, sin pasar por el "cargando" de la guardia.
 */
export function seedPermissions(
  queryClient: QueryClient,
  permissions: readonly PermCode[],
  { role = 'RECRUITER', id = 1, fullName = 'Prueba Reclutadora' }: { role?: RoleCode; id?: number; fullName?: string } = {},
) {
  const session = signInWith(permissions, { role, id, fullName });
  queryClient.setQueryData(authKeys.me(id), {
    fullName,
    role,
    mustChangePassword: false,
    permissions: [...permissions],
  });
  return session;
}
