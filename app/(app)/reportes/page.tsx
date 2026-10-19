'use client';

import React, { Suspense, useMemo } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { FileSpreadsheet, Printer } from 'lucide-react';
import {
  downloadReportCsv,
  downloadReportPdf,
  getClientReport,
  getFunnelReport,
  getRecruiterReport,
  reportKeys,
  type ClientReportRow,
  type FunnelReport,
  type RecruiterReportRow,
} from '@/lib/api/report';
import { listClients, listRecruiters, vacancyKeys } from '@/lib/api/vacancy';
import { useDownload } from '@/lib/useDownload';
import {
  Button,
  EmptyState,
  ErrorNote,
  PageHeader,
  QueryState,
  TableShell,
} from '@/components/ui/Ui';
import { Perm } from '@/lib/auth/perm';
import { useCan } from '@/lib/auth/permissions';
import styles from './page.module.css';

type ReportTab = 'empresa' | 'reclutadora' | 'embudo';

function defaultDateRange() {
  const now = new Date();
  const to = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  const fromDate = new Date(now.getFullYear(), now.getMonth() - 11, 1);
  const from = `${fromDate.getFullYear()}-${String(fromDate.getMonth() + 1).padStart(2, '0')}-01`;
  return { from, to };
}

export default function ReportesPage() {
  return (
    <Suspense fallback={<div>Cargando reportes…</div>}>
      <ReportesContent />
    </Suspense>
  );
}

function ReportesContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const activeTab: ReportTab =
    (searchParams.get('tab') as ReportTab) || 'empresa';

  const defaultRange = useMemo(defaultDateRange, []);
  const from = searchParams.get('desde') || defaultRange.from;
  const to = searchParams.get('hasta') || defaultRange.to;
  const clientId = searchParams.get('clienteId')
    ? Number(searchParams.get('clienteId'))
    : undefined;
  const recruiterId = searchParams.get('reclutadoraId')
    ? Number(searchParams.get('reclutadoraId'))
    : undefined;

  const csv = useDownload('csv');
  const pdf = useDownload('reportPdf');

  // Las opciones de cada filtro salen de otro endpoint, con su propio permiso: las empresas de
  // `GET /client` (CATALOG_READ) y las reclutadoras de `GET /user/recruiters` (VACANCY_READ). Sin
  // él, el filtro no se ofrece y el reporte sale con todas.
  const can = useCan();
  const filtersByClient = can(Perm.catalogRead);
  const filtersByRecruiter = can(Perm.vacancyRead);

  const clientsQuery = useQuery({
    queryKey: vacancyKeys.clients,
    queryFn: listClients,
    enabled: filtersByClient,
  });

  const recruitersQuery = useQuery({
    queryKey: vacancyKeys.recruiters,
    queryFn: listRecruiters,
    enabled: filtersByRecruiter,
  });

  // Report queries
  const clientReportQuery = useQuery({
    queryKey: reportKeys.client(from, to, clientId),
    queryFn: () => getClientReport(from, to, clientId),
    enabled: activeTab === 'empresa',
  });

  const recruiterReportQuery = useQuery({
    queryKey: reportKeys.recruiter(from, to, recruiterId),
    queryFn: () => getRecruiterReport(from, to, recruiterId),
    enabled: activeTab === 'reclutadora',
  });

  const funnelReportQuery = useQuery({
    queryKey: reportKeys.funnel(from, to, clientId, recruiterId),
    queryFn: () => getFunnelReport(from, to, clientId, recruiterId),
    enabled: activeTab === 'embudo',
  });

  function updateQuery(updates: Record<string, string | number | undefined>) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v === undefined || v === '') {
        next.delete(k);
      } else {
        next.set(k, String(v));
      }
    }
    router.replace(`${pathname}${next.toString() ? `?${next.toString()}` : ''}`);
  }

  function handleDownloadCsv() {
    return csv.start((token) => {
      if (activeTab === 'empresa') return downloadReportCsv('client', { from, to, clientId }, token);
      if (activeTab === 'reclutadora') {
        return downloadReportCsv('recruiter', { from, to, recruiterId }, token);
      }
      return downloadReportCsv('funnel', { from, to, clientId, recruiterId }, token);
    });
  }

  function handleDownloadPdf() {
    return pdf.start((token) =>
      downloadReportPdf(
        activeTab,
        { desde: from, hasta: to, clienteId: clientId, reclutadoraId: recruiterId },
        token,
      ),
    );
  }

  return (
    <div className={styles.container}>
      <PageHeader
        title="Reportería"
        subtitle="Métricas operativas consolidadas, distribución de carga y embudo de conversión."
      />

      <nav className={styles.tabs} aria-label="Pestañas de reportes">
        <button
          type="button"
          className={`${styles.tab} ${activeTab === 'empresa' ? styles.tabActive : ''}`}
          onClick={() => updateQuery({ tab: 'empresa' })}
          aria-current={activeTab === 'empresa' ? 'page' : undefined}
        >
          Por empresa cliente
        </button>
        <button
          type="button"
          className={`${styles.tab} ${activeTab === 'reclutadora' ? styles.tabActive : ''}`}
          onClick={() => updateQuery({ tab: 'reclutadora' })}
          aria-current={activeTab === 'reclutadora' ? 'page' : undefined}
        >
          Por reclutadora
        </button>
        <button
          type="button"
          className={`${styles.tab} ${activeTab === 'embudo' ? styles.tabActive : ''}`}
          onClick={() => updateQuery({ tab: 'embudo' })}
          aria-current={activeTab === 'embudo' ? 'page' : undefined}
        >
          Embudo de resultados
        </button>
      </nav>

      <div className={styles.controlsBar}>
        <div className={styles.filters}>
          <div className={styles.filterGroup}>
            <label htmlFor="filter-desde" className={styles.filterLabel}>
              Desde (mes)
            </label>
            <input
              id="filter-desde"
              type="date"
              className={styles.filterInput}
              value={from}
              onChange={(e) => updateQuery({ desde: e.target.value })}
            />
          </div>

          <div className={styles.filterGroup}>
            <label htmlFor="filter-hasta" className={styles.filterLabel}>
              Hasta (mes)
            </label>
            <input
              id="filter-hasta"
              type="date"
              className={styles.filterInput}
              value={to}
              onChange={(e) => updateQuery({ hasta: e.target.value })}
            />
          </div>

          {filtersByClient && (activeTab === 'empresa' || activeTab === 'embudo') && (
            <div className={styles.filterGroup}>
              <label htmlFor="filter-cliente" className={styles.filterLabel}>
                Empresa cliente
              </label>
              <select
                id="filter-cliente"
                className={styles.filterSelect}
                value={clientId ?? ''}
                onChange={(e) =>
                  updateQuery({ clienteId: e.target.value ? Number(e.target.value) : undefined })
                }
              >
                <option value="">Todas las empresas</option>
                {clientsQuery.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {filtersByRecruiter && (activeTab === 'reclutadora' || activeTab === 'embudo') && (
            <div className={styles.filterGroup}>
              <label htmlFor="filter-reclutadora" className={styles.filterLabel}>
                Reclutadora
              </label>
              <select
                id="filter-reclutadora"
                className={styles.filterSelect}
                value={recruiterId ?? ''}
                onChange={(e) =>
                  updateQuery({
                    reclutadoraId: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
              >
                <option value="">Todas las reclutadoras</option>
                {recruitersQuery.data?.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className={styles.actions}>
          <Button
            variant="secondary"
            loading={csv.busy}
            onClick={handleDownloadCsv}
          >
            <FileSpreadsheet size={16} aria-hidden />
            Descargar CSV
          </Button>
          <Button
            variant="secondary"
            loading={pdf.busy}
            onClick={handleDownloadPdf}
          >
            <Printer size={16} aria-hidden />
            Descargar PDF
          </Button>
        </div>
      </div>

      {(csv.failure || pdf.failure) && (
        <div className={styles.downloadAlerts}>
          {csv.failure && <ErrorNote>{csv.failure}</ErrorNote>}
          {pdf.failure && <ErrorNote>{pdf.failure}</ErrorNote>}
        </div>
      )}

      {activeTab === 'empresa' && (
        <QueryState
          query={clientReportQuery}
          errorText="No se pudo cargar el reporte por empresa cliente."
          empty={
            <EmptyState
              title="No hubo actividad en este período"
              body="No se registraron vacantes ni postulaciones para el rango de fechas seleccionado."
            />
          }
        >
          {(rows) => <ClientReportTable rows={rows} />}
        </QueryState>
      )}

      {activeTab === 'reclutadora' && (
        <QueryState
          query={recruiterReportQuery}
          errorText="No se pudo cargar el reporte por reclutadora."
          empty={
            <EmptyState
              title="No hubo actividad en este período"
              body="No se registraron asignaciones ni actividad de reclutamiento para el rango seleccionado."
            />
          }
        >
          {(rows) => (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>Carga de trabajo por reclutadora</h2>
                <p className={styles.sectionNote}>
                  Distribución operativa de procesos y avance mensual por cada integrante del equipo.
                </p>
              </div>
              <RecruiterReportTable rows={rows} />
            </div>
          )}
        </QueryState>
      )}

      {activeTab === 'embudo' && (
        <QueryState
          query={funnelReportQuery}
          errorText="No se pudo cargar el reporte del embudo."
          isEmpty={(data) => !data || data.totalEnrolled === 0}
          empty={
            <EmptyState
              title="No hubo actividad en este período"
              body="No hay postulaciones registradas en el período y filtros seleccionados."
            />
          }
        >
          {(funnel) => <FunnelReportTable funnel={funnel} />}
        </QueryState>
      )}
    </div>
  );
}

function ClientReportTable({ rows }: { rows: ClientReportRow[] }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        title="No hubo actividad en este período"
        body="No se registraron vacantes ni postulaciones para el rango de fechas seleccionado."
      />
    );
  }

  return (
    <TableShell caption="Reporte de actividad por empresa cliente">
      <thead>
        <tr>
          <th>Empresa</th>
          <th>Mes</th>
          <th className={styles.numCell}>Vacantes</th>
          <th className={styles.numCell}>Inscritos</th>
          <th className={styles.numCell}>Enviados</th>
          <th className={styles.numCell}>Evaluados</th>
          <th className={styles.numCell}>Contratados</th>
          <th className={styles.numCell}>Promedio envío</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={`${r.clientId}-${r.month}-${i}`}>
            <td className={styles.textCell}>{r.clientName}</td>
            <td className={styles.textCell}>{r.month.slice(0, 7)}</td>
            <td className={styles.numCell}>{r.vacanciesOpened}</td>
            <td className={styles.numCell}>{r.candidatesEnrolled}</td>
            <td className={styles.numCell}>{r.formsSubmitted}</td>
            <td className={styles.numCell}>{r.evaluatedCount}</td>
            <td className={styles.numCell}>{r.hiredCount}</td>
            <td className={styles.numCell}>
              {r.avgHoursToSubmit != null ? `${r.avgHoursToSubmit.toFixed(1)} h` : '—'}
            </td>
          </tr>
        ))}
      </tbody>
    </TableShell>
  );
}

function RecruiterReportTable({ rows }: { rows: RecruiterReportRow[] }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        title="No hubo actividad en este período"
        body="No se registraron asignaciones ni actividad de reclutamiento para el rango seleccionado."
      />
    );
  }

  return (
    <TableShell caption="Distribución de carga de trabajo por reclutadora">
      <thead>
        <tr>
          <th>Reclutadora</th>
          <th>Mes</th>
          <th className={styles.numCell}>Vacantes abiertas</th>
          <th className={styles.numCell}>Inscritos</th>
          <th className={styles.numCell}>Formularios recibidos</th>
          <th className={styles.numCell}>Evaluados</th>
          <th className={styles.numCell}>Contratados</th>
          <th className={styles.numCell}>Promedio envío</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={`${r.recruiterId}-${r.month}-${i}`}>
            <td className={styles.textCell}>{r.recruiterName}</td>
            <td className={styles.textCell}>{r.month.slice(0, 7)}</td>
            <td className={styles.numCell}>{r.vacanciesOpened}</td>
            <td className={styles.numCell}>{r.candidatesEnrolled}</td>
            <td className={styles.numCell}>{r.formsSubmitted}</td>
            <td className={styles.numCell}>{r.evaluatedCount}</td>
            <td className={styles.numCell}>{r.hiredCount}</td>
            <td className={styles.numCell}>
              {r.avgHoursToSubmit != null ? `${r.avgHoursToSubmit.toFixed(1)} h` : '—'}
            </td>
          </tr>
        ))}
      </tbody>
    </TableShell>
  );
}

