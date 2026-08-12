'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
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
                </tr>
              </thead>
              <tbody>
                {flagged.data.map((row) => (
                  <tr key={row.applicationId}>
                    <td>{row.candidateName}</td>
                    <td>{row.positionName}</td>
                    <td>{row.clientName}</td>
                    <td>{row.statusName}</td>
                    <td>
                      {row.flagCodes
                        .split(', ')
                        .map((code) => flagLabels[code] ?? code)
                        .join(' · ')}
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

function Card({
  label,
  value,
  loading,
}: {
  label: string;
  value: number | undefined;
  loading: boolean;
}) {
  return (
    <div className={styles.card}>
      <span className={styles.cardValue}>{loading ? '—' : (value ?? '—')}</span>
      <span className={styles.cardLabel}>{label}</span>
    </div>
  );
}
