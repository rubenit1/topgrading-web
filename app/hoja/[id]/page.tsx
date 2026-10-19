'use client';

import { use, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Printer } from 'lucide-react';
import { downloadSheetPdf, getSnapshot, snapshotKeys, toSheet } from '@/lib/api/snapshot';
import { useDownload } from '@/lib/useDownload';
import { isEmpty } from '@/lib/snapshot/geometry';
import { SnapshotChart } from '@/components/snapshot/SnapshotChart';
import { SnapshotHeading } from '@/components/snapshot/SnapshotHeading';
import { SnapshotLegend, useLegendReady } from '@/components/snapshot/SnapshotLegend';
import { SheetChronology } from '@/components/snapshot/SheetChronology';
import { SheetFrame } from '@/components/snapshot/SheetFrame';
import { ChartSkeleton, EmptyHistory, SnapshotUnavailable } from '@/components/snapshot/SnapshotStates';
import { ErrorNote } from '@/components/ui/Ui';

/**
 * The single-candidate sheet, as the client company receives it: header, chart, legends. Nothing
 * Assertive concluded, and nothing that identifies the person beyond their name.
 */
export default function SheetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const applicationId = Number(id);
  const download = useDownload('sheetPdf');
  /**
   * La trayectoria escrita hace legible la hoja para quien no conoce el método, pero suma una
   * página. Se puede quitar cuando lo que hace falta es el gráfico solo.
   */
  const [withDetail, setWithDetail] = useState(
    () =>
      typeof window === 'undefined' ||
      (window as unknown as Record<string, unknown>).__EXPORT_WITH_DETAIL__ !== false,
  );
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
      // El impresor del servidor mira este atributo: sin él espera los 20 segundos completos
      // para descubrir algo que la página ya sabe.
      <div className="sheet" data-sheet-ready="error">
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
            disabled={!legendReady || download.busy}
            onClick={() =>
              download.start((token) => downloadSheetPdf(applicationId, { withDetail }, token))
            }
          >
            <Download size={16} aria-hidden />
            {!legendReady ? 'Preparando la hoja…' : download.busy ? 'Generando…' : 'Descargar PDF'}
          </button>
        </div>
        {/* Dentro de la barra a propósito: la barra no se imprime, y el aviso tampoco debe. */}
        {download.failure && (
          <div className="sheetToolbarAlert">
            <ErrorNote>{download.failure}</ErrorNote>
          </div>
        )}
      </div>

      <SheetFrame
        ready={legendReady}
        name={data.header.candidateName}
        detail={withDetail}
        generatedOn={data.generatedOn}
        footerLabel="Resumen de historial profesional"
      >
        <SnapshotHeading header={data.header} generatedOn={data.generatedOn} />

        {isEmpty(data) ? <EmptyHistory /> : <SnapshotChart snapshot={data} />}

        {!isEmpty(data) && (
          <>
            {withDetail && <SheetChronology snapshot={data} />}
            <SnapshotLegend snapshot={data} />
          </>
        )}
      </SheetFrame>
    </>
  );
}
