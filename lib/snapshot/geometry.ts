import type { SnapshotBlock, TimelineAxis, SalaryAxis } from '@/lib/api/snapshot';

/**
 * Turns the API's already-resolved chart data into SVG coordinates.
 *
 * Pure functions in their own module for two reasons: the same geometry has to serve the screen
 * view, the stacked comparison and the printed sheet without drifting between them, and a chart
 * that is handed to a client company as a PDF deserves arithmetic that can be tested on its own.
 */

/** viewBox units. One unit is one CSS pixel at full width; the SVG scales from there. */
export const CHART = {
  width: 1120,
  /** The gutter holding salary labels and band names. */
  gutterLeft: 132,
  gutterRight: 24,
  plotTop: 16,
  plotHeight: 300,
  /** Between the plot floor and the first band. */
  bandGap: 10,
  bandHeight: 24,
  bandSpacing: 3,
  yearsHeight: 22,
} as const;

export const plotLeft = CHART.gutterLeft;
export const plotWidth = CHART.width - CHART.gutterLeft - CHART.gutterRight;
export const plotBottom = CHART.plotTop + CHART.plotHeight;

/** Top→bottom, exactly the order of spec §5.4. */
export const BANDS = ['rating', 'leaving', 'position', 'company'] as const;
export type BandName = (typeof BANDS)[number];

export const BAND_LABELS: Record<BandName, string> = {
  rating: 'Desempeño',
  leaving: 'Motivo de salida',
  position: 'Posición',
  company: 'Compañía',
};

export function bandTop(band: BandName): number {
  const index = BANDS.indexOf(band);
  return plotBottom + CHART.bandGap + index * (CHART.bandHeight + CHART.bandSpacing);
}

export const yearsTop = bandTop('company') + CHART.bandHeight + CHART.bandSpacing;

export const CHART_HEIGHT = yearsTop + CHART.yearsHeight;

// ─────────────────────────────────────────────────────────────── scales

const MS_PER_DAY = 86_400_000;

function days(iso: string): number {
  return Date.parse(`${iso}T00:00:00Z`) / MS_PER_DAY;
}

/**
 * Una fecha a su posición horizontal. El eje corre **del más reciente al más antiguo**: lo actual
 * queda a la izquierda, que es donde cae la vista primero, y la historia se lee hacia la derecha.
 * Decisión de la propietaria, pedida en la reunión del 2026-08-18.
 *
 * La inversión vive sólo acá a propósito. Todo lo que se dibuja —bloques, brechas, bandas y el eje
 * de años— pasa por esta función, así que voltearla mueve el gráfico entero de forma coherente; si
 * cada figura se invirtiera por su cuenta, bastaría con olvidar una para que el eje de años dijera
 * una cosa y las barras otra.
 *
 * Una línea de tiempo de longitud cero dividiría por cero —pasa con un solo empleo que empezó hoy—
 * así que colapsa contra el borde en vez de producir NaN y un gráfico en blanco.
 */
export function xOf(iso: string, timeline: TimelineAxis): number {
  const from = days(timeline.from);
  const span = days(timeline.to) - from;
  if (span <= 0) return plotLeft;

  const ratio = (days(iso) - from) / span;
  const clamped = Math.min(Math.max(ratio, 0), 1);

  return plotLeft + (1 - clamped) * plotWidth;
}

/**
 * Un tramo entre dos fechas, en coordenadas de dibujo. Con el eje invertido la fecha de inicio cae
 * a la DERECHA de la de fin, así que un `fin - inicio` daría un ancho negativo y la figura
 * desaparecería. Tomar el menor y el valor absoluto deja a las figuras sin depender de hacia dónde
 * corre el tiempo.
 */
function span(fromIso: string, toIso: string, timeline: TimelineAxis): { x: number; width: number } {
  const a = xOf(fromIso, timeline);
  const b = xOf(toIso, timeline);

  return { x: Math.min(a, b), width: Math.max(Math.abs(b - a), 2) };
}

