import { vi } from 'vitest';

/**
 * Lo que responden las rutas de `app/descargar/` cuando fallan: problem+json con title y status,
 * sin errorCode. Se prueba contra `fetch` y no contra la función de descarga para que el camino
 * del status hasta el aviso quede cubierto entero.
 */
export function problem(status: number, title: string): Response {
  return new Response(JSON.stringify({ title, status }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

export function fileOk(name = 'archivo.pdf'): Response {
  return new Response('%PDF-1.7', {
    status: 200,
    headers: { 'Content-Disposition': `attachment; filename="${name}"` },
  });
}

/** Cada clic consume la siguiente respuesta; un Error se lanza como lo haría una red caída. */
export function stubFetch(...responses: Array<Response | Error | Promise<Response>>) {
  const fetchMock = vi.fn<typeof fetch>();
  for (const response of responses) {
    if (response instanceof Error) fetchMock.mockRejectedValueOnce(response);
    else fetchMock.mockReturnValueOnce(Promise.resolve(response));
  }
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** jsdom no implementa object URLs ni la navegación del enlace de descarga. */
export function stubFileSave() {
  URL.createObjectURL = vi.fn(() => 'blob:descarga');
  URL.revokeObjectURL = vi.fn();
  return vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
}

/** Una respuesta que llega cuando el test lo decide, para mirar la pantalla mientras tanto. */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
