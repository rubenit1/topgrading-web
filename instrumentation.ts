/**
 * Corre una vez cuando arranca el servidor, no al compilar.
 *
 * Sin API_ORIGIN la aplicación levanta apuntando a localhost y todas las llamadas fallan en
 * silencio: falla cerrada, pero el usuario se entera antes que quien la desplegó. Mejor que no
 * arranque. Va aquí y no en next.config porque esa configuración también se evalúa durante el
 * build, y la máquina que compila no necesita conocer la API.
 */
export async function register() {
  if (process.env.NODE_ENV === 'production' && !process.env.API_ORIGIN) {
    throw new Error('API_ORIGIN es obligatorio para servir en producción.');
  }

  // Chromium tarda unos dos segundos en abrir en el plan B1: se abre al arrancar para que la
  // primera descarga de PDF no los pague. Sólo en el runtime de Node (el de edge no puede) y sólo
  // en producción; si falla, la primera descarga lo vuelve a intentar.
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NODE_ENV === 'production') {
    const { warmBrowser } = await import('./lib/pdf/print');
    warmBrowser();
  }
}
