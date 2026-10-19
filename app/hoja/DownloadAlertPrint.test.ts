// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * El aviso de una descarga fallida es para quien está frente a la pantalla: si la persona usa
 * Imprimir como salida, no puede terminar en el papel que recibe el cliente.
 *
 * Las pruebas de cada página ya atan el aviso a estos contenedores (`.sheetToolbar` y
 * `downloadAlerts`); esta demuestra en un navegador real que esos contenedores no se imprimen.
 */
describe('El aviso de descarga no se imprime', () => {
  it('ni en la hoja ni en reportería', async () => {
    const root = join(import.meta.dirname, '..', '..');
    const sheetCss = readFileSync(join(root, 'app', 'hoja', 'sheet.css'), 'utf8');
    const reportsCss = readFileSync(join(root, 'app', '(app)', 'reportes', 'page.module.css'), 'utf8');

    const html = `
      <!DOCTYPE html>
      <html>
        <head><style>${sheetCss}${reportsCss}</style></head>
        <body>
          <div class="sheetToolbar">
            <div class="sheetToolbarAlert"><p role="alert">Aviso de la hoja</p></div>
          </div>
          <div class="downloadAlerts"><p role="alert">Aviso de reportería</p></div>
        </body>
      </html>
    `;

    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage();
      await page.setContent(html);

      expect(await page.getByText('Aviso de la hoja').isVisible()).toBe(true);
      expect(await page.getByText('Aviso de reportería').isVisible()).toBe(true);

      await page.emulateMedia({ media: 'print' });

      expect(await page.getByText('Aviso de la hoja').isVisible()).toBe(false);
      expect(await page.getByText('Aviso de reportería').isVisible()).toBe(false);
    } finally {
      await browser.close();
    }
    // Arrancar un navegador no cabe en los 5 s por defecto de vitest; ver PrintIsolation.test.ts.
  }, 60_000);
});
