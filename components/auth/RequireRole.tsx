'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useSession, homeFor } from '@/lib/auth/session';
import type { RoleCode } from '@/lib/api/auth';

/**
 * Keeps a page from rendering for someone it is not for.
 *
 * This is navigation, not access control — every endpoint behind these pages checks the caller's
 * token again. What it prevents is a recruiter's screen flashing on a candidate's phone before
 * the first request comes back empty.
 */
export function RequireRole({
  allow,
  children,
}: {
  allow: readonly RoleCode[];
  children: ReactNode;
}) {
  const { user, loading } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  const allowed = user !== null && allow.includes(user.role);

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

  return <>{children}</>;
}

export function PageLoading() {
  return (
    <div role="status" aria-live="polite" style={{ padding: '3rem', textAlign: 'center' }}>
      Cargando…
    </div>
  );
}
