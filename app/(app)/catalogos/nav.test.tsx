// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AppLayout from '../layout';
import CatalogLayout from './layout';
import ClientsLayout from './clientes/layout';
import * as sessionModule from '../../../lib/auth/session';
import type { RoleCode } from '../../../lib/api/auth';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/vacantes',
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function signInAs(role: RoleCode) {
  vi.spyOn(sessionModule, 'useSession').mockReturnValue({
    user: { id: 1, fullName: 'Prueba', role, mustChangePassword: false },
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
    clearPasswordChangeRequirement: vi.fn(),
  });
}

const catalogLink = () =>
  screen.getAllByRole('link').find((link) => link.getAttribute('href') === '/catalogos');

describe('Barra lateral: el catálogo', () => {
  it('la Admin lo ve como Catálogos', () => {
    signInAs('ADMIN');
    render(<AppLayout>contenido</AppLayout>);

    expect(catalogLink()?.textContent).toBe('Catálogos');
    expect(screen.getByRole('link', { name: 'Usuarios' })).toBeDefined();
  });

  it('la reclutadora también lo ve, con el nombre de lo que va a encontrar', () => {
    signInAs('RECRUITER');
    render(<AppLayout>contenido</AppLayout>);

    expect(catalogLink()?.textContent).toBe('Competencias');
    expect(screen.queryByRole('link', { name: 'Usuarios' })).toBeNull();
  });
});

describe('Rutas del catálogo', () => {
  it('la reclutadora entra al catálogo pero no a las fichas de empresas', () => {
    signInAs('RECRUITER');
    render(
      <>
        <CatalogLayout><span>competencias visibles</span></CatalogLayout>
        <ClientsLayout><span>empresa visible</span></ClientsLayout>
      </>,
    );

    expect(screen.getByText('competencias visibles')).toBeDefined();
    expect(screen.queryByText('empresa visible')).toBeNull();
  });

  it('la Admin entra a las dos', () => {
    signInAs('ADMIN');
    render(
      <>
        <CatalogLayout><span>competencias visibles</span></CatalogLayout>
        <ClientsLayout><span>empresa visible</span></ClientsLayout>
      </>,
    );

    expect(screen.getByText('competencias visibles')).toBeDefined();
    expect(screen.getByText('empresa visible')).toBeDefined();
  });
});
