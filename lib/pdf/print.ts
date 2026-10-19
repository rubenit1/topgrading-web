import { chromium, type Browser, type BrowserContext } from 'playwright-core';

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
 * disco. Vive en un contexto de navegador propio de esa descarga, que se cierra al terminar: el
 * navegador se reutiliza entre descargas, los contextos no (no comparten cookies, almacenamiento
 * ni el script inyectado).
 *
 * Vive aquí y no en cada ruta porque duplicarlo sería duplicar el razonamiento de seguridad, que
 * es lo último que conviene copiar y pegar.
 */

/**
 * Si una etapa (cargar, que la hoja quede lista) tarda más que esto, algo se atoró: mejor un
 * error que una petición colgada. Es por etapa, no un presupuesto total.
 */
const RENDER_TIMEOUT_MS = 20_000;

/** Tope para esperar foto, imágenes y fuente una vez que la hoja dijo estar lista. */
const ASSETS_TIMEOUT_MS = 8_000;

/**
 * Cuánto dura vivo el navegador sin descargas. Abrir Chromium cuesta unos dos segundos en el plan
 * B1 (un núcleo) y se pagaba en cada PDF; tenerlo tibio lo evita (medido: 2078 ms → 0). Pasado
 * este tiempo sin uso se cierra para devolver la memoria, que el plan comparte con la API. Es
 * largo a propósito: con pocas descargas al día, uno corto hacía que casi todas fueran en frío.
 */
const BROWSER_IDLE_MS = 30 * 60_000;

export type PrintResult =
  | { ok: true; pdf: Uint8Array<ArrayBuffer>; name: string | null; timing: string }
  | { ok: false; status: number; title: string; timing: string };

let shared: Promise<Browser> | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;

function launch(): Promise<Browser> {
  return chromium.launch({
    // En el contenedor usa el Chromium que trae la imagen de Playwright; en desarrollo, el
    // Chrome del sistema. La ruta no se fija a mano: cambia con cada versión de la imagen y
    // una ruta equivocada sólo se descubre en producción.
    channel: process.env.NODE_ENV === 'production' ? undefined : 'chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
}

/**
 * El navegador compartido. Una sola promesa: dos descargas a la vez esperan el mismo arranque en
 * lugar de abrir dos Chromium. Si se cayó o no pudo abrir, el siguiente pedido abre otro.
 */
async function getBrowser(): Promise<Browser> {
  if (idleTimer) clearTimeout(idleTimer);
  const current = shared;
  if (current) {
    const browser = await current.catch(() => null);
    if (browser?.isConnected()) return browser;
    // Mientras se esperaba, otra descarga pudo haber abierto uno nuevo: se usa ese. Sin esto, las
    // que esperaban un arranque fallido abrían cada una el suyo y el primero quedaba huérfano,
    // ocupando memoria hasta reiniciar el contenedor.
    if (shared !== current) return getBrowser();
  }
  const starting = launch();
  shared = starting;
  starting.catch(() => {
    if (shared === starting) shared = null;
  });
  return starting;
}

function scheduleIdleClose(): void {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    const closing = shared;
    shared = null;
    void closing?.then((browser) => browser.close()).catch(() => {});
  }, BROWSER_IDLE_MS);
  // El temporizador no debe mantener vivo el proceso.
  idleTimer.unref?.();
}

/** Abre el navegador por adelantado (al arrancar el servidor). Un fallo aquí no es fatal. */
export function warmBrowser(): void {
  getBrowser()
    .then(() => scheduleIdleClose())
    .catch((error) => console.error('[pdf] no se pudo precalentar el navegador', String(error)));
}

