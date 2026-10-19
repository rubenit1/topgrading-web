// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider, focusManager, useQuery } from '@tanstack/react-query';
import { createQueryClient } from '@/components/providers/Providers';
import { ApiError } from '@/lib/api/problem';
import { RequireArea } from '@/components/auth/RequireArea';
import { RequirePermission } from '@/components/auth/RequirePermission';
import SheetLayout from '@/app/hoja/[id]/layout';
import ReportSheetLayout from '@/app/hoja/reporte/layout';
import * as authApi from '@/lib/api/auth';
import { ensureFreshToken } from '@/lib/api/client';
import { Perm } from './perm';
import { useCan } from './permissions';
import { SessionProvider, useSession } from './session';
import { authKeys } from './keys';
import { signInWith, renderWithClient } from '@/test/session';

const replace = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace }),
  usePathname: () => '/catalogos',
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  replace.mockReset();
});

function Probe() {
  const can = useCan();
  return <p>{can(Perm.clientManage) ? 'puede crear empresas' : 'no puede crear empresas'}</p>;
}

describe('Guardia del área del equipo', () => {
  it('no dibuja nada mientras /auth/me no contesta', async () => {
    signInWith([Perm.clientManage]).me.mockReturnValue(new Promise(() => undefined));

    renderWithClient(
      <RequireArea area="staff">
        <Probe />
      </RequireArea>,
    );

    expect(screen.getByRole('status').textContent).toContain('Cargando');
    expect(screen.queryByText(/crear empresas/)).toBeNull();
  });

  it('dibuja con los permisos que devuelve /auth/me, no con los del rol', async () => {
    // Admin por rol, pero sin CLIENT_MANAGE: manda la lista.
    signInWith([Perm.catalogRead], { role: 'ADMIN' });

    renderWithClient(
      <RequireArea area="staff">
        <Probe />
      </RequireArea>,
    );

    expect(await screen.findByText('no puede crear empresas')).toBeDefined();
  });

  it('si /auth/me falla, lo dice y ofrece reintentar en vez de esconder todo', async () => {
    const { me } = signInWith([Perm.clientManage]);
    me.mockRejectedValueOnce(new Error('sin red'));

    renderWithClient(
      <RequireArea area="staff">
        <Probe />
      </RequireArea>,
    );

    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    expect(screen.getByRole('alert').textContent).toContain('No se pudo confirmar a qué tenés acceso');

    act(() => retry.click());
    expect(await screen.findByText('puede crear empresas')).toBeDefined();
  });
});

describe('RequirePermission', () => {
  it('muestra la pantalla a quien tiene el permiso', async () => {
    signInWith([Perm.catalogRead]);

    renderWithClient(
      <RequireArea area="staff">
        <RequirePermission perm={Perm.catalogRead}>
          <span>catálogo visible</span>
        </RequirePermission>
      </RequireArea>,
    );

    expect(await screen.findByText('catálogo visible')).toBeDefined();
    expect(replace).not.toHaveBeenCalled();
  });

  it('manda al inicio a quien le falta alguno, igual que con un área ajena', async () => {
    const { me } = signInWith([Perm.catalogRead]);

    renderWithClient(
      <RequireArea area="staff">
        <RequirePermission perm={[Perm.catalogRead, Perm.userRead]}>
          <span>usuarios visibles</span>
        </RequirePermission>
      </RequireArea>,
    );

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(me).toHaveBeenCalled();
    expect(screen.queryByText('usuarios visibles')).toBeNull();
  });
});

describe('Cuándo se vuelve a preguntar', () => {
  it('al volver a la pestaña', async () => {
    const { me } = signInWith([Perm.clientManage]);

    renderWithClient(
      <RequireArea area="staff">
        <Probe />
      </RequireArea>,
    );
    await screen.findByText('puede crear empresas');
    expect(me).toHaveBeenCalledTimes(1);

    // La Admin le quitó el permiso mientras estaba en otra pestaña.
    me.mockResolvedValue({ fullName: 'x', role: 'RECRUITER', mustChangePassword: false, permissions: [] });
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    expect(await screen.findByText('no puede crear empresas')).toBeDefined();
    expect(me).toHaveBeenCalledTimes(2);
    focusManager.setFocused(undefined);
  });

  it('después de cada renovación del token', async () => {
    vi.spyOn(authApi, 'refresh').mockResolvedValue({
      accessToken: 'a.b.c',
      expiresInSeconds: 3600,
      fullName: 'Prueba',
      role: 'RECRUITER',
      mustChangePassword: false,
    });
    const me = vi.spyOn(authApi, 'me').mockResolvedValue({
      fullName: 'Prueba',
      role: 'RECRUITER',
      mustChangePassword: false,
      permissions: [Perm.clientManage],
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <RequireArea area="staff">
            <Probe />
          </RequireArea>
        </SessionProvider>
      </QueryClientProvider>,
    );

    await screen.findByText('puede crear empresas');
    expect(me).toHaveBeenCalledTimes(1);

    me.mockResolvedValue({ fullName: 'Prueba', role: 'RECRUITER', mustChangePassword: false, permissions: [] });
    await act(() => ensureFreshToken());

    expect(await screen.findByText('no puede crear empresas')).toBeDefined();
    expect(me).toHaveBeenCalledTimes(2);
  });

  it('un 403 de otro pedido vuelve a preguntar; uno de /auth/me, no', async () => {
    const { me } = signInWith([Perm.clientManage]);
    let attempts = 0;

    function Forbidden() {
      useQuery({
        queryKey: ['client', 'list'],
        queryFn: () => {
          attempts += 1;
          return attempts === 1
            ? Promise.reject(new ApiError(403, 40300, 'Forbidden'))
            : Promise.resolve([]);
        },
      });
      return null;
    }

    render(
      <QueryClientProvider client={createQueryClient()}>
        <RequireArea area="staff">
          <Probe />
          <Forbidden />
        </RequireArea>
      </QueryClientProvider>,
    );

    await waitFor(() => expect(me).toHaveBeenCalledTimes(2));

    // Ahora la que contesta 403 es /auth/me: se muestra lo que había, sin volver a pedirla.
    me.mockRejectedValue(new ApiError(403, 40300, 'Forbidden'));
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => expect(me).toHaveBeenCalledTimes(3));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(me).toHaveBeenCalledTimes(3);
    expect(screen.getByText('puede crear empresas')).toBeDefined();
    focusManager.setFocused(undefined);
  });
});

