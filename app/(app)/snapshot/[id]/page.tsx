'use client';

import { use } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, TriangleAlert } from 'lucide-react';
import { getSnapshot, snapshotKeys } from '@/lib/api/snapshot';
import { flagLabels } from '@/lib/api/dashboard';
import { formatDate, formatSalary, isEmpty } from '@/lib/snapshot/geometry';
import { SnapshotChart, SnapshotTable } from '@/components/snapshot/SnapshotChart';
import { SnapshotHeading } from '@/components/snapshot/SnapshotHeading';
import { SnapshotLegend } from '@/components/snapshot/SnapshotLegend';
import { ChartSkeleton, EmptyHistory, SnapshotUnavailable } from '@/components/snapshot/SnapshotStates';
import styles from './page.module.css';

/**
 * What the recruiter sees. The chart, plus everything Assertive knows internally: the competency
 * average, the exam, the automatic flags and the written decision.
 *
 * None of that is on the sheet the client receives. That is a separate route rather than a flag on
 * this one, so a future edit here cannot leak internal deliberation into an exported PDF.
 */
export default function SnapshotPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const applicationId = Number(id);

  const snapshot = useQuery({
    queryKey: snapshotKeys.one(applicationId),
    queryFn: () => getSnapshot(applicationId),
    retry: false,
  });

  if (snapshot.isPending) {
    return (
      <div className={styles.page}>
        <ChartSkeleton />
      </div>
    );
  }

  if (snapshot.isError) {
    return (
      <div className={styles.page}>
        <SnapshotUnavailable error={snapshot.error} applicationId={applicationId} />
      </div>
    );
  }

  const data = snapshot.data;

  return (
    <div className={styles.page}>
      <div className={styles.actions}>
        <Link href={`/hoja/${applicationId}`} className={styles.sheetLink} target="_blank">
          <ExternalLink size={16} aria-hidden />
          Ver la hoja del cliente
        </Link>
      </div>

      <SnapshotHeading header={data.header} generatedOn={data.generatedOn} />

      {isEmpty(data) ? (
        <div className={styles.chartArea}>
          <EmptyHistory />
        </div>
      ) : (
        <>
          <div className={styles.chartArea}>
            <SnapshotChart snapshot={data} />
          </div>
          <SnapshotTable snapshot={data} />
          <SnapshotLegend snapshot={data} />
        </>
      )}

      <section className={styles.internal} aria-labelledby="interno">
        <h2 id="interno" className={styles.internalTitle}>
          Lo que sabe Assertive
        </h2>
        <p className={styles.internalNote}>
          Nada de esta sección aparece en la hoja que recibe {data.header.clientName}.
        </p>

        <div className={styles.metrics}>
          <Metric
            label="Promedio de competencias"
            value={data.header.competencyAverage?.toFixed(2) ?? '—'}
            hint="Es una guía, no un veredicto"
          />
          <Metric label="Examen" value={data.header.examScore != null ? `${data.header.examScore}/100` : '—'} />
          <Metric label="Estado" value={data.header.statusName} />
          <Metric
            label="Salario más reciente"
            value={
              data.blocks.length > 0
                ? formatSalary(data.blocks[data.blocks.length - 1].monthlySalary)
                : '—'
            }
          />
        </div>

        {data.flags.length > 0 && (
          <div className={styles.flags}>
            <h3 className={styles.flagsTitle}>
              <TriangleAlert size={16} aria-hidden /> Qué conviene preguntar en la entrevista
            </h3>
            <ul className={styles.flagList}>
              {data.flags.map((flag) => (
                <li key={`${flag.code}-${flag.detail}`}>
                  <strong>{flagLabels[flag.code] ?? flag.name}</strong>
                  {flag.detail && <span className={styles.flagDetail}> · {flag.detail}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}

        {data.header.decisionReason && (
          <div className={styles.decision}>
            <h3 className={styles.flagsTitle}>Decisión</h3>
            <blockquote className={styles.decisionText}>{data.header.decisionReason}</blockquote>
            {data.header.decidedAt && (
              <p className={styles.decisionMeta}>
                Registrada el {formatDate(data.header.decidedAt.slice(0, 10))}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className={styles.metric}>
      <span className={styles.metricLabel}>{label}</span>
      <span className={styles.metricValue} data-numeric>
        {value}
      </span>
      {hint && <span className={styles.metricHint}>{hint}</span>}
    </div>
  );
}
