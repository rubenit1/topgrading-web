'use client';

import { useId, useState } from 'react';
import type { SnapshotBlock, SnapshotSheet } from '@/lib/api/snapshot';
import {
  BANDS,
  BAND_LABELS,
  CHART,
  CHART_HEIGHT,
  bandRect,
  bandTop,
  blockRect,
  companyFill,
  companyInk,
  describeBlock,
  formatDuration,
  formatMonth,
  formatSalary,
  formatSalaryShort,
  gapRect,
  plotBottom,
  plotLeft,
  plotWidth,
  readableInk,
  yOf,
  yearTicks,
  yearsTop,
} from '@/lib/snapshot/geometry';
import styles from './SnapshotChart.module.css';

type Props = {
  snapshot: SnapshotSheet;
  /** The stacked comparison draws one shared year axis for everyone, so rows hide their own. */
  showYears?: boolean;
  /** Row label in the comparison; absent on a single chart, where the header already names them. */
  rowLabel?: string;
};

/**
 * The Topgrading chart: salary over time as blocks, with the four categorical bands underneath.
 *
 * Hand-written SVG rather than a charting library. The API already resolves the axes, the ticks,
 * the blocks and the gaps, so a library would only add weight and fight the print layout — and
 * this drawing has to survive being a PDF in someone's inbox.
 */
