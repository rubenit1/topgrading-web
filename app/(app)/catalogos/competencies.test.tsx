// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CatalogPage from './page';
import * as catalogApi from '../../../lib/api/catalog';
import * as sessionModule from '../../../lib/auth/session';
import type { RoleCode } from '../../../lib/api/auth';
import type { Competency } from '../../../lib/api/catalog';

let searchParams = new URLSearchParams();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/catalogos',
  useSearchParams: () => searchParams,
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  searchParams = new URLSearchParams();
});

function signInAs(role: RoleCode) {
  vi.spyOn(sessionModule, 'useSession').mockReturnValue({
    user: { id: 1, fullName: 'Prueba', role, mustChangePassword: false },
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
    clearPasswordChangeRequirement: vi.fn(),
  });
}

function competency(overrides: Partial<Competency>): Competency {
  return {
    id: 1,
    number: 1,
    name: 'Inteligencia',
    definition: 'Capacidad de adquirir y aplicar conocimientos con rapidez.',
    categoryName: 'Intelectuales',
    trainabilityCode: 'HARD',
    trainabilityName: 'Muy difícil de cambiar',
    questionCount: 2,
    active: true,
    ...overrides,
  };
}

const catalogue: Competency[] = [
  competency({ id: 1 }),
  competency({
    id: 2,
    number: 12,
    name: 'Comunicación oral',
    definition: 'Se expresa con claridad frente a grupos y en conversaciones uno a uno.',
    categoryName: 'Interpersonales',
    trainabilityCode: null,
    trainabilityName: null,
    questionCount: 0,
  }),
];

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <CatalogPage />
    </QueryClientProvider>,
  );
}

describe('Catálogo de competencias: quién puede qué', () => {
  it('la reclutadora lee definiciones y preguntas sin un solo control de escritura', async () => {
    signInAs('RECRUITER');
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([
      { id: 7, competencyId: 1, questionText: '¿Qué aprendió más rápido que sus colegas?', sortOrder: 1, active: true },
    ]);

    renderPage();

    const row = await screen.findByRole('button', { name: /Inteligencia/ });
    fireEvent.click(row);

    expect(await screen.findByText('¿Qué aprendió más rápido que sus colegas?')).toBeDefined();

    // Ni pestañas de empresas, ni bajas, ni edición de preguntas.
    expect(screen.queryByText('Empresas cliente')).toBeNull();
    expect(screen.queryByRole('button', { name: /Dar de baja|Reactivar|Agregar|Guardar/ })).toBeNull();
    expect(screen.queryByLabelText('Mostrar las dadas de baja')).toBeNull();
    expect(screen.queryByLabelText(/no tienen preguntas/)).toBeNull();
    expect(screen.queryByRole('textbox', { name: /pregunta/i })).toBeNull();
    // El único botón que queda por fila es el que la abre.
    for (const button of screen.getAllByRole('button')) {
      expect(button.getAttribute('aria-expanded')).not.toBeNull();
    }
  });

  it('la reclutadora que llega con ?tab=clientes ve competencias, no empresas', async () => {
    signInAs('RECRUITER');
    searchParams = new URLSearchParams('tab=clientes');
    const clients = vi.spyOn(catalogApi, 'listClients').mockResolvedValue([]);
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);

    renderPage();

    expect(await screen.findByRole('button', { name: /Inteligencia/ })).toBeDefined();
    expect(clients).not.toHaveBeenCalled();
  });

  it('la Admin ve las pestañas y todos los controles de escritura', async () => {
    signInAs('ADMIN');
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([
      { id: 7, competencyId: 1, questionText: '¿Qué aprendió más rápido que sus colegas?', sortOrder: 1, active: true },
    ]);

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Inteligencia/ }));

    expect(screen.getByRole('button', { name: 'Empresas cliente' })).toBeDefined();
    expect(screen.getByLabelText('Mostrar las dadas de baja')).toBeDefined();
    expect(await screen.findByDisplayValue('¿Qué aprendió más rápido que sus colegas?')).toBeDefined();
    expect(screen.getByRole('button', { name: /Agregar/ })).toBeDefined();
    const expanded = screen.getByRole('button', { name: /Inteligencia/ }).closest('li') as HTMLElement;
    expect(within(expanded).getByRole('button', { name: 'Dar de baja la competencia' })).toBeDefined();
  });
});

