/**
 * Corre una vez cuando arranca el servidor, no al compilar.
 *
 * Sin API_ORIGIN la aplicación levanta apuntando a localhost y todas las llamadas fallan en
 * silencio: falla cerrada, pero el usuario se entera antes que quien la desplegó. Mejor que no
 * arranque. Va aquí y no en next.config porque esa configuración también se evalúa durante el
 * build, y la máquina que compila no necesita conocer la API.
 */
export function register() {
  if (process.env.NODE_ENV === 'production' && !process.env.API_ORIGIN) {
    throw new Error('API_ORIGIN es obligatorio para servir en producción.');
  }
}
