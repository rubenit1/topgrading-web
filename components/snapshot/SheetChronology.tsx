import type { SnapshotSheet } from '@/lib/api/snapshot';
import { formatDuration, formatMonth, formatSalary } from '@/lib/snapshot/geometry';
import styles from './SheetChronology.module.css';

type Row =
  | { kind: 'job'; from: string; to: string | null; sort: string; data: SnapshotSheet['blocks'][number] }
  | { kind: 'gap'; from: string; to: string; sort: string; months: number };

/**
 * La misma historia del gráfico, escrita.
 *
 * Viene de la reclutadora: ella lee la gráfica porque conoce el método, pero un cliente que recibe
 * la hoja por correo ve letras y números sueltos — una "A", un "2" — y no tiene a quién
 * preguntarle qué significan. Esto lo dice con palabras: de tal año a tal año, en tal empresa, en
 * tal puesto, ganando tanto, con esta calificación de su jefe y esta salida.
 *
 * Las brechas van intercaladas como una fila más, no omitidas, porque en el relato son parte de la
 * secuencia: "de 2017 a 2018 estuvo sin empleo" es una frase de la historia, no una ausencia.
 */
export function SheetChronology({ snapshot }: { snapshot: SnapshotSheet }) {
  const rows: Row[] = [
    ...snapshot.blocks.map((block) => ({
      kind: 'job' as const,
      from: block.startDate,
      to: block.isCurrent ? null : block.endDate,
      sort: block.startDate,
      data: block,
    })),
    ...snapshot.gaps.map((gap) => ({
      kind: 'gap' as const,
      from: gap.from,
      to: gap.to,
      sort: gap.from,
      months: gap.months,
    })),
    // Del más reciente al más antiguo: al revisar a alguien lo primero que importa es dónde está
    // hoy. Las brechas siguen intercaladas en su lugar de la secuencia, sólo que leída al revés.
  ].sort((a, b) => b.sort.localeCompare(a.sort));

  if (rows.length === 0) return null;

  return (
    <section className={styles.section} aria-labelledby="detalle">
      <h2 id="detalle" className={styles.title}>
        La trayectoria, en palabras
      </h2>

      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Periodo</th>
            <th scope="col">Empresa y puesto</th>
            <th scope="col">Salario mensual</th>
            <th scope="col">Cómo lo calificó su jefe</th>
            <th scope="col">Motivo de salida</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) =>
            row.kind === 'gap' ? (
              <tr key={`gap-${row.from}`} className={styles.gapRow}>
                <td className={styles.period}>
                  {formatMonth(row.from)} — {formatMonth(row.to)}
                </td>
                <td colSpan={4}>
                  Sin empleo de tiempo completo{' '}
                  <span className={styles.muted}>({formatDuration(row.months)})</span>
                </td>
              </tr>
            ) : (
              <tr key={row.data.jobId}>
                <td className={styles.period}>
                  {formatMonth(row.from)} — {row.to ? formatMonth(row.to) : 'a la fecha'}
                  <span className={styles.muted}> · {formatDuration(row.data.months)}</span>
                </td>
                <td>
                  <span className={styles.company}>
                    <span className={styles.letter} aria-hidden>
                      {row.data.companyLetter}
                    </span>
                    {row.data.companyName}
                  </span>
                  <span className={styles.position}>{row.data.positionName}</span>
                </td>
                <td data-numeric>{formatSalary(row.data.monthlySalary)}</td>
                <td>
                  <span className={styles.rating}>
                    <span
                      className={styles.ratingCode}
                      style={{ background: row.data.ratingColorHex }}
                      aria-hidden
                    />
                    {row.data.supervisorRatingCode} · {row.data.supervisorRatingLabel}
                  </span>
                </td>
                <td>
                  {row.data.leavingReasonCode} · {row.data.leavingReasonLabel}
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </section>
  );
}
