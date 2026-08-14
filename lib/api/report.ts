import { api } from './client';

export type ClientReportRow = {
  clientId: number;
  clientName: string;
  month: string;
  vacanciesOpened: number;
  candidatesEnrolled: number;
  formsSubmitted: number;
  evaluatedCount: number;
  hiredCount: number;
  avgHoursToSubmit: number | null;
};

export type RecruiterReportRow = {
  recruiterId: number;
  recruiterName: string;
  month: string;
  vacanciesOpened: number;
  candidatesEnrolled: number;
  formsSubmitted: number;
  evaluatedCount: number;
  hiredCount: number;
  avgHoursToSubmit: number | null;
};

export type FunnelReport = {
  totalEnrolled: number;
  totalSubmitted: number;
  totalEvaluated: number;
  totalPresented: number;
  totalHired: number;
  pctSubmitted: number;
  pctEvaluated: number;
  pctPresented: number;
  pctHired: number;
  avgHoursToSubmit: number | null;
  avgHoursToDecide: number | null;
};

export const reportKeys = {
  client: (from?: string, to?: string, clientId?: number) =>
    ['report', 'client', { from, to, clientId }] as const,
  recruiter: (from?: string, to?: string, recruiterId?: number) =>
    ['report', 'recruiter', { from, to, recruiterId }] as const,
  funnel: (from?: string, to?: string, clientId?: number, recruiterId?: number) =>
    ['report', 'funnel', { from, to, clientId, recruiterId }] as const,
};

export function getClientReport(from?: string, to?: string, clientId?: number) {
  const query = new URLSearchParams();
  if (from) query.set('from', from);
  if (to) query.set('to', to);
  if (clientId) query.set('clientId', String(clientId));
  const qs = query.toString();
  return api.get<ClientReportRow[]>(`/report/client${qs ? `?${qs}` : ''}`);
}

export function getRecruiterReport(from?: string, to?: string, recruiterId?: number) {
  const query = new URLSearchParams();
  if (from) query.set('from', from);
  if (to) query.set('to', to);
  if (recruiterId) query.set('recruiterId', String(recruiterId));
  const qs = query.toString();
  return api.get<RecruiterReportRow[]>(`/report/recruiter${qs ? `?${qs}` : ''}`);
}

export function getFunnelReport(
  from?: string,
  to?: string,
  clientId?: number,
  recruiterId?: number,
) {
  const query = new URLSearchParams();
  if (from) query.set('from', from);
  if (to) query.set('to', to);
  if (clientId) query.set('clientId', String(clientId));
  if (recruiterId) query.set('recruiterId', String(recruiterId));
  const qs = query.toString();
  return api.get<FunnelReport>(`/report/funnel${qs ? `?${qs}` : ''}`);
}

export async function downloadReportCsv(
  type: 'client' | 'recruiter' | 'funnel',
  params: { from?: string; to?: string; clientId?: number; recruiterId?: number },
  accessToken: string,
): Promise<void> {
  const query = new URLSearchParams();
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.clientId) query.set('clientId', String(params.clientId));
  if (params.recruiterId) query.set('recruiterId', String(params.recruiterId));
  const qs = query.toString();

  const response = await fetch(`/api/report/${type}/csv${qs ? `?${qs}` : ''}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    credentials: 'same-origin',
  });

  if (!response.ok) throw new Error('No se pudo descargar el archivo CSV');

  const blob = await response.blob();
  const name =
    response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ??
    `Reporte-${type}.csv`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export async function downloadReportPdf(
  type: 'empresa' | 'reclutadora' | 'embudo',
  params: { desde?: string; hasta?: string; clienteId?: number; reclutadoraId?: number },
  accessToken: string,
): Promise<void> {
  const query = new URLSearchParams();
  if (params.desde) query.set('desde', params.desde);
  if (params.hasta) query.set('hasta', params.hasta);
  if (params.clienteId) query.set('clienteId', String(params.clienteId));
  if (params.reclutadoraId) query.set('reclutadoraId', String(params.reclutadoraId));
  const qs = query.toString();

  const response = await fetch(`/descargar/reporte/${type}${qs ? `?${qs}` : ''}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    credentials: 'same-origin',
  });

  if (!response.ok) throw new Error('No se pudo generar el PDF del reporte');

  const blob = await response.blob();
  const name =
    response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ??
    `Reporte-${type}.pdf`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
