import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Que la web no vuelva a decidir por rol lo que la API decide por permiso.
 *
 * Pasó una vez: la API le daba CLIENT_MANAGE a la reclutadora y la web le escondía Empresas porque
 * preguntaba `isAdmin(role)`. Ningún test lo veía, porque cada pantalla funcionaba; sólo estaba
 * mirando el dato equivocado. Este recorre el código fuente y falla ante cualquier decisión por
 * rol fuera de la lista de abajo.
 *
 * Qué se puede hacer en lugar de eso: `useCan()(Perm.x)` con el permiso del endpoint que la acción
 * usa, o `RequirePermission` para una pantalla entera.
 */

const ROOT = process.cwd();
const SCANNED = ['app', 'components', 'lib'];

const FORBIDDEN: { name: string; pattern: RegExp }[] = [
  { name: 'isAdmin(...)', pattern: /\bisAdmin\s*\(/ },
  { name: 'isRecruiter(...)', pattern: /\bisRecruiter\s*\(/ },
  { name: 'isStaff(...) / isCandidate(...)', pattern: /\bis(Staff|Candidate)\s*\(/ },
  { name: 'homeFor(...)', pattern: /\bhomeFor\s*\(/ },
  // `styles.role` es una clase de CSS, no el rol de nadie.
  { name: 'lectura del rol de la sesión (.role)', pattern: /(?<!styles)\.role\b/ },
  { name: "comparación con un rol ('ADMIN' / 'RECRUITER')", pattern: /[!=]==?\s*['"](ADMIN|RECRUITER)['"]|['"](ADMIN|RECRUITER)['"]\s*[!=]==?/ },
  { name: 'includes de un rol', pattern: /\.includes\(\s*['"](ADMIN|RECRUITER|CANDIDATE)['"]/ },
  { name: 'allow={[...]} por rol', pattern: /allow=\{\s*\[/ },
  { name: 'adminOnly / recruiterLabel', pattern: /\b(adminOnly|recruiterLabel|staffOnly)\b/ },
  { name: 'RequireRole', pattern: /\bRequireRole\b/ },
];

/**
 * Los únicos lugares donde el rol decide algo, y por qué. Agregar uno exige escribir la razón: si
 * no se puede explicar como "separar el área del candidato de la del equipo" o "es la sesión",
 * casi seguro tendría que ser un permiso.
 */
const EXCEPTIONS: Record<string, string> = {
  // El módulo de sesión: guarda el rol que trae el token y define isStaff, isCandidate y homeFor.
  'lib/auth/session.tsx': 'módulo de sesión',
  // Sólo pide /auth/me para el equipo: el candidato no tiene permisos que consultar.
  'lib/auth/permissions.ts': 'separación candidato / equipo',
  // La guardia que separa el área del candidato de la del equipo.
  'components/auth/RequireArea.tsx': 'separación candidato / equipo',
  // A dónde vuelve quien no tiene el permiso: el inicio de su área.
  'components/auth/RequirePermission.tsx': 'separación candidato / equipo (destino del rebote)',
  // Después del login, cada quien va al inicio de su área.
  'app/(auth)/ingresar/page.tsx': 'separación candidato / equipo (destino del login)',
};

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    if (!/\.(ts|tsx)$/.test(entry) || /\.test\.(ts|tsx)$/.test(entry)) return [];
    return [path];
  });
}

const files = SCANNED.flatMap((dir) => sourceFiles(join(ROOT, dir))).map((path) =>
  relative(ROOT, path).split(sep).join('/'),
);

function violationsIn(file: string) {
  const lines = readFileSync(join(ROOT, file), 'utf8').split('\n');
  return lines.flatMap((line, index) => {
    // Los comentarios pueden hablar de roles; lo que no puede es el código.
    const code = line.replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, '').replace(/\/\*.*?\*\//g, '');
    return FORBIDDEN.filter(({ pattern }) => pattern.test(code)).map(
      ({ name }) => `${file}:${index + 1}  ${name}  ->  ${line.trim()}`,
    );
  });
}

describe('Decisiones por rol en el código', () => {
  it('recorre de verdad el código fuente', () => {
    expect(files.length).toBeGreaterThan(50);
    expect(files).toContain('app/(app)/layout.tsx');
  });

  it('no hay ninguna fuera de la lista de excepciones', () => {
    const violations = files.filter((file) => !(file in EXCEPTIONS)).flatMap(violationsIn);
    expect(violations, `Decidí por permiso (useCan / RequirePermission):\n${violations.join('\n')}`).toEqual([]);
  });

  it('cada excepción existe y todavía decide por rol: una que ya no lo hace sale de la lista', () => {
    for (const file of Object.keys(EXCEPTIONS)) {
      expect(files, `${file} ya no existe`).toContain(file);
      expect(violationsIn(file).length, `${file} ya no decide por rol`).toBeGreaterThan(0);
    }
  });
});
