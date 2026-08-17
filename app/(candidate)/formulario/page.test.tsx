// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MyApplicationsPage from './page';
import * as formApi from '@/lib/api/form';
import * as sessionModule from '@/lib/auth/session';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/formulario',
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      {ui}
    </QueryClientProvider>,
  );
}

describe('MyApplicationsPage - Candidate Applications & Empty State', () => {
  const mockSignOut = vi.fn();

  beforeEach(() => {
    mockSignOut.mockReset();
    vi.spyOn(sessionModule, 'useSession').mockReturnValue({
      user: {
        id: 3,
        fullName: 'Ruben Candidate',
        role: 'CANDIDATE',
        mustChangePassword: false,
      },
      loading: false,
      signIn: vi.fn(),
      signOut: mockSignOut,
      clearPasswordChangeRequirement: vi.fn(),
    });
  });

  it('renders loading state initially while pending', () => {
    vi.spyOn(formApi, 'getMyApplications').mockReturnValue(new Promise(() => {}));

    renderWithClient(<MyApplicationsPage />);

    expect(screen.getByText(/Cargando sus procesos…/i)).toBeDefined();
    expect(screen.getByRole('img', { name: 'Assertive Selection' })).toBeDefined();
    expect(screen.getByRole('button', { name: /Cerrar sesión/i })).toBeDefined();
  });

  it('renders the approved empty state card with illustration, copy, and refresh button when data is empty', async () => {
    const getAppsSpy = vi.spyOn(formApi, 'getMyApplications').mockResolvedValue([]);

    renderWithClient(<MyApplicationsPage />);

    // Header brand and exit
    expect(screen.getByRole('img', { name: 'Assertive Selection' })).toBeDefined();
    const signOutBtn = screen.getByRole('button', { name: /Cerrar sesión/i });
    expect(signOutBtn).toBeDefined();
    fireEvent.click(signOutBtn);
    expect(mockSignOut).toHaveBeenCalledTimes(1);

    // Empty state container & copy
    const emptyCard = await screen.findByTestId('empty-applications-card');
    expect(emptyCard).toBeDefined();
    expect(screen.getByRole('heading', { level: 1, name: /Sin procesos asignados/i })).toBeDefined();
    expect(
      screen.getByText(/Hola, Ruben\. Todavía no tienes ningún proceso de selección asignado a tu cuenta\./i),
    ).toBeDefined();
    expect(screen.getByText(/¿Necesitas ayuda\? Escribe a la persona que te envió la invitación\./i)).toBeDefined();

    // Check SVG illustration exists
    const svg = emptyCard.querySelector('svg');
    expect(svg).toBeDefined();
    expect(svg?.getAttribute('aria-hidden')).toBe('true');

    // Refetch button
    const refreshBtn = screen.getByRole('button', { name: /Comprobar de nuevo/i });
    expect(refreshBtn).toBeDefined();
    fireEvent.click(refreshBtn);
    expect(getAppsSpy).toHaveBeenCalledTimes(2);
  });

  it('renders application list when candidate has active applications', async () => {
    vi.spyOn(formApi, 'getMyApplications').mockResolvedValue([
      {
        applicationId: 10,
        vacancyId: 2,
        positionName: 'Gerente de Operaciones',
        clientName: 'Corporación Andina',
        statusCode: 'INVITED',
        writable: true,
        submittedAt: null,
      },
      {
        applicationId: 11,
        vacancyId: 3,
        positionName: 'Director Financiero',
        clientName: 'Grupo REP',
        statusCode: 'COMPLETED',
        writable: false,
        submittedAt: '2026-08-15T12:00:00Z',
      },
    ]);

    renderWithClient(<MyApplicationsPage />);

    expect(await screen.findByRole('heading', { level: 1, name: /Hola, Ruben/i })).toBeDefined();
    expect(screen.getByText(/Estos son los procesos en los que participa/i)).toBeDefined();

    // Writable application has Continuar CTA link
    expect(screen.getByText('Gerente de Operaciones')).toBeDefined();
    expect(screen.getByText('Corporación Andina')).toBeDefined();
    const link = screen.getByRole('link', { name: /Gerente de Operaciones.*Continuar/i });
    expect(link.getAttribute('href')).toBe('/formulario/10');

    // Non-writable application has Enviado badge
    expect(screen.getByText('Director Financiero')).toBeDefined();
    expect(screen.getByText('Grupo REP')).toBeDefined();
    expect(screen.getByText(/Enviado/i)).toBeDefined();

    // Empty state should NOT be rendered
    expect(screen.queryByTestId('empty-applications-card')).toBeNull();
  });

  it('renders error notice when request fails', async () => {
    vi.spyOn(formApi, 'getMyApplications').mockRejectedValue(new Error('Network failure'));

    renderWithClient(<MyApplicationsPage />);

    expect(
      await screen.findByText(/No pudimos cargar su información\. Revise su conexión e intente de nuevo\./i),
    ).toBeDefined();
  });
});
