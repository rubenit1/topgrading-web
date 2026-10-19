import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Las rutas de descarga imprimen la hoja desde el propio servidor (`sheetUrl`). Cuando armaban la
 * URL con el origen de la petición, detrás del proxy de Azure salía https://0.0.0.0:3000 y el PDF
 * fallaba en producción sin que ningún test lo notara: `sheetUrl` no recibe la petición, así que
 * su propio test no puede ver a una ruta que deje de usarla. Este sí.
 */
function routes(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return routes(path);
    return entry === 'route.ts' ? [path] : [];
  });
}

const files = routes(join(process.cwd(), 'app/descargar'));

describe('rutas de descarga', () => {
  it('existen las tres', () => {
    expect(files.length).toBeGreaterThanOrEqual(3);
  });

  it.each(files)('%s imprime desde sheetUrl y no desde el origen de la petición', (file) => {
    const source = readFileSync(file, 'utf8');
    expect(source).not.toMatch(/nextUrl\.origin|headers\.get\(['"](host|x-forwarded-host)/i);
    expect(source).toMatch(/sheetUrl\(/);
  });
});
