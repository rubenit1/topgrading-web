// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DashboardPage from './page';
import VacanciesPage from './vacantes/page';
import VacancyPage from './vacantes/[id]/page';
import CandidatesPage from './candidatos/page';
import CandidatoPage from './candidatos/[id]/page';
import EvaluationPage from './evaluacion/[applicationId]/page';
import UsuariosPage from './usuarios/page';
import UsuarioDetallePage from './usuarios/[id]/page';
import ReportesPage from './reportes/page';
import * as applicationApi from '@/lib/api/application';
import * as candidateApi from '@/lib/api/candidate';
import * as dashboardApi from '@/lib/api/dashboard';
import * as evaluationApi from '@/lib/api/evaluation';
import * as reportApi from '@/lib/api/report';
import * as usersApi from '@/lib/api/users';
import * as vacancyApi from '@/lib/api/vacancy';
import { Perm, type PermCode } from '@/lib/auth/perm';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { SnapshotUnavailable } from '@/components/snapshot/SnapshotStates';
import { ADMIN_PERMISSIONS, RECRUITER_PERMISSIONS, renderInStaffArea, signInWith, without } from '@/test/session';

/**
 * Cada pantalla muestra lo que la API le aceptaría a quien la mira. Los permisos salen del mock de
 * `/auth/me`, nunca del rol: todos estos casos son la misma reclutadora con distintos ajustes.
 * Todo pasa por la guardia del área, así que cada "no está" se afirma con los permisos ya cargados.
 */

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const params = (id: number) => Promise.resolve({ id: String(id) });

const VACANCY: vacancyApi.Vacancy = {
  id: 3, clientId: 4, clientName: 'Polinsa', positionName: 'Jefe de planta', positionTemplateId: null,
  templateName: null, recruiterId: 1, recruiterName: 'Prueba', competencyCount: 1, applicationCount: 1,
  open: true, active: true, createdAt: '2026-09-01T00:00:00Z', clientActive: true, salaryMin: 1,
  salaryMax: 2, closeReasonId: null, closeReasonName: null, finalSalary: null,
};

const APPLICATION: applicationApi.Application = {
  id: 10, candidateId: 5, candidateName: 'Ana Morales', nationalId: '', vacancyId: 3,
  positionName: 'Jefe de planta', clientName: 'Polinsa', statusCode: 'INTERVIEWING',
  statusName: 'En entrevista', submittedAt: '2026-09-05T00:00:00Z', flagCount: 0,
  createdAt: '2026-09-02T00:00:00Z',
};

function mockVacancy() {
  vi.spyOn(vacancyApi, 'getVacancy').mockResolvedValue(VACANCY);
  vi.spyOn(applicationApi, 'listApplicationsByVacancy').mockResolvedValue([APPLICATION]);
  vi.spyOn(vacancyApi, 'getVacancyCompetencies').mockResolvedValue([
    { competencyId: 1, number: 1, name: 'Inteligencia', categoryName: 'Intelectual', scored: false },
  ]);
  vi.spyOn(vacancyApi, 'getCultureQuestions').mockResolvedValue([]);
}

async function renderVacancy(permissions: readonly PermCode[]) {
  signInWith(permissions);
  mockVacancy();
  renderInStaffArea(<VacancyPage params={params(3)} />);
  await screen.findByRole('heading', { name: 'Jefe de planta' });
  await screen.findByText('1 competencia');
}

