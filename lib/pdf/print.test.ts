import { afterEach, describe, expect, it, vi } from 'vitest';
import { sheetUrl } from './print';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('sheetUrl', () => {
  // En Azure el origen de la petición llegaba como https://0.0.0.0:3000 y Chromium fallaba con
  // ERR_SSL_PROTOCOL_ERROR: la hoja se carga siempre del propio servidor, por HTTP local.
  it('apunta al servidor local por HTTP, en el puerto en que escucha', () => {
    vi.stubEnv('PORT', '8080');
    expect(sheetUrl('/hoja/12')).toBe('http://127.0.0.1:8080/hoja/12');
  });

  it('sin PORT usa el 3000 de next start y del contenedor', () => {
    vi.stubEnv('PORT', '');
    expect(sheetUrl('/hoja/comparar?ids=1,2&detalle=')).toBe(
      'http://127.0.0.1:3000/hoja/comparar?ids=1,2&detalle=',
    );
  });
});
