import { chromium, type Browser } from 'playwright-core';

/**
 * Imprime una página de la propia aplicación y devuelve el PDF.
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
 * Lo que se hace: el token llega en la cabecera `Authorization` de la petición de descarga y se
 * inyecta en la página antes de que cargue, con `addInitScript`. Nunca está en una URL ni en
 * disco. Vive en la memoria de un navegador que se cierra al terminar.
 *
 * Vive aquí y no en cada ruta porque duplicarlo sería duplicar el razonamiento de seguridad, que
 * es lo último que conviene copiar y pegar.
 */

/** Si tarda más que esto, algo se atoró: mejor un error que una petición colgada. */
const RENDER_TIMEOUT_MS = 20_000;

export type PrintResult =
  | { ok: true; pdf: Uint8Array<ArrayBuffer>; name: string | null }
  | { ok: false; status: number; title: string };

export async function printSheet(
  url: string,
  accessToken: string,
  withDetailOrOptions?: boolean | { withDetail?: boolean; landscape?: boolean },
): Promise<PrintResult> {
  const options =
    typeof withDetailOrOptions === 'boolean'
      ? { withDetail: withDetailOrOptions, landscape: true }
      : {
          withDetail: withDetailOrOptions?.withDetail ?? false,
          landscape: withDetailOrOptions?.landscape ?? true,
        };

  let browser: Browser | undefined;

  try {
    browser = await chromium.launch({
      // En el contenedor usa el Chromium que trae la imagen de Playwright; en desarrollo, el
      // Chrome del sistema. La ruta no se fija a mano: cambia con cada versión de la imagen y
      // una ruta equivocada sólo se descubre en producción.
      channel: process.env.NODE_ENV === 'production' ? undefined : 'chrome',
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });

    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();

    await page.addInitScript(
      ([token, detail]) => {
        (window as unknown as Record<string, unknown>).__EXPORT_ACCESS_TOKEN__ = token;
        (window as unknown as Record<string, unknown>).__EXPORT_WITH_DETAIL__ = detail;
      },
      [accessToken, options.withDetail] as [string, boolean],
    );

    await page.goto(url, { waitUntil: 'networkidle', timeout: RENDER_TIMEOUT_MS });

    // La hoja avisa cuándo está completa: sin esto se imprimen las leyendas vacías, que es
    // exactamente el defecto que encontramos imprimiendo a mano. También avisa si no pudo
    // cargar, para no esperar el tiempo completo por algo que la página ya sabe.
    await page.waitForSelector('[data-sheet-ready="true"], [data-sheet-ready="error"]', {
      timeout: RENDER_TIMEOUT_MS,
    });

    if (await page.$('[data-sheet-ready="error"]')) {
      return { ok: false, status: 502, title: 'La hoja no se pudo cargar' };
    }

    const pdf = await page.pdf({
      format: 'A4',
      landscape: options.landscape,
      printBackground: true,
      margin: { top: '1cm', right: '1cm', bottom: '1cm', left: '1cm' },
    });

    // Copiado a un Uint8Array propio: page.pdf() devuelve un Buffer de Node, y el tipado de
    // Response exige una vista respaldada por un ArrayBuffer, no por el ArrayBufferLike genérico.
    const bytes = new Uint8Array(pdf.byteLength);
    bytes.set(pdf);

    return {
      ok: true,
      pdf: bytes,
      name: await page.getAttribute('[data-sheet-ready]', 'data-sheet-name'),
    };
  } catch (error) {
    console.error('[pdf] no se pudo generar', { url, error: String(error) });
    return { ok: false, status: 500, title: 'No se pudo generar el PDF' };
  } finally {
    await browser?.close();
  }
}

/**
 * La dirección desde la que el navegador headless carga la hoja: el propio servidor, por HTTP y
 * en el bucle local.
 *
 * Antes se armaba con el origen de la petición (`request.nextUrl.origin`). Detrás del proxy de
 * Azure ese origen sale como `https://0.0.0.0:3000`: el esquema lo pone el proxy y el host es el
 * HOSTNAME en el que escucha el contenedor. Chromium hablaba TLS contra un servidor que sólo
 * habla HTTP y fallaba con ERR_SSL_PROTOCOL_ERROR, así que el PDF no salía nunca en producción.
 * El servidor que imprime es el mismo que sirve la hoja: no hace falta salir a internet ni pasar
 * otra vez por el proxy.
 *
 * Depende de que Chromium no promueva a https las peticiones a loopback: la CSP lleva
 * `upgrade-insecure-requests` (next.config.ts). Hoy no las promueve; si un Chromium futuro lo
 * hiciera, el PDF volvería a fallar con el mismo error, y la comprobación del despliegue lo vería.
 */
export function sheetUrl(pathAndQuery: string): string {
  const port = process.env.PORT || '3000';
  return `http://127.0.0.1:${port}${pathAndQuery}`;
}

/** Cabeceras de una descarga que lleva el historial laboral de una persona. */
export function pdfResponse(pdf: Uint8Array<ArrayBuffer>, name: string): Response {
  return new Response(pdf, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${name}"`,
      // No se guarda en ninguna caché intermedia.
      'Cache-Control': 'no-store, private',
    },
  });
}

/** "Snapshot - Ana Lucia Morales.pdf": lo que se adjunta al correo sin renombrar. */
export function fileName(prefix: string, subject: string | null, fallback: string): string {
  const clean = (subject ?? fallback)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9 ]/g, '')
    .trim();

  return `${prefix} - ${clean || fallback}.pdf`;
}

export function bearerFrom(header: string | null): string | null {
  return header?.startsWith('Bearer ') ? header.slice(7) : null;
}
