// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import VacanciesPage from './page';
import * as vacancyApi from '../../../lib/api/vacancy';
import * as catalogApi from '../../../lib/api/catalog';
import { ApiError } from '../../../lib/api/client';
import { ErrorCode } from '../../../lib/api/problem';

const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  mockPush.mockReset();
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
  competency(3, 'Negociación', 'Intelectual', false),
  competency(4, 'Liderazgo', 'Gestión de personas', true, 'Fija la dirección y consigue que la sigan.'),
  competency(5, 'Comunicación oral', 'Interpersonal'),
];

function vacancy(
  id: number,
  positionName: string,
  clientId: number,
  clientName: string,
  open = true,
): vacancyApi.Vacancy {
  return {
    id, clientId, clientName, positionName, positionTemplateId: null, templateName: null,
    recruiterId: 12, recruiterName: 'Daphnee Lamadrid', competencyCount: 3, applicationCount: 0,
    open, active: true, createdAt: '2026-09-01T00:00:00Z', clientActive: true,
    salaryMin: 1, salaryMax: 2, closeReasonId: null, closeReasonName: null, finalSalary: null,
  };
}

/** Una promesa que se resuelve cuando el test lo decide, para fijar el orden de las respuestas. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function chosen(competencyId: number, name: string) {
  return { competencyId, number: competencyId, name, categoryName: 'Intelectual', scored: false };
}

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
  it('ya no pide plantilla ni la consulta, y no ofrece competencias dadas de baja', async () => {
    const templates = vi.spyOn(vacancyApi, 'listTemplates').mockResolvedValue([]);
    await openAndFill();

    expect(screen.queryByLabelText('Perfil de competencias')).toBeNull();
    expect(templates).not.toHaveBeenCalled();
    // Una competencia inactiva sólo se dibuja con la etiqueta "dada de baja".
    expect(screen.queryByText(/dada de baja/)).toBeNull();
    expect(screen.queryByRole('checkbox', { name: /Negociación/ })).toBeNull();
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

  it('al crear con éxito lleva al detalle de la vacante nueva', async () => {
    vi.spyOn(vacancyApi, 'createVacancy').mockResolvedValue({ id: 9, message: 'ok' });
    await openAndFill();

    fireEvent.click(screen.getByRole('checkbox', { name: /Juicio/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Crear vacante' }));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/vacantes/9'));
  });

  it('mientras navega tras crear, un segundo clic no crea otra', async () => {
    const create = vi.spyOn(vacancyApi, 'createVacancy').mockResolvedValue({ id: 9, message: 'ok' });
    await openAndFill();

    fireEvent.click(screen.getByRole('checkbox', { name: /Juicio/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Crear vacante' }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledTimes(1));

    // `router.push` es un mock: el formulario sigue montado, como mientras carga el detalle.
    const submit = screen.getByRole('button', { name: 'Crear vacante' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.submit(submit.closest('form') as HTMLFormElement);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('dos envíos seguidos, antes de que nada se vuelva a dibujar, crean una sola vacante', async () => {
    const create = vi.spyOn(vacancyApi, 'createVacancy').mockResolvedValue({ id: 9, message: 'ok' });
    await openAndFill();
    fireEvent.click(screen.getByRole('checkbox', { name: /Juicio/ }));

    const form = screen.getByRole('button', { name: 'Crear vacante' }).closest('form') as HTMLFormElement;
    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() => expect(mockPush).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('tras un fallo se puede volver a enviar', async () => {
    const create = vi
      .spyOn(vacancyApi, 'createVacancy')
      .mockRejectedValueOnce(new ApiError(500, ErrorCode.internal, 'Error'))
      .mockResolvedValue({ id: 9, message: 'ok' });
    await openAndFill();
    fireEvent.click(screen.getByRole('checkbox', { name: /Juicio/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Crear vacante' }));
    await screen.findByText(/No se pudo crear la vacante/);
    fireEvent.click(screen.getByRole('button', { name: 'Crear vacante' }));

    await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
  });

  it('sin competencias el foco va al bloque de competencias', async () => {
    vi.spyOn(vacancyApi, 'createVacancy').mockResolvedValue({ id: 9, message: 'ok' });
    await openAndFill();

    fireEvent.click(screen.getByRole('button', { name: 'Crear vacante' }));

    const block = screen.getByRole('region', { name: 'Competencias a evaluar' });
    await waitFor(() => expect(document.activeElement).toBe(block));
  });

  it('con un campo vacío el foco va al campo, no a las competencias', async () => {
    vi.spyOn(vacancyApi, 'createVacancy').mockResolvedValue({ id: 9, message: 'ok' });
    await openAndFill();
    fireEvent.change(screen.getByLabelText('Puesto'), { target: { value: '' } });

    fireEvent.click(screen.getByRole('button', { name: 'Crear vacante' }));

    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Puesto')));
  });

  it('una competencia dada de baja mientras se armaba se desmarca sola y el resto se conserva', async () => {
    vi.spyOn(vacancyApi, 'createVacancy').mockRejectedValue(
      new ApiError(404, ErrorCode.notFound, 'Not found'),
    );
    const catalog = vi.spyOn(catalogApi, 'listCompetencies');
    await openAndFill();
    // La segunda lectura del catálogo, la que dispara el 40401, ya trae Juicio dada de baja.
    catalog.mockResolvedValue(
      CATALOG.map((item) => (item.id === 2 ? { ...item, active: false } : item)),
    );

    fireEvent.click(screen.getByRole('checkbox', { name: /Inteligencia/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Juicio/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Crear vacante' }));

    expect(await screen.findByText(/«Juicio» se dio de baja del catálogo y se desmarcó/)).toBeDefined();
    expect(catalog).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('checkbox', { name: /Juicio/ })).toBeNull();
    expect((screen.getByRole('checkbox', { name: /Inteligencia/ }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(/^1 elegida$/)).toBeDefined();
    expect((screen.getByLabelText('Puesto') as HTMLInputElement).value).toBe(
      'Generalista de Recursos Humanos',
    );
    expect(screen.queryByText(/Recargá/)).toBeNull();
  });

  it('si el catálogo no se puede recargar, lo dice y no desmarca nada', async () => {
    vi.spyOn(vacancyApi, 'createVacancy').mockRejectedValue(
      new ApiError(404, ErrorCode.notFound, 'Not found'),
    );
    const catalog = vi.spyOn(catalogApi, 'listCompetencies');
    await openAndFill();
    catalog.mockRejectedValue(new ApiError(500, ErrorCode.internal, 'Error'));

    fireEvent.click(screen.getByRole('checkbox', { name: /Juicio/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Crear vacante' }));

    expect(await screen.findByText(/no se pudo recargar el catálogo para saber cuál/)).toBeDefined();
    expect(screen.queryByText(/no se pudo averiguar cuál/)).toBeNull();
    expect((screen.getByRole('checkbox', { name: /Juicio/ }) as HTMLInputElement).checked).toBe(true);
  });

  it('si el catálogo recargado no explica el 40401, no inventa cuál fue ni desmarca nada', async () => {
    vi.spyOn(vacancyApi, 'createVacancy').mockRejectedValue(
      new ApiError(404, ErrorCode.notFound, 'Not found'),
    );
    await openAndFill();

    fireEvent.click(screen.getByRole('checkbox', { name: /Juicio/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Crear vacante' }));

    expect(await screen.findByText(/no se pudo averiguar cuál/)).toBeDefined();
    expect((screen.getByRole('checkbox', { name: /Juicio/ }) as HTMLInputElement).checked).toBe(true);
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

  const offered = () => screen.getAllByRole('checkbox');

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

describe('Nueva vacante: punto de partida', () => {
  beforeEach(() => {
    vi.spyOn(vacancyApi, 'listVacancies').mockResolvedValue([
      vacancy(30, 'Contador general', 8, 'Cementos del Norte'),
      vacancy(31, 'Generalista de RRHH', 4, 'Polinsa', false),
    ]);
    // La 31 evalúa Inteligencia, Juicio y Negociación, que ya se dio de baja.
    vi.spyOn(vacancyApi, 'getVacancyCompetencies').mockImplementation(async (id) =>
      id === 31
        ? [chosen(1, 'Inteligencia'), chosen(2, 'Juicio'), chosen(3, 'Negociación')]
        : [chosen(4, 'Liderazgo')],
    );
  });

  async function openWithSources() {
    await openAndFill();
    await screen.findByRole('option', { name: /Generalista de RRHH/ });
  }

  function isChecked(name: RegExp) {
    return (screen.getByRole('checkbox', { name }) as HTMLInputElement).checked;
  }

  it('muestra primero las vacantes de la empresa elegida, cerradas incluidas', async () => {
    await openWithSources();

    const groups = screen.getByLabelText('Partir de').querySelectorAll('optgroup');
    expect([...groups].map((group) => group.label)).toEqual(['De Polinsa', 'De otras empresas']);
    expect(groups[0].textContent).toContain('Generalista de RRHH');
    expect(groups[0].textContent).toContain('(cerrada)');
  });

  it('sin nada marcado precarga de una, sólo las activas, y dice cuál se dio de baja', async () => {
    await openWithSources();

    fireEvent.change(screen.getByLabelText('Partir de'), { target: { value: '31' } });

    await waitFor(() => expect(isChecked(/Inteligencia/)).toBe(true));
    expect(isChecked(/Juicio/)).toBe(true);
    expect(screen.getByText(/^2 elegidas$/)).toBeDefined();
    expect(screen.getByText(/No se precargó «Negociación»: se dio de baja/)).toBeDefined();
    expect(screen.queryByRole('group', { name: /^¿Reemplazar/ })).toBeNull();
  });

  it('si la recarga del catálogo falla, «Partir de» sigue disponible con el catálogo anterior', async () => {
    vi.spyOn(vacancyApi, 'createVacancy').mockRejectedValue(
      new ApiError(404, ErrorCode.notFound, 'Not found'),
    );
    const catalog = vi.spyOn(catalogApi, 'listCompetencies');
    await openWithSources();
    catalog.mockRejectedValue(new ApiError(500, ErrorCode.internal, 'Error'));

    fireEvent.click(screen.getByRole('checkbox', { name: /Juicio/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Crear vacante' }));
    await screen.findByText(/no se pudo recargar el catálogo/);

    expect((screen.getByLabelText('Partir de') as HTMLSelectElement).disabled).toBe(false);
  });

  it('con algo marcado pregunta antes de reemplazar, y conservar no toca nada', async () => {
    await openWithSources();
    fireEvent.click(screen.getByRole('checkbox', { name: /Liderazgo/ }));

    fireEvent.change(screen.getByLabelText('Partir de'), { target: { value: '31' } });

    const confirm = await screen.findByRole('group', { name: /^¿Reemplazar/ });
    expect(confirm.textContent).toMatch(/Reemplazar la competencia que elegiste por las 2/);
    expect(isChecked(/Liderazgo/)).toBe(true);
    expect(isChecked(/Inteligencia/)).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Conservar las mías' }));

    // El foco vuelve al desplegable que abrió la pregunta, no al <body>.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Partir de')));

    expect(screen.queryByRole('group', { name: /^¿Reemplazar/ })).toBeNull();
    expect(isChecked(/Liderazgo/)).toBe(true);
    expect(isChecked(/Inteligencia/)).toBe(false);
    expect((screen.getByLabelText('Partir de') as HTMLSelectElement).value).toBe('');
  });

  it('si se cambia de vacante mientras carga, gana la última aunque la primera responda después', async () => {
    const first = deferred<vacancyApi.VacancyCompetency[]>();
    const second = deferred<vacancyApi.VacancyCompetency[]>();
    vi.spyOn(vacancyApi, 'getVacancyCompetencies').mockImplementation((id) =>
      id === 31 ? first.promise : second.promise,
    );
    await openWithSources();

    fireEvent.change(screen.getByLabelText('Partir de'), { target: { value: '31' } });
    fireEvent.change(screen.getByLabelText('Partir de'), { target: { value: '30' } });

    await act(async () => second.resolve([chosen(4, 'Liderazgo')]));
    await waitFor(() => expect(isChecked(/Liderazgo/)).toBe(true));
    await act(async () => first.resolve([chosen(1, 'Inteligencia'), chosen(2, 'Juicio')]));

    expect(isChecked(/Liderazgo/)).toBe(true);
    expect(isChecked(/Inteligencia/)).toBe(false);
    expect(screen.queryByRole('group', { name: /^¿Reemplazar/ })).toBeNull();
    expect((screen.getByLabelText('Partir de') as HTMLSelectElement).value).toBe('30');
  });

  it('lo marcado mientras cargaba la vacante de partida no se pisa sin preguntar', async () => {
    const pending = deferred<vacancyApi.VacancyCompetency[]>();
    vi.spyOn(vacancyApi, 'getVacancyCompetencies').mockReturnValue(pending.promise);
    await openWithSources();

    fireEvent.change(screen.getByLabelText('Partir de'), { target: { value: '31' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Liderazgo/ }));
    await act(async () => pending.resolve([chosen(1, 'Inteligencia')]));

    expect(await screen.findByRole('group', { name: /^¿Reemplazar/ })).toBeDefined();
    expect(isChecked(/Liderazgo/)).toBe(true);
    expect(isChecked(/Inteligencia/)).toBe(false);
  });

  it('confirmar reemplaza la selección por la de la vacante elegida', async () => {
    const create = vi.spyOn(vacancyApi, 'createVacancy').mockResolvedValue({ id: 9, message: 'ok' });
    await openWithSources();
    fireEvent.click(screen.getByRole('checkbox', { name: /Liderazgo/ }));

    fireEvent.change(screen.getByLabelText('Partir de'), { target: { value: '31' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Reemplazar' }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Partir de')));

    expect(isChecked(/Liderazgo/)).toBe(false);
    expect(isChecked(/Inteligencia/)).toBe(true);
    expect(isChecked(/Juicio/)).toBe(true);
    // Responder la pregunta no envía el formulario.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(create).not.toHaveBeenCalled();
  });
});

describe('Selector de competencias: ver solo las elegidas y plegar', () => {
  const isUnchecked = (name: RegExp) =>
    !(screen.getByRole('checkbox', { name }) as HTMLInputElement).checked;

  it('«Ver solo las elegidas» deja sólo las marcadas y vuelve atrás', async () => {
    await openAndFill();
    fireEvent.click(screen.getByRole('checkbox', { name: /Juicio/ }));

    const toggle = screen.getByRole('button', { name: 'Ver solo las elegidas' });
    fireEvent.click(toggle);

    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: /Juicio/ })).toBeDefined();

    fireEvent.click(toggle);
    expect(screen.getAllByRole('checkbox')).toHaveLength(4);
  });

  it('con el filtro puesto, desmarcar no hace desaparecer la fila: el clic se puede deshacer', async () => {
    await openAndFill();
    fireEvent.click(screen.getByRole('checkbox', { name: /Juicio/ }));
    const toggle = screen.getByRole('button', { name: 'Ver solo las elegidas' });
    fireEvent.click(toggle);

    fireEvent.click(screen.getByRole('checkbox', { name: /Juicio/ }));

    expect(isUnchecked(/Juicio/)).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: /Juicio/ }));
    expect(isUnchecked(/Juicio/)).toBe(false);

    // Al volver a activarlo se toma la selección de ese momento.
    fireEvent.click(screen.getByRole('checkbox', { name: /Juicio/ }));
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });

  it('un catálogo sin competencias activas no se confunde con «ninguna elegida»', async () => {
    vi.spyOn(catalogApi, 'listCompetencies').mockResolvedValue([CATALOG[2]]);
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Nueva vacante/ }));

    expect(await screen.findByText(/El catálogo no tiene competencias activas/)).toBeDefined();
    expect(screen.queryByText('Todavía no hay ninguna elegida.')).toBeNull();
  });

  it('una categoría plegada avisa cuántas coinciden con la búsqueda', async () => {
    await openAndFill();
    fireEvent.click(screen.getByRole('button', { name: 'Intelectual' }));

    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar competencia' }), {
      target: { value: 'informacion' },
    });

    const legend = screen.getByRole('button', { name: 'Intelectual' }).closest('legend');
    expect(legend?.textContent).toContain('2 coinciden');
    expect(screen.queryByRole('checkbox', { name: /Juicio/ })).toBeNull();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar competencia' }), {
      target: { value: 'sensatas' },
    });
    expect(legend?.textContent).toContain('1 coincide');
  });

  it('sin ninguna elegida lo dice en lugar de dejar la lista en blanco', async () => {
    await openAndFill();

    fireEvent.click(screen.getByRole('button', { name: 'Ver solo las elegidas' }));

    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.getByText('Todavía no hay ninguna elegida.')).toBeDefined();
  });

  it('una categoría se pliega desde su título y el conteo sigue a la vista', async () => {
    await openAndFill();
    fireEvent.click(screen.getByRole('checkbox', { name: /Juicio/ }));

    const intelectual = screen.getByRole('button', { name: 'Intelectual' });
    expect(intelectual.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(intelectual);

    expect(intelectual.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('checkbox', { name: /Juicio/ })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: /Inteligencia/ })).toBeNull();
    // Las otras categorías no se pliegan.
    expect(screen.getByRole('checkbox', { name: /Liderazgo/ })).toBeDefined();
    // Negociación está dada de baja y no se ofrece, así que Intelectual cuenta 2.
    expect(intelectual.closest('legend')?.textContent).toContain('1 de 2');

    fireEvent.click(intelectual);
    expect(screen.getByRole('checkbox', { name: /Juicio/ })).toBeDefined();
  });
});

describe('Nueva vacante: no se pierde lo cargado por un clic', () => {
  function puesto() {
    return screen.queryByLabelText('Puesto');
  }

  it('el botón de cabecera es un disclosure del formulario', async () => {
    renderPage();
    const toggle = screen.getByRole('button', { name: /Nueva vacante/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(toggle);

    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const controls = toggle.getAttribute('aria-controls');
    expect(controls && document.getElementById(controls)?.tagName).toBe('FORM');
  });

  it('descartar desde la cabecera devuelve el foco una sola vez', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Nueva vacante/ }));
    fireEvent.change(screen.getByLabelText('Puesto'), { target: { value: 'Contador' } });
    const toggle = screen.getByRole('button', { name: /Cerrar formulario/ });
    fireEvent.click(toggle);

    const focus = vi.spyOn(toggle, 'focus');
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));

    await waitFor(() => expect(document.activeElement).toBe(toggle));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('mientras está abierto, el botón de cabecera dice que cierra', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Nueva vacante/ }));

    expect(screen.queryByRole('button', { name: /Nueva vacante/ })).toBeNull();
    // Vacío, cierra sin preguntar.
    fireEvent.click(screen.getByRole('button', { name: /Cerrar formulario/ }));
    expect(puesto()).toBeNull();
    expect(screen.getByRole('button', { name: /Nueva vacante/ })).toBeDefined();
  });

  it('cerrar desde la cabecera con algo cargado pregunta antes', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Nueva vacante/ }));
    fireEvent.change(screen.getByLabelText('Puesto'), { target: { value: 'Contador' } });

    fireEvent.click(screen.getByRole('button', { name: /Cerrar formulario/ }));

    const confirm = screen.getByRole('group', { name: /^¿Descartar la vacante/ });
    expect(document.activeElement).toBe(confirm);
    fireEvent.click(screen.getByRole('button', { name: 'Seguir editando' }));
    expect((puesto() as HTMLInputElement).value).toBe('Contador');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: /Cerrar formulario/ })),
    );

    fireEvent.click(screen.getByRole('button', { name: /Cerrar formulario/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(puesto()).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: /Nueva vacante/ })),
    );
  });

  it('«Cancelar» con competencias elegidas pregunta y lo dice', async () => {
    await openAndFill();
    fireEvent.click(screen.getByRole('checkbox', { name: /Juicio/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Liderazgo/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.getByRole('group', { name: /^¿Descartar la vacante/ }).textContent).toMatch(
      /las 2 competencias elegidas/,
    );
    expect(puesto()).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(puesto()).toBeNull();
  });

  it('«Seguir editando» desde abajo devuelve el foco a «Cancelar» y no envía nada', async () => {
    const create = vi.spyOn(vacancyApi, 'createVacancy').mockResolvedValue({ id: 9, message: 'ok' });
    await openAndFill();
    fireEvent.click(screen.getByRole('checkbox', { name: /Juicio/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Seguir editando' }));

    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancelar' })),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(create).not.toHaveBeenCalled();
    expect(puesto()).not.toBeNull();
  });

  it('«Descartar» desde abajo deja el foco en el botón de cabecera', async () => {
    await openAndFill();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));

    expect(puesto()).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: /Nueva vacante/ })),
    );
  });

  it('Escape es la respuesta segura: no descarta y la pregunta se va', async () => {
    await openAndFill();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.keyDown(screen.getByRole('group', { name: /^¿Descartar la vacante/ }), {
      key: 'Escape',
    });

    expect(screen.queryByRole('group', { name: /^¿Descartar la vacante/ })).toBeNull();
    expect(puesto()).not.toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancelar' })),
    );
  });

  it('«Cancelar» con sólo una competencia marcada también pregunta', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Nueva vacante/ }));
    fireEvent.click(await screen.findByRole('checkbox', { name: /Juicio/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.getByRole('group', { name: /^¿Descartar la vacante/ })).toBeDefined();
    expect(puesto()).not.toBeNull();
  });

  it('«Cancelar» con el formulario vacío cierra sin preguntar', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Nueva vacante/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('group', { name: /^¿Descartar la vacante/ })).toBeNull();
    expect(puesto()).toBeNull();
  });
});
