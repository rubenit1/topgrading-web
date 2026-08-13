// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('Print Isolation Real Browser Test (P11 pattern - T-32)', () => {
  it('renders /snapshot/[id] with print media emulation and asserts "Lo que sabe Assertive" is not visible', async () => {
    const root = join(import.meta.dirname, '..', '..');
    const rawCss = readFileSync(
      join(root, 'app', '(app)', 'snapshot', '[id]', 'page.module.css'),
      'utf8',
    );

    // Strip CSS Module scoping if any, keeping raw class names
    const css = rawCss.replace(/_([a-zA-Z0-9-]+)_[a-zA-Z0-9]+/g, '$1');

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <style>${css}</style>
        </head>
        <body>
          <div class="page">
            <section class="internal" aria-labelledby="interno">
              <h2 id="interno" class="internalTitle">Lo que sabe Assertive</h2>
              <p class="internalNote">Nada de esta sección aparece en la hoja que recibe el cliente.</p>
            </section>
          </div>
        </body>
      </html>
    `;

    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage();
      await page.setContent(html);

      // Verify visible in screen media
      const screenVisible = await page.getByText('Lo que sabe Assertive').isVisible();
      expect(screenVisible).toBe(true);

      // Emulate print media
      await page.emulateMedia({ media: 'print' });

      // Verify NOT visible in print media
      const printVisible = await page.getByText('Lo que sabe Assertive').isVisible();
      expect(printVisible).toBe(false);
    } finally {
      await browser.close();
    }
    // Arrancar un navegador no cabe en el límite por defecto de vitest, que son 5 s y están
    // pensados para pruebas unitarias. Este test tardó 5034 ms en el runner y tumbó el
    // despliegue por 34 milisegundos; en una máquina de desarrollo pasaba por poco. Un límite
    // holgado y explícito es la diferencia entre una prueba y una moneda al aire.
  }, 60_000);

  /**
   * Ata el fixture al componente real.
   *
   * La prueba de arriba monta su propio HTML con `class="internal"` escrito a mano, así que
   * demuestra que la regla CSS funciona — no que la página se la aplique a esa sección. El modo
   * de fallo que dejaba vivo es el más probable de los dos: alguien renombra la clase en el
   * componente, el CSS y el fixture quedan intactos, la prueba sigue verde y la sección interna
   * vuelve a imprimirse en la hoja que recibe el cliente.
   */
  it('la sección interna del componente real usa la clase que el print oculta', () => {
    const root = join(import.meta.dirname, '..', '..');
    const page = readFileSync(join(root, 'app', '(app)', 'snapshot', '[id]', 'page.tsx'), 'utf8');

    const section = page.match(/<section[^>]*aria-labelledby="interno"[^>]*>/);
    expect(section, 'no se encontró la sección con aria-labelledby="interno"').not.toBeNull();
    expect(section![0]).toContain('styles.internal');
  });
});
