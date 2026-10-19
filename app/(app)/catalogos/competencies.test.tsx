// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CatalogPage from './page';
import * as catalogApi from '../../../lib/api/catalog';
import type { PermCode } from '../../../lib/auth/perm';
import { ADMIN_PERMISSIONS, RECRUITER_PERMISSIONS, seedPermissions } from '@/test/session';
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
  granted = RECRUITER_PERMISSIONS;
});

/** Los permisos que devuelve /auth/me para esta prueba. Nada se decide por el rol. */
let granted: readonly PermCode[] = RECRUITER_PERMISSIONS;

function signInWith(permissions: readonly PermCode[]) {
  granted = permissions;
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
  seedPermissions(queryClient, granted);
  return render(
    <QueryClientProvider client={queryClient}>
      <CatalogPage />
    </QueryClientProvider>,
  );
}

describe('Catálogo de competencias: quién puede qué', () => {
  it('la reclutadora lee definiciones y preguntas sin un solo control de escritura', async () => {
    signInWith(RECRUITER_PERMISSIONS);
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([
      { id: 7, competencyId: 1, questionText: '¿Qué aprendió más rápido que sus colegas?', sortOrder: 1, active: true },
    ]);

    renderPage();

    const row = await screen.findByRole('button', { name: /Inteligencia/ });
    fireEvent.click(row);

    expect(await screen.findByText('¿Qué aprendió más rápido que sus colegas?')).toBeDefined();

    // Sin CATALOG_MANAGE: ni bajas, ni edición de preguntas. Las pestañas sí, porque leer empresas
    // es CATALOG_READ.
    expect(screen.getByRole('button', { name: 'Empresas cliente' })).toBeDefined();
    expect(screen.queryByRole('button', { name: /Dar de baja|Reactivar|Agregar/ })).toBeNull();
    expect(screen.queryByLabelText('Mostrar las dadas de baja')).toBeNull();
    expect(screen.queryByLabelText(/no tienen preguntas/)).toBeNull();
    expect(screen.queryByRole('textbox', { name: /pregunta/i })).toBeNull();
    // El único botón que queda por fila es el que la abre.
    const rowButtons = screen.getAllByRole('list').flatMap((list) => within(list).queryAllByRole('button'));
    expect(rowButtons.length).toBeGreaterThan(0);
    for (const button of rowButtons) {
      expect(button.getAttribute('aria-expanded')).not.toBeNull();
    }
  });

  it('la reclutadora que llega con ?tab=clientes ve las empresas: CATALOG_READ alcanza', async () => {
    signInWith(RECRUITER_PERMISSIONS);
    searchParams = new URLSearchParams('tab=clientes');
    const clients = vi.spyOn(catalogApi, 'listClients').mockResolvedValue([]);
    const competencies = vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);

    renderPage();

    expect(await screen.findByText('No hay empresas registradas')).toBeDefined();
    expect(clients).toHaveBeenCalled();
    expect(competencies).not.toHaveBeenCalled();
  });

  it('la Admin ve las pestañas y todos los controles de escritura', async () => {
    signInWith(ADMIN_PERMISSIONS);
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
    signInWith(RECRUITER_PERMISSIONS);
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
    signInWith(ADMIN_PERMISSIONS);
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    renderPage();

    expect(await screen.findByText(/Cargá las preguntas de entrevista de cada competencia/)).toBeDefined();
    const title = screen.getByRole('heading', { level: 1 });
    const tabs = screen.getByRole('navigation', { name: 'Pestañas de catálogos' });
    expect(title.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    cleanup();
    vi.restoreAllMocks();
    signInWith(RECRUITER_PERMISSIONS);
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    renderPage();
    expect(await screen.findByText(/Consultá qué evalúa cada competencia/)).toBeDefined();
    expect(screen.queryByText(/Cargá las preguntas/)).toBeNull();
  });

  it('la Admin filtra las que no tienen preguntas y ve cuántas son', async () => {
    signInWith(ADMIN_PERMISSIONS);
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    renderPage();

    const filter = await screen.findByRole('checkbox', { name: 'Sólo las que no tienen preguntas (1)' });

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
    ['por número con almohadilla', '#12'],
    ['por categoría', 'interpersonal'],
  ])('el buscador encuentra %s', async (_case, term) => {
    signInWith(RECRUITER_PERMISSIONS);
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
    signInWith(ADMIN_PERMISSIONS);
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
  it('el botón se llama por nombre y número, y la definición lo describe sólo abierta', async () => {
    signInWith(RECRUITER_PERMISSIONS);
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([]);
    renderPage();

    const button = await screen.findByRole('button', { name: 'Inteligencia, número 1' });
    // Cerrada: ni descripción ni un aria-controls que apunte a un panel que no existe.
    expect(button.getAttribute('aria-describedby')).toBeNull();
    expect(button.getAttribute('aria-controls')).toBeNull();

    fireEvent.click(button);
    const controls = button.getAttribute('aria-controls') ?? '';
    expect(document.getElementById(controls)).not.toBeNull();
    const describedBy = button.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(describedBy)?.textContent).toBe(
      'Capacidad de adquirir y aplicar conocimientos con rapidez.',
    );
    // Sólo contenido de frase dentro de un botón.
    expect(button.querySelector('div, p, section, ul, ol')).toBeNull();
  });

  it('una dada de baja se marca con etiqueta y no con opacidad', async () => {
    signInWith(ADMIN_PERMISSIONS);
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue([
      ...catalogue,
      competency({ id: 9, number: 40, name: 'Carisma', active: false }),
    ]);
    renderPage();

    const button = await screen.findByRole('button', { name: 'Carisma, número 40, dada de baja' });
    expect(button.textContent).toContain('Dada de baja');

    const css = readFileSync(join(process.cwd(), 'app', '(app)', 'catalogos', 'page.module.css'), 'utf8');
    const rule = css.match(/\.rowInactive\s*\{([^}]*)\}/)?.[1];
    expect(rule).toBeDefined();
    expect(rule).not.toMatch(/opacity/);
  });
});

