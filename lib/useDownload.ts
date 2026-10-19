import { useState } from 'react';
import { ApiError } from './api/problem';
import { readAccessToken } from './api/client';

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
 * Un botón de descarga que no falla en silencio. Antes cada página hacía `try/finally` sin
 * `catch` y salía sin decir nada si no había token: el botón volvía a su estado normal y la
 * persona no sabía si el archivo venía en camino.
 */
export function useDownload(kind: DownloadKind) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function start(run: (accessToken: string) => Promise<void>) {
    setFailure(null);

    const token = readAccessToken();
    if (!token) {
      setFailure(sessionExpiredMessage(kind));
      return;
    }

    setBusy(true);
    try {
      await run(token);
    } catch (error) {
      setFailure(downloadFailureMessage(error, kind));
    } finally {
      setBusy(false);
    }
  }

  return { busy, failure, start };
}
