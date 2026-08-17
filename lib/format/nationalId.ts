/**
 * Enmascara el Documento Personal de Identificación (DPI) de Guatemala,
 * mostrando únicamente los últimos 4 dígitos para proteger el dato personal en pantalla.
 *
 * Ejemplo: "2481029480101" -> "•••••••••0101" (9 puntos + 4 dígitos)
 * Retorna cadena vacía para valores nulos, indefinidos o vacíos.
 */
export function maskNationalId(dpi: string | null | undefined): string {
  if (!dpi) return '';
  const trimmed = dpi.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 4) return trimmed;
  const lastFour = trimmed.slice(-4);
  const maskLength = trimmed.length - 4;
  return '•'.repeat(maskLength) + lastFour;
}
