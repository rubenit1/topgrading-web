import { useState } from 'react';
import { ApiError } from './api/problem';
import { ensureFreshToken, readAccessToken, setAccessToken } from './api/client';

/**
 * Qué se descarga, porque la salida que se ofrece depende de eso: la hoja y la comparativa tienen
 * un botón Imprimir al lado, el reporte no.
 */
export type DownloadKind = 'sheetPdf' | 'reportPdf' | 'csv';

const fileLabel: Record<DownloadKind, string> = {
  sheetPdf: 'el PDF',
  reportPdf: 'el PDF',
  csv: 'el CSV',
};

const fallback: Record<DownloadKind, string> = {
  sheetPdf:
    'No se pudo generar el PDF. Mientras tanto, usá Imprimir → Guardar como PDF con Gráficos de fondo activado.',
  reportPdf:
    'No se pudo generar el PDF del reporte. Volvé a intentar en unos minutos; Descargar CSV trae los mismos datos.',
  csv: 'No se pudo descargar el CSV. Volvé a intentar en unos minutos.',
};

export function sessionExpiredMessage(kind: DownloadKind): string {
  return `Tu sesión venció. Volvé a ingresar y descargá ${fileLabel[kind]} de nuevo.`;
}

/**
 * El aviso se decide por status y no por el texto del servidor: las rutas de descarga no mandan
 * `errorCode`, y su `title` está escrito para un registro, no para la persona que hizo clic.
 */
export function downloadFailureMessage(error: unknown, kind: DownloadKind): string {
  if (error instanceof ApiError) {
    return error.status === 401 ? sessionExpiredMessage(kind) : fallback[kind];
  }

  // `fetch` rechaza con TypeError cuando la petición ni siquiera llegó.
  if (error instanceof TypeError) {
    return 'No hubo respuesta del servidor. Revisá tu conexión y volvé a intentar.';
  }

  return fallback[kind];
}

/**
 * Renueva el token con el mismo mecanismo que `api.*`: un solo refresh en vuelo para todo el
 * origen. Llamar al endpoint de refresh por otro lado provocaría la doble rotación que la API
 * lee como reuso y castiga revocando la sesión.
 */
async function renewToken(): Promise<string | null> {
  const renewed = await ensureFreshToken();
  if (!renewed) return null;
  setAccessToken(renewed.accessToken);
  return renewed.accessToken;
}

/**
 * Un botón de descarga que no falla en silencio. Antes cada página hacía `try/finally` sin
 * `catch` y salía sin decir nada si no había token: el botón volvía a su estado normal y la
 * persona no sabía si el archivo venía en camino.
 *
 * Un token vencido es lo normal (duran minutos), así que un 401 o la falta de token no se
 * anuncian de entrada: se renueva una vez y se reintenta una vez, como hace `api.*`. Sólo si la
 * renovación no trae token, o el reintento vuelve a dar 401, la sesión venció de verdad.
 */
export function useDownload(kind: DownloadKind) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function start(run: (accessToken: string) => Promise<void>) {
    setFailure(null);
    setBusy(true);

    try {
      let token = readAccessToken();
      let renewed = false;

      if (!token) {
        token = await renewToken();
        renewed = true;
        if (!token) {
          setFailure(sessionExpiredMessage(kind));
          return;
        }
      }

      try {
        await run(token);
      } catch (error) {
        const expired = error instanceof ApiError && error.status === 401;
        if (!expired || renewed) throw error;

        const fresh = await renewToken();
        if (!fresh) {
          setFailure(sessionExpiredMessage(kind));
          return;
        }
        await run(fresh);
      }
    } catch (error) {
      setFailure(downloadFailureMessage(error, kind));
    } finally {
      setBusy(false);
    }
  }

  return { busy, failure, start };
}
