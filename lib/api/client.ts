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

type RefreshResult = { accessToken: string } | null;

/** Set by the session provider, which owns what a successful refresh means. */
let refreshHandler: (() => Promise<RefreshResult>) | null = null;

export function setRefreshHandler(handler: (() => Promise<RefreshResult>) | null): void {
  refreshHandler = handler;
}

/**
 * One refresh at a time. A dashboard mounts half a dozen queries at once; when the token
 * expires they would each rotate the refresh token in parallel, and the API — correctly —
 * reads the second rotation of the same token as a replay and kills the whole family. The user
 * gets logged out for loading a page.
 */
let inFlightRefresh: Promise<RefreshResult> | null = null;

function refreshOnce(): Promise<RefreshResult> {
  if (!refreshHandler) return Promise.resolve(null);

  inFlightRefresh ??= refreshHandler().finally(() => {
    inFlightRefresh = null;
  });

  return inFlightRefresh;
}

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
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(`/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    // The refresh cookie has to travel; it is same-site thanks to the rewrite in next.config.
    credentials: 'same-origin',
    signal,
  });

  // An expired access token is ordinary — they last minutes by design. Renew and replay once.
  if (response.status === 401 && !retrying) {
    const renewed = await refreshOnce();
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
