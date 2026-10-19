// @vitest-environment jsdom
import React from 'react';
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AppLayout from '../layout';
import CatalogLayout from './layout';
import ClientsLayout from './clientes/layout';
import NewClientLayout from './clientes/nuevo/layout';
import { Perm } from '../../../lib/auth/perm';
import {
  ADMIN_PERMISSIONS,
  RECRUITER_PERMISSIONS,
  renderInStaffArea,
  renderWithClient,
  signInWith,
  without,
} from '@/test/session';

const replace = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace }),
  usePathname: () => '/vacantes',
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  replace.mockReset();
});

async function sidebarLinks() {
  await screen.findByRole('link', { name: 'Tablero' });
  return screen
    .getAllByRole('link')
    .map((link) => link.textContent)
    .filter((text) => text && !text.includes('Saltar'));
}

describe('Barra lateral: un enlace por pantalla que la API dejaría cargar', () => {
  it('la reclutadora con los permisos de su rol ve todo menos Usuarios', async () => {
    signInWith(RECRUITER_PERMISSIONS);
    renderWithClient(<AppLayout>contenido</AppLayout>);

    expect(await sidebarLinks()).toEqual(['Tablero', 'Vacantes', 'Candidatos', 'Reportes', 'Catálogos']);
  });

  it('la Admin ve también Usuarios', async () => {
    signInWith(ADMIN_PERMISSIONS, { role: 'ADMIN' });
    renderWithClient(<AppLayout>contenido</AppLayout>);

    expect(await sidebarLinks()).toContain('Usuarios');
  });

  it('decide el permiso, no el rol: una Admin sin USER_READ no ve Usuarios', async () => {
    signInWith(without(ADMIN_PERMISSIONS, Perm.userRead, Perm.reportRead), { role: 'ADMIN' });
    renderWithClient(<AppLayout>contenido</AppLayout>);

    const links = await sidebarLinks();
    expect(links).not.toContain('Usuarios');
    expect(links).not.toContain('Reportes');
  });

  it('una reclutadora a la que le dieron USER_READ ve Usuarios', async () => {
    signInWith([...RECRUITER_PERMISSIONS, Perm.userRead]);
    renderWithClient(<AppLayout>contenido</AppLayout>);

    expect(await sidebarLinks()).toContain('Usuarios');
  });

  it('el tablero queda siempre: es el inicio del área', async () => {
    signInWith([]);
    renderWithClient(<AppLayout>contenido</AppLayout>);

    expect(await sidebarLinks()).toEqual(['Tablero']);
  });
});

describe('Rutas del catálogo', () => {
  it('con CATALOG_READ se entra al catálogo', async () => {
    signInWith([Perm.catalogRead]);
    renderInStaffArea(<CatalogLayout><span>catálogo visible</span></CatalogLayout>);

    expect(await screen.findByText('catálogo visible')).toBeDefined();
  });

  it('sin CATALOG_READ se vuelve al inicio', async () => {
    signInWith(without(RECRUITER_PERMISSIONS, Perm.catalogRead));
    renderInStaffArea(<CatalogLayout><span>catálogo visible</span></CatalogLayout>);

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(screen.queryByText('catálogo visible')).toBeNull();
  });

  it('la reclutadora entra a la ficha de una empresa con CATALOG_READ', async () => {
    signInWith([Perm.catalogRead]);
    renderInStaffArea(<ClientsLayout><span>empresa visible</span></ClientsLayout>);

    expect(await screen.findByText('empresa visible')).toBeDefined();
  });

  it('dar de alta una empresa pide CLIENT_MANAGE', async () => {
    signInWith(without(RECRUITER_PERMISSIONS, Perm.clientManage));
    renderInStaffArea(<NewClientLayout><span>alta visible</span></NewClientLayout>);

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(screen.queryByText('alta visible')).toBeNull();

    cleanup();
    replace.mockReset();
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewClientLayout><span>alta visible</span></NewClientLayout>);
    expect(await screen.findByText('alta visible')).toBeDefined();
  });
});
