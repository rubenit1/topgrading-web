// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider, focusManager, useQuery } from '@tanstack/react-query';
import { createQueryClient } from '@/components/providers/Providers';
import { ApiError } from '@/lib/api/problem';
import { RequireArea } from '@/components/auth/RequireArea';
import { RequirePermission } from '@/components/auth/RequirePermission';
import * as authApi from '@/lib/api/auth';
import { ensureFreshToken } from '@/lib/api/client';
import { Perm } from './perm';
import { useCan } from './permissions';
import { SessionProvider } from './session';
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
