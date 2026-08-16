// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { readFileSync } from 'fs';
import { join } from 'path';
import DashboardPage from './page';
import * as dashboardApi from '../../lib/api/dashboard';
import * as applicationApi from '../../lib/api/application';
import * as sessionModule from '../../lib/auth/session';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/',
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

describe('Dashboard Page (Fase 7 / Task B)', () => {
  beforeEach(() => {
    vi.spyOn(sessionModule, 'useSession').mockReturnValue({
      user: {
        id: 10,
        fullName: 'Marta Recruiter',
        role: 'RECRUITER',
        mustChangePassword: false,
      },
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
      clearPasswordChangeRequirement: vi.fn(),
    });
  });

  it('eliminates .cardValue and .stageCount completely from page.module.css', () => {
    const cssPath = join(process.cwd(), 'app', '(app)', 'page.module.css');
    const css = readFileSync(cssPath, 'utf8');
    const matches = (css.match(/cardValue|stageCount/g) || []).length;
    expect(matches).toBe(0);
  });

  it('displays work queue sections and respects server ordering for applications', async () => {
    vi.spyOn(dashboardApi, 'getIndicators').mockResolvedValue({
      openVacancies: 7,
      activeApplications: 16,
      awaitingForm: 12,
      awaitingEvaluation: 4,
      flagged: 47,
      decidedLast30Days: 5,
      staleThresholdDays: 3,
    });

    const now = Date.now();
    const tenDaysAgo = new Date(now - 10 * 24 * 60 * 60 * 1000).toISOString();
    const fourDaysAgo = new Date(now - 4 * 24 * 60 * 60 * 1000).toISOString();
    const twoDaysAgo = new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString();

    vi.spyOn(applicationApi, 'listApplications').mockImplementation(async (params) => {
      if (params?.submitted === true) {
        // Server sends in order: Candidate Alpha first, then Beta
        return [
          {
            id: 101,
            candidateId: 1,
            candidateName: 'Alpha Primero',
            nationalId: '1609010060101',
            vacancyId: 5,
            positionName: 'Gerente General',
            clientName: 'Corporación ACME',
            statusCode: 'INTERVIEWING',
            statusName: 'Entrevista',
            submittedAt: tenDaysAgo,
            flagCount: 0,
            createdAt: tenDaysAgo,
          },
          {
            id: 102,
            candidateId: 2,
            candidateName: 'Beta Segundo',
            nationalId: '1609010060102',
            vacancyId: 5,
            positionName: 'Gerente General',
            clientName: 'Corporación ACME',
            statusCode: 'INTERVIEWING',
            statusName: 'Entrevista',
            submittedAt: twoDaysAgo,
            flagCount: 0,
            createdAt: twoDaysAgo,
          },
        ];
      }
      if (params?.submitted === false) {
        return [
          {
            id: 201,
            candidateId: 3,
            candidateName: 'Luis Morales',
            nationalId: '1609010060103',
            vacancyId: 6,
            positionName: 'Jefe de Planta',
            clientName: 'Industrias XYZ',
            statusCode: 'FORM_PENDING',
            statusName: 'Formulario',
            submittedAt: null,
            flagCount: 0,
            createdAt: tenDaysAgo, // 10 days ago >= 3 days -> shown
          },
          {
            id: 202,
            candidateId: 4,
            candidateName: 'Candidato Reciente',
            nationalId: '1609010060104',
            vacancyId: 6,
            positionName: 'Jefe de Planta',
            clientName: 'Industrias XYZ',
            statusCode: 'FORM_PENDING',
            statusName: 'Formulario',
            submittedAt: null,
            flagCount: 0,
            createdAt: twoDaysAgo, // 2 days ago < 3 days -> filtered out
          },
          {
            id: 203,
            candidateId: 5,
            candidateName: 'Cuatro Días',
            nationalId: '1609010060105',
            vacancyId: 6,
            positionName: 'Jefe de Planta',
            clientName: 'Industrias XYZ',
            statusCode: 'FORM_PENDING',
            statusName: 'Formulario',
            submittedAt: null,
            flagCount: 0,
            createdAt: fourDaysAgo, // 4 days ago >= 3 days -> shown
          },
        ];
      }
      return [];
    });

    vi.spyOn(dashboardApi, 'getFlagged').mockResolvedValue([
      {
        applicationId: 301,
        candidateName: 'Ana Lucía Morales',
        positionName: 'Gerente de Op.',
        clientName: 'Logística Total',
        statusCode: 'INTERVIEWING',
        statusName: 'Entrevista',
        submittedAt: twoDaysAgo,
        flagCount: 2,
        flagCodes: ['EMPLOYMENT_GAP', 'DATE_OVERLAP'],
        totalCount: 47,
      },
    ]);

    renderWithClient(<DashboardPage />);

    // Greeting and context prose
    expect(await screen.findByText(/Buenos días, Marta/)).toBeDefined();
    expect(await screen.findByText(/4 esperan evaluación · 12 sin enviar · 7 vacantes abiertas/)).toBeDefined();

    // Section 1: Esperan tu evaluación
    expect(screen.getByText('Esperan tu evaluación')).toBeDefined();
    const candidateLinks = await screen.findAllByRole('link', { name: /Alpha Primero|Beta Segundo/ });
    expect(candidateLinks[0].textContent).toBe('Alpha Primero');
    expect(candidateLinks[1].textContent).toBe('Beta Segundo');

    // Section 2: Se están tardando (only >= 3 days)
    expect(screen.getByText('Se están tardando')).toBeDefined();
    expect(await screen.findByText('Luis Morales')).toBeDefined();
    expect(await screen.findByText('Cuatro Días')).toBeDefined();
    expect(screen.queryByText('Candidato Reciente')).toBeNull();

    // Section 3: Conviene revisar en la entrevista (displays 1 de 47)
    expect(screen.getByText('Conviene revisar en la entrevista')).toBeDefined();
    expect(await screen.findByText('Ana Lucía Morales')).toBeDefined();
    expect(screen.getByText(/Brecha laboral · Fechas traslapadas/)).toBeDefined();
    expect(screen.getByText(/1 de 47/)).toBeDefined();
    expect(screen.getByText(/Mostrando 1–20 de 47/)).toBeDefined();
  });

  it('renders ErrorNote with retry for failed queries', async () => {
    vi.spyOn(dashboardApi, 'getIndicators').mockRejectedValue(new Error('Network error'));
    vi.spyOn(applicationApi, 'listApplications').mockRejectedValue(new Error('Network error'));
    vi.spyOn(dashboardApi, 'getFlagged').mockRejectedValue(new Error('Network error'));

    renderWithClient(<DashboardPage />);

    expect(await screen.findByText('No se pudieron cargar los indicadores del tablero.')).toBeDefined();
    expect(screen.getByText('No se pudieron cargar las postulaciones esperando evaluación.')).toBeDefined();
    expect(screen.getByText('No se pudieron cargar los candidatos demorados.')).toBeDefined();
    expect(screen.getByText('No se pudieron cargar las inconsistencias.')).toBeDefined();

    // Reintentar buttons exist
    const retryButtons = screen.getAllByRole('button', { name: /Reintentar/i });
    expect(retryButtons.length).toBeGreaterThanOrEqual(3);
  });
});
