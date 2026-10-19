// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RECRUITER_PERMISSIONS, seedPermissions } from '@/test/session';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CandidatoPage from './page';
import * as candidateApi from '@/lib/api/candidate';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/candidatos/1',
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
  seedPermissions(queryClient, RECRUITER_PERMISSIONS);
  return render(
    <QueryClientProvider client={queryClient}>
      {ui}
    </QueryClientProvider>,
  );
}

describe('CandidatoPage - DPI Masking & Reveal Control (Punto 6)', () => {
  const fullDpi = '2481029480101';
  const maskedDpi = '•••••••••0101';

  beforeEach(() => {
    vi.spyOn(candidateApi, 'getCandidate').mockResolvedValue({
      id: 1,
      nationalId: fullDpi,
      fullName: 'Ana Lucía Morales',
      email: 'ana.morales@example.com',
      applicationCount: 2,
      openCount: 1,
      lastActivityAt: '2026-08-10T12:00:00Z',
      active: true,
    });

    vi.spyOn(candidateApi, 'listCandidateApplications').mockResolvedValue([
      {
        id: 10,
        candidateId: 1,
        candidateName: 'Ana Lucía Morales',
        nationalId: fullDpi,
        vacancyId: 2,
        positionName: 'Gerente de Operaciones',
        clientName: 'Corporación Andina',
        statusCode: 'INTERVIEWING',
        statusName: 'Entrevista',
        submittedAt: '2026-08-10T12:00:00Z',
        flagCount: 0,
        createdAt: '2026-08-10T10:00:00Z',
      },
    ]);
  });

  it('masks the DPI by default and toggles full DPI upon clicking the reveal control', async () => {
    const params = Promise.resolve({ id: '1' });
    await act(async () => {
      renderWithClient(
        <React.Suspense fallback={<div>Cargando...</div>}>
          <CandidatoPage params={params} />
        </React.Suspense>,
      );
    });

    // Wait for candidate to load
    expect(await screen.findByRole('heading', { level: 1, name: 'Ana Lucía Morales' })).toBeDefined();

    // DPI should be masked by default
    expect(screen.getByText(new RegExp(`DPI ${maskedDpi}`))).toBeDefined();
    expect(screen.queryByText(new RegExp(`DPI ${fullDpi}`))).toBeNull();

    // Reveal button exists
    const revealBtn = screen.getByRole('button', { name: /Ver DPI completo/i });
    expect(revealBtn).toBeDefined();

    // Click to reveal full DPI
    fireEvent.click(revealBtn);
    expect(screen.getByText(new RegExp(`DPI ${fullDpi}`))).toBeDefined();
    expect(screen.queryByText(new RegExp(`DPI ${maskedDpi}`))).toBeNull();

    // Button label changed to Ocultar
    const hideBtn = screen.getByRole('button', { name: /Ocultar DPI/i });
    expect(hideBtn).toBeDefined();

    // Click to hide again
    fireEvent.click(hideBtn);
    expect(screen.getByText(new RegExp(`DPI ${maskedDpi}`))).toBeDefined();
    expect(screen.queryByText(new RegExp(`DPI ${fullDpi}`))).toBeNull();
  });
});
