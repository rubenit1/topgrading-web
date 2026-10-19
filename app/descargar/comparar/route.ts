import type { NextRequest } from 'next/server';
import { bearerFrom, fileName, pdfResponse, printSheet, sheetUrl } from '@/lib/pdf/print';

/**
 * La lámina comparativa como PDF: la terna de una vacante en una hoja.
 *
 * Es el entregable que la propietaria pidió por nombre, así que merece la misma impresión
 * determinista que la hoja individual. Imprimirla a mano depende de que quien lo haga no olvide
 * marcar "gráficos de fondo", y sin fondos las bandas de desempeño salen en blanco.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const ids = (request.nextUrl.searchParams.get('ids') ?? '')
    .split(',')
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isInteger(value) && value > 0);

  // El mismo límite que acepta la API: la lámina es de dos o tres, y un id repetido pondría al
  // mismo candidato dos veces en la hoja.
  if (ids.length < 2 || ids.length > 3 || new Set(ids).size !== ids.length) {
    return Response.json(
      { title: 'La comparación es de dos o tres candidatos distintos', status: 400 },
      { status: 400 },
    );
  }

  const token = bearerFrom(request.headers.get('authorization'));
  if (!token) {
    return Response.json({ title: 'No autorizado', status: 401 }, { status: 401 });
  }

  // `detalle` lleva los ids de quienes van con su trayectoria escrita; la lámina lo respeta.
  const detailed = request.nextUrl.searchParams.get('detalle') ?? '';
  const url = sheetUrl(`/hoja/comparar?ids=${ids.join(',')}&detalle=${encodeURIComponent(detailed)}`);

  const result = await printSheet(url, token, detailed !== '');

  if (!result.ok) {
    return Response.json(
      { title: result.title, status: result.status },
      { status: result.status, headers: { 'Server-Timing': result.timing } },
    );
  }

  return pdfResponse(result.pdf, fileName('Comparativo', result.name, 'vacante'), result.timing);
}
