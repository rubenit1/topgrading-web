'use client';

import { use, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import { Download, Printer } from 'lucide-react';
import { downloadSheetPdf, getSnapshot, snapshotKeys, toSheet } from '@/lib/api/snapshot';
import { readAccessToken } from '@/lib/api/client';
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
  const [downloading, setDownloading] = useState(false);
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
            disabled={!legendReady || downloading}
            onClick={async () => {
              const token = readAccessToken();
              if (!token) return;

              setDownloading(true);
              try {
                await downloadSheetPdf(applicationId, { withDetail }, token);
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

      <article
        className="sheet"
        // Lo lee el impresor del servidor: sin esta señal se imprime antes de que lleguen las
        // escalas y las leyendas salen vacías.
        data-detail={withDetail ? 'true' : 'false'}
        data-sheet-ready={legendReady ? 'true' : 'false'}
        data-sheet-name={data.header.candidateName}
      >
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
