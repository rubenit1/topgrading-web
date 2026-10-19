import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  setRefreshHandler,
  ensureFreshToken,
  setAccessToken,
  hasAccessToken,
  api,
} from './client';

describe('API Client & Token Refresh', () => {
  beforeEach(() => {
    setRefreshHandler(null);
    setAccessToken(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('ensureFreshToken returns null when no handler is set', async () => {
    const result = await ensureFreshToken();
    expect(result).toBeNull();
  });

  test('ensureFreshToken pools concurrent refresh requests and calls handler once', async () => {
    let callCount = 0;
    const mockHandler = vi.fn().mockImplementation(async () => {
      callCount++;
      // Simulate network delay
      await new Promise((resolve) => setTimeout(resolve, 50));
      return { accessToken: 'new-token' };
    });

    setRefreshHandler(mockHandler);

    // Call concurrently
    const [res1, res2] = await Promise.all([
      ensureFreshToken(),
      ensureFreshToken(),
    ]);

    expect(callCount).toBe(1);
    expect(mockHandler).toHaveBeenCalledTimes(1);
    expect(res1).toEqual({ accessToken: 'new-token' });
    expect(res2).toEqual({ accessToken: 'new-token' });

    // Call after completion should trigger another call because inFlightRefresh is reset to null
    const res3 = await ensureFreshToken();
    expect(callCount).toBe(2);
    expect(res3).toEqual({ accessToken: 'new-token' });
  });

  test('accessToken gets/sets correctly', () => {
    expect(hasAccessToken()).toBe(false);
    setAccessToken('abc');
    expect(hasAccessToken()).toBe(true);
  });

  test('automatic token retry on 401', async () => {
    setAccessToken('expired-token');

    // Mock refresh handler
    const mockHandler = vi.fn().mockResolvedValue({ accessToken: 'refreshed-token' });
    setRefreshHandler(mockHandler);

    // Mock fetch: first response is 401, second response is 200 with data
    let requestCount = 0;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      requestCount++;
      const headers = init?.headers as Record<string, string>;

      if (requestCount === 1) {
        expect(headers.Authorization).toBe('Bearer expired-token');
        return {
          status: 401,
          ok: false,
          text: async () => JSON.stringify({ detail: 'Token expired' }),
        } as unknown as Response;
      } else {
        expect(headers.Authorization).toBe('Bearer refreshed-token');
        return {
          status: 200,
          ok: true,
          text: async () => JSON.stringify({ data: 'success' }),
        } as unknown as Response;
      }
    });

    const result = await api.get<{ data: string }>('/test');
    expect(result).toEqual({ data: 'success' });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(mockHandler).toHaveBeenCalledTimes(1);
    expect(hasAccessToken()).toBe(true);
  });

  function unauthorizedThenOk() {
    let calls = 0;
    return vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      calls++;
      return (calls === 1
        ? { status: 401, ok: false, text: async () => '' }
        : { status: 200, ok: true, text: async () => JSON.stringify({ permissions: [] }) }) as unknown as Response;
    });
  }

  test('/auth/me con el token vencido se renueva y se repite, como cualquier pedido', async () => {
    setAccessToken('expired-token');
    const handler = vi.fn().mockResolvedValue({ accessToken: 'refreshed-token' });
    setRefreshHandler(handler);
    const fetchSpy = unauthorizedThenOk();

    await expect(api.get('/auth/me')).resolves.toEqual({ permissions: [] });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  test.each(['/auth/login', '/auth/refresh', '/auth/logout'])(
    '%s no se renueva ante un 401: es la sesión misma',
    async (path) => {
      const handler = vi.fn().mockResolvedValue({ accessToken: 'refreshed-token' });
      setRefreshHandler(handler);
      const fetchSpy = unauthorizedThenOk();

      await expect(api.post(path)).rejects.toBeDefined();
      expect(handler).not.toHaveBeenCalled();
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    },
  );
});
