// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NewCandidatePage from './page';
import * as candidateApi from '@/lib/api/candidate';
import * as vacancyApi from '@/lib/api/vacancy';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { Perm } from '@/lib/auth/perm';
import { RECRUITER_PERMISSIONS, renderInStaffArea, signInWith, without } from '@/test/session';

/**
 * "Nuevo candidato" con vacante opcional: la propietaria registraba a la persona y después la
 * inscribía desde la vacante. Con una vacante elegida se hace en un paso (`enrol`); sin ella, como
 * siempre (`create`).
 */

let search = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/candidatos/nuevo',
  useSearchParams: () => search,
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  search = new URLSearchParams();
});

// DPI válido (dígito verificador correcto, departamento 01, municipio 01).
const DPI = '1609010060101';

function vacancy(id: number, positionName: string, clientName: string): vacancyApi.Vacancy {
  return {
    id, clientId: id * 10, clientName, positionName, positionTemplateId: null, templateName: null,
    recruiterId: 1, recruiterName: 'Prueba', competencyCount: 3, applicationCount: 0, open: true,
    active: true, createdAt: '2026-09-01T00:00:00Z', clientActive: true, salaryMin: 1, salaryMax: 2,
    closeReasonId: null, closeReasonName: null, finalSalary: null,
  };
}

const VACANCIES = [
  vacancy(7, 'Vendedor', 'Zeta Foods'),
  vacancy(3, 'Jefe de planta', 'Polinsa'),
  vacancy(5, 'Contador', 'Polinsa'),
];

function enrolled(over: Partial<candidateApi.EnrolResult>): candidateApi.EnrolResult {
  return {
    candidateId: 41, applicationId: 90, isNewPerson: true, fullName: 'Ana López',
    credentialsIssued: true, credentialsSent: true, message: 'ok', ...over,
  };
}

function owner(fullName: string, last4 = DPI.slice(-4)): candidateApi.CandidateListItem {
  return {
    id: 12, fullName, email: 'guardado@example.com', nationalIdLast4: last4, applicationCount: 1,
    openCount: 0, lastActivityAt: null, active: true,
  };
}

function spyApis() {
  return {
    listVacancies: vi.spyOn(vacancyApi, 'listVacancies').mockResolvedValue(VACANCIES),
    create: vi
      .spyOn(candidateApi, 'createCandidate')
      .mockResolvedValue({ candidateId: 40, credentialsSent: true, message: 'ok' }),
    enrol: vi
      .spyOn(candidateApi, 'enrolCandidate')
      .mockResolvedValue(enrolled({})),
    searchCandidates: vi.spyOn(candidateApi, 'searchCandidates').mockResolvedValue([]),
  };
}

let listVacancies: ReturnType<typeof spyApis>['listVacancies'];
let create: ReturnType<typeof spyApis>['create'];
let enrol: ReturnType<typeof spyApis>['enrol'];
let searchCandidates: ReturnType<typeof spyApis>['searchCandidates'];

beforeEach(() => {
  ({ listVacancies, create, enrol, searchCandidates } = spyApis());
});

async function fillPerson() {
  fireEvent.change(await screen.findByLabelText('DPI'), { target: { value: DPI } });
  fireEvent.change(screen.getByLabelText('Nombre completo'), { target: { value: 'Ana López' } });
  fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'ana@example.com' } });
}

async function vacancyField() {
  const field = await screen.findByLabelText('Vacante (opcional)');
  await waitFor(() => expect((field as HTMLSelectElement).disabled).toBe(false));
  return field as HTMLSelectElement;
}

