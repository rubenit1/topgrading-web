// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UserPermissionsSection } from '@/components/users/UserPermissionsSection';
import * as usersApi from '@/lib/api/users';
import { ApiError } from '@/lib/api/problem';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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

const mockPermissions: usersApi.PermissionMatrixItem[] = [
  {
    permissionId: 1,
    code: 'CANDIDATE_READ',
    name: 'Ver candidatos',
    description: 'Permite buscar y ver fichas de candidatos.',
    category: 'Candidatos',
    sortOrder: 10,
    fromRole: true,
    grantedOverride: null,
    effective: true,
  },
  {
    permissionId: 2,
    code: 'CATALOG_MANAGE',
    name: 'Gestionar catálogos',
    description: 'Crear o modificar plantillas y competencias.',
    category: 'Catálogos',
    sortOrder: 60,
    fromRole: false,
    grantedOverride: null,
    effective: false,
  },
];

describe('User Permissions Management UI (PLAN-PERMISOS.md)', () => {
  it('renders permission categories, baseline role status and controls', async () => {
    vi.spyOn(usersApi, 'getUserPermissions').mockResolvedValue(mockPermissions);

    renderWithClient(
      <UserPermissionsSection
        userId={2}
        userFullName="Ana Reclutadora"
        isSelf={false}
        canManage
      />,
    );

    expect(await screen.findByText('Permisos de Ana Reclutadora')).toBeDefined();
    expect(screen.getByText('Candidatos')).toBeDefined();
    expect(screen.getByText('Catálogos')).toBeDefined();
    expect(screen.getByText('Ver candidatos')).toBeDefined();
    expect(screen.getByText('Gestionar catálogos')).toBeDefined();

    // Verificamos insignias de origen de rol
    expect(screen.getByText('Rol: Concedido')).toBeDefined();
    expect(screen.getByText('Rol: No incluido')).toBeDefined();
  });

  it('prevents self-editing and disables all controls when isSelf is true', async () => {
    vi.spyOn(usersApi, 'getUserPermissions').mockResolvedValue(mockPermissions);

    renderWithClient(
      <UserPermissionsSection
        userId={1}
        userFullName="Admin Actual"
        isSelf={true}
        canManage
      />,
    );

    expect(await screen.findByText(/No puede editar sus propios permisos/i)).toBeDefined();
    const selects = screen.getAllByRole('combobox') as HTMLSelectElement[];
    for (const select of selects) {
      expect(select.disabled).toBe(true);
    }
    expect(screen.queryByRole('button', { name: /Guardar permisos/i })).toBeNull();
  });

  it('allows selecting overrides and saving changes', async () => {
    vi.spyOn(usersApi, 'getUserPermissions').mockResolvedValue(mockPermissions);
    const saveSpy = vi.spyOn(usersApi, 'saveUserPermissions').mockResolvedValue({ message: 'OK' });

    renderWithClient(
      <UserPermissionsSection
        userId={2}
        userFullName="Ana Reclutadora"
        isSelf={false}
        canManage
      />,
    );

    await screen.findByText('Permisos de Ana Reclutadora');

    const selects = screen.getAllByRole('combobox');
    // Cambiar "Gestionar catálogos" a "Concedido aparte (+)"
    fireEvent.change(selects[1], { target: { value: 'true' } });

    const saveButton = screen.getByRole('button', { name: /Guardar permisos/i }) as HTMLButtonElement;
    expect(saveButton.disabled).toBe(false);

    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith(2, [
        { permissionId: 1, granted: null },
        { permissionId: 2, granted: true },
      ]);
    });

    expect(await screen.findByText(/Permisos actualizados correctamente/i)).toBeDefined();
  });

  it('displays error feedback if server rejects modification', async () => {
    vi.spyOn(usersApi, 'getUserPermissions').mockResolvedValue(mockPermissions);
    vi.spyOn(usersApi, 'saveUserPermissions').mockRejectedValue(
      new ApiError(422, 42251, 'Operation would leave system without an active permission administrator'),
    );

    renderWithClient(
      <UserPermissionsSection
        userId={2}
        userFullName="Ana Reclutadora"
        isSelf={false}
        canManage
      />,
    );

    await screen.findByText('Permisos de Ana Reclutadora');

    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'false' } });

    const saveButton = screen.getByRole('button', { name: /Guardar permisos/i });
    fireEvent.click(saveButton);

    expect(
      await screen.findByText(/Operation would leave system without an active permission administrator/i),
    ).toBeDefined();
  });
});
