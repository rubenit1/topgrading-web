// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import VacanciesPage from './page';
import * as vacancyApi from '../../../lib/api/vacancy';
import * as catalogApi from '../../../lib/api/catalog';
import { ApiError } from '../../../lib/api/client';
import { ErrorCode } from '../../../lib/api/problem';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function competency(
  id: number,
  name: string,
  categoryName: string,
  active = true,
  definition = '',
) {
  return {
    id, number: id, name, definition, categoryName,
    trainabilityCode: null, trainabilityName: null, questionCount: 0, active,
  };
}

const CATALOG = [
  competency(1, 'Inteligencia', 'Intelectual', true, 'Adquiere y entiende información con rapidez.'),
  competency(2, 'Juicio', 'Intelectual', true, 'Toma decisiones sensatas con información incompleta.'),
  competency(3, 'Retirada', 'Intelectual', false),
  competency(4, 'Liderazgo', 'Gestión de personas', true, 'Fija la dirección y consigue que la sigan.'),
  competency(5, 'Comunicación oral', 'Interpersonal'),
];

beforeEach(() => {
  vi.spyOn(vacancyApi, 'listVacancies').mockResolvedValue([]);
  vi.spyOn(vacancyApi, 'listClients').mockResolvedValue([
    { id: 4, name: 'Polinsa', vacancyCount: 0, openCount: 0, active: true, createdAt: '2026-10-01T00:00:00Z' },
  ]);
  vi.spyOn(vacancyApi, 'listRecruiters').mockResolvedValue([{ id: 12, fullName: 'Daphnee Lamadrid' }]);
  vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue(CATALOG);
});

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <VacanciesPage />
    </QueryClientProvider>,
  );
}

async function openAndFill() {
  renderPage();
  fireEvent.click(screen.getByRole('button', { name: /Nueva vacante/ }));

  fireEvent.change(screen.getByLabelText('Puesto'), {
    target: { value: 'Generalista de Recursos Humanos' },
  });
  await screen.findByRole('option', { name: 'Polinsa' });
  fireEvent.change(screen.getByLabelText('Empresa'), { target: { value: '4' } });
  await screen.findByRole('option', { name: 'Daphnee Lamadrid' });
  fireEvent.change(screen.getByLabelText('Reclutadora a cargo'), { target: { value: '12' } });
  fireEvent.change(screen.getByLabelText(/mínimo/), { target: { value: '8000' } });
  fireEvent.change(screen.getByLabelText(/máximo/), { target: { value: '10000' } });
  await screen.findByRole('checkbox', { name: /Inteligencia/ });
}

