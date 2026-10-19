/**
 * Impresión en servidor: el navegador headless inyecta el token de quien pidió el PDF antes de que
 * cargue la página (ver `lib/pdf/print.ts`). En ese modo nadie mira la pantalla: lo que cuenta es
 * el atributo `data-sheet-ready` que el impresor espera.
 */
export function isPrintExport(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof (window as unknown as Record<string, unknown>).__EXPORT_ACCESS_TOKEN__ === 'string';
}
