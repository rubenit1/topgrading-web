'use client';

import { useQuery } from '@tanstack/react-query';
import { Clock, FileQuestion, TriangleAlert } from 'lucide-react';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { applicationKeys, getApplication } from '@/lib/api/application';
import { Perm } from '@/lib/auth/perm';
import { useCan } from '@/lib/auth/permissions';
import { CHART, CHART_HEIGHT, bandTop, BANDS, plotBottom, plotLeft, plotWidth } from '@/lib/snapshot/geometry';
import styles from './SnapshotStates.module.css';

/**
 * The shape of the chart while it loads, rather than a spinner. The reader recognises the layout
 * before the data arrives, so the page does not jump when it does.
 */
export function ChartSkeleton() {
  return (
    <svg
      viewBox={`0 0 ${CHART.width} ${CHART_HEIGHT}`}
      className={styles.skeleton}
      role="status"
      aria-label="Cargando el historial"
    >
      {[0, 1, 2, 3, 4].map((index) => {
        const y = CHART.plotTop + (index * CHART.plotHeight) / 4;
        return <line key={index} x1={plotLeft} y1={y} x2={plotLeft + plotWidth} y2={y} className={styles.skeletonLine} />;
      })}
      <line x1={plotLeft} y1={plotBottom} x2={plotLeft + plotWidth} y2={plotBottom} className={styles.skeletonAxis} />
      {BANDS.map((band) => (
        <rect
          key={band}
          x={plotLeft}
          y={bandTop(band)}
          width={plotWidth}
          height={CHART.bandHeight}
          className={styles.skeletonBand}
        />
      ))}
    </svg>
  );
}

/**
 * Why there is no chart. The commonest case by far is not an error at all: the candidate simply
 * has not sent the form yet, and the recruiter needs to know whose turn it is, not a status code.
 */
export function SnapshotUnavailable({
  error,
  applicationId,
  lookUpCandidate = true,
}: {
  error: unknown;
  applicationId: number;
  /**
   * La hoja del cliente lo pasa en false. Nombrar al candidato exige pedir la postulación, y ese
   * DTO trae el DPI: aunque no se pinte, no tiene por qué entrar al árbol que se imprime.
   */
  lookUpCandidate?: boolean;
}) {
  const code = error instanceof ApiError ? error.errorCode : ErrorCode.internal;

  if (code === ErrorCode.notSubmittedYet) {
    return lookUpCandidate ? (
      <AwaitingCandidate applicationId={applicationId} />
    ) : (
      <Notice
        icon={<Clock size={20} aria-hidden />}
        title="El historial todavía no llega"
        body="El Talent Profile se dibuja a partir del formulario enviado, y todavía se está llenando."
      />
    );
  }

  if (code === ErrorCode.notFound) {
    return (
      <Notice
        icon={<FileQuestion size={20} aria-hidden />}
        title="Esta postulación no existe"
        body="Puede que se haya eliminado, o que el enlace esté mal copiado."
      />
    );
  }

  return (
    <Notice
      tone="danger"
      icon={<TriangleAlert size={20} aria-hidden />}
      title="No se pudo cargar el historial"
      body="Volvé a intentarlo en un momento. Si sigue igual, avisá para que lo revisemos."
    />
  );
}

function AwaitingCandidate({ applicationId }: { applicationId: number }) {
  // Naming the person is the point of this state. Without it the recruiter has to go look up who
  // she is waiting on, which is the work the dashboard is supposed to save her.
  const canReadApplication = useCan()(Perm.applicationRead);
  const application = useQuery({
    queryKey: applicationKeys.one(applicationId),
    queryFn: () => getApplication(applicationId),
    retry: false,
    // `GET /application/{id}` pide APPLICATION_READ. Sin él se dice lo mismo, sin el nombre.
    enabled: canReadApplication,
  });

  const name = application.data?.candidateName;

  return (
    <Notice
      icon={<Clock size={20} aria-hidden />}
      title={name ? `${name} todavía no envía su historial` : 'El historial todavía no llega'}
      body={
        application.data
          ? `Fue invitada al proceso de ${application.data.positionName} y su postulación está en "${application.data.statusName}". El Talent Profile se dibuja en cuanto envíe el formulario.`
          : 'El Talent Profile se dibuja a partir del formulario enviado, y todavía se está llenando.'
      }
    />
  );
}

function Notice({
  icon,
  title,
  body,
  tone = 'neutral',
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  tone?: 'neutral' | 'danger';
}) {
  return (
    <div className={tone === 'danger' ? `${styles.notice} ${styles.noticeDanger}` : styles.notice} role="status">
      <span className={styles.noticeIcon}>{icon}</span>
      <div>
        <p className={styles.noticeTitle}>{title}</p>
        <p className={styles.noticeBody}>{body}</p>
      </div>
    </div>
  );
}

/** A submitted form with no jobs. It should not happen, and it must not blank the screen. */
export function EmptyHistory() {
  return (
    <Notice
      icon={<FileQuestion size={20} aria-hidden />}
      title="El historial llegó sin empleos"
      body="No hay nada que dibujar. Conviene revisar el formulario con la candidata antes de continuar."
    />
  );
}
