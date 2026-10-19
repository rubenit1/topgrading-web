// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EvaluationScope } from './EvaluationScope';
import * as vacancyApi from '../../lib/api/vacancy';
import * as catalogApi from '../../lib/api/catalog';
import { ApiError } from '../../lib/api/client';
import { ErrorCode } from '../../lib/api/problem';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function competency(id: number, name: string, active = true) {
  return {
    id, number: id, name, definition: `Definición de ${name}.`, categoryName: 'Intelectual',
    trainabilityCode: null, trainabilityName: null, questionCount: 0, active,
  };
}

const CATALOG = [competency(1, 'Inteligencia'), competency(2, 'Juicio'), competency(3, 'Análisis')];

beforeEach(() => {
  vi.spyOn(vacancyApi, 'getVacancyCompetencies').mockResolvedValue([
    { competencyId: 1, number: 1, name: 'Inteligencia', categoryName: 'Intelectual', scored: false },
    { competencyId: 2, number: 2, name: 'Juicio', categoryName: 'Intelectual', scored: false },
  ]);
  vi.spyOn(vacancyApi, 'getCultureQuestions').mockResolvedValue([]);
  vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(CATALOG);
});

/** Sin candidatos todavía: el editor se abre solo, que es como lo encuentra la reclutadora. */
async function renderEditor() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <EvaluationScope
        vacancyId={7}
        templateName={null}
        open
        canEditCompetencies
        canEditCulture
        hasApplications={false}
      />
    </QueryClientProvider>,
  );
  await screen.findByRole('checkbox', { name: /Inteligencia/ });
}

function isChecked(name: RegExp) {
  return (screen.getByRole('checkbox', { name }) as HTMLInputElement).checked;
}

describe('Editor del alcance: lo nuevo del selector también vale acá', () => {
  it('muestra la definición, busca sin tildes y tiene «Ver solo las elegidas»', async () => {
    await renderEditor();

    expect(screen.getByText('Definición de Juicio.')).toBeDefined();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar competencia' }), {
      target: { value: 'analisis' },
    });
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: /Análisis/ })).toBeDefined();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar competencia' }), {
      target: { value: '' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ver solo las elegidas' }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
  });

  it('una competencia que la vacante evalúa y se dio de baja se marca así, para poder sacarla', async () => {
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue([
      competency(1, 'Inteligencia'),
      competency(2, 'Juicio', false),
    ]);
    await renderEditor();

    expect(screen.getByRole('checkbox', { name: '2 Juicio dada de baja' })).toBeDefined();
  });
});

describe('Editor del alcance: al guardar', () => {
  it('la próxima edición arranca sin búsqueda ni filtro', async () => {
    vi.spyOn(vacancyApi, 'setVacancyCompetencies').mockResolvedValue({ message: 'ok' });
    await renderEditor();

    fireEvent.click(screen.getByRole('checkbox', { name: /Análisis/ }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar competencia' }), {
      target: { value: 'juicio' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ver solo las elegidas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar competencias' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Editar competencias' }));

    expect(
      (screen.getByRole('searchbox', { name: 'Buscar competencia' }) as HTMLInputElement).value,
    ).toBe('');
    expect(
      screen.getByRole('button', { name: 'Ver solo las elegidas' }).getAttribute('aria-pressed'),
    ).toBe('false');
  });
});