describe('Nuevo candidato con vacante', () => {
  it('con vacante elegida inscribe en un paso con enrol y no llama a create', async () => {
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewCandidatePage />);

    await fillPerson();
    fireEvent.change(await vacancyField(), { target: { value: '3' } });
    expect(screen.getByText(/Le llega un solo correo con su acceso para ese proceso/)).toBeTruthy();
    expect(screen.getByText('Jefe de planta (Polinsa)')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Registrar e inscribir' }));

    await waitFor(() => expect(enrol).toHaveBeenCalledTimes(1));
    expect(enrol.mock.calls[0][0]).toEqual({
      nationalId: DPI, fullName: 'Ana López', email: 'ana@example.com', vacancyId: 3,
    });
    expect(create).not.toHaveBeenCalled();

    const status = await screen.findByRole('status');
    expect(status.textContent).toContain('Se registró a Ana López y quedó inscrito en Jefe de planta (Polinsa)');
    expect(status.textContent).toContain('Le llegó un correo con su acceso');
    expect(screen.getByRole('link', { name: 'Ir a la vacante' }).getAttribute('href')).toBe('/vacantes/3');
    expect(screen.getByRole('link', { name: 'Ver candidato' }).getAttribute('href')).toBe('/candidatos/41');
  });

  it('sin vacante registra sólo en el banco con create, como antes', async () => {
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewCandidatePage />);

    await fillPerson();
    await vacancyField();
    expect(screen.getByText(/Queda en el banco de talentos y le llega un correo/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar candidato' }));

    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create.mock.calls[0][0]).toEqual({
      nationalId: DPI, fullName: 'Ana López', email: 'ana@example.com',
    });
    expect(enrol).not.toHaveBeenCalled();
    expect((await screen.findByRole('status')).textContent).toContain('registrado en el banco de talentos');
  });

  it('pide sólo vacantes abiertas y las agrupa por empresa en orden alfabético', async () => {
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewCandidatePage />);

    const field = await vacancyField();
    expect(listVacancies).toHaveBeenCalledWith({ open: true });

    const groups = Array.from(field.querySelectorAll('optgroup')).map((g) => g.label);
    expect(groups).toEqual(['Polinsa', 'Zeta Foods']);
    const polinsa = field.querySelector('optgroup[label="Polinsa"]') as HTMLElement;
    expect(within(polinsa).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Contador',
      'Jefe de planta',
    ]);
  });

  it('llegando con ?vacante=ID la deja elegida', async () => {
    search = new URLSearchParams('vacante=5');
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewCandidatePage />);

    const field = await vacancyField();
    await waitFor(() => expect(field.value).toBe('5'));
    expect(screen.getByRole('button', { name: 'Registrar e inscribir' })).toBeTruthy();
    expect(screen.queryByText(/ya no está abierta/)).toBeNull();
    expect(screen.queryByText(/no puede inscribir candidatos/)).toBeNull();

    await fillPerson();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar e inscribir' }));
    await waitFor(() => expect(enrol).toHaveBeenCalledTimes(1));
    expect(enrol.mock.calls[0][0]).toMatchObject({ vacancyId: 5 });
  });

  it('si la vacante del enlace ya no está abierta, lo avisa y no elige ninguna', async () => {
    search = new URLSearchParams('vacante=99');
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewCandidatePage />);

    const field = await vacancyField();
    expect(field.value).toBe('');
    expect(await screen.findByText(/La vacante del enlace ya no está abierta/)).toBeTruthy();
  });

  // CANDIDATE_CREATE también lo exige el layout de la ruta; acá se prueba la página sola.
  it.each([Perm.vacancyRead, Perm.candidateRead, Perm.candidateCreate])(
    'sin %s no aparece el campo ni se piden las vacantes',
    async (missing) => {
      signInWith(without(RECRUITER_PERMISSIONS, missing));
      renderInStaffArea(<NewCandidatePage />);

      await screen.findByLabelText('DPI');
      expect(screen.queryByLabelText('Vacante (opcional)')).toBeNull();
      expect(listVacancies).not.toHaveBeenCalled();

      await fillPerson();
      fireEvent.click(screen.getByRole('button', { name: 'Registrar candidato' }));
      await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
      expect(enrol).not.toHaveBeenCalled();
    },
  );

  it('un DPI que ya existía se inscribe sin correo y nombra a quien quedó inscrito', async () => {
    enrol.mockResolvedValue(
      enrolled({ candidateId: 12, isNewPerson: false, fullName: 'Marta Guardada', credentialsIssued: false, credentialsSent: false }),
    );
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewCandidatePage />);

    await fillPerson();
    fireEvent.change(await vacancyField(), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar e inscribir' }));

    const status = await screen.findByRole('status');
    expect(status.textContent).toContain('Ese DPI es de Marta Guardada; se la inscribió en Vendedor (Zeta Foods)');
    expect(status.textContent).toContain('No se le mandó otro correo');
    expect(status.textContent).not.toContain('Ana López');
    expect(status.textContent).not.toContain('Le llegó un correo');
    expect(screen.getByRole('link', { name: 'Ver candidato' }).getAttribute('href')).toBe('/candidatos/12');
  });

  it('un DPI existente que nunca entró recibe un acceso nuevo, y se dice a dónde fue', async () => {
    enrol.mockResolvedValue(
      enrolled({ candidateId: 12, isNewPerson: false, fullName: 'Marta Guardada', credentialsIssued: true, credentialsSent: true }),
    );
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewCandidatePage />);

    await fillPerson();
    fireEvent.change(await vacancyField(), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar e inscribir' }));

    const status = await screen.findByRole('status');
    expect(status.textContent).toContain('Ese DPI es de Marta Guardada');
    expect(status.textContent).toContain('le mandamos un acceso nuevo a su correo registrado');
    expect(status.textContent).not.toContain('Se registró a');
  });

  it.each([
    [true, 'Se registró a Ana López y quedó inscrito'],
    [false, 'se le generó un acceso nuevo, pero el correo no salió'],
  ])('si el correo no salió (persona nueva: %s), pide reenviarlo', async (isNewPerson, message) => {
    enrol.mockResolvedValue(enrolled({ isNewPerson, credentialsIssued: true, credentialsSent: false }));
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewCandidatePage />);

    await fillPerson();
    fireEvent.change(await vacancyField(), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar e inscribir' }));

    const status = await screen.findByRole('status');
    expect(status.textContent).toContain(message);
    expect(status.textContent).toMatch(/no salió/);
    expect(status.textContent).not.toMatch(/llegó un correo|le mandamos/);
  });

  it('antes de guardar, con vacante y un DPI que ya existe, dice de quién es', async () => {
    searchCandidates.mockResolvedValue([owner('Marta Guardada')]);
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewCandidatePage />);

    await fillPerson();
    fireEvent.change(await vacancyField(), { target: { value: '3' } });

    expect(await screen.findByText('Marta Guardada')).toBeTruthy();
    expect(screen.getByText(/no se usarán el nombre ni el correo escritos/)).toBeTruthy();
    expect(searchCandidates).toHaveBeenCalledWith(DPI);
  });

  it('no busca el DPI sin vacante elegida, ni ignora que el que vuelve sea de otro documento', async () => {
    searchCandidates.mockResolvedValue([owner('Otra Persona', '9999')]);
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewCandidatePage />);

    await fillPerson();
    await vacancyField();
    expect(searchCandidates).not.toHaveBeenCalled();

    fireEvent.change(await vacancyField(), { target: { value: '3' } });
    await waitFor(() => expect(searchCandidates).toHaveBeenCalled());
    await new Promise((done) => setTimeout(done, 20));
    expect(screen.queryByText(/Este DPI ya es de/)).toBeNull();
    expect(screen.getByText(/Le llega un solo correo/)).toBeTruthy();
  });

  it('con ?vacante= pero sin permiso para inscribir, lo dice en vez de ignorarlo', async () => {
    search = new URLSearchParams('vacante=3');
    signInWith(without(RECRUITER_PERMISSIONS, Perm.vacancyRead));
    renderInStaffArea(<NewCandidatePage />);

    expect(await screen.findByText(/tu usuario no puede inscribir candidatos/)).toBeTruthy();
    expect(screen.queryByLabelText('Vacante (opcional)')).toBeNull();
  });

  it('sin ?vacante= y sin permiso no muestra ese aviso', async () => {
    signInWith(without(RECRUITER_PERMISSIONS, Perm.vacancyRead));
    renderInStaffArea(<NewCandidatePage />);

    await screen.findByLabelText('DPI');
    expect(screen.queryByText(/tu usuario no puede inscribir candidatos/)).toBeNull();
  });

  it.each([
    [ErrorCode.vacancyClosed, 422, 'Esa vacante se cerró mientras llenabas el formulario'],
    [ErrorCode.duplicateEmail, 409, 'Ese correo ya pertenece a otra cuenta'],
    [ErrorCode.duplicate, 409, 'ya está inscrita en esa vacante'],
    [ErrorCode.targetAccountDeactivated, 422, 'cuenta dada de baja'],
    [ErrorCode.notFound, 404, 'Esa vacante ya no existe'],
    [ErrorCode.businessRule, 422, 'No se pudo registrar ni inscribir'],
  ])('al inscribir, el código %i da su propio mensaje', async (code, status, message) => {
    enrol.mockRejectedValue(new ApiError(status, code, 'x'));
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewCandidatePage />);

    await fillPerson();
    fireEvent.change(await vacancyField(), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar e inscribir' }));

    expect((await screen.findByRole('alert')).textContent).toContain(message);
  });

  it.each([
    [ErrorCode.duplicateNationalId, 'Ese DPI ya está registrado'],
    [ErrorCode.duplicateEmail, 'Ese correo ya pertenece a otra cuenta'],
    // Los mensajes propios de inscribir no se cuelan en el registro simple.
    [ErrorCode.vacancyClosed, 'No se pudo registrar al candidato'],
    [ErrorCode.duplicate, 'No se pudo registrar al candidato'],
  ])('sin vacante, el código %i da su propio mensaje', async (code, message) => {
    create.mockRejectedValue(new ApiError(409, code, 'x'));
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewCandidatePage />);

    await fillPerson();
    await vacancyField();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar candidato' }));

    expect((await screen.findByRole('alert')).textContent).toContain(message);
  });

  it('lo escrito sobrevive a que la lista de vacantes llegue tarde', async () => {
    let resolve!: (value: vacancyApi.Vacancy[]) => void;
    listVacancies.mockReturnValue(new Promise((done) => (resolve = done)));
    search = new URLSearchParams('vacante=5');
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewCandidatePage />);

    await fillPerson();
    resolve(VACANCIES);

    const field = await vacancyField();
    await waitFor(() => expect(field.value).toBe('5'));
    expect((screen.getByLabelText('DPI') as HTMLInputElement).value).toBe(DPI);
    expect((screen.getByLabelText('Nombre completo') as HTMLInputElement).value).toBe('Ana López');
    expect((screen.getByLabelText('Correo electrónico') as HTMLInputElement).value).toBe('ana@example.com');
  });

  it('si las vacantes no cargan, lo dice, deja reintentar y registra en el banco', async () => {
    listVacancies.mockRejectedValueOnce(new Error('caída'));
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewCandidatePage />);

    expect((await screen.findByRole('alert')).textContent).toContain('No se pudieron cargar las vacantes abiertas');
    await fillPerson();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar candidato' }));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(enrol).not.toHaveBeenCalled();
    cleanup();

    listVacancies.mockRejectedValueOnce(new Error('caída'));
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewCandidatePage />);
    await screen.findByText(/No se pudieron cargar las vacantes abiertas/);
    const calls = listVacancies.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(listVacancies.mock.calls.length).toBe(calls + 1));
  });

  it('sin vacantes abiertas lo dice y registra sólo en el banco', async () => {
    listVacancies.mockResolvedValue([]);
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewCandidatePage />);

    await vacancyField();
    expect(screen.getByText(/No hay vacantes abiertas en este momento/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Registrar candidato' })).toBeTruthy();
  });

  it('"Registrar otro" vuelve al formulario vacío con la vacante del enlace elegida', async () => {
    search = new URLSearchParams('vacante=5');
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewCandidatePage />);

    await fillPerson();
    await waitFor(async () => expect((await vacancyField()).value).toBe('5'));
    fireEvent.click(screen.getByRole('button', { name: 'Registrar e inscribir' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Registrar otro' }));

    await waitFor(() =>
      expect((screen.getByLabelText('DPI') as HTMLInputElement).value).toBe(''),
    );
    expect((screen.getByLabelText('Nombre completo') as HTMLInputElement).value).toBe('');
    expect((await vacancyField()).value).toBe('5');
  });

  it('un doble clic no inscribe dos veces', async () => {
    enrol.mockReturnValue(new Promise(() => {}));
    signInWith(RECRUITER_PERMISSIONS);
    renderInStaffArea(<NewCandidatePage />);

    await fillPerson();
    fireEvent.change(await vacancyField(), { target: { value: '3' } });
    const button = screen.getByRole('button', { name: 'Registrar e inscribir' });
    fireEvent.click(button);
    await waitFor(() => expect(enrol).toHaveBeenCalledTimes(1));
    fireEvent.click(button);
    await new Promise((done) => setTimeout(done, 20));
    expect(enrol).toHaveBeenCalledTimes(1);
  });
});