export function SnapshotChart({ snapshot, showYears = true, rowLabel }: Props) {
  const { timeline, salary, blocks, gaps } = snapshot;
  const hatchId = useId();
  const [hovered, setHovered] = useState<SnapshotBlock | null>(null);

  const height = showYears ? CHART_HEIGHT : yearsTop;

  return (
    <div className={styles.wrap}>
      <svg
        viewBox={`0 0 ${CHART.width} ${height}`}
        className={styles.svg}
        data-chart="snapshot"
        role="img"
        aria-label={chartSummary(snapshot, rowLabel)}
        onMouseLeave={() => setHovered(null)}
      >
        <defs>
          <pattern
            id={hatchId}
            width="7"
            height="7"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line x1="0" y1="0" x2="0" y2="7" className={styles.hatchLine} />
          </pattern>
        </defs>

        {/* Salary grid. Drawn first so every block sits on top of it. */}
        {salary.ticks.map((tick) => {
          const y = yOf(tick, salary);
          return (
            <g key={tick}>
              <line x1={plotLeft} y1={y} x2={plotLeft + plotWidth} y2={y} className={styles.grid} />
              <text x={plotLeft - 10} y={y + 4} className={styles.axisLabel} textAnchor="end">
                {formatSalaryShort(tick)}
              </text>
            </g>
          );
        })}

        {rowLabel && (
          <text x={0} y={CHART.plotTop + 14} className={styles.rowLabel}>
            {rowLabel}
          </text>
        )}

        {/* Stretches with no full-time job. Behind the blocks: they are context, not data. */}
        {gaps.map((gap) => {
          const rect = gapRect(gap.from, gap.to, timeline);
          return (
            <g key={`${gap.from}-${gap.to}`}>
              <rect {...rect} fill={`url(#${hatchId})`} className={styles.gap} />
              {rect.width > 26 && (
                // Girada y centrada en la columna: una brecha es angosta por definición, y el
                // rótulo horizontal no cabía. Es la señal que el método busca; no puede quedar
                // sin nombre.
                <text
                  x={rect.x + rect.width / 2}
                  y={CHART.plotTop + CHART.plotHeight / 2}
                  className={styles.gapLabel}
                  textAnchor="middle"
                  transform={`rotate(-90 ${rect.x + rect.width / 2} ${
                    CHART.plotTop + CHART.plotHeight / 2
                  })`}
                >
                  sin empleo · {formatDuration(gap.months)}
                </text>
              )}
            </g>
          );
        })}

        {/* The staircase. */}
        {blocks.map((block) => {
          const rect = blockRect(block, timeline, salary);
          const active = hovered?.jobId === block.jobId;

          return (
            <g
              key={block.jobId}
              tabIndex={0}
              role="button"
              aria-label={describeBlock(block)}
              className={styles.block}
              onMouseEnter={() => setHovered(block)}
              onFocus={() => setHovered(block)}
              onBlur={() => setHovered(null)}
            >
              <rect
                {...rect}
                fill={companyFill(block.companyLetter)}
                className={active ? `${styles.blockRect} ${styles.blockActive}` : styles.blockRect}
              />
              {rect.width > 44 && rect.height > 22 && (
                <text
                  x={rect.x + rect.width / 2}
                  y={rect.y + 15}
                  className={styles.blockLabel}
                  fill={companyInk(block.companyLetter)}
                  textAnchor="middle"
                >
                  {formatSalaryShort(block.monthlySalary)}
                </text>
              )}
            </g>
          );
        })}

        {/* The axis floor, over the blocks so they sit on a line rather than float. */}
        <line
          x1={plotLeft}
          y1={plotBottom}
          x2={plotLeft + plotWidth}
          y2={plotBottom}
          className={styles.axis}
        />

        {/* Band names live in the gutter, right-aligned against the plot edge. */}
        {BANDS.map((band) => (
          <text
            key={band}
            x={plotLeft - 10}
            y={bandTop(band) + 16}
            className={styles.bandName}
            textAnchor="end"
          >
            {BAND_LABELS[band]}
          </text>
        ))}

        {blocks.map((block) => {
          const rating = bandRect(block, timeline, 'rating');
          const leaving = bandRect(block, timeline, 'leaving');
          const position = bandRect(block, timeline, 'position');
          const company = bandRect(block, timeline, 'company');

          return (
            <g key={`bands-${block.jobId}`} aria-hidden="true">
              {/* Performance: the catalogue colour, with its own value printed on top. Colour
                  alone would vanish for a colour-blind reader, and this sheet is read by people
                  nobody will be there to explain it to. */}
              <rect {...rating} fill={block.ratingColorHex} />
              <text
                x={rating.x + rating.width / 2}
                y={rating.y + 17}
                className={styles.bandValue}
                fill={readableInk(block.ratingColorHex)}
                textAnchor="middle"
              >
                {block.supervisorRatingCode}
              </text>

              <rect {...leaving} className={styles.bandNeutral} />
              <text
                x={leaving.x + leaving.width / 2}
                y={leaving.y + 17}
                className={styles.bandValue}
                fill="var(--text)"
                textAnchor="middle"
              >
                {block.leavingReasonCode}
              </text>

              <rect {...position} className={styles.bandNeutral} />
              <text
                x={position.x + position.width / 2}
                y={position.y + 17}
                className={styles.bandValue}
                fill="var(--text)"
                textAnchor="middle"
              >
                {block.positionNumber}
              </text>

              <rect {...company} fill={companyFill(block.companyLetter)} />
              <text
                x={company.x + company.width / 2}
                y={company.y + 17}
                className={styles.bandValue}
                fill={companyInk(block.companyLetter)}
                textAnchor="middle"
              >
                {block.companyLetter}
              </text>
            </g>
          );
        })}

        {showYears &&
          yearTicks(timeline).map((tick) => (
            <g key={tick.year}>
              <line
                x1={tick.x}
                y1={yearsTop}
                x2={tick.x}
                y2={yearsTop + 4}
                className={styles.axis}
              />
              <text x={tick.x} y={yearsTop + 17} className={styles.yearLabel} textAnchor="middle">
                {tick.year}
              </text>
            </g>
          ))}
      </svg>

      {hovered && <BlockTooltip block={hovered} snapshot={snapshot} />}
    </div>
  );
}

/**
 * Hover and focus detail. Everything it says is also printed on the chart or in the legend: if a
 * fact only existed here, it would not exist for the client reading the PDF.
 */
function BlockTooltip({ block, snapshot }: { block: SnapshotBlock; snapshot: SnapshotSheet }) {
  const rect = blockRect(block, snapshot.timeline, snapshot.salary);
  const centre = ((rect.x + rect.width / 2) / CHART.width) * 100;
  const top = (rect.y / CHART_HEIGHT) * 100;

  // The chart scrolls inside its own box on a narrow screen, so anything hanging above the top
  // edge gets clipped. A tall block leaves no room above it: drop the card below its top edge
  // instead of off the chart.
  const below = top < 42;

  return (
    <div
      className={below ? `${styles.tooltip} ${styles.tooltipBelow}` : styles.tooltip}
      style={{ left: `${centre}%`, top: `${top}%` }}
      role="status"
    >
      <strong className={styles.tooltipTitle}>{block.positionName}</strong>
      <span className={styles.tooltipCompany}>
        {block.companyLetter} · {block.companyName}
      </span>
      <dl className={styles.tooltipList}>
        <dt>Periodo</dt>
        <dd>
          {formatMonth(block.startDate)} — {block.isCurrent ? 'actual' : formatMonth(block.endDate)}{' '}
          <span className={styles.tooltipMuted}>({formatDuration(block.months)})</span>
        </dd>
        <dt>Salario</dt>
        <dd data-numeric>{formatSalary(block.monthlySalary)}</dd>
        <dt>Su jefe lo calificó</dt>
        <dd>
          {block.supervisorRatingCode} · {block.supervisorRatingLabel}
        </dd>
        <dt>Salida</dt>
        <dd>
          {block.leavingReasonCode} · {block.leavingReasonLabel}
        </dd>
      </dl>
    </div>
  );
}