describe('Editor del alcance: 40401 al guardar', () => {
  it('si fue una competencia dada de baja, la desmarca sola y no manda a recargar', async () => {
    const save = vi
      .spyOn(vacancyApi, 'setVacancyCompetencies')
      .mockRejectedValue(new ApiError(404, ErrorCode.notFound, 'Not found'));
    const catalog = vi.spyOn(catalogApi, 'listCompetencies');
    await renderEditor();
    catalog.mockResolvedValue(
      CATALOG.map((item) => (item.id === 3 ? { ...item, active: false } : item)),
    );

    fireEvent.click(screen.getByRole('checkbox', { name: /Análisis/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar competencias' }));

    expect(await screen.findByText(/«Análisis» se dio de baja del catálogo y se desmarcó/)).toBeDefined();
    // No afirma cuándo: pudo estar dada de baja desde antes de abrir el editor.
    expect(screen.queryByText(/Mientras editabas/)).toBeNull();
    expect(save).toHaveBeenCalledWith(7, [1, 2, 3]);
    expect(screen.queryByRole('checkbox', { name: /Análisis/ })).toBeNull();
    expect(isChecked(/Inteligencia/)).toBe(true);
    expect(isChecked(/Juicio/)).toBe(true);
    expect(screen.queryByText(/Recargá/)).toBeNull();
  });

  it('si el catálogo no lo explica, lo que falta es la vacante, y lo dice sin mandar a recargar', async () => {
    vi.spyOn(vacancyApi, 'setVacancyCompetencies').mockRejectedValue(
      new ApiError(404, ErrorCode.notFound, 'Not found'),
    );
    await renderEditor();

    fireEvent.click(screen.getByRole('checkbox', { name: /Análisis/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar competencias' }));

    expect(await screen.findByText(/esta vacante ya no está disponible/)).toBeDefined();
    expect(isChecked(/Análisis/)).toBe(true);
    expect(screen.queryByText(/Recargá/)).toBeNull();
  });

  it('si el catálogo no se puede recargar, no afirma que la vacante ya no existe', async () => {
    vi.spyOn(vacancyApi, 'setVacancyCompetencies').mockRejectedValue(
      new ApiError(404, ErrorCode.notFound, 'Not found'),
    );
    const catalog = vi.spyOn(catalogApi, 'listCompetencies');
    await renderEditor();
    catalog.mockRejectedValue(new ApiError(500, ErrorCode.internal, 'Error'));

    fireEvent.click(screen.getByRole('checkbox', { name: /Análisis/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar competencias' }));

    expect(await screen.findByText(/no se pudo recargar el catálogo para saber qué/)).toBeDefined();
    expect(screen.queryByText(/ya no está disponible\. Volvé al listado/)).toBeNull();
    expect(isChecked(/Análisis/)).toBe(true);
  });

  it('una ya calificada y dada de baja traba el alcance, y lo dice en vez de culpar a la vacante', async () => {
    vi.spyOn(vacancyApi, 'getVacancyCompetencies').mockResolvedValue([
      { competencyId: 1, number: 1, name: 'Inteligencia', categoryName: 'Intelectual', scored: false },
      { competencyId: 2, number: 2, name: 'Juicio', categoryName: 'Intelectual', scored: true },
    ]);
    vi.spyOn(vacancyApi, 'setVacancyCompetencies').mockRejectedValue(
      new ApiError(404, ErrorCode.notFound, 'Not found'),
    );
    const catalog = vi.spyOn(catalogApi, 'listCompetencies');
    await renderEditor();
    catalog.mockResolvedValue(
      CATALOG.map((item) => (item.id === 2 ? { ...item, active: false } : item)),
    );

    fireEvent.click(screen.getByRole('checkbox', { name: /Análisis/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar competencias' }));

    expect(
      await screen.findByText(/«Juicio» ya se calificó y se dio de baja.*Pedile a quien administra el catálogo que la reactive/),
    ).toBeDefined();
    expect(screen.queryByText(/ya no está disponible\. Volvé al listado/)).toBeNull();
    // Sigue marcada: quitarla borraría su calificación.
    expect(isChecked(/Juicio/)).toBe(true);
  });

  it('los demás fallos conservan su mensaje', async () => {
    vi.spyOn(vacancyApi, 'setVacancyCompetencies').mockRejectedValue(
      new ApiError(422, ErrorCode.vacancyClosed, 'Closed'),
    );
    await renderEditor();

    fireEvent.click(screen.getByRole('checkbox', { name: /Análisis/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar competencias' }));

    expect(await screen.findByText(/Esta vacante se cerró mientras editabas/)).toBeDefined();
    await waitFor(() => expect(isChecked(/Análisis/)).toBe(true));
  });
});

/**
 * Una clase de CSS module que no existe no falla en ningún lado: `styles.retry` daba undefined y
 * el botón «Reintentar» salía con el aspecto del navegador. Esto recorre el código y falla si se
 * nombra una clase que la hoja no define.
 */
describe('Las clases que se usan existen en su hoja', () => {
  it.each([
    ['components/vacancy/EvaluationScope.tsx', 'components/vacancy/EvaluationScope.module.css'],
    ['app/(app)/vacantes/page.tsx', 'app/(app)/vacantes/page.module.css'],
  ])('%s', (source, sheet) => {
    const root = path.resolve(__dirname, '../..');
    const code = readFileSync(path.join(root, source), 'utf8');
    // Sin comentarios: uno que menciona `.retry` no la define.
    const css = readFileSync(path.join(root, sheet), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

    const used = new Set([...code.matchAll(/styles\.(\w+)/g)].map((match) => match[1]));
    const defined = new Set([...css.matchAll(/\.([A-Za-z_][\w-]*)/g)].map((match) => match[1]));

    expect([...used].filter((name) => !defined.has(name))).toEqual([]);
  });
});

describe('La definición entera con teclado', () => {
  // jsdom no aplica CSS: se comprueba la regla. Con `:focus-within`, un clic también la expandía
  // y la fila empujaba la grilla bajo el cursor; sólo el foco de teclado la abre.
  it('se abre con :focus-visible de la casilla, no con cualquier foco de la fila', () => {
    const css = readFileSync(
      path.resolve(__dirname, 'EvaluationScope.module.css'),
      'utf8',
    ).replace(/\/\*[\s\S]*?\*\//g, '');

    expect(css).toMatch(/\.choice:has\(input:focus-visible\) \.definition\s*\{[^}]*line-clamp: unset/);
    expect(css).not.toMatch(/\.choice:focus-within/);
  });
});
