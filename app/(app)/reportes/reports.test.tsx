// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RECRUITER_PERMISSIONS, seedPermissions } from '@/test/session';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ReportesPage from './page';
import * as reportApi from '../../../lib/api/report';
import * as vacancyApi from '../../../lib/api/vacancy';
import * as clientApi from '../../../lib/api/client';

const mockReplace = vi.fn();
let currentSearchParams = new URLSearchParams('');

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
  usePathname: () => '/reportes',
  useSearchParams: () => currentSearchParams,
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  mockReplace.mockReset();
  currentSearchParams = new URLSearchParams('');
});

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  seedPermissions(queryClient, RECRUITER_PERMISSIONS);
  return render(
    <QueryClientProvider client={queryClient}>
      {ui}
    </QueryClientProvider>,
  );
}

describe('Módulo de Reportería UI (PLAN-REPORTES.md)', () => {
  it('renders client report with monthly activity and tabular numbers', async () => {
    vi.spyOn(vacancyApi, 'listClients').mockResolvedValue([
      { id: 1, name: 'Banco Industrial', active: true, contactName: null, contactPhone1: null, contactPhone2: null, email: null, nit: null, vacancyCount: 2, openCount: 1, createdAt: '2026-01-01' },
    ]);
    vi.spyOn(vacancyApi, 'listRecruiters').mockResolvedValue([]);

    vi.spyOn(reportApi, 'getClientReport').mockResolvedValue([
      {
        clientId: 1,
        clientName: 'Banco Industrial',
        month: '2026-07-01',
        vacanciesOpened: 2,
        candidatesEnrolled: 15,
        formsSubmitted: 12,
        evaluatedCount: 10,
        hiredCount: 3,
        avgHoursToSubmit: 36.5,
      },
    ]);

    renderWithClient(<ReportesPage />);

    expect(screen.getByRole('heading', { name: 'Reportería' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Por empresa cliente' })).toBeDefined();

    await waitFor(() => {
      expect(screen.getAllByText('Banco Industrial').length).toBeGreaterThan(0);
      expect(screen.getByText('2026-07')).toBeDefined();
      expect(screen.getByText('15')).toBeDefined();
      expect(screen.getByText('12')).toBeDefined();
      expect(screen.getByText('36.5 h')).toBeDefined();
    });
  });

  it('renders recruiter workload distribution without ranking or medals', async () => {
    currentSearchParams = new URLSearchParams('tab=reclutadora');

    vi.spyOn(vacancyApi, 'listClients').mockResolvedValue([]);
    // `/user/recruiters` proyecta solo id y nombre: el desplegable no necesita más, y así no
    // reparte correos ni roles a una pantalla que solo asigna.
    vi.spyOn(vacancyApi, 'listRecruiters').mockResolvedValue([
      { id: 10, fullName: 'Valeria Estrada' },
    ]);

    vi.spyOn(reportApi, 'getRecruiterReport').mockResolvedValue([
      {
        recruiterId: 10,
        recruiterName: 'Valeria Estrada',
        month: '2026-07-01',
        vacanciesOpened: 4,
        candidatesEnrolled: 25,
        formsSubmitted: 20,
        evaluatedCount: 18,
        hiredCount: 5,
        avgHoursToSubmit: 42.0,
      },
    ]);

    renderWithClient(<ReportesPage />);

    await waitFor(() => {
      expect(screen.getByText('Carga de trabajo por reclutadora')).toBeDefined();
      expect(screen.getAllByText('Valeria Estrada').length).toBeGreaterThan(0);
      expect(screen.getByText('25')).toBeDefined();
      expect(screen.getByText('42.0 h')).toBeDefined();
    });

    // Ensure no medals or ranking keywords exist
    expect(screen.queryByText(/ranking/i)).toBeNull();
    expect(screen.queryByText(/posición/i)).toBeNull();
  });

  it('renders funnel conversion report with stage percentages', async () => {
    currentSearchParams = new URLSearchParams('tab=embudo');

    vi.spyOn(vacancyApi, 'listClients').mockResolvedValue([]);
    vi.spyOn(vacancyApi, 'listRecruiters').mockResolvedValue([]);

    vi.spyOn(reportApi, 'getFunnelReport').mockResolvedValue({
      totalEnrolled: 100,
      totalSubmitted: 80,
      totalEvaluated: 60,
      totalPresented: 30,
      totalHired: 10,
      pctSubmitted: 80.0,
      pctEvaluated: 60.0,
      pctPresented: 30.0,
      pctHired: 10.0,
      avgHoursToSubmit: 48.0,
      avgHoursToDecide: 120.0,
    });

    renderWithClient(<ReportesPage />);

    await waitFor(() => {
      expect(screen.getByText('1. Candidatos inscritos')).toBeDefined();
      expect(screen.getByText('100.00%')).toBeDefined();
      expect(screen.getByText('2. Formularios completados y enviados')).toBeDefined();
      expect(screen.getByText('80.00%')).toBeDefined();
      expect(screen.getByText('48.0 horas')).toBeDefined();
      expect(screen.getByText('5. Contratados')).toBeDefined();
      expect(screen.getByText('10.00%')).toBeDefined();
      expect(screen.getByText('120.0 horas')).toBeDefined();
    });
  });

  it('displays honest empty state when there is no activity in period', async () => {
    vi.spyOn(vacancyApi, 'listClients').mockResolvedValue([]);
    vi.spyOn(vacancyApi, 'listRecruiters').mockResolvedValue([]);
    vi.spyOn(reportApi, 'getClientReport').mockResolvedValue([]);

    renderWithClient(<ReportesPage />);

    await waitFor(() => {
      expect(screen.getByText('No hubo actividad en este período')).toBeDefined();
    });
  });

  it('invokes downloadReportCsv when clicking Descargar CSV', async () => {
    vi.spyOn(vacancyApi, 'listClients').mockResolvedValue([]);
    vi.spyOn(vacancyApi, 'listRecruiters').mockResolvedValue([]);
    vi.spyOn(reportApi, 'getClientReport').mockResolvedValue([
      {
        clientId: 1,
        clientName: 'Banco Industrial',
        month: '2026-07-01',
        vacanciesOpened: 1,
        candidatesEnrolled: 5,
        formsSubmitted: 4,
        evaluatedCount: 3,
        hiredCount: 1,
        avgHoursToSubmit: 24,
      },
    ]);

    vi.spyOn(clientApi, 'readAccessToken').mockReturnValue('mock-token');
    const downloadSpy = vi.spyOn(reportApi, 'downloadReportCsv').mockResolvedValue(undefined);

    renderWithClient(<ReportesPage />);

    await waitFor(() => {
      expect(screen.getAllByText('Banco Industrial').length).toBeGreaterThan(0);
    });

    const csvButton = screen.getByRole('button', { name: /Descargar CSV/i });
    fireEvent.click(csvButton);

    await waitFor(() => {
      expect(downloadSpy).toHaveBeenCalledTimes(1);
      expect(downloadSpy).toHaveBeenCalledWith('client', expect.anything(), 'mock-token');
    });
  });
});
