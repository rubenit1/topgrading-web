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
  { name: "literal de un rol ('ADMIN' / 'RECRUITER')", pattern: /['"`](ADMIN|RECRUITER)['"`]/ },
  { name: "case de un rol (case 'ADMIN':)", pattern: /\bcase\s+['"`](ADMIN|RECRUITER|CANDIDATE)['"`]/ },
  { name: 'allow={[...]} por rol', pattern: /allow=\{\s*\[/ },
  { name: 'adminOnly / recruiterLabel', pattern: /\b(adminOnly|recruiterLabel|staffOnly)\b/ },
  { name: 'RequireRole', pattern: /\bRequireRole\b/ },
];

/**
 * Los únicos lugares donde el rol decide algo, y por qué. Agregar uno exige escribir la razón: si
 * no se puede explicar como "separar el área del candidato de la del equipo" o "es la sesión",
 * casi seguro tendría que ser un permiso.
 */
const EXCEPTIONS: Record<string, { uses: number; why: string }> = {
  // El módulo de sesión: guarda el rol que trae el token y define isStaff, isCandidate y homeFor.
  'lib/auth/session.tsx': { uses: 6, why: 'módulo de sesión' },
  // Sólo pide /auth/me para el equipo: el candidato no tiene permisos que consultar.
  'lib/auth/permissions.ts': { uses: 2, why: 'separación candidato / equipo' },
  // La guardia que separa el área del candidato de la del equipo.
  'components/auth/RequireArea.tsx': { uses: 4, why: 'separación candidato / equipo' },
  // A dónde vuelve quien no tiene el permiso: el inicio de su área.
  'components/auth/RequirePermission.tsx': { uses: 2, why: 'separación candidato / equipo (destino del rebote)' },
  // Después del login, cada quien va al inicio de su área.
  'app/(auth)/ingresar/page.tsx': { uses: 2, why: 'separación candidato / equipo (destino del login)' },
  // El tipo del contrato con la API: qué roles existen. No decide nada.
  'lib/api/auth.ts': { uses: 1, why: 'tipo del contrato' },
  'lib/api/users.ts': { uses: 1, why: 'tipo del contrato' },
  // Crear una cuenta: el rol es un dato que la Admin elige en el formulario, no una decisión sobre
  // quien mira la pantalla.
  'app/(app)/usuarios/page.tsx': { uses: 3, why: 'el rol como dato del formulario de alta' },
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

/**
 * El código sin comentarios, con los saltos de línea intactos para que los números de línea sigan
 * valiendo. Recorre el texto entero porque un comentario de JSX ocupa varias líneas
 * sin asterisco al principio, y respeta las comillas para no cortar una URL (`'https://...'`).
 */
export function stripComments(source: string): string {
  let out = '';
  let quote: string | null = null;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    const next = source[i + 1];

    if (quote) {
      out += char;
      if (char === '\\') {
        out += next ?? '';
        i++;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }

    if (char === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') i++;
      out += '\n';
      continue;
    }

    if (char === '/' && next === '*') {
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') out += '\n';
        i++;
      }
      i++;
      continue;
    }

    if (char === "'" || char === '"' || char === '`') quote = char;
    out += char;
  }
  return out;
}

function violationsIn(file: string) {
  const original = readFileSync(join(ROOT, file), 'utf8').split('\n');
  const code = stripComments(original.join('\n')).split('\n');
  return code.flatMap((line, index) =>
    FORBIDDEN.filter(({ pattern }) => pattern.test(line)).map(
      ({ name }) => `${file}:${index + 1}  ${name}  ->  ${original[index].trim()}`,
    ),
  );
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

  it('cada excepción tiene exactamente los usos que declara: ni uno nuevo escondido en ella', () => {
    for (const [file, { uses }] of Object.entries(EXCEPTIONS)) {
      expect(files, `${file} ya no existe`).toContain(file);
      const found = violationsIn(file);
      expect(found.length, `${file} declara ${uses} y tiene:\n${found.join('\n')}`).toBe(uses);
    }
  });

  it('quitar comentarios no rompe una URL ni deja pasar un comentario de varias líneas', () => {
    const stripped = stripComments(
      ["const url = 'https://ejemplo.gt/a'; // isAdmin(x)", '{/* uno', "role === 'ADMIN' */}", 'ok'].join('\n'),
    );
    expect(stripped.split('\n')).toEqual(["const url = 'https://ejemplo.gt/a'; ", '{', '}', 'ok']);
  });
});