describe('Nueva vacante: competencias elegidas a mano (V022)', () => {
  it('ya no pide plantilla ni la consulta, y no ofrece competencias retiradas', async () => {
    const templates = vi.spyOn(vacancyApi, 'listTemplates').mockResolvedValue([]);
    await openAndFill();

    expect(screen.queryByLabelText('Perfil de competencias')).toBeNull();
    expect(templates).not.toHaveBeenCalled();
    // Una competencia inactiva sólo se dibuja con la etiqueta "retirada del catálogo".
    expect(screen.queryByText('retirada del catálogo')).toBeNull();
    expect(screen.getAllByRole('checkbox')).toHaveLength(4);
  });

  it('el buscador filtra la lista', async () => {
    await openAndFill();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar competencia' }), {
      target: { value: 'juic' },
    });

    expect(screen.getByRole('checkbox', { name: /Juicio/ })).toBeDefined();
    expect(screen.queryByRole('checkbox', { name: /Inteligencia/ })).toBeNull();
  });

  it('no envía nada sin al menos una competencia, dice por qué y el aviso se va al elegir', async () => {
    // Con mock: si alguna vez se llamara, no debe salir un fetch real desde jsdom.
    const create = vi.spyOn(vacancyApi, 'createVacancy').mockResolvedValue({ id: 9, message: 'ok' });
    await openAndFill();

    fireEvent.click(screen.getByRole('button', { name: 'Crear vacante' }));

    expect(await screen.findByText(/Elegí al menos una competencia/)).toBeDefined();
    // handleSubmit es asíncrono: se le da la vuelta completa antes de afirmar que no llamó.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(create).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('checkbox', { name: /Juicio/ }));
    expect(screen.queryByText(/Elegí al menos una competencia/)).toBeNull();
  });

  it('marcar y desmarcar deja otra vez cero elegidas y vuelve a bloquear el envío', async () => {
    const create = vi.spyOn(vacancyApi, 'createVacancy').mockResolvedValue({ id: 9, message: 'ok' });
    await openAndFill();

    const juicio = screen.getByRole('checkbox', { name: /Juicio/ });
    fireEvent.click(juicio);
    expect(screen.getByText(/^1 elegida$/)).toBeDefined();
    fireEvent.click(juicio);
    expect(screen.getByText(/^0 elegidas$/)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Crear vacante' }));

    expect(await screen.findByText(/Elegí al menos una competencia/)).toBeDefined();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(create).not.toHaveBeenCalled();
  });

  it('envía las competencias elegidas y ninguna plantilla', async () => {
    const create = vi.spyOn(vacancyApi, 'createVacancy').mockResolvedValue({ id: 9, message: 'ok' });
    await openAndFill();

    fireEvent.click(screen.getByRole('checkbox', { name: /Juicio/ }));
    expect(screen.getByText(/^1 elegida$/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Crear vacante' }));

    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    const body = create.mock.calls[0][0];
    expect(body.competencyIds).toEqual([2]);
    expect(body).not.toHaveProperty('positionTemplateId');
  });

  it('una competencia retirada mientras se armaba la vacante se explica, no se pide reintentar', async () => {
    vi.spyOn(vacancyApi, 'createVacancy').mockRejectedValue(
      new ApiError(404, ErrorCode.notFound, 'Not found'),
    );
    await openAndFill();

    fireEvent.click(screen.getByRole('checkbox', { name: /Inteligencia/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Crear vacante' }));

    expect(await screen.findByText(/se retiró del catálogo/)).toBeDefined();
  });

  // El 40401 se agregó delante de los otros mensajes: no tiene que taparlos.
  it.each([
    [new ApiError(409, ErrorCode.duplicate, 'Duplicate'), /Ya existe una vacante con ese puesto/],
    [new ApiError(500, ErrorCode.internal, 'Error'), /No se pudo crear la vacante. Intentá de nuevo./],
  ])('los demás fallos conservan su mensaje (%s)', async (error, message) => {
    vi.spyOn(vacancyApi, 'createVacancy').mockRejectedValue(error);
    await openAndFill();

    fireEvent.click(screen.getByRole('checkbox', { name: /Inteligencia/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Crear vacante' }));

    expect(await screen.findByText(message)).toBeDefined();
  });
});

describe('Selector de competencias: definición y búsqueda', () => {
  function search(value: string) {
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar competencia' }), {
      target: { value },
    });
  }

  function offered() {
    return screen.getAllByRole('checkbox').map((box) => box.getAttribute('aria-labelledby') && box);
  }

  it('cada competencia muestra su definición, que describe la casilla sin alargar su nombre', async () => {
    await openAndFill();

    const juicio = screen.getByRole('checkbox', { name: '2 Juicio' });
    const definition = document.getElementById(juicio.getAttribute('aria-describedby') ?? '');
    expect(definition?.textContent).toBe('Toma decisiones sensatas con información incompleta.');
    expect(definition?.getAttribute('title')).toBe(
      'Toma decisiones sensatas con información incompleta.',
    );
    // Sin definición no se describe con un nodo vacío.
    expect(
      screen.getByRole('checkbox', { name: /Comunicación oral/ }).getAttribute('aria-describedby'),
    ).toBeNull();
  });

  it('ignora tildes y mayúsculas', async () => {
    await openAndFill();

    search('COMUNICACION');

    expect(offered()).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: /Comunicación oral/ })).toBeDefined();
  });

  it('busca en la definición', async () => {
    await openAndFill();

    search('sensatas');

    expect(offered()).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: /Juicio/ })).toBeDefined();
  });

  it('busca en la categoría, también sin tildes', async () => {
    await openAndFill();

    search('gestion');

    expect(offered()).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: /Liderazgo/ })).toBeDefined();
  });

  it('busca por número', async () => {
    await openAndFill();

    search('4');

    expect(offered()).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: /Liderazgo/ })).toBeDefined();
  });
});
