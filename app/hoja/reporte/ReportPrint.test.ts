// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('Report Print Layout Playwright Test (PLAN-REPORTES.md)', () => {
  it('renders report sheet in print media and asserts thead repeated and tr avoid break', async () => {
    const root = join(import.meta.dirname, '..', '..', '..');
    const rawCss = readFileSync(
      join(root, 'app', 'hoja', 'reporte', '[tipo]', 'page.module.css'),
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
          <div class="sheetReport">
            <header class="reportHeader">
              <div>
                <h1 class="reportTitle">Reporte por Empresa Cliente</h1>
                <p class="reportMeta">Período: 2026-01 a 2026-07</p>
              </div>
            </header>
            <table class="printTable">
              <thead>
                <tr>
                  <th>Empresa</th>
                  <th>Mes</th>
                  <th class="numCell">Vacantes</th>
                  <th class="numCell">Inscritos</th>
                  <th class="numCell">Enviados</th>
                  <th class="numCell">Evaluados</th>
                  <th class="numCell">Contratados</th>
                  <th class="numCell">Prom. Envío</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="textCell">Banco Industrial</td>
                  <td class="textCell">2026-07</td>
                  <td class="numCell">3</td>
                  <td class="numCell">15</td>
                  <td class="numCell">12</td>
                  <td class="numCell">10</td>
                  <td class="numCell">2</td>
                  <td class="numCell">36.5 h</td>
                </tr>
              </tbody>
            </table>
          </div>
        </body>
      </html>
    `;

    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage();
      await page.setContent(html);

      // Emulate print media
      await page.emulateMedia({ media: 'print' });

      // Verify thead display computed style is table-header-group
      const theadDisplay = await page.$eval(
        '.printTable thead',
        (el) => window.getComputedStyle(el).display,
      );
      expect(theadDisplay).toBe('table-header-group');

      // Verify tr break-inside computed style is avoid
      const trBreakInside = await page.$eval(
        '.printTable tbody tr',
        (el) => window.getComputedStyle(el).breakInside,
      );
      expect(trBreakInside).toBe('avoid');
    } finally {
      await browser.close();
    }
  }, 60_000);
});