describe('Impresión en servidor (__EXPORT_ACCESS_TOKEN__)', () => {
  const win = window as unknown as Record<string, unknown>;

  afterEach(() => {
    delete win.__EXPORT_ACCESS_TOKEN__;
  });

  const marker = () => document.querySelector('[data-sheet-ready="error"]');

  it('si /auth/me falla, dibuja el marcador de error para el impresor y no el aviso de pantalla', async () => {
    win.__EXPORT_ACCESS_TOKEN__ = 'token-de-impresion';
    signInWith([Perm.snapshotRead]).me.mockRejectedValue(new Error('caída'));

    renderWithClient(
      <RequireArea area="staff">
        <SheetLayout>
          <span>hoja</span>
        </SheetLayout>
      </RequireArea>,
    );

    await waitFor(() => expect(marker()).not.toBeNull());
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    expect(screen.queryByText('hoja')).toBeNull();
  });

  it('sin SNAPSHOT_READ dibuja el marcador de error y no redirige', async () => {
    win.__EXPORT_ACCESS_TOKEN__ = 'token-de-impresion';
    signInWith([Perm.reportRead]);

    renderWithClient(
      <RequireArea area="staff">
        <SheetLayout>
          <span>hoja</span>
        </SheetLayout>
      </RequireArea>,
    );

    await waitFor(() => expect(marker()).not.toBeNull());
    expect(replace).not.toHaveBeenCalled();
    expect(screen.queryByText('hoja')).toBeNull();
  });

  it('sin REPORT_READ el reporte imprimible tampoco redirige', async () => {
    win.__EXPORT_ACCESS_TOKEN__ = 'token-de-impresion';
    signInWith([Perm.snapshotRead]);

    renderWithClient(
      <RequireArea area="staff">
        <ReportSheetLayout>
          <span>reporte</span>
        </ReportSheetLayout>
      </RequireArea>,
    );

    await waitFor(() => expect(marker()).not.toBeNull());
    expect(replace).not.toHaveBeenCalled();
  });

  it('fuera de la impresión, el mismo rechazo sí redirige y no deja marcador', async () => {
    signInWith([Perm.reportRead]);

    renderWithClient(
      <RequireArea area="staff">
        <SheetLayout>
          <span>hoja</span>
        </SheetLayout>
      </RequireArea>,
    );

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(marker()).toBeNull();
  });
});

describe('La caché de /auth/me no sobrevive a la persona', () => {
  function tokenFor(userId: number) {
    const payload = btoa(JSON.stringify({ nameid: String(userId) }));
    return `cabecera.${payload}.firma`;
  }

  function session(userId: number) {
    return {
      accessToken: tokenFor(userId),
      expiresInSeconds: 3600,
      fullName: `Persona ${userId}`,
      role: 'RECRUITER' as const,
      mustChangePassword: false,
    };
  }

  let actions: ReturnType<typeof useSession> | null = null;
  function Controls() {
    actions = useSession();
    return null;
  }

  function renderApp() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <Controls />
          <RequireArea area="staff">
            <Probe />
          </RequireArea>
        </SessionProvider>
      </QueryClientProvider>,
    );
    return queryClient;
  }

  const cachedUsers = (queryClient: QueryClient) =>
    queryClient
      .getQueriesData({ queryKey: authKeys.meAll })
      .filter(([, data]) => data !== undefined)
      .map(([key]) => key[2]);

  it('al salir se borra', async () => {
    vi.spyOn(authApi, 'refresh').mockResolvedValue(session(3));
    vi.spyOn(authApi, 'logout').mockResolvedValue(undefined);
    vi.spyOn(authApi, 'me').mockResolvedValue({
      fullName: 'Persona 3', role: 'RECRUITER', mustChangePassword: false, permissions: [Perm.clientManage],
    });

    const queryClient = renderApp();
    await screen.findByText('puede crear empresas');
    expect(cachedUsers(queryClient)).toEqual([3]);

    await act(() => actions!.signOut());
    expect(cachedUsers(queryClient)).toEqual([]);
  });

  it('si entra otra persona, los permisos de la anterior se tiran y se piden los suyos', async () => {
    vi.spyOn(authApi, 'refresh').mockResolvedValue(session(3));
    vi.spyOn(authApi, 'login').mockResolvedValue(session(7));
    const me = vi.spyOn(authApi, 'me').mockResolvedValue({
      fullName: 'Persona 3', role: 'RECRUITER', mustChangePassword: false, permissions: [Perm.clientManage],
    });

    const queryClient = renderApp();
    await screen.findByText('puede crear empresas');

    me.mockResolvedValue({ fullName: 'Persona 7', role: 'RECRUITER', mustChangePassword: false, permissions: [] });
    await act(() => actions!.signIn('siete@assertive.gt', 'x'));

    expect(await screen.findByText('no puede crear empresas')).toBeDefined();
    expect(cachedUsers(queryClient)).toEqual([7]);
  });
});
