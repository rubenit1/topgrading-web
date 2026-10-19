'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ensureFreshToken, setAccessToken, setRefreshHandler } from '@/lib/api/client';
import * as auth from '@/lib/api/auth';
import type { RoleCode, Session } from '@/lib/api/auth';
import { isPrintExport } from './exportMode';
import { authKeys } from './keys';

export type SessionUser = {
  id?: number;
  fullName: string;
  role: RoleCode;
  mustChangePassword: boolean;
};

function parseUserId(token: string): number | undefined {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return undefined;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    const rawId = payload.nameid ?? payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'] ?? payload.sub;
    return rawId ? Number(rawId) : undefined;
  } catch {
    return undefined;
  }
}

type SessionState = {
  user: SessionUser | null;
  /** True until the silent refresh on load has answered. Guards must wait for it. */
  loading: boolean;
  signIn: (email: string, password: string) => Promise<SessionUser>;
  signOut: () => Promise<void>;
  clearPasswordChangeRequirement: () => void;
};

const SessionContext = createContext<SessionState | null>(null);

/**
 * Holds who is signed in and keeps the access token alive.
 *
 * These guards are for the user's benefit, not for security: everything they protect is enforced
 * again by the API on every request. A client-side check decides what to render; it never decides
 * what someone is allowed to have.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  /** When the current access token dies. Drives the renewal below. */
  const [expiresAt, setExpiresAt] = useState<number | null>(null);

  const adopt = useCallback((session: Session): SessionUser => {
    setAccessToken(session.accessToken);
    setExpiresAt(Date.now() + session.expiresInSeconds * 1000);

    const next: SessionUser = {
      id: parseUserId(session.accessToken),
      fullName: session.fullName,
      role: session.role,
      mustChangePassword: session.mustChangePassword,
    };
    setUser(next);
    // Si entró otra persona sin pasar por "Salir" (la sesión anterior venció en esta pestaña), los
    // permisos guardados de la anterior se tiran: no son de nadie que esté aquí.
    const current = authKeys.me(next.id);
    queryClient.removeQueries({
      queryKey: authKeys.meAll,
      predicate: (query) => query.queryKey[2] !== current[2],
    });
    // Cada login y cada refresh vuelven a preguntar qué puede hacer: entre un token y el siguiente
    // la Admin pudo haberle quitado o dado un permiso en Usuarios, y el token no lo dice.
    void queryClient.invalidateQueries({ queryKey: authKeys.meAll });
    return next;
  }, [queryClient]);

  const drop = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setExpiresAt(null);
    // Que la próxima persona en esta máquina no herede, ni por un instante, lo que veía la anterior.
    queryClient.removeQueries({ queryKey: authKeys.meAll });
  }, [queryClient]);

  /**
   * Renew a minute before expiry rather than waiting for a 401. The retry on 401 is the safety
   * net; leaning on it would make one request in every session visibly slower.
   *
   * An effect keyed on the expiry rather than a timer set inside adopt: a timer created in a
   * function that is recreated every render captures whichever adopt existed when it was
   * scheduled, and that stale closure is the kind of bug that only shows up an hour in.
   */
  useEffect(() => {
    if (expiresAt === null) return;

    const delay = Math.max(expiresAt - Date.now() - 60_000, 30_000);
    // Through the shared lane, never `auth.refresh()` directly: a laptop waking from sleep fires
    // this timer and a window-focus refetch at the same instant, and two rotations of the same
    // cookie are what the API reads as a stolen token.
    const timer = setTimeout(() => {
      void ensureFreshToken();
    }, delay);

    return () => clearTimeout(timer);
  }, [expiresAt, adopt, drop]);

  // The token only ever lives in memory, so a reload starts with nothing. The refresh cookie is
  // what carries the session across it.
  useEffect(() => {
    let cancelled = false;

    // Impresión en servidor: el navegador headless inyecta el token de quien pidió el PDF antes
    // de que cargue la página. En ese modo no se refresca nada — rotar la cookie aquí dejaría a
    // la reclutadora con un token viejo y la API leería su siguiente refresh como robo.
    const injected = (window as unknown as Record<string, unknown>).__EXPORT_ACCESS_TOKEN__;

    if (isPrintExport() && typeof injected === 'string') {
      setAccessToken(injected);
      setUser({ fullName: '', role: 'RECRUITER', mustChangePassword: false });
      setLoading(false);
      return;
    }

    setRefreshHandler(async () => {
      try {
        const session = await auth.refresh();
        if (!cancelled) adopt(session);
        return { accessToken: session.accessToken };
      } catch {
        if (!cancelled) drop();
        return null;
      }
    });

    // Also through the lane: opening the printable sheet in a second tab mounts another provider,
    // and both would rotate the same cookie on mount.
    ensureFreshToken()
      .catch(() => {
        // No session yet. Not an error: this is what a first visit looks like.
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      setRefreshHandler(null);
    };
  }, [adopt, drop]);

  const signIn = useCallback(
    async (email: string, password: string) => adopt(await auth.login(email, password)),
    [adopt],
  );

  const signOut = useCallback(async () => {
    // The server call revokes the refresh family; the local state goes either way, so a network
    // failure cannot leave someone looking signed in on a shared machine.
    await auth.logout().catch(() => undefined);
    drop();
  }, [drop]);

  const clearPasswordChangeRequirement = useCallback(() => {
    setUser((current) => (current ? { ...current, mustChangePassword: false } : current));
  }, []);

  const value = useMemo(
    () => ({ user, loading, signIn, signOut, clearPasswordChangeRequirement }),
    [user, loading, signIn, signOut, clearPasswordChangeRequirement],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used inside SessionProvider');
  return context;
}

/**
 * El rol sólo separa dos áreas: la del candidato y la del equipo. Qué ve cada quien dentro del área
 * del equipo lo deciden sus permisos (ver `lib/auth/permissions.ts`), nunca el rol: la Admin puede
 * darle o quitarle permisos a una persona sin cambiarle el rol.
 */
export const isStaff = (role: RoleCode) => role === 'ADMIN' || role === 'RECRUITER';
export const isCandidate = (role: RoleCode) => role === 'CANDIDATE';

/** Where each role belongs when it lands on a page that is not theirs. */
export function homeFor(role: RoleCode): string {
  return isCandidate(role) ? '/formulario' : '/';
}
