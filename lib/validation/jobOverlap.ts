import { formatMonth } from '@/lib/snapshot/geometry';

/**
 * La regla de la propietaria: nadie tiene dos empleos en las mismas fechas, así que el wizard no
 * deja guardar un empleo que se superpone con otro del historial.
 *
 * Es la misma que aplica la API en `fn_form_save_job` (código 42204), y tiene que serlo: si la
 * pantalla dejara pasar lo que el servidor rechaza, el candidato vería un error genérico al
 * guardar; si rechazara lo que el servidor acepta, no habría forma de seguir.
 *
 * - Precisión de mes, como el formulario: toda fecha se lleva al día 1.
 * - Dos empleos se superponen si cada uno empieza antes de que termine el otro. Terminar en junio
 *   y empezar el siguiente en junio está permitido: así se cambia de trabajo.
 * - Un empleo actual (sin fecha de fin) cubre hasta el mes en curso inclusive.
 */

export type JobPeriod = {
  sortOrder: number;
  positionName: string;
  companyName: string;
  /** `YYYY-MM-DD`; sólo cuentan año y mes. */
  startDate: string;
  /** `null` mientras sigue en ese empleo. */
  endDate: string | null;
};

const firstOfMonth = (iso: string) => `${iso.slice(0, 7)}-01`;

/** Primer día del mes siguiente al de `today`: hasta ahí llega un empleo que sigue abierto. */
export function openJobEnd(today: Date = new Date()): string {
  const next = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`;
}

/** Las fechas `YYYY-MM-01` se comparan bien como texto, sin pasar por `Date` ni por husos. */
function overlaps(
  a: { startDate: string; endDate: string | null },
  b: { startDate: string; endDate: string | null },
  open: string,
): boolean {
  const aEnd = a.endDate ? firstOfMonth(a.endDate) : open;
  const bEnd = b.endDate ? firstOfMonth(b.endDate) : open;
  return firstOfMonth(a.startDate) < bEnd && firstOfMonth(b.startDate) < aEnd;
}

export type JobOverlap = {
  /** El empleo del historial con el que choca. */
  other: JobPeriod;
  /**
   * Junto a qué fecha va el mensaje: "Desde" si el inicio cae dentro del otro empleo o si este
   * sigue abierto ("Hasta" está deshabilitado); si no, "Hasta", que es también el caso en que
   * este empleo envuelve entero al otro.
   */
  field: 'start' | 'end';
};

/**
 * El primer empleo, por orden en el historial, con el que choca `job`. El que se está editando
 * se excluye por su posición: corregir un empleo nunca lo compara con su versión anterior.
 */
export function findJobOverlap(
  job: { sortOrder: number; startDate: string; endDate: string | null },
  history: readonly JobPeriod[],
  today: Date = new Date(),
): JobOverlap | null {
  const open = openJobEnd(today);
  const other = [...history]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .find((item) => item.sortOrder !== job.sortOrder && overlaps(job, item, open));

  if (!other) return null;

  const start = firstOfMonth(job.startDate);
  const otherEnd = other.endDate ? firstOfMonth(other.endDate) : open;
  const startInside = firstOfMonth(other.startDate) <= start && start < otherEnd;

  return { other, field: startInside || job.endDate === null ? 'start' : 'end' };
}

export function overlapMessage(other: JobPeriod): string {
  const until = other.endDate ? formatMonth(firstOfMonth(other.endDate)) : 'la fecha';
  return (
    `Se superpone con «${other.positionName} en ${other.companyName}» ` +
    `(${formatMonth(firstOfMonth(other.startDate))} a ${until}). Revise las fechas.`
  );
}
