'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { Perm } from '@/lib/auth/perm';
import { useCan } from '@/lib/auth/permissions';
import { useSession } from '@/lib/auth/session';
import {
  dashboardKeys,
  flagLabels,
  getFlagged,
  getIndicators,
} from '@/lib/api/dashboard';
import { applicationKeys, listApplications } from '@/lib/api/application';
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

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * Estados en los que ya se decidió. Lo que no está acá y tiene el formulario enviado, espera
 * evaluación.
 *
 * "Esperar evaluación" es que el formulario llegó y nadie cerró la decisión: son DOS estados,
 * `COMPLETED` e `INTERVIEWING`, y así lo cuenta `fn_dashboard_indicators`. Pedir sólo
 * `INTERVIEWING` dejaba fuera a quien acaba de enviar y nadie ha tocado —lo primero que esta cola
 * debería mostrar— y hacía que el resumen dijera "2 esperan evaluación" sobre una sección vacía.
 * Dos fuentes del mismo número siempre terminan contradiciéndose; se arregla compartiendo la
 * definición, no ajustando el texto.
 */
const DECIDED = ['ACCEPTED', 'REJECTED'];

function formatRelativeTime(dateStr: string | null | undefined, prefix = 'hace'): string {
  if (!dateStr) return '—';
  const now = Date.now();
  const date = new Date(dateStr).getTime();
  const diffDays = Math.floor(Math.max(0, now - date) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return `${prefix} hoy`;
  if (diffDays === 1) return `${prefix} 1 día`;
  return `${prefix} ${diffDays} días`;
}

function DashboardContent() {
  const { user } = useSession();
  const can = useCan();
  const router = useRouter();

  // El tablero es el inicio de todo el equipo, así que no se le cierra a nadie: cada sección
  // aparece si la API le dejaría cargarla. Indicadores e inconsistencias salen de `/dashboard`
  // (VACANCY_READ); las dos colas, de `/application` (APPLICATION_READ).
  const seesVacancies = can(Perm.vacancyRead);
  const seesApplications = can(Perm.applicationRead);
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const isAll = searchParams.get('scope') === 'all';
  const recruiterId = isAll ? null : (user?.id ?? null);

  const [page, setPage] = useState(1);
  const pageSize = 20;

  function toggleScope() {
    const next = new URLSearchParams(searchParams.toString());
    if (isAll) {
      next.delete('scope');
    } else {
      next.set('scope', 'all');
    }
    router.replace(`${pathname}${next.toString() ? `?${next.toString()}` : ''}`);
  }

  const indicators = useQuery({
    queryKey: dashboardKeys.indicators(recruiterId),
    queryFn: () => getIndicators(recruiterId),
    enabled: seesVacancies,
  });

  const awaitingEvaluation = useQuery({
    queryKey: applicationKeys.list({ recruiterId, submitted: true, pageSize: 100 }),
    queryFn: () => listApplications({ recruiterId, submitted: true, pageSize: 100 }),
    // El endpoint acepta un estado, no una lista, así que los decididos se descartan acá. El orden
    // que manda el servidor —lo que lleva más esperando, primero— se conserva.
    select: (rows) => rows.filter((row) => !DECIDED.includes(row.statusCode)),
    enabled: seesApplications,
  });

  const unsubmitted = useQuery({
    queryKey: applicationKeys.list({
      recruiterId,
      submitted: false,
      pageSize: 100,
    }),
    queryFn: () =>
      listApplications({
        recruiterId,
        submitted: false,
        pageSize: 100,
      }),
    enabled: seesApplications,
  });

  const delayedApplications = useMemo(() => {
    const list = unsubmitted.data ?? [];
    const now = Date.now();
    const thresholdMs = indicators.data?.staleThresholdDays
      ? indicators.data.staleThresholdDays * 24 * 60 * 60 * 1000
      : THREE_DAYS_MS;
    return list.filter((app) => now - new Date(app.createdAt).getTime() >= thresholdMs);
  }, [unsubmitted.data, indicators.data?.staleThresholdDays]);

  const flagged = useQuery({
    queryKey: dashboardKeys.flagged(page, pageSize, recruiterId),
    queryFn: () => getFlagged(page, pageSize, recruiterId),
    enabled: seesVacancies,
  });

  const totalFlaggedCount = flagged.data?.[0]?.totalCount ?? 0;
  const firstName = user?.fullName ? user.fullName.split(' ')[0] : 'reclutadora';

  const contextProse = indicators.data
    ? `${indicators.data.awaitingEvaluation} esperan evaluación · ${indicators.data.awaitingForm} sin enviar · ${indicators.data.openVacancies} vacantes abiertas`
    : seesVacancies
      ? 'Cargando indicadores…'
      : undefined;

  if (!seesVacancies && !seesApplications) {
    return (
      <>
        <PageHeader title={`Buenos días, ${firstName}`} />
        <EmptyState
          title="Tu cuenta todavía no ve ningún proceso"
          body="El tablero muestra vacantes y postulaciones, y tu cuenta no tiene permiso para ver ninguna de las dos. Si las necesitás, pedíselo a quien administra los usuarios del equipo."
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={`Buenos días, ${firstName}`}
        subtitle={contextProse}
        actions={
          <Button variant="ghost" onClick={toggleScope}>
            {isAll ? 'Ver solo mis procesos' : 'Ver todo el equipo'}
          </Button>
        }
      />

      {indicators.isError && (
        <ErrorNote onRetry={() => indicators.refetch()}>
          No se pudieron cargar los indicadores del tablero.
        </ErrorNote>
      )}

      {/* ── 1. ESPERAN TU EVALUACIÓN ────────────────────────────────────── */}
      {seesApplications && (
        <section aria-labelledby="eval-title" className={styles.section}>
          <div className={styles.sectionHead}>
            <h2 id="eval-title" className={styles.sectionTitle}>
              Esperan tu evaluación
            </h2>
            <span className={styles.sectionCount} data-numeric>
              {awaitingEvaluation.data?.length ?? 0}
            </span>
          </div>

          {awaitingEvaluation.isPending && <TableSkeleton columns={5} rows={3} />}

          {awaitingEvaluation.isError && (
            <ErrorNote onRetry={() => awaitingEvaluation.refetch()}>
              No se pudieron cargar las postulaciones esperando evaluación.
            </ErrorNote>
          )}

          {awaitingEvaluation.data && awaitingEvaluation.data.length === 0 && (
            <EmptyState
              title="Al día"
              body={
                isAll
                  ? 'No hay postulaciones esperando evaluación en el equipo.'
                  : 'No hay postulaciones esperando tu evaluación.'
              }
            />
          )}

          {awaitingEvaluation.data && awaitingEvaluation.data.length > 0 && (
            <TableShell>
              <thead>
                <tr>
                  <th scope="col">Candidato</th>
                  <th scope="col">Vacante</th>
                  <th scope="col">Cliente</th>
                  <th scope="col">Enviado</th>
                  <th scope="col">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {awaitingEvaluation.data.map((row) => (
                  <tr key={row.id} className={styles.rowLink}>
                    <td>
                      <CellLink href={`/evaluacion/${row.id}`} allowed={can(Perm.evaluationRead)}>
                        {row.candidateName}
                      </CellLink>
                    </td>
                    <td>{row.positionName}</td>
                    <td>{row.clientName}</td>
                    <td data-numeric>{formatRelativeTime(row.submittedAt, 'envió')}</td>
                    <td className={styles.rowArrow} aria-hidden>
                      <ArrowRight size={15} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
          )}
        </section>

      )}

      {/* ── 2. SE ESTÁN TARDANDO ────────────────────────────────────────── */}
      {seesApplications && (
        <section aria-labelledby="delay-title" className={styles.section}>
          <div className={styles.sectionHead}>
            <h2 id="delay-title" className={styles.sectionTitle}>
              Se están tardando
            </h2>
            <span className={styles.sectionCount} data-numeric>
              {delayedApplications.length}
            </span>
          </div>
          <p className={styles.sectionDescription}>
            Candidatos con más de {indicators.data?.staleThresholdDays ?? 3} días sin enviar el formulario.
          </p>

          {unsubmitted.isPending && <TableSkeleton columns={5} rows={3} />}

          {unsubmitted.isError && (
            <ErrorNote onRetry={() => unsubmitted.refetch()}>
              No se pudieron cargar los candidatos demorados.
            </ErrorNote>
          )}

          {unsubmitted.data && delayedApplications.length === 0 && (
            <EmptyState
              title="Sin retrasos"
              body="Ningún candidato lleva más de 3 días con el formulario pendiente."
            />
          )}

          {unsubmitted.data && delayedApplications.length > 0 && (
            <TableShell>
              <thead>
                <tr>
                  <th scope="col">Candidato</th>
                  <th scope="col">Vacante</th>
                  <th scope="col">Cliente</th>
                  <th scope="col">Invitado</th>
                  <th scope="col">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {delayedApplications.map((row) => (
                  <tr key={row.id} className={styles.rowLink}>
                    <td>
                      <CellLink href={`/vacantes/${row.vacancyId}`} allowed={seesVacancies}>
                        {row.candidateName}
                      </CellLink>
                    </td>
                    <td>{row.positionName}</td>
                    <td>{row.clientName}</td>
                    <td data-numeric>{formatRelativeTime(row.createdAt, 'invitado')}</td>
                    <td className={styles.rowArrow} aria-hidden>
                      <ArrowRight size={15} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
          )}
        </section>

      )}

      {/* ── 3. CONVIENE REVISAR EN LA ENTREVISTA ────────────────────────── */}
      {seesVacancies && (
        <section aria-labelledby="flagged-title" className={styles.section}>
          <div className={styles.sectionHead}>
            <h2 id="flagged-title" className={styles.sectionTitle}>
              Conviene revisar en la entrevista
            </h2>
            <span className={styles.sectionCount} data-numeric>
              {flagged.data && flagged.data.length > 0
                ? `${Math.min(flagged.data.length, pageSize)} de ${totalFlaggedCount}`
                : totalFlaggedCount}
            </span>
          </div>
          <p className={styles.sectionDescription}>
            Brechas y traslapes son señal, no veredicto: son las preguntas que conviene hacer en la entrevista.
          </p>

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
                        <CellLink href={`/perfil/${row.applicationId}`} allowed={can(Perm.snapshotRead)}>
                          {row.candidateName}
                        </CellLink>
                      </td>
                      <td>{row.positionName}</td>
                      <td>{row.clientName}</td>
                      <td>
                        <StatusTag code={row.statusCode} name={row.statusName} />
                      </td>
                      <td className={styles.signals}>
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
                  {Math.min(page * pageSize, totalFlaggedCount)} de {totalFlaggedCount}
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
                    disabled={page * pageSize >= totalFlaggedCount}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Siguiente
                  </Button>
                </div>
              </div>
            </>
          )}
        </section>
      )}
    </>
  );
}

/**
 * El nombre lleva a la pantalla que corresponde sólo si la persona puede abrirla; si no, queda como
 * texto. Un enlace que termina en un rebote al tablero es peor que ningún enlace.
 */
function CellLink({ href, allowed, children }: { href: string; allowed: boolean; children: React.ReactNode }) {
  if (!allowed) return <span className={styles.cellText}>{children}</span>;
  return (
    <Link href={href} className={styles.cellLink}>
      {children}
    </Link>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<TableSkeleton columns={5} rows={4} />}>
      <DashboardContent />
    </Suspense>
  );
}
