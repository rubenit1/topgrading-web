// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SnapshotComparison } from '@/lib/api/snapshot';
import { getComparison } from '@/lib/api/snapshot';
import { readAccessToken } from '@/lib/api/client';
import { deferred, fileOk, problem, stubFetch, stubFileSave } from '@/lib/testing/downloadFetch';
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

beforeEach(() => {
  vi.mocked(getComparison).mockResolvedValue(comparison);
  vi.mocked(readAccessToken).mockReturnValue('token');
  stubFileSave();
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

  it('un 401 pide volver a ingresar', async () => {
    stubFetch(problem(401, 'No autorizado'));
    fireEvent.click(await renderComparison());

    expect((await screen.findByRole('alert')).textContent).toMatch(SESSION);
  });

  it('sin token avisa que la sesión venció y no pide nada al servidor', async () => {
    vi.mocked(readAccessToken).mockReturnValue(null);
    const fetchMock = stubFetch();
    fireEvent.click(await renderComparison());

    expect((await screen.findByRole('alert')).textContent).toMatch(SESSION);
    expect(fetchMock).not.toHaveBeenCalled();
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

  it('si sale bien, descarga y no muestra aviso', async () => {
    const fetchMock = stubFetch(fileOk('Comparativo.pdf'));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const button = await renderComparison();

    fireEvent.click(button);

    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith('/descargar/comparar?ids=7%2C8&detalle=', expect.anything());
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
