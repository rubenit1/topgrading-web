'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { getComparison, snapshotKeys } from '@/lib/api/snapshot';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { formatDate } from '@/lib/snapshot/geometry';
import { SnapshotChart, SnapshotTable, YearAxisStrip } from '@/components/snapshot/SnapshotChart';
import { SnapshotLegend } from '@/components/snapshot/SnapshotLegend';
import { ChartSkeleton } from '@/components/snapshot/SnapshotStates';
import styles from './page.module.css';

/**
 * Two or three candidates for the same vacancy, stacked on one shared timeline and one shared
 * salary scale. Reading down a column compares the same year across all of them; that alignment
 * is the reason they are stacked rather than placed side by side, where thirty years of history
 * would compress into an unreadable third of the width.
 */
function Comparison() {
  const params = useSearchParams();
  const raw = params.get('ids') ?? '';
  const ids = raw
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
      <Problem
        title="Una comparación son dos o tres candidatos"
        body="Elegí dos o tres postulaciones de la misma vacante para armar la lámina."
      />
    );
  }

  if (comparison.isPending) return <ChartSkeleton />;

  if (comparison.isError) return <ComparisonProblem error={comparison.error} />;

  const data = comparison.data;
  const [first] = data.snapshots;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.kicker}>Comparativo</p>
          <h1 className={styles.title}>{first.header.positionName}</h1>
          <p className={styles.meta}>
            {first.header.clientName} · {formatDate(data.generatedOn)}
          </p>
        </div>
        <Link href={`/hoja/comparar?ids=${ids.join(',')}`} className={styles.sheetLink} target="_blank">
          <ExternalLink size={16} aria-hidden />
          Ver la hoja del cliente
        </Link>
      </header>

      <p className={styles.scaleNote}>
        Los tres gráficos comparten la misma escala salarial y la misma línea de tiempo, así que las
        alturas se pueden comparar directamente entre candidatos.
      </p>

      <div className={styles.rows}>
        <YearAxisStrip timeline={data.timeline} />

        {data.snapshots.map((snapshot) => (
          <section key={snapshot.header.applicationId} className={styles.row}>
            <div className={styles.rowHeader}>
              <h2 className={styles.rowName}>{snapshot.header.candidateName}</h2>
              <Link href={`/snapshot/${snapshot.header.applicationId}`} className={styles.rowLink}>
                Ver a detalle
              </Link>
            </div>
            <SnapshotChart snapshot={snapshot} showYears={false} />
            <SnapshotTable snapshot={snapshot} />
          </section>
        ))}
      </div>

      <SnapshotLegend snapshot={first} />
    </div>
  );
}

function ComparisonProblem({ error }: { error: unknown }) {
  const code = error instanceof ApiError ? error.errorCode : ErrorCode.internal;

  if (code === ErrorCode.businessRule) {
    return (
      <Problem
        title="Estos candidatos no son de la misma vacante"
        body="Una lámina comparativa se arma con la terna de un mismo puesto. Mezclarlas le mostraría a un cliente el nombre de otro."
      />
    );
  }

  if (code === ErrorCode.notSubmittedYet) {
    return (
      <Problem
        title="Alguien de la terna todavía no envía su historial"
        body="La lámina se arma completa o no se arma: media hoja se manda sin que nadie lo note. Revisá quién falta y volvé a intentarlo."
      />
    );
  }

  if (code === ErrorCode.notFound) {
    return (
      <Problem
        title="Una de las postulaciones no existe"
        body="Revisá los identificadores del enlace."
      />
    );
  }

  return (
    <Problem
      title="No se pudo armar la comparación"
      body="Volvé a intentarlo en un momento."
    />
  );
}

function Problem({ title, body }: { title: string; body: string }) {
  return (
    <div className={styles.problem} role="status">
      <h1 className={styles.problemTitle}>{title}</h1>
      <p className={styles.problemBody}>{body}</p>
    </div>
  );
}

export default function ComparisonPage() {
  return (
    <Suspense fallback={<ChartSkeleton />}>
      <Comparison />
    </Suspense>
  );
}