/** Mide cada etapa y la deja en formato Server-Timing, para ver dónde se va el tiempo real. */
function stopwatch() {
  const marks: string[] = [];
  let last = performance.now();
  return {
    mark(name: string) {
      const now = performance.now();
      marks.push(`${name};dur=${Math.round(now - last)}`);
      last = now;
    },
    header: () => marks.join(', '),
  };
}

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

  const clock = stopwatch();
  let context: BrowserContext | undefined;

  try {
    const browser = await getBrowser();
    clock.mark('navegador');

    context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();

    await page.addInitScript(
      ([token, detail]) => {
        (window as unknown as Record<string, unknown>).__EXPORT_ACCESS_TOKEN__ = token;
        (window as unknown as Record<string, unknown>).__EXPORT_WITH_DETAIL__ = detail;
      },
      [accessToken, options.withDetail] as [string, boolean],
    );

    // `domcontentloaded` y no `networkidle`: la señal real es `data-sheet-ready`, que se espera
    // abajo. `networkidle` exigía medio segundo sin tráfico, y una página que refresca datos o
    // fuentes podía tardar mucho más en quedarse quieta sin que eso cambiara nada de la hoja.
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: RENDER_TIMEOUT_MS });
    clock.mark('carga');

    // La hoja avisa cuándo está completa: sin esto se imprimen las leyendas vacías, que es
    // exactamente el defecto que encontramos imprimiendo a mano. También avisa si no pudo
    // cargar, para no esperar el tiempo completo por algo que la página ya sabe.
    await page.waitForSelector('[data-sheet-ready="true"], [data-sheet-ready="error"]', {
      timeout: RENDER_TIMEOUT_MS,
    });

    clock.mark('hoja');

    if (await page.$('[data-sheet-ready="error"]')) {
      return { ok: false, status: 502, title: 'La hoja no se pudo cargar', timing: clock.header() };
    }

    // `data-sheet-ready` dice que los datos y las leyendas están, no que llegaron la foto, las
    // imágenes ni la fuente. Con `networkidle` eso se esperaba sin decirlo; ahora se espera a
    // propósito. `eager` porque una imagen diferida fuera de la ventana no carga nunca y la espera
    // se colgaría. Con tope propio: una imagen rota no puede trabar el PDF.
    await page.evaluate(async (limitMs) => {
      const images = Array.from(document.images);
      for (const image of images) image.loading = 'eager';
      const settled = Promise.all([
        document.fonts.ready,
        ...images.map((image) =>
          image.complete
            ? null
            : new Promise((resolve) => {
                image.addEventListener('load', resolve, { once: true });
                image.addEventListener('error', resolve, { once: true });
              }),
        ),
      ]);
      await Promise.race([settled, new Promise((resolve) => setTimeout(resolve, limitMs))]);
    }, ASSETS_TIMEOUT_MS);
    clock.mark('imagenes');

    const pdf = await page.pdf({
      format: 'A4',
      landscape: options.landscape,
      printBackground: true,
      margin: { top: '1cm', right: '1cm', bottom: '1cm', left: '1cm' },
    });

    clock.mark('pdf');

    // Copiado a un Uint8Array propio: page.pdf() devuelve un Buffer de Node, y el tipado de
    // Response exige una vista respaldada por un ArrayBuffer, no por el ArrayBufferLike genérico.
    const bytes = new Uint8Array(pdf.byteLength);
    bytes.set(pdf);

    return {
      ok: true,
      pdf: bytes,
      name: await page.getAttribute('[data-sheet-ready]', 'data-sheet-name'),
      timing: clock.header(),
    };
  } catch (error) {
    console.error('[pdf] no se pudo generar', { url, error: String(error) });
    return { ok: false, status: 500, title: 'No se pudo generar el PDF', timing: clock.header() };
  } finally {
    // Se cierra el contexto, con el token adentro; el navegador queda tibio para la próxima.
    await context?.close().catch(() => {});
    scheduleIdleClose();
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
export function pdfResponse(pdf: Uint8Array<ArrayBuffer>, name: string, timing = ''): Response {
  return new Response(pdf, {
    headers: {
      ...(timing ? { 'Server-Timing': timing } : {}),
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
