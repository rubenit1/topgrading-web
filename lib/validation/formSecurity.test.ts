import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..', '..');
const SKIP = /^(node_modules|\.next|\.git|out|coverage)$/;

function sourceTsxFiles(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.test(entry.name)) continue;

    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      sourceTsxFiles(full, found);
    } else if (/\.tsx$/.test(entry.name) && !entry.name.endsWith('.test.tsx')) {
      found.push(full);
    }
  }
  return found;
}

describe('Form Security and Regression Prevention (PLAN-SEGURIDAD-FORMULARIOS.md)', () => {
  const appDir = join(ROOT, 'app');
  const componentsDir = join(ROOT, 'components');
  const files = [...sourceTsxFiles(appDir), ...sourceTsxFiles(componentsDir)];

  it('every <form> declaration in app/ and components/ explicitly specifies method="post"', () => {
    const missing: string[] = [];

    for (const file of files) {
      const content = readFileSync(file, 'utf8');

      // Match each <form ...> opening tag (handling multiline attributes)
      const formMatches = content.matchAll(/<form\b([^>]*?)>/gi);
      for (const match of formMatches) {
        const formTagAttrs = match[1];
        const hasPostMethod = /method\s*=\s*(["'])post\1/i.test(formTagAttrs) ||
          /method\s*=\s*\{(['"`])post\1\}/i.test(formTagAttrs);

        if (!hasPostMethod) {
          const index = match.index ?? 0;
          const lineNumber = content.slice(0, index).split('\n').length;
          missing.push(`${relative(ROOT, file)}:L${lineNumber}`);
        }
      }
    }

    expect(missing, 'Forms found without explicit method="post"').toEqual([]);
  });
});