describe('Correcciones de la revisión', () => {
  it('la fila abierta no se va del filtro "sin preguntas" al cargarle la primera', async () => {
    signInWith(ADMIN_PERMISSIONS);
    const withQuestion = catalogue.map((c) => (c.id === 2 ? { ...c, questionCount: 1 } : c));
    const list = vi
      .spyOn(catalogApi, 'listCompetencies')
      .mockResolvedValueOnce(catalogue)
      .mockResolvedValue(withQuestion);
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([]);
    vi.spyOn(catalogApi, 'addQuestion').mockResolvedValue({ id: 50, message: 'ok' });
    renderPage();

    fireEvent.click(await screen.findByRole('checkbox', { name: /no tienen preguntas/ }));
    fireEvent.click(screen.getByRole('button', { name: /Comunicación oral/ }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Nueva pregunta' }), {
      target: { value: '¿Cómo explica algo técnico a quien no lo es?' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Agregar/ }));

    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByText('1 pregunta')).toBeDefined());
    expect(screen.getByRole('button', { name: /Comunicación oral/ })).toBeDefined();
  });

  it('si se cierra la fila y el guardado falla, el error y el texto quedan a la vista', async () => {
    signInWith(ADMIN_PERMISSIONS);
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([
      { id: 7, competencyId: 1, questionText: 'Original', sortOrder: 1, active: true },
    ]);
    vi.spyOn(catalogApi, 'updateQuestion').mockRejectedValue(new Error('red'));
    renderPage();

    const row = await screen.findByRole('button', { name: /Inteligencia/ });
    fireEvent.click(row);
    const input = await screen.findByDisplayValue('Original');
    fireEvent.change(input, { target: { value: 'Texto nuevo' } });
    // El clic para cerrar dispara el blur, que guarda; la fila se cierra antes de la respuesta.
    fireEvent.blur(input);
    fireEvent.click(row);

    expect(await screen.findByText(/No se guardó el cambio a una pregunta/)).toBeDefined();
    expect(screen.getByText(/Texto nuevo/)).toBeDefined();
    expect(row.getAttribute('aria-expanded')).toBe('false');
  });

  it('al dar de baja con las bajas ocultas, el foco vuelve al buscador', async () => {
    signInWith(ADMIN_PERMISSIONS);
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([]);
    vi.spyOn(catalogApi, 'deactivateCompetency').mockResolvedValue({ message: 'ok' });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Inteligencia/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Dar de baja la competencia' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dar de baja' }));

    const search = screen.getByRole('searchbox', { name: 'Buscar competencias' });
    await waitFor(() => expect(document.activeElement).toBe(search));
  });

  it('catálogo vacío, y búsqueda con filtro que nombra el filtro', async () => {
    signInWith(ADMIN_PERMISSIONS);
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText('El catálogo todavía no tiene competencias')).toBeDefined();

    cleanup();
    vi.restoreAllMocks();
    signInWith(ADMIN_PERMISSIONS);
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    renderPage();
    fireEvent.click(await screen.findByRole('checkbox', { name: /no tienen preguntas/ }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar competencias' }), {
      target: { value: 'inteligencia' },
    });
    expect(screen.getByText('Ninguna competencia sin preguntas coincide con "inteligencia"')).toBeDefined();
    expect(screen.getByText(/desmarcá "Sólo las que no tienen preguntas"/)).toBeDefined();
  });

  it('la entrenabilidad larga se recorta en su columna y el conteo de grupo cumple AA', () => {
    const css = readFileSync(join(process.cwd(), 'app', '(app)', 'catalogos', 'page.module.css'), 'utf8');
    const rules = [...css.matchAll(/\.trainability\s*\{([^}]*)\}/g)].map((m) => m[1]).join('');
    expect(rules).toMatch(/overflow:\s*hidden/);
    expect(rules).toMatch(/text-overflow:\s*ellipsis/);
    const groupCount = css.match(/\.groupCount\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(groupCount).not.toMatch(/--text-faint/);
  });
});

