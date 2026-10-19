'use client';

import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as auth from '@/lib/api/auth';
import { authKeys } from './keys';
import type { PermCode } from './perm';
import { isStaff, useSession } from './session';

/**
 * Cuánto se confía en la última respuesta de `/auth/me`. El mismo minuto que la API guarda los
 * permisos en caché: preguntar más seguido devolvería lo mismo.
 */
const PERMISSIONS_STALE_MS = 60_000;

export type Permissions = {
  /** Falso mientras no llegó la primera respuesta. Hasta entonces no se muestra ni se oculta nada. */
  ready: boolean;
  /** No hubo respuesta y no hay ninguna anterior que usar. */
  failed: boolean;
  retry: () => void;
  can: (code: PermCode) => boolean;
};

/**
 * Los permisos efectivos de quien está dentro, tal como los ve la API.
 *
 * Ocultar un control es cortesía, no protección: la API vuelve a comprobar el permiso en cada
 * petición. Lo que se busca acá es que la pantalla ofrezca exactamente lo que la API va a aceptar,
 * ni un botón que termine en 403 ni una pantalla escondida a quien sí puede usarla.
 *
 * Al volver a la pestaña se pregunta de nuevo: la Admin pudo cambiarle los permisos mientras tanto.
 * Mientras se vuelve a preguntar se sigue usando la respuesta anterior, así que nada parpadea.
 */
export function usePermissions(): Permissions {
  const { user } = useSession();

  const me = useQuery({
    queryKey: authKeys.me(user?.id),
    queryFn: auth.me,
    // El candidato no tiene permisos que consultar: su área la decide el rol. Con la contraseña
    // vencida la API bloquea todo menos el cambio, y la guardia ya lo manda ahí.
    enabled: user !== null && isStaff(user.role) && !user.mustChangePassword,
    staleTime: PERMISSIONS_STALE_MS,
    refetchOnWindowFocus: 'always',
  });

  const granted = useMemo(() => new Set(me.data?.permissions ?? []), [me.data]);
  const can = useCallback((code: PermCode) => granted.has(code), [granted]);
  const { refetch } = me;
  const retry = useCallback(() => void refetch(), [refetch]);

  return {
    ready: me.data !== undefined,
    failed: me.isError && me.data === undefined,
    retry,
    can,
  };
}

/** `can(Perm.x)`: si la API le aceptaría a esta persona lo que hace ese control. */
export function useCan(): (code: PermCode) => boolean {
  return usePermissions().can;
}
