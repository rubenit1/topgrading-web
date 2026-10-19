import { ApiError, toApiError } from './problem';

/**
 * The only way this app talks to the API.
 *
 * The access token lives here, in a module variable — not in localStorage, not in
 * sessionStorage, not in a readable cookie. Anything a script can read, an injected script can
 * read too, and this token opens a database of people's employment histories. Surviving a
 * reload is the refresh cookie's job: it is `HttpOnly`, so page JavaScript cannot touch it.
 */
let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function hasAccessToken(): boolean {
  return accessToken !== null;
}

/**
 * El token, para el único caso que no puede usar `api.*`: la descarga del PDF, que necesita
 * leer la respuesta como binario y su nombre de archivo. No lo usa nada más.
 */
export function readAccessToken(): string | null {
  return accessToken;
}

type RefreshResult = { accessToken: string } | null;

/** Set by the session provider, which owns what a successful refresh means. */
let refreshHandler: (() => Promise<RefreshResult>) | null = null;

export function setRefreshHandler(handler: (() => Promise<RefreshResult>) | null): void {
  refreshHandler = handler;
}

/**
 * One refresh at a time, across the whole origin.
 *
 * The API rotates the refresh token on every use and treats a second rotation of the same token
 * as a replay: it revokes the entire family and writes an audit event. So two refreshes in flight
 * do not merely race — they log the user out and leave a false break-in in the audit trail.
 *
 * Two things have to be true for that never to happen:
 *
 *  1. Every caller goes through here. The 401 retry, the proactive renewal before expiry and the
 *     silent refresh on load are three different triggers and they all queue behind this.
 *  2. It holds across tabs. A module variable only coordinates one document, and this app opens
 *     tabs itself — the printable sheet is a `target="_blank"` link, and a new tab refreshes on
 *     mount. `navigator.locks` is a lock per origin, which is the scope the cookie actually has.
 */
let inFlightRefresh: Promise<RefreshResult> | null = null;

function runRefresh(): Promise<RefreshResult> {
  if (!refreshHandler) return Promise.resolve(null);
  return refreshHandler();
}

export function ensureFreshToken(): Promise<RefreshResult> {
  if (!refreshHandler) return Promise.resolve(null);

  inFlightRefresh ??= withOriginLock(runRefresh).finally(() => {
    inFlightRefresh = null;
  });

  return inFlightRefresh;
}

/** Falls back to the in-document guarantee where Web Locks is unavailable. */
function withOriginLock(work: () => Promise<RefreshResult>): Promise<RefreshResult> {
  if (typeof navigator === 'undefined' || !navigator.locks) return work();

  // El tipado de lib.dom declara el callback devolviendo T y no `T | Promise<T>`, así que la
  // promesa anidada hay que afirmarla; en tiempo de ejecución `request` sí la desenvuelve.
  return navigator.locks.request('topgrading-refresh', work) as unknown as Promise<RefreshResult>;
}

/** Las rutas que crean, renuevan o cierran la sesión: un 401 ahí no se arregla renovando. */
const SESSION_ROUTES = new Set(['/auth/login', '/auth/refresh', '/auth/logout']);

type RequestOptions = {
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
  /** Internal: stops a refreshed request from trying to refresh again. */
  retrying?: boolean;
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, signal, retrying = false } = options;

  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let requestBody: BodyInit | undefined;
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    requestBody = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    requestBody = JSON.stringify(body);
  }

  const response = await fetch(`/api${path}`, {
    method,
    headers,
    body: requestBody,
    // The refresh cookie has to travel; it is same-site thanks to the rewrite in next.config.
    credentials: 'same-origin',
    signal,
  });

  // An expired access token is ordinary — they last minutes by design. Renew and replay once.
  //
  // Nunca para las rutas que manejan la sesión misma. `/auth/refresh` responde 401 cuando no hay
  // sesión, y reintentarlo dispara un refresh que espera al refresh en curso: se espera a sí mismo
  // y la aplicación se queda cargando para siempre. Es lo que pasaba al abrir la página sin sesión.
  // El resto de `/auth/*` (`/auth/me` sobre todo) es un pedido como cualquiera: con el token
  // vencido se renueva y se repite, o la barra lateral se quedaría sin permisos.
  if (response.status === 401 && !retrying && !SESSION_ROUTES.has(path)) {
    const renewed = await ensureFreshToken();
    if (renewed) {
      setAccessToken(renewed.accessToken);
      return request<T>(path, { ...options, retrying: true });
    }
  }

  if (!response.ok) throw await toApiError(response);

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>(path, { signal }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};

export { ApiError };
