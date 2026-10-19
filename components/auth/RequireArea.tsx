'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ErrorNote } from '@/components/ui/Ui';
import { isPrintExport } from '@/lib/auth/exportMode';
import { usePermissions } from '@/lib/auth/permissions';
import { homeFor, isCandidate, isStaff, useSession } from '@/lib/auth/session';
import styles from './guards.module.css';
import { SheetUnavailable } from './SheetUnavailable';

export type Area = 'staff' | 'candidate';

/**
 * Keeps a page from rendering for someone it is not for.
 *
 * This is navigation, not access control — every endpoint behind these pages checks the caller's
 * token again. What it prevents is a recruiter's screen flashing on a candidate's phone before
 * the first request comes back empty.
 *
 * El rol decide sólo el área: candidato o equipo. Dentro del área del equipo manda el permiso (ver
 * `RequirePermission`), y por eso esta guardia espera a tenerlos antes de dibujar nada: la barra
 * lateral y cada botón dependen de ellos, y dibujarlos antes haría aparecer y desaparecer enlaces.
 */
export function RequireArea({ area, children }: { area: Area; children: ReactNode }) {
  const { user, loading } = useSession();
  const permissions = usePermissions();
  const router = useRouter();
  const pathname = usePathname();

  const allowed = user !== null && (area === 'staff' ? isStaff(user.role) : isCandidate(user.role));

  useEffect(() => {
    if (loading) return;

    if (!user) {
      // Remember where they were headed so the login can put them back there.
      const next = pathname && pathname !== '/' ? `?next=${encodeURIComponent(pathname)}` : '';
      router.replace(`/ingresar${next}`);
      return;
    }

    // A generated password expires in 72 hours and everything else is blocked until it changes —
    // the API enforces this with a policy, so sending them anywhere else would only produce 403s.
    if (user.mustChangePassword && pathname !== '/cambiar-contrasena') {
      router.replace('/cambiar-contrasena');
      return;
    }

    if (!allowed) router.replace(homeFor(user.role));
  }, [loading, user, allowed, pathname, router]);

  if (loading || !allowed || user?.mustChangePassword) return <PageLoading />;

  if (area === 'staff' && !permissions.ready) {
    // Sin permisos no hay qué dibujar: mostrar el área entera "por las dudas" sería prometer lo
    // que la API va a rechazar, y esconderla entera sería decirle que no tiene acceso a nada.
    if (permissions.failed && isPrintExport()) return <SheetUnavailable />;

    return permissions.failed ? (
      <div className={styles.failure}>
        <ErrorNote onRetry={permissions.retry}>
          No se pudo confirmar a qué tenés acceso. Revisá tu conexión e intentá de nuevo.
        </ErrorNote>
      </div>
    ) : (
      <PageLoading />
    );
  }

  return <>{children}</>;
}

export function PageLoading() {
  return (
    <div role="status" aria-live="polite" className={styles.loading}>
      Cargando…
    </div>
  );
}
