import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * A `var()` that resolves to nothing does not fall through to the next value in the list: it
 * makes the whole declaration invalid and the property lands on its initial value. Nothing
 * warns, and the result only shows up by looking at the right screen in the right state.
 *
 * It has cost us four bugs already: `--bg` left the active nav item unhighlighted, `--font-sans`
 * put the entire app in Times, `--danger-surface` left the login error with no background, and
 * `--gap` glued the dashboard cards together. All four were live for days.
 *
 * A token with an explicit fallback (`var(--x, 1rem)`) is a deliberate choice and passes.
 */

const ROOT = join(import.meta.dirname, '..', '..');
const SKIP = /^(node_modules|\.next|\.git|out|coverage)$/;

function sourceFiles(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.test(entry.name)) continue;

    const full = join(dir, entry.name);
    if (entry.isDirectory()) sourceFiles(full, found);
    else if (/\.(css|tsx|ts)$/.test(entry.name)) found.push(full);
  }
  return found;
}

describe('custom properties', () => {
  const files = sourceFiles(ROOT);

  it('every var() without a fallback names a token that exists', () => {
    const defined = new Set<string>();
    for (const file of files) {
      // A definition is a declaration, so it is preceded by `{`, `;` or a line start. This
      // deliberately misses tokens set from JavaScript; nothing in this app does that.
      for (const [, , name] of readFileSync(file, 'utf8').matchAll(
        /(^|[;{\s])(--[a-z0-9-]+)\s*:/gim,
      )) {
        defined.add(name);
      }
    }

    const dangling: string[] = [];
    for (const file of files) {
      for (const [, name, close] of readFileSync(file, 'utf8').matchAll(
        /var\(\s*(--[a-z0-9-]+)\s*(\)|,)/gi,
      )) {
        if (close === ')' && !defined.has(name)) dangling.push(`${relative(ROOT, file)}: ${name}`);
      }
    }

    expect([...new Set(dangling)]).toEqual([]);
  });

  it('defines --tap-min token and enforces touch target size in wizard', () => {
    const globalsCss = readFileSync(join(ROOT, 'app', 'globals.css'), 'utf8');
    expect(globalsCss).toContain('--tap-min:');

    const wizardCss = readFileSync(join(ROOT, 'components', 'form', 'Wizard.module.css'), 'utf8');
    expect(wizardCss).toContain('var(--tap-min)');
  });
});
