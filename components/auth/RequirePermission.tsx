'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { isPrintExport } from '@/lib/auth/exportMode';
import type { PermCode } from '@/lib/auth/perm';
import { usePermissions } from '@/lib/auth/permissions';
import { homeFor, useSession } from '@/lib/auth/session';
import { PageLoading } from './RequireArea';
import { SheetUnavailable } from './SheetUnavailable';

/**
 * Una pantalla del área del equipo que sólo tiene sentido con ciertos permisos: los de los
 * endpoints que necesita para mostrarse. Si falta alguno, la persona vuelve a su inicio, igual que
 * cuando entra a un área que no es la suya; quedarse mostraría una pantalla que sólo produce 403.
 *
 * Va siempre dentro de `RequireArea area="staff"`, que ya resolvió la sesión y los permisos. El
 * inicio del equipo (el tablero) no lleva esta guardia: si la llevara, alguien sin ese permiso
 * rebotaría para siempre.
 */
export function RequirePermission({
  perm,
  children,
}: {
  /** Todos los que la pantalla necesita para mostrarse. */
  perm: PermCode | readonly PermCode[];
  children: ReactNode;
}) {
  const { user } = useSession();
  const { ready, can } = usePermissions();
  const router = useRouter();

  const needed: readonly PermCode[] = typeof perm === 'string' ? [perm] : perm;
  const allowed = ready && needed.every(can);

  // Imprimiendo en el servidor no hay a dónde volver: se avisa al impresor con el marcador de error.
  const exporting = isPrintExport();

  useEffect(() => {
    if (ready && !allowed && user && !exporting) router.replace(homeFor(user.role));
  }, [ready, allowed, user, router, exporting]);

  if (ready && !allowed && exporting) return <SheetUnavailable />;
  if (!allowed) return <PageLoading />;

  return <>{children}</>;
}