describe('Entrenabilidad', () => {
  it('lleva etiqueta, se abrevia desde el código y muestra una raya cuando no hay dato', async () => {
    signInAs('RECRUITER');
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue([
      ...catalogue,
      competency({ id: 3, number: 20, name: 'Iniciativa', trainabilityCode: 'EASY', trainabilityName: 'Relativamente fácil de cambiar' }),
      competency({ id: 4, number: 21, name: 'Resiliencia', trainabilityCode: 'FEASIBLE', trainabilityName: 'Difícil pero factible' }),
    ]);

    renderPage();
    await screen.findByRole('button', { name: /Inteligencia/ });

    const labels = screen.getAllByTestId('trainability').map((node) => node.textContent);
    expect(labels).toEqual([
      'Entrenable: Muy difícil',
      'Entrenable: Fácil',
      'Entrenable: Con esfuerzo',
      'Entrenable: —sin dato',
    ]);
    // Se explica una vez qué quiere decir.
    expect(screen.getByText(/tiene que traerlo el candidato/)).toBeDefined();
  });
});

describe('La pantalla dice su trabajo', () => {
  it('el subtítulo cambia según quién la usa, y el título va antes que las pestañas', async () => {
    signInAs('ADMIN');
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    renderPage();

    expect(await screen.findByText(/Cargá las preguntas de entrevista de cada competencia/)).toBeDefined();
    const title = screen.getByRole('heading', { level: 1 });
    const tabs = screen.getByRole('navigation', { name: 'Pestañas de catálogos' });
    expect(title.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    cleanup();
    vi.restoreAllMocks();
    signInAs('RECRUITER');
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    renderPage();
    expect(await screen.findByText(/Consultá qué evalúa cada competencia/)).toBeDefined();
    expect(screen.queryByText(/Cargá las preguntas/)).toBeNull();
  });

  it('la Admin filtra las que no tienen preguntas y ve cuántas son', async () => {
    signInAs('ADMIN');
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    renderPage();

    const filter = await screen.findByLabelText(/Sólo las que no tienen preguntas/);
    expect(filter.closest('label')?.textContent).toContain('1');

    fireEvent.click(filter);

    expect(screen.queryByRole('button', { name: /Inteligencia/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Comunicación oral/ })).toBeDefined();
  });

  it.each([
    ['sin tilde', 'comunicacion'],
    ['en mayúsculas', 'COMUNICACIÓN'],
    ['por la definición', 'claridad frente'],
    ['por la definición sin tildes', 'conversacion'],
    ['por número', '12'],
    ['por categoría', 'interpersonal'],
  ])('el buscador encuentra %s', async (_case, term) => {
    signInAs('RECRUITER');
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    renderPage();
    await screen.findByRole('button', { name: /Inteligencia/ });

    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar competencias' }), {
      target: { value: term },
    });

    expect(screen.getByRole('button', { name: /Comunicación oral/ })).toBeDefined();
    expect(screen.queryByRole('button', { name: /Inteligencia/ })).toBeNull();
  });

  it('"Dar de baja" sólo aparece dentro de la fila abierta', async () => {
    signInAs('ADMIN');
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([]);
    renderPage();

    const row = await screen.findByRole('button', { name: /Inteligencia/ });
    expect(screen.queryByRole('button', { name: /Dar de baja la competencia/ })).toBeNull();

    fireEvent.click(row);

    const buttons = screen.getAllByRole('button', { name: /Dar de baja la competencia/ });
    expect(buttons).toHaveLength(1);
    const panel = document.getElementById(row.getAttribute('aria-controls') ?? '');
    expect(panel?.contains(buttons[0])).toBe(true);
  });
});

describe('Fila de competencia: accesibilidad', () => {
  it('el botón se llama por nombre y número, y la definición es su descripción', async () => {
    signInAs('RECRUITER');
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    renderPage();

    const button = await screen.findByRole('button', { name: 'Inteligencia, número 1' });
    const describedBy = button.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(describedBy)?.textContent).toBe(
      'Capacidad de adquirir y aplicar conocimientos con rapidez.',
    );
    // Sólo contenido de frase dentro de un botón.
    expect(button.querySelector('div, p, section, ul, ol')).toBeNull();
  });

  it('una dada de baja se marca con etiqueta y no con opacidad', async () => {
    signInAs('ADMIN');
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue([
      ...catalogue,
      competency({ id: 9, number: 40, name: 'Carisma', active: false }),
    ]);
    renderPage();

    const button = await screen.findByRole('button', { name: 'Carisma, número 40, dada de baja' });
    expect(button.textContent).toContain('Dada de baja');

    const css = readFileSync(join(process.cwd(), 'app', '(app)', 'catalogos', 'page.module.css'), 'utf8');
    expect(css).not.toMatch(/opacity\s*:/);
  });
});