describe('Aviso de preguntas sin guardar en la fila', () => {
  const two = [
    { id: 7, competencyId: 1, questionText: 'Pregunta A', sortOrder: 1, active: true },
    { id: 8, competencyId: 1, questionText: 'Pregunta B', sortOrder: 2, active: true },
  ];

  async function openRow() {
    const row = await screen.findByRole('button', { name: /Inteligencia/ });
    fireEvent.click(row);
    return row;
  }

  it('es por pregunta: guardar B no borra la falla de A', async () => {
    signInWith(ADMIN_PERMISSIONS);
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue(two);
    vi.spyOn(catalogApi, 'updateQuestion').mockImplementation((id) =>
      id === 7 ? Promise.reject(new Error('red')) : Promise.resolve({ message: 'ok' }),
    );
    renderPage();
    const row = await openRow();

    const a = await screen.findByDisplayValue('Pregunta A');
    fireEvent.change(a, { target: { value: 'A editada' } });
    fireEvent.blur(a);
    expect(await screen.findByText(/No se guardó\./)).toBeDefined();

    const b = screen.getByDisplayValue('Pregunta B');
    fireEvent.change(b, { target: { value: 'B editada' } });
    fireEvent.blur(b);
    expect(await screen.findByText('Guardado')).toBeDefined();

    fireEvent.click(row);
    expect(await screen.findByText(/“A editada”/)).toBeDefined();
  });

  it('con la fila abierta no se duplica: la nota aparece sólo al cerrarla, y se puede descartar', async () => {
    signInWith(ADMIN_PERMISSIONS);
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue(two);
    vi.spyOn(catalogApi, 'updateQuestion').mockRejectedValue(new Error('red'));
    renderPage();
    const row = await openRow();

    const a = await screen.findByDisplayValue('Pregunta A');
    fireEvent.change(a, { target: { value: 'A editada' } });
    fireEvent.blur(a);
    expect(await screen.findByText(/No se guardó\./)).toBeDefined();
    expect(screen.queryByText(/No se guardó el cambio a una pregunta/)).toBeNull();

    fireEvent.click(row);
    expect(screen.getByText(/No se guardó el cambio a una pregunta/)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(screen.queryByText(/No se guardó el cambio a una pregunta/)).toBeNull();
  });

  it('dos fallas se muestran las dos', async () => {
    signInWith(ADMIN_PERMISSIONS);
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue(two);
    vi.spyOn(catalogApi, 'updateQuestion').mockRejectedValue(new Error('red'));
    renderPage();
    const row = await openRow();

    for (const [from, to] of [['Pregunta A', 'A editada'], ['Pregunta B', 'B editada']]) {
      const input = await screen.findByDisplayValue(from);
      fireEvent.change(input, { target: { value: to } });
      fireEvent.blur(input);
    }
    await waitFor(() => expect(screen.getAllByText(/No se guardó\./)).toHaveLength(2));

    fireEvent.click(row);
    const note = screen.getByText(/No se guardaron cambios a 2 preguntas/);
    expect(note.textContent).toContain('pregunta 1, “A editada”; pregunta 2, “B editada”');
  });

  it('el catálogo vacío le habla a la Admin como a quien administra', async () => {
    signInWith(ADMIN_PERMISSIONS);
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue([]);
    renderPage();
    expect(
      await screen.findByText('No hay competencias cargadas. Revisá la carga inicial del método con soporte técnico.'),
    ).toBeDefined();
  });
});

describe('Reabrir la fila con un cambio sin guardar', () => {
  it('la pregunta arranca con el texto nuevo y el aviso, no con el viejo', async () => {
    signInWith(ADMIN_PERMISSIONS);
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([
      { id: 7, competencyId: 1, questionText: 'Original', sortOrder: 1, active: true },
    ]);
    let reject: (error: Error) => void = () => {};
    vi.spyOn(catalogApi, 'updateQuestion').mockImplementation(() => new Promise((_r, j) => (reject = j)));
    renderPage();

    const row = await screen.findByRole('button', { name: /Inteligencia/ });
    fireEvent.click(row);
    const input = await screen.findByDisplayValue('Original');
    fireEvent.change(input, { target: { value: 'Texto nuevo' } });
    fireEvent.blur(input);
    fireEvent.click(row);
    await act(async () => reject(new Error('red')));
    expect(screen.getByText(/No se guardó el cambio a una pregunta/)).toBeDefined();

    fireEvent.click(row);
    expect(await screen.findByDisplayValue('Texto nuevo')).toBeDefined();
    expect(screen.queryByDisplayValue('Original')).toBeNull();
    expect(screen.getByText(/No se guardó\./)).toBeDefined();
  });
});

describe('Volver al texto guardado descarta el aviso', () => {
  it.each([
    ['escribiendo el texto guardado', 'Original'],
    ['vaciando el campo', '   '],
  ])('%s', async (_case, typed) => {
    signInWith(ADMIN_PERMISSIONS);
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(catalogue);
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([
      { id: 7, competencyId: 1, questionText: 'Original', sortOrder: 1, active: true },
    ]);
    vi.spyOn(catalogApi, 'updateQuestion').mockRejectedValue(new Error('red'));
    renderPage();

    const row = await screen.findByRole('button', { name: /Inteligencia/ });
    fireEvent.click(row);
    const input = await screen.findByDisplayValue('Original');
    fireEvent.change(input, { target: { value: 'Texto nuevo' } });
    fireEvent.blur(input);
    expect(await screen.findByText(/No se guardó\./)).toBeDefined();

    fireEvent.change(input, { target: { value: typed } });
    fireEvent.blur(input);
    expect(screen.queryByText(/No se guardó\./)).toBeNull();

    fireEvent.click(row);
    expect(screen.queryByText(/No se guardó el cambio a una pregunta/)).toBeNull();
  });
});
