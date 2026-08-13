'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import { Download, Printer } from 'lucide-react';
import { downloadComparisonPdf, getComparison, snapshotKeys, toSheet } from '@/lib/api/snapshot';
import { readAccessToken } from '@/lib/api/client';
import { formatDate } from '@/lib/snapshot/geometry';
import { SnapshotChart, YearAxisStrip } from '@/components/snapshot/SnapshotChart';
import { CandidateCompanyLegend, SharedCatalogLegend, useLegendReady } from '@/components/snapshot/SnapshotLegend';
import { SheetChronology } from '@/components/snapshot/SheetChronology';
import { SheetFrame } from '@/components/snapshot/SheetFrame';
import { ChartSkeleton } from '@/components/snapshot/SnapshotStates';
import { ErrorNote } from '@/components/ui/Ui';
import styles from './page.module.css';

/**
 * The comparison sheet: the shortlist for one vacancy on one page, stacked on a shared timeline
 * and a shared salary scale. This is the deliverable the owner asked for by name.
 */
function ComparisonSheet() {
  const params = useSearchParams();
  const [downloading, setDownloading] = useState(false);
  /**
   * Quién lleva su trayectoria escrita en esta lámina.
   *
   * Por candidato y no para todos: quien recibe la hoja no entiende los códigos, así que el
   * detalle escrito es lo que la hace legible — pero tres tablas ya no caben en una página. La
   * reclutadora decide a quién desarrollar y a quién dejar solo en el gráfico, según lo que esté
   * contando en ese envío.
   */
  const [detailed, setDetailed] = useState<number[]>(() => {
    // El impresor del servidor pasa aquí a quién desarrollar; sin esto la lámina exportada
    // ignoraría la elección que hizo la reclutadora en pantalla.
    const raw = params.get('detalle') ?? '';
    return raw
      .split(',')
      .map((value) => Number(value.trim()))
      .filter((value) => Number.isInteger(value) && value > 0);
  });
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

  if (ids.length < 2 || ids.length > 3) {
    return (
      <div className="sheet" data-sheet-ready="error">
        <ErrorNote>
          Para generar una comparativa se deben seleccionar entre 2 y 3 postulaciones válidas.
        </ErrorNote>
      </div>
    );
  }

  if (comparison.isPending) {
    return (
      <div className="sheet">
        <ChartSkeleton />
      </div>
    );
  }

  if (comparison.isError || !comparison.data || comparison.data.snapshots.length === 0) {
    return (
      <div className="sheet" data-sheet-ready="error">
        <ErrorNote
          onRetry={() => comparison.refetch()}
          retryLabel="Volver a intentar"
        >
          No se pudo cargar la hoja comparativa de postulaciones.
        </ErrorNote>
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
        <div className="sheetToolbarActions">
          <button
            type="button"
            className="sheetSecondary"
            disabled={!legendReady}
            onClick={() => window.print()}
          >
            <Printer size={16} aria-hidden />
            Imprimir
          </button>
          <button
            type="button"
            className="sheetPrint"
            disabled={!legendReady || downloading}
            onClick={async () => {
              const token = readAccessToken();
              if (!token) return;

              setDownloading(true);
              try {
                await downloadComparisonPdf(ids, detailed, token);
              } finally {
                setDownloading(false);
              }
            }}
          >
            <Download size={16} aria-hidden />
            {!legendReady ? 'Preparando la hoja…' : downloading ? 'Generando…' : 'Descargar PDF'}
          </button>
        </div>
      </div>

      <SheetFrame
        className="sheet sheetComparison"
        ready={legendReady}
        name={first.header.positionName}
        detail={detailed.length}
        generatedOn={data.generatedOn}
        footerLabel="Comparativo de historiales profesionales"
      >
        <header className={styles.heading}>
          <p className={styles.kicker}>Comparativo de candidatos</p>
          <h1 className={styles.title}>{first.header.positionName}</h1>
          <p className={styles.subhead}>
            Todos los gráficos comparten la misma escala temporal y salarial.
          </p>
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

        <SharedCatalogLegend />

        <YearAxisStrip timeline={data.timeline} />

        {data.snapshots.map((snapshot) => (
          <section key={snapshot.header.applicationId} className={styles.row}>
            <h2 className={styles.rowName}>{snapshot.header.candidateName}</h2>
            <SnapshotChart snapshot={snapshot} showYears={false} />
            <CandidateCompanyLegend snapshot={snapshot} />
            {detailed.includes(snapshot.header.applicationId) && (
              <SheetChronology snapshot={snapshot} />
            )}
          </section>
        ))}
      </SheetFrame>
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
