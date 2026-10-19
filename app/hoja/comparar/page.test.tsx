// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SnapshotComparison } from '@/lib/api/snapshot';
import { getComparison } from '@/lib/api/snapshot';
import { ensureFreshToken, readAccessToken, setAccessToken } from '@/lib/api/client';
import {
  authorizationOf,
  deferred,
  fileOk,
  problem,
  stubFetch,
  stubFileSave,
  type SavedFile,
} from '@/lib/testing/downloadFetch';
import ComparisonSheetPage from './page';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('ids=7,8'),
}));
// Lo que se prueba es la barra; el dibujo de la lámina tiene sus propias pruebas.
vi.mock('@/lib/api/snapshot', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/snapshot')>()),
  getComparison: vi.fn(),
}));
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  readAccessToken: vi.fn(),
  ensureFreshToken: vi.fn(),
  setAccessToken: vi.fn(),
}));
vi.mock('@/components/snapshot/SnapshotLegend', () => ({
  useLegendReady: () => true,
  SharedCatalogLegend: () => null,
  CandidateCompanyLegend: () => null,
}));
vi.mock('@/components/snapshot/SnapshotChart', () => ({
  SnapshotChart: () => null,
  YearAxisStrip: () => null,
}));
vi.mock('@/components/snapshot/SheetChronology', () => ({ SheetChronology: () => null }));
vi.mock('@/components/snapshot/SheetFrame', () => ({
  SheetFrame: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const person = (applicationId: number, candidateName: string) => ({
  header: { applicationId, candidateId: applicationId, candidateName, clientName: 'Banco Industrial', positionName: 'Gerente' },
  generatedOn: '2026-10-01',
  timeline: { from: '2020-01-01', to: '2026-10-01', years: [] },
  salary: { min: 0, max: 0, step: 0, ticks: [] },
  companies: [],
  blocks: [],
  gaps: [],
  flags: [],
});

const comparison = {
  generatedOn: '2026-10-01',
  timeline: { from: '2020-01-01', to: '2026-10-01', years: [] },
  salary: { min: 0, max: 0, step: 0, ticks: [] },
  snapshots: [person(7, 'Ana Pérez'), person(8, 'Luis Gómez')],
} as unknown as SnapshotComparison;

const FAILED = /No se pudo generar el PDF\. Mientras tanto, usá Imprimir → Guardar como PDF con Gráficos de fondo activado\./;
const SESSION = /Tu sesión venció\. Volvé a ingresar/;

async function renderComparison() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    render(
      <QueryClientProvider client={client}>
        <ComparisonSheetPage />
      </QueryClientProvider>,
    );
  });
  return screen.findByRole('button', { name: /Descargar PDF/ });
}

let saved: SavedFile[] = [];

