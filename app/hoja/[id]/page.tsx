'use client';

import { use } from 'react';
import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import { Printer } from 'lucide-react';
import { getSnapshot, snapshotKeys, toSheet } from '@/lib/api/snapshot';
import { formatDate, isEmpty } from '@/lib/snapshot/geometry';
import { SnapshotChart } from '@/components/snapshot/SnapshotChart';
import { SnapshotHeading } from '@/components/snapshot/SnapshotHeading';
import { SnapshotLegend } from '@/components/snapshot/SnapshotLegend';
import { SheetChronology } from '@/components/snapshot/SheetChronology';
import { ChartSkeleton, EmptyHistory, SnapshotUnavailable } from '@/components/snapshot/SnapshotStates';

/**
 * The single-candidate sheet, as the client company receives it: header, chart, legends. Nothing
 * Assertive concluded, and nothing that identifies the person beyond their name.
 */
export default function SheetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const applicationId = Number(id);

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
        <button type="button" className="sheetPrint" onClick={() => window.print()}>
          <Printer size={16} aria-hidden />
          Imprimir o guardar como PDF
        </button>
      </div>

      <article className="sheet">
        <div className="sheetBody">
          <SnapshotHeading header={data.header} generatedOn={data.generatedOn} />

          {isEmpty(data) ? <EmptyHistory /> : <SnapshotChart snapshot={data} />}

          {!isEmpty(data) && (
            <>
              <SheetChronology snapshot={data} />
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
