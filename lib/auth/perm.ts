/**
 * Lo que cada cuenta puede hacer, con los mismos códigos que usa la API.
 *
 * Espejo de `Topgrading.Api/Constants/Perm.cs`. Un código que no está allá no existe: la API no lo
 * concede nunca, y una pantalla que lo pida quedaría escondida para todo el mundo.
 *
 * El rol sólo separa el área del candidato del área del equipo. Dentro del área del equipo, lo que
 * se muestra lo deciden estos permisos, que son los efectivos de cada persona (los del rol más los
 * ajustes que se le hagan en Usuarios) y llegan de `GET /auth/me`.
 */
export const Perm = {
  // Candidatos
  candidateRead: 'CANDIDATE_READ',
  candidateCreate: 'CANDIDATE_CREATE',
  candidateUpdate: 'CANDIDATE_UPDATE',
  candidateDelete: 'CANDIDATE_DELETE',

  // Vacantes y postulaciones
  vacancyRead: 'VACANCY_READ',
  vacancyCreate: 'VACANCY_CREATE',
  vacancyUpdate: 'VACANCY_UPDATE',
  vacancyDelete: 'VACANCY_DELETE',
  applicationRead: 'APPLICATION_READ',
  applicationStageUpdate: 'APPLICATION_STAGE_UPDATE',
  applicationEnrol: 'APPLICATION_ENROL',

  // Evaluación y reportes
  evaluationRead: 'EVALUATION_READ',
  evaluationSave: 'EVALUATION_SAVE',
  snapshotRead: 'SNAPSHOT_READ',
  reportRead: 'REPORT_READ',

  // Catálogos
  catalogRead: 'CATALOG_READ',
  clientManage: 'CLIENT_MANAGE',
  catalogManage: 'CATALOG_MANAGE',

  // Usuarios y seguridad
  userRead: 'USER_READ',
  userManage: 'USER_MANAGE',
  permissionManage: 'PERMISSION_MANAGE',
} as const;

export type PermCode = (typeof Perm)[keyof typeof Perm];