function chartSummary(snapshot: SnapshotSheet, rowLabel?: string): string {
  const who = rowLabel ?? snapshot.header.candidateName;
  const jobs = snapshot.blocks.length;
  const gaps = snapshot.gaps.length;

  const gapText =
    gaps === 0 ? 'sin brechas laborales' : `${gaps} ${gaps === 1 ? 'brecha' : 'brechas'} sin empleo`;

  return `Historial profesional de ${who}: ${jobs} ${jobs === 1 ? 'empleo' : 'empleos'} entre ${
    snapshot.timeline.years[0]
  } y ${snapshot.timeline.years[snapshot.timeline.years.length - 1]}, ${gapText}. El detalle está en la tabla siguiente.`;
}

/**
 * The same data as a table, for anyone who cannot read the chart — and as the printed appendix on
 * the sheet. Visually hidden on screen; the pages that print it override that.
 */
export function SnapshotTable({ snapshot, className }: { snapshot: SnapshotSheet; className?: string }) {
  return (
    <table className={className ?? styles.visuallyHidden}>
      <caption>Detalle del historial profesional</caption>
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col">Compañía</th>
          <th scope="col">Puesto</th>
          <th scope="col">Periodo</th>
          <th scope="col">Duración</th>
          <th scope="col">Salario</th>
          <th scope="col">Desempeño</th>
          <th scope="col">Salida</th>
        </tr>
      </thead>
      <tbody>
        {/* Del más reciente al más antiguo, como se lee un currículum: al revisar interesa primero
            dónde está la persona hoy. El gráfico de arriba NO se invierte — es una línea de tiempo
            con eje de años, y voltearla haría correr el tiempo hacia la izquierda. `positionNumber`
            se conserva tal cual para que una fila se pueda ubicar en el gráfico. */}
        {[...snapshot.blocks].reverse().map((block) => (
          <tr key={block.jobId}>
            <td data-numeric>{block.positionNumber}</td>
            <td>
              {block.companyLetter} · {block.companyName}
            </td>
            <td>{block.positionName}</td>
            <td>
              {formatMonth(block.startDate)} — {block.isCurrent ? 'actual' : formatMonth(block.endDate)}
            </td>
            <td>{formatDuration(block.months)}</td>
            <td data-numeric>{formatSalary(block.monthlySalary)}</td>
            <td>
              {block.supervisorRatingCode} · {block.supervisorRatingLabel}
            </td>
            <td>
              {block.leavingReasonCode} · {block.leavingReasonLabel}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * The shared year axis for the stacked comparison. Drawn once above the rows so the three
 * histories are read against one timeline: that alignment is the entire point of stacking them.
 */
export function YearAxisStrip({ timeline }: { timeline: SnapshotSheet['timeline'] }) {
  return (
    <svg
      viewBox={`0 0 ${CHART.width} 26`}
      className={styles.svg}
      data-chart="years"
      role="img"
      aria-label={`Línea de tiempo de ${timeline.years[0]} a ${timeline.years[timeline.years.length - 1]}`}
    >
      <line x1={plotLeft} y1={22} x2={plotLeft + plotWidth} y2={22} className={styles.axis} />
      {yearTicks(timeline).map((tick) => (
        <g key={tick.year}>
          <text x={tick.x} y={14} className={styles.yearLabel} textAnchor="middle">
            {tick.year}
          </text>
          <line x1={tick.x} y1={18} x2={tick.x} y2={22} className={styles.axis} />
        </g>
      ))}
    </svg>
  );
}