/** A salary to its vertical position. The axis floor is the plot floor. */
export function yOf(salary: number, axis: SalaryAxis): number {
  const span = axis.max - axis.min;
  if (span <= 0) return plotBottom;

  const ratio = (salary - axis.min) / span;
  return CHART.plotTop + (1 - Math.min(Math.max(ratio, 0), 1)) * CHART.plotHeight;
}

// ─────────────────────────────────────────────────────────────── shapes

export type Rect = { x: number; y: number; width: number; height: number };

/**
 * The block for one job: height is the salary, width is how long they stayed.
 *
 * A minimum width of 2 units keeps a three-week job from collapsing into an invisible sliver on a
 * thirty-year axis — the short stints are exactly the ones worth seeing.
 */
export function blockRect(block: SnapshotBlock, timeline: TimelineAxis, salary: SalaryAxis): Rect {
  const { x, width } = span(block.startDate, block.endDate, timeline);
  const y = yOf(block.monthlySalary, salary);

  return { x, y, width, height: Math.max(plotBottom - y, 1) };
}

/** A stretch with no full-time job, drawn as a hatched column across the whole plot. */
export function gapRect(from: string, to: string, timeline: TimelineAxis): Rect {
  const { x, width } = span(from, to, timeline);

  return { x, y: CHART.plotTop, width, height: CHART.plotHeight };
}

/** The x-range a band segment covers, matching its block. */
export function bandRect(block: SnapshotBlock, timeline: TimelineAxis, band: BandName): Rect {
  const { x, width } = span(block.startDate, block.endDate, timeline);

  return { x, y: bandTop(band), width, height: CHART.bandHeight };
}

// ─────────────────────────────────────────────────────────────── years

export type YearTick = { year: number; x: number };

/**
 * One tick per year, thinned so labels never collide. Thinning keeps the first and last year and
 * every nth in between, so the axis always states the range it covers even when it drops years.
 */
export function yearTicks(timeline: TimelineAxis, minSpacing = 34): YearTick[] {
  const all = timeline.years.map((year) => ({ year, x: xOf(`${year}-01-01`, timeline) }));
  if (all.length < 2) return all;

  const spacing = plotWidth / (all.length - 1);
  const stride = Math.max(1, Math.ceil(minSpacing / Math.max(spacing, 1)));
  if (stride === 1) return all;

  const kept = all.filter((_, index) => index % stride === 0);
  const last = all[all.length - 1];

  // Without this the axis can stop several years short of where the data ends.
  if (kept[kept.length - 1].year !== last.year) kept.push(last);

  return kept;
}

// ─────────────────────────────────────────────────────────────── colour

/**
 * Companies are told apart by lightness in a single hue, not by five different hues.
 *
 * The colour here carries one meaning — "same employer" — and nothing else, so a ladder is more
 * honest than a rainbow, survives a black-and-white printer, and leaves the only genuinely
 * semantic colour on the chart (the supervisor rating, whose values come from the database) as
 * the one thing that reads as coloured. The letter is printed on the block regardless.
 */
export const COMPANY_SLOTS = 5;

export function companyFill(letter: string): string {
  return `var(--company-${companySlot(letter)})`;
}

export function companyInk(letter: string): string {
  return `var(--company-${companySlot(letter)}-ink)`;
}

function companySlot(letter: string): number {
  // 'A' → 1. Beyond five employers the ladder wraps; the form allows five jobs, so it cannot
  // happen today, but wrapping is better than an undefined custom property.
  const index = letter.charCodeAt(letter.length - 1) - 65;
  return (Math.max(index, 0) % COMPANY_SLOTS) + 1;
}

// ─────────────────────────────────────────────────────────────── formatting

const quetzales = new Intl.NumberFormat('es-GT', {
  style: 'currency',
  currency: 'GTQ',
  maximumFractionDigits: 0,
});

export const formatSalary = (value: number) => quetzales.format(value);

/** Short axis labels: Q290k reads at a glance where Q290,000.00 does not. */
export function formatSalaryShort(value: number): string {
  if (value >= 1000) return `Q${Math.round(value / 1000)}k`;
  return `Q${Math.round(value)}`;
}

