// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CatalogPage from './page';
import NewClientPage from './clientes/nuevo/page';
import ClientDetailPage from './clientes/[id]/page';
import * as catalogApi from '../../../lib/api/catalog';
import { ApiError } from '../../../lib/api/client';
import { ErrorCode } from '../../../lib/api/problem';
import * as sessionModule from '../../../lib/auth/session';

const mockPush = vi.fn();
const mockReplace = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  usePathname: () => '/catalogos',
  useSearchParams: () => new URLSearchParams('tab=clientes'),
}));

// La pestaña de empresas es sólo de Admin.
beforeEach(() => {
  vi.spyOn(sessionModule, 'useSession').mockReturnValue({
    user: { id: 1, fullName: 'Admin', role: 'ADMIN', mustChangePassword: false },
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
    clearPasswordChangeRequirement: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  mockPush.mockReset();
  mockReplace.mockReset();
});

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      {ui}
    </QueryClientProvider>,
  );
}

describe('Client Catalogue UI (Tarea C-3)', () => {
  it('renders client listing tab with contact info, NIT and vacancy counts', async () => {
    vi.spyOn(catalogApi, 'listClients').mockResolvedValue([
      {
        id: 1,
        name: 'Corporación Multi Inversiones',
        nit: '1234567-8',
        contactName: 'Lic. Fernando Prado',
        contactPhone1: '+502 2333-1122',
        contactPhone2: null,
        email: 'fprado@cmi.gt',
        vacancyCount: 3,
        openCount: 2,
        active: true,
        createdAt: '2026-01-15T10:00:00Z',
      },
      {
        id: 2,
        name: 'Empresa Inactiva',
        nit: null,
        contactName: null,
        contactPhone1: null,
        contactPhone2: null,
        email: null,
        vacancyCount: 0,
        openCount: 0,
        active: false,
        createdAt: '2026-02-10T10:00:00Z',
      },
    ]);

    renderWithClient(<CatalogPage />);

    expect(await screen.findByText(/Empresas para las que Assertive hace procesos/)).toBeDefined();
    expect(await screen.findByText('Corporación Multi Inversiones')).toBeDefined();
    expect(screen.getByText('1234567-8')).toBeDefined();
    expect(screen.getByText('Lic. Fernando Prado')).toBeDefined();
    expect(screen.getByText('+502 2333-1122')).toBeDefined();
    expect(screen.getByText('fprado@cmi.gt')).toBeDefined();
    expect(screen.getByText('3 (2 activas)')).toBeDefined();

    // Inactive is hidden by default
    expect(screen.queryByText('Empresa Inactiva')).toBeNull();

    // Toggle show inactive
    fireEvent.click(screen.getByLabelText('Mostrar las dadas de baja'));
    expect(await screen.findByText('Empresa Inactiva')).toBeDefined();
  });

  it('filters clients list dynamically by name and NIT in search input', async () => {
    vi.spyOn(catalogApi, 'listClients').mockResolvedValue([
      {
        id: 1,
        name: 'Banco Industrial',
        nit: '1111222-3',
        contactName: 'Licda. María Ruiz',
        contactPhone1: '+502 2222-3333',
        contactPhone2: null,
        email: 'mruiz@bi.com.gt',
        vacancyCount: 5,
        openCount: 3,
        active: true,
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 2,
        name: 'Cervecería Centro Americana',
        nit: '9988776-5',
        contactName: 'Ing. Rodrigo Castillo',
        contactPhone1: '+502 2333-4444',
        contactPhone2: null,
        email: 'rcastillo@cerveceria.gt',
        vacancyCount: 2,
        openCount: 1,
        active: true,
        createdAt: '2026-01-01T00:00:00Z',
      },
    ]);

    renderWithClient(<CatalogPage />);

    expect(await screen.findByText('Banco Industrial')).toBeDefined();
    expect(screen.getByText('Cervecería Centro Americana')).toBeDefined();

    // Filter by NIT
    fireEvent.change(screen.getByRole('searchbox', { name: /Buscar empresas cliente/i }), {
      target: { value: '9988776' },
    });

    expect(screen.queryByText('Banco Industrial')).toBeNull();
    expect(screen.getByText('Cervecería Centro Americana')).toBeDefined();
  });

  it('allows creating a client and handles duplicate NIT error', async () => {
    const createSpy = vi.spyOn(catalogApi, 'createClient').mockRejectedValue(
      new ApiError(409, ErrorCode.duplicate, 'Duplicate', 'Duplicate NIT'),
    );

    renderWithClient(<NewClientPage />);

    expect(screen.getByText('Nueva empresa cliente')).toBeDefined();

    fireEvent.change(screen.getByRole('textbox', { name: /Nombre de la empresa/i }), {
      target: { value: 'Empresa Duplicada' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: /NIT/i }), {
      target: { value: '11223344-5' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Guardar empresa cliente/i }));

    expect(await screen.findByText('Ya existe una empresa registrada con ese nombre o NIT.')).toBeDefined();
    expect(createSpy).toHaveBeenCalledWith({
      name: 'Empresa Duplicada',
      nit: '11223344-5',
      contactName: null,
      contactPhone1: null,
      contactPhone2: null,
      email: null,
    });
  });

  it('renders client detail page with edit form and monthly history table including zeros', async () => {
    vi.spyOn(catalogApi, 'getClient').mockResolvedValue({
      id: 5,
      name: 'Pantaleon Sugar',
      nit: '88776655-0',
      contactName: 'Ing. Carlos Castillo',
      contactPhone1: '+502 2444-5566',
      contactPhone2: '+502 5555-7788',
      email: 'ccastillo@pantaleon.com',
      vacancyCount: 4,
      openCount: 1,
      active: true,
      createdAt: '2025-08-01T00:00:00Z',
    });

    vi.spyOn(catalogApi, 'getClientMonthlyHistory').mockResolvedValue([
      {
        month: '2026-08-01',
        candidateCount: 5,
        vacancyCount: 2,
        hiredCount: 1,
      },
      {
        month: '2026-07-01',
        candidateCount: 0,
        vacancyCount: 0,
        hiredCount: 0,
      },
    ]);

    const updateSpy = vi.spyOn(catalogApi, 'updateClient').mockResolvedValue({
      message: 'Client updated.',
    });

    const params = Promise.resolve({ id: '5' });
    await act(async () => {
      renderWithClient(
        <React.Suspense fallback={<div>Cargando...</div>}>
          <ClientDetailPage params={params} />
        </React.Suspense>,
      );
    });

    expect(await screen.findByText('Pantaleon Sugar')).toBeDefined();
    expect(await screen.findByDisplayValue('88776655-0')).toBeDefined();
    expect(screen.getByDisplayValue('Ing. Carlos Castillo')).toBeDefined();

    // Monthly history section
    expect(screen.getByText('Histórico mensual')).toBeDefined();
    expect(screen.getByText('5')).toBeDefined();
    expect(screen.getAllByText('0').length).toBeGreaterThanOrEqual(3);

    // Edit form dirty check and save
    fireEvent.change(screen.getByDisplayValue('Ing. Carlos Castillo'), {
      target: { value: 'Ing. Carlos Castillo Novella' },
    });

    const saveButton = screen.getByRole('button', { name: /Guardar cambios/i }) as HTMLButtonElement;
    expect(saveButton.disabled).toBe(false);
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(5, {
        name: 'Pantaleon Sugar',
        nit: '88776655-0',
        contactName: 'Ing. Carlos Castillo Novella',
        contactPhone1: '+502 2444-5566',
        contactPhone2: '+502 5555-7788',
        email: 'ccastillo@pantaleon.com',
      });
    });

    expect(await screen.findByText('✓ Guardado')).toBeDefined();
  });
});
