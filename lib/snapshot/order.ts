/**
 * En qué sentido se lee el historial laboral del Snapshot. Es la ÚNICA decisión de orden de
 * lectura: el gráfico (vía `xOf`), el eje de años, la tabla de detalle, "La trayectoria, en
 * palabras", la lista de puestos de cada compañía en la leyenda, la comparativa y las hojas
 * impresas pasan todos por acá. Cambiarla aquí los mueve juntos.
 *
 * Lo que NO es orden de lectura no pasa por acá: "Salario más reciente" en el perfil
 * (app/(app)/perfil/[id]/page.tsx) toma el último bloque porque el servidor los manda por
 * `start_date` ascendente, y tiene que seguir siendo el último cronológico se lean como se lean.
 *
 * Historia, para que nadie la vuelva a voltear sin hablar con la propietaria:
 * - En la reunión del 2026-08-18 se pidió leerlo del empleo más reciente al más antiguo, primero
 *   en las tablas y después también en el gráfico (eje de años corriendo 2026 → 2011).
 * - En octubre de 2026 la propietaria pidió volver atrás: el método Topgrading se lee
 *   cronológico, del primer empleo al último, porque lo que se busca de un vistazo es si la
 *   carrera va en ascenso. Así quedó: más antiguo a la izquierda y arriba, más reciente a la
 *   derecha y abajo.
 *
 * El servidor ya entrega los empleos y las brechas por `start_date` ascendente; el orden de lectura
 * se aplica igual aquí para no depender de eso.
 */
export type HistoryOrder = 'oldest-first' | 'newest-first';

// El `as` evita que TypeScript angoste el tipo al literal y marque como inalcanzable la otra rama.
export const HISTORY_ORDER = 'oldest-first' as HistoryOrder;

/** Comparador de fechas ISO en el sentido de lectura del historial. Para `Array.prototype.sort`. */
export function byReadingOrder(a: string, b: string): number {
  const chronological = a.localeCompare(b);
  return HISTORY_ORDER === 'oldest-first' ? chronological : -chronological;
}

/**
 * Del tiempo transcurrido (0 = inicio de la línea de tiempo, 1 = fin) a la fracción del ancho del
 * gráfico, medida desde el borde izquierdo.
 */
export function readingPosition(elapsed: number): number {
  return HISTORY_ORDER === 'oldest-first' ? elapsed : 1 - elapsed;
}
