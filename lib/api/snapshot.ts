import { api } from './client';

/** Mirrors `Topgrading.Api/DTOs/Snapshot`. Dates arrive as `yyyy-MM-dd`. */
export type SnapshotHeader = {
  applicationId: number;
  candidateId: number;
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
  salaryExpectation?: number | null;
  hasPhoto?: boolean;
  photoUrl?: string | null;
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
  referenceOutcomeCode?: string | null;
  referenceOutcomeLabel?: string | null;
  verifiedRatingCode?: string | null;
  verifiedRatingLabel?: string | null;
  verifiedRatingColorHex?: string | null;
  ratingMatches?: boolean | null;
  discrepancy?: boolean;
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
  'applicationId' | 'candidateId' | 'candidateName' | 'clientName' | 'positionName' | 'salaryExpectation' | 'hasPhoto' | 'photoUrl'
>;

export type SnapshotSheet = Omit<Snapshot, 'header' | 'flags'> & { header: SheetHeader };

/** Recorta el Snapshot en el borde de la hoja. Lo que no pasa por aquí, no se imprime. */
export function toSheet(snapshot: Snapshot): SnapshotSheet {
  const { applicationId, candidateId, candidateName, clientName, positionName, salaryExpectation, hasPhoto, photoUrl } = snapshot.header;

  return {
    generatedOn: snapshot.generatedOn,
    timeline: snapshot.timeline,
    salary: snapshot.salary,
    companies: snapshot.companies,
    blocks: snapshot.blocks,
    gaps: snapshot.gaps,
    header: { applicationId, candidateId, candidateName, clientName, positionName, salaryExpectation, hasPhoto, photoUrl },
  };
}

/**
 * Pide el PDF impreso en el servidor y lo entrega como descarga.
 *
 * Va por `fetch` y no por un enlace directo porque el token de acceso viaja en la cabecera: un
 * `<a href>` lo obligaría a ir en la URL, que es justo lo que la regla del proyecto prohíbe.
 */
export async function downloadSheetPdf(
  applicationId: number,
  options: { withDetail: boolean },
  accessToken: string,
): Promise<void> {
  const response = await fetch(
    `/descargar/${applicationId}?detalle=${options.withDetail ? '1' : '0'}`,
    { headers: { Authorization: `Bearer ${accessToken}` }, credentials: 'same-origin' },
  );

  if (!response.ok) throw new Error('No se pudo generar el PDF');

  const blob = await response.blob();
  const name =
    response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ??
    `Assertive 360 Talent Profile ${applicationId}.pdf`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** La lámina comparativa como PDF. `detailed` son los candidatos que van con su trayectoria. */
export async function downloadComparisonPdf(
  ids: number[],
  detailed: number[],
  accessToken: string,
): Promise<void> {
  const query = new URLSearchParams({ ids: ids.join(','), detalle: detailed.join(',') });
  const response = await fetch(`/descargar/comparar?${query}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    credentials: 'same-origin',
  });

  if (!response.ok) throw new Error('No se pudo generar el PDF');

  const blob = await response.blob();
  const name =
    response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ??
    'Comparativo.pdf';

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Resumen fáctico de la llamada de referencia (TORC).
 * Solo hechos: «3 de 4 supervisores contactados; 3 calificaciones coincidieron, 1 fue inferior a lo declarado (Job B: declaró 5, supervisor calificó 4).»
 * Sin inventar índices ni porcentajes.
 */
export function referenceFactualSummary(blocks: SnapshotBlock[]): string | null {
  if (!blocks || blocks.length === 0) return null;
  const total = blocks.length;
  const contacted = blocks.filter((b) => b.referenceOutcomeCode === 'C');
  const uncontacted = blocks.filter((b) => b.referenceOutcomeCode === 'N').length;
  const refused = blocks.filter((b) => b.referenceOutcomeCode === 'R').length;

  if (contacted.length === 0) {
    if (uncontacted > 0 || refused > 0) {
      return `0 de ${total} supervisores contactados.`;
    }
    return null;
  }

  const matching = contacted.filter((b) => b.ratingMatches === true).length;
  const discrepant = contacted.filter((b) => b.discrepancy === true);

  const parts: string[] = [`${contacted.length} de ${total} supervisores contactados`];

  if (discrepant.length === 0) {
    parts.push(
      matching === 1
        ? '1 calificación coincidió con lo declarado'
        : `${matching} calificaciones coincidieron con lo declarado`,
    );
  } else {
    const details = discrepant
      .map(
        (d) =>
          `${d.companyName || `Posición ${d.companyLetter}`}: declaró ${d.supervisorRatingCode}, supervisor calificó ${d.verifiedRatingCode ?? '—'}`,
      )
      .join('; ');
    if (matching > 0) {
      parts.push(
        `${matching} ${matching === 1 ? 'coincidió' : 'coincidieron'}, ${discrepant.length} con discrepancia (${details})`,
      );
    } else {
      parts.push(`${discrepant.length} con discrepancia (${details})`);
    }
  }

  return parts.join('; ') + '.';
}
