'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import {
  dashboardKeys,
  flagLabels,
  getFlagged,
  getIndicators,
  getPipeline,
} from '@/lib/api/dashboard';
import styles from './page.module.css';

export default function DashboardPage() {
  const indicators = useQuery({ queryKey: dashboardKeys.indicators, queryFn: getIndicators });
  const pipeline = useQuery({ queryKey: dashboardKeys.pipeline, queryFn: getPipeline });
  const flagged = useQuery({ queryKey: dashboardKeys.flagged(1, 20), queryFn: () => getFlagged() });

  return (
    <>
      <h1 className={styles.title}>Tablero</h1>

      <section aria-labelledby="indicadores">
        <h2 id="indicadores" className={styles.sectionTitle}>
          Situación actual
        </h2>

        {indicators.isError && <p className={styles.error}>No se pudieron cargar los indicadores.</p>}

        <div className={styles.cards}>
          <Card
            label="Esperando al candidato"
            value={indicators.data?.awaitingForm}
            loading={indicators.isPending}
            href="/vacantes"
          />
          <Card
            label="Esperando evaluación"
            value={indicators.data?.awaitingEvaluation}
            loading={indicators.isPending}
          />
          <Card
            label="Vacantes abiertas"
            value={indicators.data?.openVacancies}
            loading={indicators.isPending}
            href="/vacantes"
          />
          <Card
            label="Con inconsistencias"
            value={indicators.data?.flagged}
            loading={indicators.isPending}
          />
        </div>
      </section>

      <section aria-labelledby="pipeline">
        <h2 id="pipeline" className={styles.sectionTitle}>
          Procesos por estado
        </h2>

        <div className={styles.pipeline}>
          {pipeline.data?.map((stage) => (
            <div key={stage.statusCode} className={styles.stage}>
              <span className={styles.stageCount}>{stage.applicationCount}</span>
              <span className={styles.stageName}>{stage.statusName}</span>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="banderas">
        <h2 id="banderas" className={styles.sectionTitle}>
          <AlertTriangle size={18} aria-hidden /> Historiales con inconsistencias
        </h2>
        <p className={styles.note}>
          Brechas y traslapes son señal, no veredicto: son las preguntas que conviene hacer en la
          entrevista.
        </p>

        {flagged.isPending && <p className={styles.note}>Cargando…</p>}

        {flagged.data?.length === 0 && (
          <p className={styles.note}>Ningún historial enviado tiene inconsistencias.</p>
        )}

        {flagged.data && flagged.data.length > 0 && (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Candidato</th>
                  <th scope="col">Vacante</th>
                  <th scope="col">Cliente</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Señales</th>
                  <th scope="col" />
                </tr>
              </thead>
              <tbody>
                {flagged.data.map((row) => (
                  // La fila entera lleva al historial: una señal sin poder mirar el historial es
                  // una alarma sin nada que hacer con ella.
                  <tr key={row.applicationId} className={styles.rowLink}>
                    <td>
                      <Link href={`/snapshot/${row.applicationId}`} className={styles.cellLink}>
                        {row.candidateName}
                      </Link>
                    </td>
                    <td>{row.positionName}</td>
                    <td>{row.clientName}</td>
                    <td>{row.statusName}</td>
                    <td>
                      {row.flagCodes.map((code) => flagLabels[code] ?? code).join(' · ')}
                    </td>
                    <td className={styles.rowArrow} aria-hidden>
                      <ArrowRight size={15} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

/**
 * Un indicador lleva a alguna parte sólo si existe la pantalla que lo explica. Los que no —el
 * promedio de competencias, el pipeline— se quedan quietos: un número que parece un botón y no
 * hace nada enseña a desconfiar de los que sí.
 */
function Card({
  label,
  value,
  loading,
  hint,
  href,
}: {
  label: string;
  value: number | undefined;
  loading: boolean;
  hint?: string;
  href?: string;
}) {
  const contenido = (
    <>
      <span className={styles.cardValue}>{loading ? '—' : (value ?? '—')}</span>
      <span className={styles.cardLabel}>{label}</span>
      {hint && <span className={styles.cardHint}>{hint}</span>}
    </>
  );

  if (!href) return <div className={styles.card}>{contenido}</div>;

  return (
    <Link href={href} className={`${styles.card} ${styles.cardLink}`}>
      {contenido}
    </Link>
  );
}