beforeEach(() => {
  vi.mocked(getComparison).mockResolvedValue(comparison);
  vi.mocked(readAccessToken).mockReturnValue('token');
  vi.mocked(ensureFreshToken).mockResolvedValue(null);
  saved = stubFileSave();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Comparativa: Descargar PDF', () => {
  it('si el servidor no genera el PDF, lo dice, ofrece Imprimir y el botón vuelve a habilitarse', async () => {
    stubFetch(problem(500, 'No se pudo generar el PDF'));
    const button = await renderComparison();

    fireEvent.click(button);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(FAILED);
    // Dentro de la barra, que `sheet.css` oculta al imprimir: el aviso no debe salir en el papel.
    expect(alert.closest('.sheetToolbar')).not.toBeNull();
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    expect(button.textContent).toContain('Descargar PDF');
  });

  // Un token vencido es lo normal: se renueva y se reintenta una vez antes de hablar de sesión.
  it('un 401 renueva el token, reintenta una vez y descarga sin aviso', async () => {
    vi.mocked(ensureFreshToken).mockResolvedValue({ accessToken: 'nuevo' });
    const fetchMock = stubFetch(problem(401, 'No autorizado'), fileOk());
    fireEvent.click(await renderComparison());

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(authorizationOf(fetchMock, 1)).toBe('Bearer nuevo');
    expect(setAccessToken).toHaveBeenCalledWith('nuevo');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('un 401 sin renovación posible pide volver a ingresar', async () => {
    const fetchMock = stubFetch(problem(401, 'No autorizado'));
    fireEvent.click(await renderComparison());

    expect((await screen.findByRole('alert')).textContent).toMatch(SESSION);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(ensureFreshToken).toHaveBeenCalledTimes(1);
  });

  it('un 401 también después de renovar pide volver a ingresar y no insiste', async () => {
    vi.mocked(ensureFreshToken).mockResolvedValue({ accessToken: 'nuevo' });
    const fetchMock = stubFetch(problem(401, 'No autorizado'), problem(401, 'No autorizado'));
    fireEvent.click(await renderComparison());

    expect((await screen.findByRole('alert')).textContent).toMatch(SESSION);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(ensureFreshToken).toHaveBeenCalledTimes(1);
  });

  it('sin token y sin renovación avisa que la sesión venció y no pide nada al servidor', async () => {
    vi.mocked(readAccessToken).mockReturnValue(null);
    const fetchMock = stubFetch();
    fireEvent.click(await renderComparison());

    expect((await screen.findByRole('alert')).textContent).toMatch(SESSION);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sin token, renueva y descarga con el token nuevo', async () => {
    vi.mocked(readAccessToken).mockReturnValue(null);
    vi.mocked(ensureFreshToken).mockResolvedValue({ accessToken: 'nuevo' });
    const fetchMock = stubFetch(fileOk());
    fireEvent.click(await renderComparison());

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(authorizationOf(fetchMock, 0)).toBe('Bearer nuevo');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('sin token, si el token recién renovado también da 401, no renueva otra vez', async () => {
    vi.mocked(readAccessToken).mockReturnValue(null);
    vi.mocked(ensureFreshToken).mockResolvedValue({ accessToken: 'nuevo' });
    const fetchMock = stubFetch(problem(401, 'No autorizado'));
    fireEvent.click(await renderComparison());

    expect((await screen.findByRole('alert')).textContent).toMatch(SESSION);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(ensureFreshToken).toHaveBeenCalledTimes(1);
  });

  it('si la red falla, pide revisar la conexión', async () => {
    stubFetch(new TypeError('Failed to fetch'));
    fireEvent.click(await renderComparison());

    expect((await screen.findByRole('alert')).textContent).toMatch(/Revisá tu conexión/);
  });

  it('reintentar limpia el aviso apenas empieza el nuevo intento', async () => {
    const second = deferred<Response>();
    stubFetch(problem(500, 'No se pudo generar el PDF'), second.promise);
    const button = await renderComparison();

    fireEvent.click(button);
    await screen.findByRole('alert');
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));

    fireEvent.click(button);
    await waitFor(() => expect(button.textContent).toContain('Generando'));
    expect(screen.queryByRole('alert')).toBeNull();

    await act(async () => second.resolve(fileOk()));
    await waitFor(() => expect(button.textContent).toContain('Descargar PDF'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('si sale bien, descarga con el nombre que manda el servidor y no muestra aviso', async () => {
    const fetchMock = stubFetch(fileOk('Comparativo Gerente.pdf'));
    const button = await renderComparison();

    fireEvent.click(button);

    await waitFor(() => expect(saved).toEqual([{ name: 'Comparativo Gerente.pdf', attached: true }]));
    expect(fetchMock).toHaveBeenCalledWith('/descargar/comparar?ids=7%2C8&detalle=', expect.anything());
    expect(document.querySelector('a[download]')).toBeNull();
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('sin Content-Disposition usa el nombre de respaldo', async () => {
    stubFetch(fileOk());
    fireEvent.click(await renderComparison());

    await waitFor(() => expect(saved).toEqual([{ name: 'Comparativo.pdf', attached: true }]));
  });
});
