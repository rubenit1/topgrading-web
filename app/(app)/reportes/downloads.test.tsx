// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RECRUITER_PERMISSIONS, seedPermissions } from '@/test/session';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ReportesPage from './page';
import * as reportApi from '../../../lib/api/report';
import * as vacancyApi from '../../../lib/api/vacancy';
import * as clientApi from '../../../lib/api/client';
import {
  authorizationOf,
  deferred,
  fileOk,
  problem,
  stubFetch,
  stubFileSave,
  type SavedFile,
} from '@/lib/testing/downloadFetch';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => '/reportes',
  useSearchParams: () => new URLSearchParams(''),
}));

async function renderReports() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  seedPermissions(client, RECRUITER_PERMISSIONS);
  await act(async () => {
    render(
      <QueryClientProvider client={client}>
        <ReportesPage />
      </QueryClientProvider>,
    );
  });
}

let saved: SavedFile[] = [];

beforeEach(() => {
  vi.spyOn(vacancyApi, 'listClients').mockResolvedValue([]);
  vi.spyOn(vacancyApi, 'listRecruiters').mockResolvedValue([]);
  vi.spyOn(reportApi, 'getClientReport').mockResolvedValue([]);
  vi.spyOn(clientApi, 'readAccessToken').mockReturnValue('token');
  vi.spyOn(clientApi, 'ensureFreshToken').mockResolvedValue(null);
  vi.spyOn(clientApi, 'setAccessToken').mockImplementation(() => {});
  saved = stubFileSave();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const buttons = [
  {
    label: 'Descargar CSV',
    failed: /No se pudo descargar el CSV\. Volvé a intentar en unos minutos\./,
    session: /Tu sesión venció\. Volvé a ingresar y descargá el CSV de nuevo\./,
    url: '/api/report/client/csv?',
    fallbackName: 'Reporte-client.csv',
  },
  {
    label: 'Descargar PDF',
    failed: /No se pudo generar el PDF del reporte\. Volvé a intentar en unos minutos; Descargar CSV trae los mismos datos\./,
    session: /Tu sesión venció\. Volvé a ingresar y descargá el PDF de nuevo\./,
    url: '/descargar/reporte/empresa?',
    fallbackName: 'Reporte-empresa.pdf',
  },
];

describe.each(buttons)('Reportería: $label', ({ label, failed, session, url, fallbackName }) => {
  const button = () => screen.getByRole('button', { name: new RegExp(label) }) as HTMLButtonElement;

  it('si el servidor falla, lo dice y el botón vuelve a habilitarse', async () => {
    stubFetch(problem(500, 'No se pudo generar el PDF'));
    await renderReports();

    fireEvent.click(button());

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(failed);
    // El contenedor que `page.module.css` oculta al imprimir.
    expect(alert.closest('[class*="downloadAlerts"]')).not.toBeNull();
    await waitFor(() => expect(button().disabled).toBe(false));
  });

  // Un token vencido es lo normal: se renueva y se reintenta una vez antes de hablar de sesión.
  it('un 401 renueva el token, reintenta una vez y descarga sin aviso', async () => {
    vi.spyOn(clientApi, 'ensureFreshToken').mockResolvedValue({ accessToken: 'nuevo' });
    const fetchMock = stubFetch(problem(401, 'No autorizado'), fileOk());
    await renderReports();
    fireEvent.click(button());

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(authorizationOf(fetchMock, 1)).toBe('Bearer nuevo');
    expect(clientApi.setAccessToken).toHaveBeenCalledWith('nuevo');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('un 401 sin renovación posible pide volver a ingresar', async () => {
    const fetchMock = stubFetch(problem(401, 'No autorizado'));
    await renderReports();
    fireEvent.click(button());

    expect((await screen.findByRole('alert')).textContent).toMatch(session);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(clientApi.ensureFreshToken).toHaveBeenCalledTimes(1);
  });

  it('un 401 también después de renovar pide volver a ingresar y no insiste', async () => {
    vi.spyOn(clientApi, 'ensureFreshToken').mockResolvedValue({ accessToken: 'nuevo' });
    const fetchMock = stubFetch(problem(401, 'No autorizado'), problem(401, 'No autorizado'));
    await renderReports();
    fireEvent.click(button());

    expect((await screen.findByRole('alert')).textContent).toMatch(session);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(clientApi.ensureFreshToken).toHaveBeenCalledTimes(1);
  });

  it('sin token y sin renovación avisa que la sesión venció y no pide nada al servidor', async () => {
    vi.spyOn(clientApi, 'readAccessToken').mockReturnValue(null);
    const fetchMock = stubFetch();
    await renderReports();
    fireEvent.click(button());

    expect((await screen.findByRole('alert')).textContent).toMatch(session);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sin token, renueva y descarga con el token nuevo', async () => {
    vi.spyOn(clientApi, 'readAccessToken').mockReturnValue(null);
    vi.spyOn(clientApi, 'ensureFreshToken').mockResolvedValue({ accessToken: 'nuevo' });
    const fetchMock = stubFetch(fileOk());
    await renderReports();
    fireEvent.click(button());

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(authorizationOf(fetchMock, 0)).toBe('Bearer nuevo');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('sin token, si el token recién renovado también da 401, no renueva otra vez', async () => {
    vi.spyOn(clientApi, 'readAccessToken').mockReturnValue(null);
    vi.spyOn(clientApi, 'ensureFreshToken').mockResolvedValue({ accessToken: 'nuevo' });
    const fetchMock = stubFetch(problem(401, 'No autorizado'));
    await renderReports();
    fireEvent.click(button());

    expect((await screen.findByRole('alert')).textContent).toMatch(session);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(clientApi.ensureFreshToken).toHaveBeenCalledTimes(1);
  });

  it('si la red falla, pide revisar la conexión', async () => {
    stubFetch(new TypeError('Failed to fetch'));
    await renderReports();
    fireEvent.click(button());

    expect((await screen.findByRole('alert')).textContent).toMatch(/Revisá tu conexión/);
  });

  it('reintentar limpia el aviso apenas empieza el nuevo intento', async () => {
    const second = deferred<Response>();
    stubFetch(problem(500, 'Error'), second.promise);
    await renderReports();

    fireEvent.click(button());
    await screen.findByRole('alert');
    await waitFor(() => expect(button().disabled).toBe(false));

    fireEvent.click(button());
    await waitFor(() => expect(button().disabled).toBe(true));
    expect(screen.queryByRole('alert')).toBeNull();

    await act(async () => second.resolve(fileOk()));
    await waitFor(() => expect(button().disabled).toBe(false));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('si sale bien, descarga con el nombre que manda el servidor y no muestra aviso', async () => {
    const fetchMock = stubFetch(fileOk('Reporte julio.dat'));
    await renderReports();

    fireEvent.click(button());

    await waitFor(() => expect(saved).toEqual([{ name: 'Reporte julio.dat', attached: true }]));
    expect(String(fetchMock.mock.calls[0][0])).toContain(url);
    expect(document.querySelector('a[download]')).toBeNull();
    await waitFor(() => expect(button().disabled).toBe(false));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('sin Content-Disposition usa el nombre de respaldo', async () => {
    stubFetch(fileOk());
    await renderReports();
    fireEvent.click(button());

    await waitFor(() => expect(saved).toEqual([{ name: fallbackName, attached: true }]));
  });
});
