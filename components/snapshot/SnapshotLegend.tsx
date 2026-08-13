'use client';

import { useQuery } from '@tanstack/react-query';
import type { Company, SnapshotSheet } from '@/lib/api/snapshot';
import { getCatalog, snapshotKeys } from '@/lib/api/snapshot';
import { companyFill, companyInk, readableInk } from '@/lib/snapshot/geometry';
import styles from './SnapshotLegend.module.css';

/**
 * The three fixed legends of spec §5.5. They are not decoration: without them the chart is a set
 * of coloured rectangles, and the person reading it has nobody to ask.
 *
 * The scales come from the database rather than being hard-coded here, so a recruiter editing a
 * label or a colour sees the legend and the chart agree. That is the whole reason those values
 * live in a catalogue table.
 */
/**
 * Si las escalas ya llegaron. La hoja no debe imprimirse antes: las leyendas se piden por red, y
 * un PDF con los encabezados puestos y nada debajo es peor que uno sin leyendas — el que lo
 * recibe cree que el documento está incompleto por su lado.
 */
export function useLegendReady(): boolean {
  const ratings = useQuery({
    queryKey: snapshotKeys.catalog('SUPERVISOR_RATING'),
    queryFn: () => getCatalog('SUPERVISOR_RATING'),
    staleTime: 30 * 60 * 1000,
  });
  const reasons = useQuery({
    queryKey: snapshotKeys.catalog('LEAVING_REASON'),
    queryFn: () => getCatalog('LEAVING_REASON'),
    staleTime: 30 * 60 * 1000,
  });

  return ratings.isSuccess && reasons.isSuccess;
}

export function SnapshotLegend({ snapshot }: { snapshot: SnapshotSheet }) {
  const ratings = useQuery({
    queryKey: snapshotKeys.catalog('SUPERVISOR_RATING'),
    queryFn: () => getCatalog('SUPERVISOR_RATING'),
    staleTime: 30 * 60 * 1000,
  });

  const reasons = useQuery({
    queryKey: snapshotKeys.catalog('LEAVING_REASON'),
    queryFn: () => getCatalog('LEAVING_REASON'),
    staleTime: 30 * 60 * 1000,
  });

  return (
    <div className={styles.legends}>
      <section className={styles.legend}>
        <h3 className={styles.title}>Evaluación de desempeño</h3>
        <ul className={styles.items}>
          {ratings.data?.map((rating) => (
            <li key={rating.code} className={styles.item}>
              <span
                className={styles.swatch}
                style={{
                  background: rating.extra ?? 'var(--surface-sunken)',
                  color: readableInk(rating.extra ?? '#ffffff'),
                }}
                aria-hidden="true"
              >
                {rating.code}
              </span>
              {rating.name}
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.legend}>
        <h3 className={styles.title}>Motivo de salida</h3>
        <ul className={styles.items}>
          {reasons.data?.map((reason) => (
            <li key={reason.code} className={styles.item}>
              <span className={`${styles.swatch} ${styles.swatchNeutral}`} aria-hidden="true">
                {reason.code}
              </span>
              {reason.name}
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.legend}>
        <h3 className={styles.title}>Posiciones y compañías</h3>
        <ul className={styles.items}>
          {snapshot.companies.map((company) => (
            <CompanyEntry key={company.letter} company={company} snapshot={snapshot} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function CompanyEntry({ company, snapshot }: { company: Company; snapshot: SnapshotSheet }) {
  const positions = snapshot.blocks
    .filter((block) => block.companyLetter === company.letter)
    .map((block) => `${block.positionNumber}. ${block.positionName}`);

  return (
    <li className={styles.item}>
      <span
        className={styles.swatch}
        style={{ background: companyFill(company.letter), color: companyInk(company.letter) }}
        aria-hidden="true"
      >
        {company.letter}
      </span>
      <span>
        {company.name}
        <span className={styles.positions}>{positions.join(' · ')}</span>
      </span>
    </li>
  );
}
