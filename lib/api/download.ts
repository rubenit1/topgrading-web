import { toApiError } from './problem';

/**
 * Pide un archivo con el token en la cabecera y lo entrega como descarga.
 *
 * Va por `fetch` y no por un enlace directo porque el token de acceso viaja en la cabecera: un
 * `<a href>` lo obligaría a ir en la URL, que es justo lo que la regla del proyecto prohíbe.
 *
 * Si la respuesta no es buena lanza un `ApiError` con el status: las rutas de `app/descargar/`
 * responden problem+json sin `errorCode`, así que quien muestre el aviso decide por el status. Un
 * `Error` pelado perdía justo eso, y la pantalla no podía distinguir una sesión vencida de un
 * servidor que no logró abrir el navegador. Si la red falla, `fetch` rechaza con `TypeError` y
 * ese error sube tal cual.
 */
export async function saveDownload(
  url: string,
  accessToken: string,
  fallbackName: string,
): Promise<void> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    credentials: 'same-origin',
  });

  if (!response.ok) throw await toApiError(response);

  const blob = await response.blob();
  const name =
    response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ?? fallbackName;

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = name;
  // En el documento, porque Firefox ignora el clic en un enlace suelto; y la URL se revoca en
  // otro turno, porque revocarla en el mismo puede cortar la descarga antes de que arranque.
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}