const monthYear = new Intl.DateTimeFormat('es-GT', { month: 'short', year: 'numeric' });

export function formatMonth(iso: string): string {
  return monthYear.format(new Date(`${iso}T00:00:00`));
}

const longDate = new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'long', year: 'numeric' });

export function formatDate(iso: string): string {
  return longDate.format(new Date(`${iso}T00:00:00`));
}

/** "2 años 4 meses" — duration is what a reader compares between jobs. */
export function formatDuration(months: number): string {
  const years = Math.floor(months / 12);
  const rest = months % 12;

  const parts: string[] = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? 'año' : 'años'}`);
  if (rest > 0) parts.push(`${rest} ${rest === 1 ? 'mes' : 'meses'}`);

  return parts.length > 0 ? parts.join(' ') : 'menos de un mes';
}

/** Everything the tooltip and the accessible description of a block say. */
export function describeBlock(block: SnapshotBlock): string {
  return [
    `${block.positionName} en ${block.companyName}`,
    `${formatMonth(block.startDate)} a ${block.isCurrent ? 'la fecha' : formatMonth(block.endDate)}`,
    formatDuration(block.months),
    `${formatSalary(block.monthlySalary)} mensuales`,
    `desempeño ${block.supervisorRatingCode} (${block.supervisorRatingLabel})`,
    `salida por ${block.leavingReasonLabel}`,
  ].join('. ');
}

/** True when the chart has nothing to draw — a submitted form with no jobs. */
export function isEmpty(snapshot: { blocks: SnapshotBlock[] }): boolean {
  return snapshot.blocks.length === 0;
}

/** Relative luminance per WCAG 2.2, from an #rrggbb colour. */
function luminance(hex: string): number | null {
  const value = hex.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(value)) return null;

  const channel = (start: number) => {
    const srgb = parseInt(value.slice(start, start + 2), 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };

  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

export const INK_DARK = 'oklch(22% 0.02 262)';
export const INK_LIGHT = 'oklch(99% 0.004 262)';

/**
 * Los mismos dos colores en hexadecimal, para poder medir su luminancia con la función de arriba.
 *
 * Antes esto eran dos números sueltos, y al cambiar la paleta a los colores de Assertive quedaron
 * apuntando a las tintas viejas: la oscura decía 0.0405 cuando la real es 0.0106. El error iba
 * hacia el lado seguro —reportaba menos contraste del que hay— pero era una medición equivocada
 * en la función cuyo único trabajo es medir bien. Derivarlo del color evita que se repita.
 *
 * Si se editan las dos constantes de arriba, hay que editar estas: el test que recorre los tokens
 * de globals.css lo verifica.
 */
export const INK_DARK_HEX = '#161b24';
export const INK_LIGHT_HEX = '#fafcff';

const DARK_LUMINANCE = luminance(INK_DARK_HEX) ?? 0;
const LIGHT_LUMINANCE = luminance(INK_LIGHT_HEX) ?? 1;

/** The WCAG floor for normal-size text. These labels are 11px. */
export const AA_TEXT = 4.5;

/**
 * The ink for text over a catalogue colour, and whether it is actually legible.
 *
 * It compares the real contrast ratio against both inks and takes the better one, rather than
 * picking by a lightness threshold: a mid-tone — the gold of rating 3 is the live example — can
 * sit on the dark side of any threshold and still fail against both. The colour comes from a
 * table an administrator can edit, so "it looked fine when we shipped" is not a guarantee.
 */
export function inkFor(hex: string): { ink: string; ratio: number; passes: boolean } {
  const background = luminance(hex);
  if (background === null) return { ink: INK_DARK, ratio: 0, passes: false };

  const onDark = contrast(background, DARK_LUMINANCE);
  const onLight = contrast(background, LIGHT_LUMINANCE);

  const ink = onDark >= onLight ? INK_DARK : INK_LIGHT;
  const ratio = Math.max(onDark, onLight);

  return { ink, ratio, passes: ratio >= AA_TEXT };
}

/** The ink alone, for callers that only need to paint. */
export function readableInk(hex: string): string {
  return inkFor(hex).ink;
}
