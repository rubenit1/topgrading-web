import type { NextRequest } from 'next/server';

/**
 * El proxy hacia la API. Todo `/api/*` del navegador pasa por aquí.
 *
 * Está como route handler y no como `rewrite` de next.config por una razón concreta: Next resuelve
 * los rewrites al COMPILAR y los congela en el manifiesto de rutas. Con eso, la dirección de la
 * API queda horneada en la imagen — ponerla como variable de aplicación en Azure no tendría
 * ningún efecto, y la misma imagen no podría promoverse entre entornos. Se descubrió con el
 * contenedor apuntando obstinadamente a localhost mientras la variable decía otra cosa.
 *
 * Aquí se lee en cada petición, así que la imagen no sabe a qué API habla hasta que arranca.
 *
 * Sigue siendo el patrón BFF: el navegador sólo conoce este origen, y por eso la cookie de
 * refresh puede ser `SameSite=Strict` (ARQUITECTURA §1.1).
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Cabeceras que no se reenvían: las recalcula fetch, pertenecen al salto anterior, o —el grupo
 * de reenvío— las escribe el cliente y no se pueden creer. Este proxy pone la suya más abajo.
 */
const NO_REENVIAR = new Set([
  'host',
  'connection',
  'content-length',
  'transfer-encoding',
  'accept-encoding',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-forwarded-port',
  'forwarded',
  'x-real-ip',
  'x-client-ip',
]);

/**
 * La IP real de quien pide, para que el limitador de la API pueda separar a una persona de otra.
 *
 * Sin esto la API ve siempre la IP de este contenedor y su limitador degenera en un solo cubo
 * compartido: comprobado en producción, once intentos fallidos de cualquiera devolvían 429 a
 * todo `/auth/*`, y un login con credenciales correctas quedaba bloqueado por los errores de otro.
 *
 * Se toma la ÚLTIMA entrada de la cadena, no la primera. Las anteriores pudo escribirlas quien
 * llamó; la última la agregó la infraestructura que tenemos delante, que es la única que vio el
 * socket de verdad. Vale igual si el proveedor añade a la cadena o si la reemplaza entera.
 */
function ipDelCliente(request: NextRequest): string | null {
  const cadena = request.headers.get('x-forwarded-for');
  if (!cadena) return null;

  const ultima = cadena.split(',').at(-1)?.trim();
  if (!ultima) return null;

  // App Service entrega `ip:puerto`. En IPv6 los dos puntos son parte de la dirección, así que
  // sólo se recorta cuando hay exactamente uno, o cuando viene entre corchetes.
  const conCorchetes = ultima.match(/^\[(.+)\](?::\d+)?$/);
  if (conCorchetes) return conCorchetes[1];

  return ultima.split(':').length === 2 ? ultima.split(':')[0] : ultima;
}

async function proxy(request: NextRequest, ruta: string[]): Promise<Response> {
  const origen = process.env.API_ORIGIN;

  if (!origen) {
    // instrumentation.ts no deja arrancar sin esto en producción; esto cubre el resto.
    return Response.json({ title: 'API_ORIGIN no está configurado', status: 500 }, { status: 500 });
  }

  const destino = new URL(`/api/${ruta.join('/')}`, origen);
  destino.search = request.nextUrl.search;

  const cabeceras = new Headers();
  request.headers.forEach((valor, nombre) => {
    if (!NO_REENVIAR.has(nombre.toLowerCase())) cabeceras.set(nombre, valor);
  });

  // Cadena de un solo salto: la API está configurada con `ForwardLimit = 1` y sólo confía en este
  // proxy, así que lo que llegue aquí es exactamente lo que ella va a leer como IP del cliente.
  const ip = ipDelCliente(request);
  if (ip) cabeceras.set('x-forwarded-for', ip);

  // Sólo se reenvía cuerpo si de verdad hay uno. Un POST sin cuerpo —como `/auth/refresh`, que
  // lleva su credencial en la cookie— reenviado con un cuerpo vacío hacía que la petición se
  // quedara colgada 39 segundos y terminara en 500: la aplicación se veía "cargando" para
  // siempre porque la sesión nunca resolvía. Directo contra la API eran 0.4 s.
  const crudo =
    request.method === 'GET' || request.method === 'HEAD' ? null : await request.arrayBuffer();

  const respuesta = await fetch(destino, {
    method: request.method,
    headers: cabeceras,
    body: crudo && crudo.byteLength > 0 ? crudo : undefined,
    redirect: 'manual',
    cache: 'no-store',
    // Un límite explícito: si la API no contesta, es mejor un error rápido que una pantalla
    // cargando sin fin.
    signal: AbortSignal.timeout(30_000),
  });

  const salida = new Headers(respuesta.headers);
  salida.delete('content-encoding');
  salida.delete('content-length');

  // `Set-Cookie` tiene que llegar intacta al navegador: es la cookie de refresh, y perderla o
  // reescribirla rompe la sesión entera. `getSetCookie` devuelve todas por separado, que es lo que
  // una cabecera unida en una sola línea no permite.
  const cookies = respuesta.headers.getSetCookie?.() ?? [];
  if (cookies.length > 0) {
    salida.delete('set-cookie');
    for (const cookie of cookies) salida.append('set-cookie', cookie);
  }

  return new Response(respuesta.body, { status: respuesta.status, headers: salida });
}

type Contexto = { params: Promise<{ ruta: string[] }> };

export async function GET(request: NextRequest, { params }: Contexto) {
  return proxy(request, (await params).ruta);
}
export async function POST(request: NextRequest, { params }: Contexto) {
  return proxy(request, (await params).ruta);
}
export async function PUT(request: NextRequest, { params }: Contexto) {
  return proxy(request, (await params).ruta);
}
export async function PATCH(request: NextRequest, { params }: Contexto) {
  return proxy(request, (await params).ruta);
}
export async function DELETE(request: NextRequest, { params }: Contexto) {
  return proxy(request, (await params).ruta);
}
