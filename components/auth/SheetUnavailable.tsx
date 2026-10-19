/**
 * Lo que dibuja una guardia cuando la hoja se está imprimiendo en el servidor y no se puede
 * mostrar: `/auth/me` falló o falta el permiso. Redirigir o mostrar el aviso de la pantalla dejaría
 * al impresor esperando los 20 segundos de su timeout por algo que la página ya sabe; el marcador
 * `data-sheet-ready="error"` lo convierte en un 502 inmediato.
 */
export function SheetUnavailable() {
  return (
    <div className="sheet" data-sheet-ready="error">
      <p>No se pudo preparar esta hoja.</p>
    </div>
  );
}
