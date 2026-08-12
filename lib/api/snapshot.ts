import { api } from './client';

/** Mirrors `Topgrading.Api/DTOs/Snapshot`. Dates arrive as `yyyy-MM-dd`. */
export type SnapshotHeader = {
  applicationId: number;
  vacancyId: number;
  clientId: number;
  candidateName: string;
  clientName: string;
  positionName: string;
  statusCode: string;
  statusName: string;
  submittedAt: string | null;
  competencyAverage: number | null;
  examScore: number | null;
  decisionReason: string | null;
  decidedAt: string | null;
};

export type TimelineAxis = { from: string; to: string; years: number[] };

export type SalaryAxis = { min: number; max: number; step: number; ticks: number[] };

export type Company = { letter: string; name: string };

export type SnapshotBlock = {
  jobId: number;
  positionNumber: number;
  companyLetter: string;
  companyName: string;
  positionName: string;
  startDate: string;
  /** Already resolved: the real end, or the generation date if still employed. */
  endDate: string;
  isCurrent: boolean;
  monthlySalary: number;
  months: number;
  leavingReasonCode: string;
  leavingReasonLabel: string;
  supervisorRatingCode: string;
  supervisorRatingLabel: string;
  ratingColorHex: string;
};

export type EmploymentGap = { from: string; to: string; months: number };

export type SnapshotFlag = { code: string; name: string; detail: string | null };

export type Snapshot = {
  header: SnapshotHeader;
  generatedOn: string;
  timeline: TimelineAxis;
  salary: SalaryAxis;
  companies: Company[];
  blocks: SnapshotBlock[];
  gaps: EmploymentGap[];
  flags: SnapshotFlag[];
};

export type SnapshotComparison = {
  generatedOn: string;
  timeline: TimelineAxis;
  salary: SalaryAxis;
  snapshots: Snapshot[];
};

/** One entry of a reference list: `extra` carries the colour for SUPERVISOR_RATING. */
export type CatalogItem = { code: string; name: string; extra: string | null; sortOrder: number | null };

export const snapshotKeys = {
  one: (applicationId: number) => ['snapshot', applicationId] as const,
  comparison: (ids: number[]) => ['snapshot', 'compare', ids.join(',')] as const,
  catalog: (name: string) => ['catalog', name] as const,
};

export const getSnapshot = (applicationId: number) =>
  api.get<Snapshot>(`/snapshot/${applicationId}`);

export const getComparison = (ids: number[]) =>
  api.get<SnapshotComparison>(`/snapshot/compare?ids=${ids.join(',')}`);

export const getCatalog = (name: string) => api.get<CatalogItem[]>(`/catalog/${name}`);

/**
 * El encabezado tal como puede salir de Assertive: sin lo que Assertive concluyó.
 *
 * Un tipo, no una convención. El árbol de `app/hoja/` recibe esto y no el encabezado completo,
 * así que si alguien agrega mañana `{header.examScore}` a la plantilla de export, el compilador
 * lo detiene. Antes la promesa la sostenía únicamente el hecho de que nadie hubiera escrito esa
 * línea todavía.
 */
export type SheetHeader = Pick<
  SnapshotHeader,
  'applicationId' | 'candidateName' | 'clientName' | 'positionName'
>;

export type SnapshotSheet = Omit<Snapshot, 'header' | 'flags'> & { header: SheetHeader };

/** Recorta el Snapshot en el borde de la hoja. Lo que no pasa por aquí, no se imprime. */
export function toSheet(snapshot: Snapshot): SnapshotSheet {
  const { applicationId, candidateName, clientName, positionName } = snapshot.header;

  return {
    generatedOn: snapshot.generatedOn,
    timeline: snapshot.timeline,
    salary: snapshot.salary,
    companies: snapshot.companies,
    blocks: snapshot.blocks,
    gaps: snapshot.gaps,
    header: { applicationId, candidateName, clientName, positionName },
  };
}
