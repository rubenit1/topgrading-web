/**
 * La entrenabilidad abreviada para la fila del catálogo. La API manda el nombre largo del seed
 * (V002: "Relativamente fácil de cambiar", "Difícil pero factible", "Muy difícil de cambiar"),
 * que suelto junto al conteo de preguntas se leía como el estado del registro. Con la etiqueta
 * "Entrenable" delante alcanza la forma corta.
 *
 * Un código que no esté aquí muestra el nombre que mande la API: mejor largo que inventado.
 */
const SHORT: Record<string, string> = {
  EASY: 'Fácil',
  FEASIBLE: 'Con esfuerzo',
  HARD: 'Muy difícil',
};

export function trainabilityLabel(code: string | null, name: string | null): string | null {
  if (code && SHORT[code]) return SHORT[code];
  return name || null;
}
