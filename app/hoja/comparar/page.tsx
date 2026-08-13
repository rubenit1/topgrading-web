'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import { Printer } from 'lucide-react';
import { getComparison, snapshotKeys, toSheet } from '@/lib/api/snapshot';
import { formatDate } from '@/lib/snapshot/geometry';
import { SnapshotChart, YearAxisStrip } from '@/components/snapshot/SnapshotChart';
import { SnapshotLegend, useLegendReady } from '@/components/snapshot/SnapshotLegend';
import { SheetChronology } from '@/components/snapshot/SheetChronology';
import { ChartSkeleton } from '@/components/snapshot/SnapshotStates';
import styles from './page.module.css';

/**
 * The comparison sheet: the shortlist for one vacancy on one page, stacked on a shared timeline
 * and a shared salary scale. This is the deliverable the owner asked for by name.
 */
function ComparisonSheet() {
  const params = useSearchParams();
  /**
   * Quién lleva su trayectoria escrita en esta lámina.
   *
   * Por candidato y no para todos: quien recibe la hoja no entiende los códigos, así que el
   * detalle escrito es lo que la hace legible — pero tres tablas ya no caben en una página. La
   * reclutadora decide a quién desarrollar y a quién dejar solo en el gráfico, según lo que esté
   * contando en ese envío.
   */
  const [detailed, setDetailed] = useState<number[]>([]);
  const legendReady = useLegendReady();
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
        <div className="sheetToolbarNote">
          <p className="sheetToolbarLead">
            Hoja comparativa para {first.header.clientName}. Todos los gráficos comparten escala.
          </p>
          <fieldset className="sheetPick">
            <legend>Incluir la trayectoria escrita de:</legend>
            {sheets.map((sheet) => {
              const id = sheet.header.applicationId;
              const on = detailed.includes(id);

              return (
                <label key={id}>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() =>
                      setDetailed((current) =>
                        on ? current.filter((value) => value !== id) : [...current, id],
                      )
                    }
                  />
                  {sheet.header.candidateName}
                </label>
              );
            })}
          </fieldset>
        </div>
        <button
          type="button"
          className="sheetPrint"
          disabled={!legendReady}
          onClick={() => window.print()}
        >
          <Printer size={16} aria-hidden />
          {legendReady ? 'Imprimir o guardar como PDF' : 'Preparando la hoja…'}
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
              {detailed.includes(snapshot.header.applicationId) && (
                <SheetChronology snapshot={snapshot} />
              )}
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