function FunnelReportTable({ funnel }: { funnel: FunnelReport }) {
  if (funnel.totalEnrolled === 0) {
    return (
      <EmptyState
        title="No hubo actividad en este período"
        body="No hay postulaciones registradas en el período y filtros seleccionados."
      />
    );
  }

  const stages = [
    {
      name: '1. Candidatos inscritos',
      total: funnel.totalEnrolled,
      pct: '100.00%',
      time: '—',
    },
    {
      name: '2. Formularios completados y enviados',
      total: funnel.totalSubmitted,
      pct: `${funnel.pctSubmitted.toFixed(2)}%`,
      time: funnel.avgHoursToSubmit != null ? `${funnel.avgHoursToSubmit.toFixed(1)} horas` : '—',
    },
    {
      name: '3. Evaluaciones completadas',
      total: funnel.totalEvaluated,
      pct: `${funnel.pctEvaluated.toFixed(2)}%`,
      time: '—',
    },
    {
      name: '4. Presentados a empresa cliente',
      total: funnel.totalPresented,
      pct: `${funnel.pctPresented.toFixed(2)}%`,
      time: '—',
    },
    {
      name: '5. Contratados',
      total: funnel.totalHired,
      pct: `${funnel.pctHired.toFixed(2)}%`,
      time: funnel.avgHoursToDecide != null ? `${funnel.avgHoursToDecide.toFixed(1)} horas` : '—',
    },
  ];

  return (
    <TableShell caption="Embudo de conversión del proceso de selección">
      <thead>
        <tr>
          <th>Etapa del proceso</th>
          <th className={styles.numCell}>Total postulaciones</th>
          <th className={styles.numCell}>Conversión s/ inscritos</th>
          <th className={styles.numCell}>Tiempo promedio de avance</th>
        </tr>
      </thead>
      <tbody>
        {stages.map((s) => (
          <tr key={s.name}>
            <td className={styles.stageCell}>{s.name}</td>
            <td className={styles.numCell}>{s.total}</td>
            <td className={styles.numCell}>{s.pct}</td>
            <td className={styles.numCell}>{s.time}</td>
          </tr>
        ))}
      </tbody>
    </TableShell>
  );
}
