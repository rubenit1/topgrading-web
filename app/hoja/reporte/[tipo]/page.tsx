'use client';

import React, { Suspense, use } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import {
  getClientReport,
  getFunnelReport,
  getRecruiterReport,
  reportKeys,
  type FunnelReport,
} from '@/lib/api/report';
import { SheetFrame } from '@/components/snapshot/SheetFrame';
import { ErrorNote } from '@/components/ui/Ui';
import styles from './page.module.css';

export default function PrintableReportPage({
  params,
}: {
  params: Promise<{ tipo: string }>;
}) {
  return (
    <Suspense fallback={<div className="sheet">Cargando reporte…</div>}>
      <ReportContent paramsPromise={params} />
    </Suspense>
  );
}

function ReportContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ tipo: string }>;
}) {
  const { tipo } = use(paramsPromise);
  const searchParams = useSearchParams();

  const from = searchParams.get('desde') || undefined;
  const to = searchParams.get('hasta') || undefined;
  const clientId = searchParams.get('clienteId')
    ? Number(searchParams.get('clienteId'))
    : undefined;
  const recruiterId = searchParams.get('reclutadoraId')
    ? Number(searchParams.get('reclutadoraId'))
    : undefined;

  const clientQuery = useQuery({
    queryKey: reportKeys.client(from, to, clientId),
    queryFn: () => getClientReport(from, to, clientId),
    enabled: tipo === 'empresa',
    retry: false,
  });

  const recruiterQuery = useQuery({
    queryKey: reportKeys.recruiter(from, to, recruiterId),
    queryFn: () => getRecruiterReport(from, to, recruiterId),
    enabled: tipo === 'reclutadora',
    retry: false,
  });

  const funnelQuery = useQuery({
    queryKey: reportKeys.funnel(from, to, clientId, recruiterId),
    queryFn: () => getFunnelReport(from, to, clientId, recruiterId),
    enabled: tipo === 'embudo',
    retry: false,
  });

  const isPending =
    (tipo === 'empresa' && clientQuery.isPending) ||
    (tipo === 'reclutadora' && recruiterQuery.isPending) ||
    (tipo === 'embudo' && funnelQuery.isPending);

  const isError =
    (tipo === 'empresa' && clientQuery.isError) ||
    (tipo === 'reclutadora' && recruiterQuery.isError) ||
    (tipo === 'embudo' && funnelQuery.isError);

  if (isPending) {
    return <div className="sheet">Cargando reporte para impresión…</div>;
  }

  if (isError) {
    return (
      <div className="sheet" data-sheet-ready="error">
        <ErrorNote>No se pudo generar el reporte solicitado.</ErrorNote>
      </div>
    );
  }

  const generatedOn = new Date().toISOString();
  const periodText = `Período: ${from ? from.slice(0, 7) : 'histórico'} a ${to ? to.slice(0, 7) : 'actual'}`;

  if (tipo === 'empresa') {
    const rows = clientQuery.data ?? [];
    return (
      <SheetFrame
        className={`sheet ${styles.sheetReport}`}
        ready={true}
        name="Reporte por Empresa Cliente"
        generatedOn={generatedOn}
        footerLabel="Reporte por Empresa Cliente"
      >
        <header className={styles.reportHeader}>
          <div>
            <h1 className={styles.reportTitle}>Reporte por Empresa Cliente</h1>
            <p className={styles.reportMeta}>{periodText}</p>
          </div>
          <Image
            src="/assertive-logo.png"
            alt="Assertive Selection"
            width={160}
            height={50}
            className={styles.brandLogo}
            priority
          />
        </header>

        <table className={styles.printTable}>
          <thead>
            <tr>
              <th>Empresa</th>
              <th>Mes</th>
              <th className={styles.numCell}>Vacantes</th>
              <th className={styles.numCell}>Inscritos</th>
              <th className={styles.numCell}>Enviados</th>
              <th className={styles.numCell}>Evaluados</th>
              <th className={styles.numCell}>Contratados</th>
              <th className={styles.numCell}>Prom. Envío</th>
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
        </table>
      </SheetFrame>
    );
  }

  if (tipo === 'reclutadora') {
    const rows = recruiterQuery.data ?? [];
    return (
      <SheetFrame
        className={`sheet ${styles.sheetReport}`}
        ready={true}
        name="Reporte de Carga por Reclutadora"
        generatedOn={generatedOn}
        footerLabel="Distribución de Carga por Reclutadora"
      >
        <header className={styles.reportHeader}>
          <div>
            <h1 className={styles.reportTitle}>Carga de Trabajo por Reclutadora</h1>
            <p className={styles.reportMeta}>{periodText}</p>
          </div>
          <Image
            src="/assertive-logo.png"
            alt="Assertive Selection"
            width={160}
            height={50}
            className={styles.brandLogo}
            priority
          />
        </header>

        <table className={styles.printTable}>
          <thead>
            <tr>
              <th>Reclutadora</th>
              <th>Mes</th>
              <th className={styles.numCell}>Vacantes</th>
              <th className={styles.numCell}>Inscritos</th>
              <th className={styles.numCell}>Formularios Recibidos</th>
              <th className={styles.numCell}>Evaluados</th>
              <th className={styles.numCell}>Contratados</th>
              <th className={styles.numCell}>Prom. Envío</th>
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
        </table>
      </SheetFrame>
    );
  }

  if (tipo === 'embudo') {
    const funnel: FunnelReport = funnelQuery.data ?? {
      totalEnrolled: 0,
      totalSubmitted: 0,
      totalEvaluated: 0,
      totalPresented: 0,
      totalHired: 0,
      pctSubmitted: 0,
      pctEvaluated: 0,
      pctPresented: 0,
      pctHired: 0,
      avgHoursToSubmit: null,
      avgHoursToDecide: null,
    };

    const stages = [
      { name: '1. Candidatos inscritos', total: funnel.totalEnrolled, pct: '100.00%', time: '—' },
      {
        name: '2. Formularios completados y enviados',
        total: funnel.totalSubmitted,
        pct: `${funnel.pctSubmitted.toFixed(2)}%`,
        time: funnel.avgHoursToSubmit != null ? `${funnel.avgHoursToSubmit.toFixed(1)} h` : '—',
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
        time: funnel.avgHoursToDecide != null ? `${funnel.avgHoursToDecide.toFixed(1)} h` : '—',
      },
    ];

    return (
      <SheetFrame
        className={`sheet ${styles.sheetReport}`}
        ready={true}
        name="Reporte de Embudo de Selección"
        generatedOn={generatedOn}
        footerLabel="Embudo de Conversión de Selección"
      >
        <header className={styles.reportHeader}>
          <div>
            <h1 className={styles.reportTitle}>Embudo de Conversión del Proceso</h1>
            <p className={styles.reportMeta}>{periodText}</p>
          </div>
          <Image
            src="/assertive-logo.png"
            alt="Assertive Selection"
            width={160}
            height={50}
            className={styles.brandLogo}
            priority
          />
        </header>

        <table className={styles.printTable}>
          <thead>
            <tr>
              <th>Etapa del Proceso</th>
              <th className={styles.numCell}>Total Postulaciones</th>
              <th className={styles.numCell}>Conversión</th>
              <th className={styles.numCell}>Tiempo Promedio</th>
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
        </table>
      </SheetFrame>
    );
  }

  return (
    <div className="sheet" data-sheet-ready="error">
      <ErrorNote>Tipo de reporte no reconocido.</ErrorNote>
    </div>
  );
}
