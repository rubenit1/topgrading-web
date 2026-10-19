import type { NextRequest } from 'next/server';
import { bearerFrom, fileName, pdfResponse, printSheet, sheetUrl } from '@/lib/pdf/print';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tipo: string }> },
) {
  const { tipo } = await params;

  if (!['empresa', 'reclutadora', 'embudo'].includes(tipo)) {
    return Response.json({ title: 'Tipo de reporte inválido', status: 400 }, { status: 400 });
  }

  const token = bearerFrom(request.headers.get('authorization'));
  if (!token) {
    return Response.json({ title: 'No autorizado', status: 401 }, { status: 401 });
  }

  const searchParams = request.nextUrl.searchParams.toString();
  const targetUrl = sheetUrl(`/hoja/reporte/${tipo}${searchParams ? `?${searchParams}` : ''}`);

  const result = await printSheet(targetUrl, token, { landscape: false });

  if (!result.ok) {
    return Response.json(
      { title: result.title, status: result.status },
      { status: result.status, headers: { 'Server-Timing': result.timing } },
    );
  }

  return pdfResponse(result.pdf, fileName('Reporte', result.name, `reporte-${tipo}`), result.timing);
}
