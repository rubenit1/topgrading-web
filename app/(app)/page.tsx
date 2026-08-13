'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import {
  dashboardKeys,
  flagLabels,
  getFlagged,
  getIndicators,
} from '@/lib/api/dashboard';
import {
  Button,
  EmptyState,
  ErrorNote,
  PageHeader,
  StatusTag,
  TableShell,
  TableSkeleton,
} from '@/components/ui/Ui';
import styles from './page.module.css';

export default function DashboardPage() {
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const indicators = useQuery({ queryKey: dashboardKeys.indicators, queryFn: getIndicators });
  const flagged = useQuery({
    queryKey: dashboardKeys.flagged(page, pageSize),
    queryFn: () => getFlagged(page, pageSize),
  });

  const totalCount = flagged.data?.[0]?.totalCount ?? 0;

  return (
    <>
      <PageHeader
        title="Tablero"
        subtitle="Atención prioritaria del día e historiales con inconsistencias detectadas."
      />

      <section aria-labelledby="atencion" className={styles.actionSection}>
        <h2 id="atencion" className={styles.sectionTitle}>
          Qué requiere atención hoy
        </h2>

        {indicators.isError && <ErrorNote>No se pudieron cargar los indicadores.</ErrorNote>}

        <div className={styles.cards}>
          <ActionCard
            label="Esperando al candidato"
            value={indicators.data?.awaitingForm}
            loading={indicators.isPending}
            hint="Invitaciones enviadas pendientes de respuesta"
            href="/vacantes"
          />
          <ActionCard
            label="Esperando evaluación"
            value={indicators.data?.awaitingEvaluation}
            loading={indicators.isPending}
            hint="Historiales recibidos listos para evaluar"
            href="/vacantes"
          />
          <ActionCard
            label="Historiales con inconsistencias"
            value={indicators.data?.flagged}
            loading={indicators.isPending}
            hint="Señales para profundizar en entrevista"
            href="#banderas"
          />
        </div>
      </section>

      <section id="banderas" aria-labelledby="banderas-title" className={styles.tableSection}>
        <div className={styles.tableHeader}>
          <div>
            <h2 id="banderas-title" className={styles.sectionTitle}>
              <AlertTriangle size={18} aria-hidden /> Historiales con inconsistencias
            </h2>
            <p className={styles.note}>
              Brechas y traslapes son señal, no veredicto: son las preguntas que conviene hacer en la
              entrevista.
            </p>
          </div>
        </div>

        {flagged.isPending && <TableSkeleton columns={6} rows={5} />}

        {flagged.isError && (
          <ErrorNote onRetry={() => flagged.refetch()}>
            No se pudieron cargar las inconsistencias.
          </ErrorNote>
        )}

        {flagged.data && flagged.data.length === 0 && (
          <EmptyState
            title="Sin inconsistencias registradas"
            body="Ningún historial enviado tiene brechas o traslapes pendientes de revisión."
          />
        )}

        {flagged.data && flagged.data.length > 0 && (
          <>
            <TableShell>
              <thead>
                <tr>
                  <th scope="col">Candidato</th>
                  <th scope="col">Vacante</th>
                  <th scope="col">Cliente</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Señales</th>
                  <th scope="col">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {flagged.data.map((row) => (
                  <tr key={row.applicationId} className={styles.rowLink}>
                    <td>
                      <Link href={`/snapshot/${row.applicationId}`} className={styles.cellLink}>
                        {row.candidateName}
                      </Link>
                    </td>
                    <td>{row.positionName}</td>
                    <td>{row.clientName}</td>
                    <td>
                      <StatusTag code={row.statusCode} name={row.statusName} />
                    </td>
                    <td>
                      {row.flagCodes.map((code) => flagLabels[code] ?? code).join(' · ')}
                    </td>
                    <td className={styles.rowArrow} aria-hidden>
                      <ArrowRight size={15} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableShell>

            <div className={styles.pagination}>
              <span className={styles.paginationText} data-numeric>
                Página {page} · Mostrando {(page - 1) * pageSize + 1}–
                {Math.min(page * pageSize, totalCount)} de {totalCount}
              </span>
              <div className={styles.paginationButtons}>
                <Button
                  variant="ghost"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(p - 1, 1))}
                >
                  Anterior
                </Button>
                <Button
                  variant="ghost"
                  disabled={page * pageSize >= totalCount}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Siguiente
                </Button>
              </div>
            </div>
          </>
        )}
      </section>
    </>
  );
}

function ActionCard({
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
  const content = (
    <>
      <span className={styles.cardValue} data-numeric>
        {loading ? '—' : (value ?? '—')}
      </span>
      <span className={styles.cardLabel}>{label}</span>
      {hint && <span className={styles.cardHint}>{hint}</span>}
    </>
  );

  if (!href) return <div className={styles.card}>{content}</div>;

  return (
    <Link href={href} className={`${styles.card} ${styles.cardLink}`}>
      {content}
    </Link>
  );
}