describe('Vacantes', () => {
  async function renderList(permissions: readonly PermCode[]) {
    signInWith(permissions);
    vi.spyOn(vacancyApi, 'listVacancies').mockResolvedValue([VACANCY]);
    renderInStaffArea(<VacanciesPage />);
    await screen.findByText('Jefe de planta');
  }

  it('"Nueva vacante" con VACANCY_CREATE', async () => {
    await renderList(RECRUITER_PERMISSIONS);
    expect(screen.getByRole('button', { name: /Nueva vacante/ })).toBeDefined();
  });

  it('sin VACANCY_CREATE no se ofrece', async () => {
    await renderList(without(RECRUITER_PERMISSIONS, Perm.vacancyCreate));
    expect(screen.queryByRole('button', { name: /Nueva vacante/ })).toBeNull();
  });

  it('la reclutadora con su rol inscribe, cierra, edita competencias y ve historiales', async () => {
    await renderVacancy(RECRUITER_PERMISSIONS);
    expect(screen.getByRole('button', { name: /Inscribir candidato/ })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Cerrar proceso' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Editar competencias' })).toBeDefined();
    expect(await screen.findByRole('link', { name: 'Ver historial' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Evaluar' })).toBeDefined();
  });

  it('sin VACANCY_UPDATE no cierra el proceso ni edita lo que se evalúa', async () => {
    await renderVacancy(without(RECRUITER_PERMISSIONS, Perm.vacancyUpdate));
    expect(screen.getByRole('button', { name: /Inscribir candidato/ })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Cerrar proceso' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Editar competencias' })).toBeNull();
  });

  it('inscribir ofrece registrar a alguien nuevo con esta vacante ya elegida', async () => {
    await renderVacancy(RECRUITER_PERMISSIONS);
    fireEvent.click(screen.getByRole('button', { name: /Inscribir candidato/ }));
    const link = await screen.findByRole('link', { name: 'Registralo e inscribilo en esta vacante' });
    expect(link.getAttribute('href')).toBe('/candidatos/nuevo?vacante=3');
  });

  it('si la búsqueda no encuentra a nadie, el atajo también trae la vacante elegida', async () => {
    vi.spyOn(candidateApi, 'searchCandidates').mockResolvedValue([]);
    await renderVacancy(RECRUITER_PERMISSIONS);
    fireEvent.click(screen.getByRole('button', { name: /Inscribir candidato/ }));
    fireEvent.change(await screen.findByLabelText('Buscar en banco de talentos'), { target: { value: 'Nadie' } });
    const link = await screen.findByRole('link', { name: 'Nuevo candidato para esta vacante' }, { timeout: 2000 });
    expect(link.getAttribute('href')).toBe('/candidatos/nuevo?vacante=3');
  });

  async function pickExisting() {
    vi.spyOn(candidateApi, 'searchCandidates').mockResolvedValue([
      {
        id: 5, fullName: 'Ana Morales', email: 'ana@example.com', nationalIdLast4: '0101',
        applicationCount: 1, openCount: 0, lastActivityAt: null, active: true,
      },
    ]);
    vi.spyOn(candidateApi, 'getCandidate').mockResolvedValue({
      id: 5, nationalId: '2481029480101', fullName: 'Ana Morales', email: 'ana@example.com',
      applicationCount: 1, openCount: 0, lastActivityAt: null, active: true,
    });
    await renderVacancy(RECRUITER_PERMISSIONS);
    fireEvent.click(screen.getByRole('button', { name: /Inscribir candidato/ }));
    fireEvent.change(await screen.findByLabelText('Buscar en banco de talentos'), { target: { value: 'Ana' } });
    fireEvent.click(await screen.findByRole('option', {}, { timeout: 2000 }));
    await screen.findByText('Ver DPI completo');
  }

  it('con alguien elegido ya no ofrece registrar a una persona nueva', async () => {
    await pickExisting();
    expect(screen.queryByRole('link', { name: 'Registralo e inscribilo en esta vacante' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Nuevo candidato para esta vacante' })).toBeNull();
  });

  it.each([
    [false, false, 'entra con la contraseña que ya usa'],
    [true, true, 'le mandamos uno nuevo a su correo registrado'],
    [true, false, 'el correo con su acceso nuevo no salió'],
  ])('inscribir a alguien existente (credenciales %s, enviadas %s) lo explica', async (issued, sent, message) => {
    vi.spyOn(candidateApi, 'enrolCandidate').mockResolvedValue({
      candidateId: 5, applicationId: 11, isNewPerson: false, fullName: 'Ana Morales',
      credentialsIssued: issued, credentialsSent: sent, message: 'ok',
    });
    await pickExisting();
    fireEvent.click(screen.getByRole('button', { name: 'Inscribir' }));
    expect((await screen.findByText(new RegExp(message))).textContent).toBeTruthy();
  });

  it('sin CANDIDATE_CREATE no inscribe a nadie', async () => {
    await renderVacancy(without(RECRUITER_PERMISSIONS, Perm.candidateCreate));
    expect(screen.queryByRole('button', { name: /Inscribir candidato/ })).toBeNull();
  });

  it('sin SNAPSHOT_READ ni EVALUATION_READ no hay enlaces a historial ni a evaluar', async () => {
    await renderVacancy(without(RECRUITER_PERMISSIONS, Perm.snapshotRead, Perm.evaluationRead));
    await screen.findByText('Ana Morales');
    expect(screen.queryByRole('link', { name: 'Ver historial' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Evaluar' })).toBeNull();
  });

  it('cerrar el proceso pide además CATALOG_READ (los motivos); reabrir, sólo VACANCY_UPDATE', async () => {
    await renderVacancy(without(RECRUITER_PERMISSIONS, Perm.catalogRead));
    expect(screen.queryByRole('button', { name: 'Cerrar proceso' })).toBeNull();
    cleanup();

    signInWith(without(RECRUITER_PERMISSIONS, Perm.catalogRead));
    mockVacancy();
    vi.spyOn(vacancyApi, 'getVacancy').mockResolvedValue({ ...VACANCY, open: false });
    renderInStaffArea(<VacancyPage params={params(3)} />);
    expect(await screen.findByRole('button', { name: 'Reabrir proceso' })).toBeDefined();
  });

  it('si los motivos de cierre no cargan, lo dice', async () => {
    vi.spyOn(vacancyApi, 'listVacancyCloseReasons').mockRejectedValue(new Error('caída'));
    await renderVacancy(RECRUITER_PERMISSIONS);

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar proceso' }));
    expect(await screen.findByText(/No se pudieron cargar los motivos de cierre/)).toBeDefined();
  });

  it('"Reenviar acceso" a quien no envió, sólo con CANDIDATE_CREATE', async () => {
    const pending = { ...APPLICATION, submittedAt: null };

    signInWith(RECRUITER_PERMISSIONS);
    mockVacancy();
    vi.spyOn(applicationApi, 'listApplicationsByVacancy').mockResolvedValue([pending]);
    renderInStaffArea(<VacancyPage params={params(3)} />);
    expect(await screen.findByRole('button', { name: /Reenviar acceso/ })).toBeDefined();
    cleanup();

    signInWith(without(RECRUITER_PERMISSIONS, Perm.candidateCreate));
    mockVacancy();
    vi.spyOn(applicationApi, 'listApplicationsByVacancy').mockResolvedValue([pending]);
    renderInStaffArea(<VacancyPage params={params(3)} />);
    await screen.findByText('Ana Morales');
    expect(screen.queryByRole('button', { name: /Reenviar acceso/ })).toBeNull();
  });

  it('sin APPLICATION_READ no pide ni muestra la lista de candidatos', async () => {
    await renderVacancy(without(RECRUITER_PERMISSIONS, Perm.applicationRead));
    expect(applicationApi.listApplicationsByVacancy).not.toHaveBeenCalled();
    expect(screen.queryByRole('heading', { name: 'Candidatos de este proceso' })).toBeNull();
  });
});

describe('Candidatos', () => {
  async function renderList(permissions: readonly PermCode[]) {
    signInWith(permissions);
    vi.spyOn(candidateApi, 'searchCandidates').mockResolvedValue([]);
    renderInStaffArea(<CandidatesPage />);
    await screen.findByRole('heading', { name: 'Candidatos' });
  }

  async function renderDetail(permissions: readonly PermCode[]) {
    signInWith(permissions);
    vi.spyOn(candidateApi, 'getCandidate').mockResolvedValue({
      id: 5, nationalId: '2481029480101', fullName: 'Ana Morales', email: 'ana@example.com',
      applicationCount: 1, openCount: 1, lastActivityAt: null, active: true,
    });
    vi.spyOn(candidateApi, 'listCandidateApplications').mockResolvedValue([APPLICATION]);
    renderInStaffArea(<CandidatoPage params={params(5)} />);
    await screen.findByRole('heading', { name: 'Ana Morales' });
  }

  it('"Nuevo candidato" sólo con CANDIDATE_CREATE', async () => {
    await renderList(RECRUITER_PERMISSIONS);
    expect(screen.getByRole('link', { name: /Nuevo candidato/ })).toBeDefined();
    cleanup();

    await renderList(without(RECRUITER_PERMISSIONS, Perm.candidateCreate));
    expect(screen.queryByRole('link', { name: /Nuevo candidato/ })).toBeNull();
  });

  it('con CANDIDATE_UPDATE y CANDIDATE_CREATE edita el contacto y reenvía el acceso', async () => {
    await renderDetail(RECRUITER_PERMISSIONS);
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDefined();
    expect(screen.getByRole('button', { name: /Reenviar acceso/ })).toBeDefined();
  });

  it('sin ellos, el contacto se lee como dato y no hay reenvío', async () => {
    await renderDetail(without(RECRUITER_PERMISSIONS, Perm.candidateUpdate, Perm.candidateCreate));
    expect(screen.getByText('ana@example.com')).toBeDefined();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Guardar cambios' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Reenviar acceso/ })).toBeNull();
  });
});

describe('Evaluación', () => {
  async function renderEvaluation(permissions: readonly PermCode[]) {
    signInWith(permissions);
    vi.spyOn(evaluationApi, 'getSummary').mockResolvedValue({
      competencyTotal: 1, competencyScored: 0, competencyAverage: null, examScore: null,
      decisionReason: null, decidedAt: null, decidedByName: null, statusCode: 'INTERVIEWING', editable: true,
    });
    vi.spyOn(applicationApi, 'getApplication').mockResolvedValue(APPLICATION);
    vi.spyOn(evaluationApi, 'getInterviews').mockResolvedValue([]);
    vi.spyOn(evaluationApi, 'getReferenceChecks').mockResolvedValue([]);
    vi.spyOn(evaluationApi, 'getScores').mockResolvedValue([]);
    vi.spyOn(evaluationApi, 'getAnswers').mockResolvedValue([]);
    vi.spyOn(evaluationApi, 'getCulture').mockResolvedValue([]);
    renderInStaffArea(<EvaluationPage params={Promise.resolve({ applicationId: '10' })} />);
    await screen.findByRole('heading', { name: 'Ana Morales' });
  }

  const accept = () => screen.getByRole('radio', { name: 'Aceptar candidato' }) as HTMLButtonElement;

  it('con EVALUATION_SAVE se puede decidir', async () => {
    await renderEvaluation(RECRUITER_PERMISSIONS);
    expect(screen.queryByText(/puede leer esta evaluación, pero no editarla/)).toBeNull();
    expect(accept().disabled).toBe(false);
  });

  it('sin EVALUATION_SAVE queda de lectura y lo dice', async () => {
    await renderEvaluation(without(RECRUITER_PERMISSIONS, Perm.evaluationSave));
    expect(screen.getByText('Tu cuenta puede leer esta evaluación, pero no editarla.')).toBeDefined();
    expect(accept().disabled).toBe(true);
  });
});

describe('Usuarios', () => {
  const ana: usersApi.StaffUser = {
    id: 2, fullName: 'Ana Reclutadora', email: 'ana@assertive.gt', roleCode: 'RECRUITER',
    mustChangePassword: false, active: true, lastLoginAt: null, createdAt: '2026-01-01T00:00:00Z',
  };

  async function renderUsers(permissions: readonly PermCode[]) {
    signInWith(permissions, { id: 1 });
    vi.spyOn(usersApi, 'listUsers').mockResolvedValue([ana]);
    renderInStaffArea(<UsuariosPage />);
    await screen.findByRole('link', { name: 'Ana Reclutadora' });
  }

  async function renderPermissions(permissions: readonly PermCode[]) {
    signInWith(permissions, { id: 1 });
    vi.spyOn(usersApi, 'listUsers').mockResolvedValue([ana]);
    vi.spyOn(usersApi, 'getUserPermissions').mockResolvedValue([
      {
        permissionId: 1, code: 'CLIENT_MANAGE', name: 'Administrar empresas', description: null,
        category: 'Catálogos', sortOrder: 1, fromRole: true, grantedOverride: null, effective: true,
      },
    ]);
    renderInStaffArea(<UsuarioDetallePage params={params(2)} />);
    await screen.findByText('Administrar empresas');
  }

  it('con USER_MANAGE crea cuentas y restablece contraseñas', async () => {
    await renderUsers(ADMIN_PERMISSIONS);
    expect(screen.getByRole('button', { name: /Nueva cuenta/ })).toBeDefined();
    expect(screen.getByRole('button', { name: /Restablecer contraseña/ })).toBeDefined();
  });

  it('con sólo USER_READ ve las cuentas sin un control de escritura', async () => {
    await renderUsers([...RECRUITER_PERMISSIONS, Perm.userRead]);
    expect(screen.queryByRole('button', { name: /Nueva cuenta/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Restablecer contraseña|Dar de baja/ })).toBeNull();
  });

  it('sin PERMISSION_MANAGE los permisos de otra persona se leen y no se guardan', async () => {
    await renderPermissions(without(ADMIN_PERMISSIONS, Perm.permissionManage));
    expect(screen.getByText('Tu cuenta puede ver estos permisos, pero no cambiarlos.')).toBeDefined();
    expect((screen.getByRole('combobox') as HTMLSelectElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Guardar permisos' })).toBeNull();
  });

  it('con PERMISSION_MANAGE se ajustan', async () => {
    await renderPermissions(ADMIN_PERMISSIONS);
    expect((screen.getByRole('combobox') as HTMLSelectElement).disabled).toBe(false);
    expect(screen.getByRole('button', { name: 'Guardar permisos' })).toBeDefined();
  });
});

describe('Tablero', () => {
  function mockDashboard() {
    vi.spyOn(dashboardApi, 'getIndicators').mockResolvedValue({
      openVacancies: 1, activeApplications: 1, awaitingForm: 0, awaitingEvaluation: 0, flagged: 0,
      decidedLast30Days: 0, staleThresholdDays: 3,
    });
    vi.spyOn(dashboardApi, 'getFlagged').mockResolvedValue([]);
    vi.spyOn(applicationApi, 'listApplications').mockResolvedValue([]);
  }

  it('sin APPLICATION_READ no muestra las colas de postulaciones', async () => {
    signInWith(without(RECRUITER_PERMISSIONS, Perm.applicationRead));
    mockDashboard();
    renderInStaffArea(<DashboardPage />);

    expect(await screen.findByRole('heading', { name: 'Conviene revisar en la entrevista' })).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Esperan tu evaluación' })).toBeNull();
    expect(applicationApi.listApplications).not.toHaveBeenCalled();
  });

  it('sin vacantes ni postulaciones lo dice en lugar de mostrar errores', async () => {
    signInWith([Perm.catalogRead]);
    mockDashboard();
    renderInStaffArea(<DashboardPage />);

    expect(await screen.findByText('Tu cuenta todavía no ve ningún proceso')).toBeDefined();
    expect(dashboardApi.getIndicators).not.toHaveBeenCalled();
  });
});

describe('Reportes', () => {
  async function renderReports(permissions: readonly PermCode[]) {
    signInWith(permissions);
    vi.spyOn(vacancyApi, 'listClients').mockResolvedValue([]);
    vi.spyOn(vacancyApi, 'listRecruiters').mockResolvedValue([]);
    vi.spyOn(reportApi, 'getClientReport').mockResolvedValue([]);
    renderInStaffArea(<ReportesPage />);
    await screen.findByLabelText('Desde (mes)');
  }

  it('el filtro por empresa necesita CATALOG_READ', async () => {
    await renderReports(RECRUITER_PERMISSIONS);
    expect(screen.getByLabelText('Empresa cliente')).toBeDefined();
    cleanup();

    await renderReports(without(RECRUITER_PERMISSIONS, Perm.catalogRead));
    expect(screen.queryByLabelText('Empresa cliente')).toBeNull();
  });
});

describe('Historial que todavía no llega', () => {
  const notSubmitted = new ApiError(409, ErrorCode.notSubmittedYet, 'Not submitted');

  it('con APPLICATION_READ nombra a quien se espera', async () => {
    signInWith(RECRUITER_PERMISSIONS);
    const lookup = vi.spyOn(applicationApi, 'getApplication').mockResolvedValue(APPLICATION);
    renderInStaffArea(<SnapshotUnavailable error={notSubmitted} applicationId={10} />);

    expect(await screen.findByText('Ana Morales todavía no envía su historial')).toBeDefined();
    expect(lookup).toHaveBeenCalledWith(10);
  });

  it('sin APPLICATION_READ no pide la postulación', async () => {
    signInWith(without(RECRUITER_PERMISSIONS, Perm.applicationRead));
    const lookup = vi.spyOn(applicationApi, 'getApplication').mockResolvedValue(APPLICATION);
    renderInStaffArea(<SnapshotUnavailable error={notSubmitted} applicationId={10} />);

    expect(await screen.findByText('El historial todavía no llega')).toBeDefined();
    expect(lookup).not.toHaveBeenCalled();
  });
});
