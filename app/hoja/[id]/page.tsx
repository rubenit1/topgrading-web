'use client';

import { use, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import { Printer } from 'lucide-react';
import { getSnapshot, snapshotKeys, toSheet } from '@/lib/api/snapshot';
import { formatDate, isEmpty } from '@/lib/snapshot/geometry';
import { SnapshotChart } from '@/components/snapshot/SnapshotChart';
import { SnapshotHeading } from '@/components/snapshot/SnapshotHeading';
import { SnapshotLegend, useLegendReady } from '@/components/snapshot/SnapshotLegend';
import { SheetChronology } from '@/components/snapshot/SheetChronology';
import { ChartSkeleton, EmptyHistory, SnapshotUnavailable } from '@/components/snapshot/SnapshotStates';

/**
 * The single-candidate sheet, as the client company receives it: header, chart, legends. Nothing
 * Assertive concluded, and nothing that identifies the person beyond their name.
 */
export default function SheetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const applicationId = Number(id);
  /**
   * La trayectoria escrita hace legible la hoja para quien no conoce el método, pero suma una
   * página. Se puede quitar cuando lo que hace falta es el gráfico solo.
   */
  const [withDetail, setWithDetail] = useState(true);
  const legendReady = useLegendReady();

  const snapshot = useQuery({
    queryKey: snapshotKeys.one(applicationId),
    queryFn: () => getSnapshot(applicationId),
    retry: false,
  });

  if (snapshot.isPending) {
    return (
      <div className="sheet">
        <ChartSkeleton />
      </div>
    );
  }

  if (snapshot.isError) {
    return (
      <div className="sheet">
        <SnapshotUnavailable error={snapshot.error} applicationId={applicationId} lookUpCandidate={false} />
      </div>
    );
  }

  // Recortado aquí: lo que el árbol de abajo no recibe, no puede imprimirse.
  const data = toSheet(snapshot.data);

  return (
    <>
      <div className="sheetToolbar">
        <p className="sheetToolbarNote">
          Esta es la hoja que recibe {data.header.clientName}. No incluye calificaciones de
          competencias, examen ni la razón de la decisión.
        </p>
        <div className="sheetToolbarActions">
          <label className="sheetToggle">
            <input
              type="checkbox"
              checked={withDetail}
              onChange={(event) => setWithDetail(event.target.checked)}
            />
            Incluir la trayectoria escrita
            <span className="sheetToggleHint">
              {withDetail ? 'dos páginas' : 'una página'}
            </span>
          </label>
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
      </div>

      <article className="sheet">
        <div className="sheetBody">
          <SnapshotHeading header={data.header} generatedOn={data.generatedOn} />

          {isEmpty(data) ? <EmptyHistory /> : <SnapshotChart snapshot={data} />}

          {!isEmpty(data) && (
            <>
              {withDetail && <SheetChronology snapshot={data} />}
              <SnapshotLegend snapshot={data} />
            </>
          )}
        </div>

        <footer className="sheetFoot">
          <span className="sheetFootBrand">
            <Image src="/assertive-mark.png" alt="" width={124} height={131} aria-hidden />
            Assertive Selection · Resumen de historial profesional
          </span>
          <span>Generado el {formatDate(data.generatedOn)}</span>
        </footer>
      </article>
    </>
  );
}
