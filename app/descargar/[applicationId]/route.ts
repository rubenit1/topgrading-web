import { chromium } from 'playwright-core';
import type { NextRequest } from 'next/server';

/**
 * El Snapshot como PDF, impreso en el servidor.
 *
 * Imprime **la misma página** que ve la reclutadora (`/hoja/[id]`), no una plantilla paralela:
 * un segundo dibujo del gráfico se separaría del primero a la tercera corrección, y este es el
 * documento que se le manda a una empresa cliente.
 *
 * ── Sobre la autenticación ────────────────────────────────────────────────────
 * El navegador headless necesita entrar a una página protegida, y las dos salidas obvias están
 * mal:
 *
 *  - Compartirle la cookie de refresh de la reclutadora la rota. Ella se queda con un token
 *    viejo, su siguiente refresh se lee como reuso y la API le revoca la familia entera. Es la
 *    carrera que ya arreglamos, provocada a propósito.
 *  - Pasar el token de acceso en la URL lo deja en el historial y en cualquier registro de
 *    peticiones, y la regla del proyecto es que ese token no viaja por query string nunca.
 *
 * Lo que se hace: el token de acceso de quien pide el PDF llega en la cabecera `Authorization`
 * de ESTA petición, y se inyecta en la página antes de que cargue, con `addInitScript`. Nunca
 * está en la URL, ni en una cabecera de la navegación, ni en disco. Vive en la memoria de un
 * navegador que se cierra al terminar.
 *
 * La ruta no cuelga de `/api/*` porque ese prefijo lo reescribe next.config hacia la API.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Si tarda más que esto, algo se atoró: mejor un error que una petición colgada. */
const RENDER_TIMEOUT_MS = 20_000;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ applicationId: string }> },
) {
  const { applicationId } = await params;
  const id = Number(applicationId);

  if (!Number.isInteger(id) || id <= 0) {
    return Response.json({ title: 'Identificador inválido', status: 400 }, { status: 400 });
  }

  const authorization = request.headers.get('authorization');
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : null;

  if (!token) {
    // Sin token no se renderiza nada: la página respondería su propio estado de "no autorizado"
    // y acabaríamos imprimiendo un PDF con una pantalla de error dentro.
    return Response.json({ title: 'No autorizado', status: 401 }, { status: 401 });
  }

  const origin = request.nextUrl.origin;
  const detail = request.nextUrl.searchParams.get('detalle') !== '0';

  let browser;

  try {
    browser = await chromium.launch({
      // El contenedor trae Chromium instalado (imagen de Playwright de Microsoft); en desarrollo
      // se usa el Chrome del sistema.
      executablePath: process.env.CHROMIUM_PATH || undefined,
      channel: process.env.CHROMIUM_PATH ? undefined : 'chrome',
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });

    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();

    // Antes de cargar nada: la sesión de esta pestaña es el token de quien pidió el PDF, y no
    // debe intentar refrescarlo — refrescar rotaría la cookie que la reclutadora está usando.
    await page.addInitScript(
      ([accessToken, withDetail]) => {
        (window as unknown as Record<string, unknown>).__EXPORT_ACCESS_TOKEN__ = accessToken;
        (window as unknown as Record<string, unknown>).__EXPORT_WITH_DETAIL__ = withDetail;
      },
      [token, detail] as [string, boolean],
    );

    await page.goto(`${origin}/hoja/${id}`, {
      waitUntil: 'networkidle',
      timeout: RENDER_TIMEOUT_MS,
    });

    // La hoja avisa cuándo está completa: sin esto se imprimen las leyendas vacías, que es
    // exactamente el defecto que encontramos imprimiendo a mano. También avisa si no pudo
    // cargar, para no esperar el tiempo completo por algo que la página ya sabe.
    await page.waitForSelector('[data-sheet-ready="true"], [data-sheet-ready="error"]', {
      timeout: RENDER_TIMEOUT_MS,
    });

    if (await page.$('[data-sheet-ready="error"]')) {
      return Response.json(
        { title: 'La hoja no se pudo cargar', status: 502 },
        { status: 502 },
      );
    }

    const pdf = await page.pdf({
      format: 'A4',
      landscape: true,
      printBackground: true,
      margin: { top: '1cm', right: '1cm', bottom: '1cm', left: '1cm' },
    });

    const name = await page.getAttribute('[data-sheet-ready]', 'data-sheet-name');

    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName(name, id)}"`,
        // Lleva el historial laboral de una persona: no se guarda en ninguna caché intermedia.
        'Cache-Control': 'no-store, private',
      },
    });
  } catch (error) {
    console.error('[pdf] no se pudo generar', { applicationId: id, error: String(error) });
    return Response.json({ title: 'No se pudo generar el PDF', status: 500 }, { status: 500 });
  } finally {
    await browser?.close();
  }
}

/** "Snapshot - Ana Lucia Morales.pdf": lo que la reclutadora adjunta al correo sin renombrar. */
function fileName(candidate: string | null, id: number): string {
  const clean = (candidate ?? `postulacion-${id}`)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9 ]/g, '')
    .trim();

  return `Snapshot - ${clean || `postulacion-${id}`}.pdf`;
}
