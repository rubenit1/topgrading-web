import type { NextRequest } from 'next/server';
import { bearerFrom, fileName, pdfResponse, printSheet, sheetUrl } from '@/lib/pdf/print';

/**
 * El Snapshot de una persona, como PDF.
 *
 * Imprime **la misma página** que ve la reclutadora (`/hoja/[id]`), no una plantilla paralela:
 * un segundo dibujo del gráfico se separaría del primero a la tercera corrección, y este es el
 * documento que se le manda a una empresa cliente.
 *
 * La ruta no cuelga de `/api/*` porque ese prefijo lo reescribe next.config hacia la API.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ applicationId: string }> },
) {
  const { applicationId } = await params;
  const id = Number(applicationId);

  if (!Number.isInteger(id) || id <= 0) {
    return Response.json({ title: 'Identificador inválido', status: 400 }, { status: 400 });
  }

  const token = bearerFrom(request.headers.get('authorization'));
  if (!token) {
    // Sin token la página respondería su propio estado de "no autorizado" y acabaríamos
    // imprimiendo un PDF con una pantalla de error dentro.
    return Response.json({ title: 'No autorizado', status: 401 }, { status: 401 });
  }

  const withDetail = request.nextUrl.searchParams.get('detalle') !== '0';
  const result = await printSheet(sheetUrl(`/hoja/${id}`), token, withDetail);

  if (!result.ok) {
    return Response.json(
      { title: result.title, status: result.status },
      { status: result.status, headers: { 'Server-Timing': result.timing } },
    );
  }

  return pdfResponse(result.pdf, fileName('Assertive 360 Talent Profile', result.name, `postulacion-${id}`), result.timing);
}
