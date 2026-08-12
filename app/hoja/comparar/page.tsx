'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import { Printer } from 'lucide-react';
import { getComparison, snapshotKeys, toSheet } from '@/lib/api/snapshot';
import { formatDate } from '@/lib/snapshot/geometry';
import { SnapshotChart, YearAxisStrip } from '@/components/snapshot/SnapshotChart';
import { SnapshotLegend } from '@/components/snapshot/SnapshotLegend';
import { ChartSkeleton } from '@/components/snapshot/SnapshotStates';
import styles from './page.module.css';

/**
 * The comparison sheet: the shortlist for one vacancy on one page, stacked on a shared timeline
 * and a shared salary scale. This is the deliverable the owner asked for by name.
 */
function ComparisonSheet() {
  const params = useSearchParams();
  const ids = (params.get('ids') ?? '')
    .split(',')
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isInteger(value) && value > 0);

  const comparison = useQuery({
    queryKey: snapshotKeys.comparison(ids),
    queryFn: () => getComparison(ids),
    enabled: ids.length >= 2 && ids.length <= 3,
    retry: false,
  });

  if (comparison.isPending || comparison.isError) {
    return (
      <div className="sheet">
        <ChartSkeleton />
      </div>
    );
  }

  // Recortado aquí: lo que el árbol de abajo no recibe, no puede imprimirse.
  const sheets = comparison.data.snapshots.map(toSheet);
  const data = { ...comparison.data, snapshots: sheets };
  const [first] = sheets;

  return (
    <>
      <div className="sheetToolbar">
        <p className="sheetToolbarNote">
          Hoja comparativa para {first.header.clientName}. Todos los gráficos comparten escala.
        </p>
        <button type="button" className="sheetPrint" onClick={() => window.print()}>
          <Printer size={16} aria-hidden />
          Imprimir o guardar como PDF
        </button>
      </div>

      <article className="sheet">
        <div className="sheetBody">
          <header className={styles.heading}>
            <p className={styles.kicker}>Comparativo de candidatos</p>
            <h1 className={styles.title}>{first.header.positionName}</h1>
            <dl className={styles.facts}>
              <div>
                <dt>Compañía</dt>
                <dd>{first.header.clientName}</dd>
              </div>
              <div>
                <dt>Fecha</dt>
                <dd>{formatDate(data.generatedOn)}</dd>
              </div>
            </dl>
          </header>

          <YearAxisStrip timeline={data.timeline} />

          {data.snapshots.map((snapshot) => (
            <section key={snapshot.header.applicationId} className={styles.row}>
              <h2 className={styles.rowName}>{snapshot.header.candidateName}</h2>
              <SnapshotChart snapshot={snapshot} showYears={false} />
            </section>
          ))}

          <SnapshotLegend snapshot={first} />
        </div>

        <footer className="sheetFoot">
          <span className="sheetFootBrand">
            <Image src="/assertive-mark.png" alt="" width={124} height={131} aria-hidden />
            Assertive Selection · Comparativo de historiales profesionales
          </span>
          <span>Generado el {formatDate(data.generatedOn)}</span>
        </footer>
      </article>
    </>
  );
}

export default function ComparisonSheetPage() {
  return (
    <Suspense fallback={<ChartSkeleton />}>
      <ComparisonSheet />
    </Suspense>
  );
}
