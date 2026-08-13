/**
 * Mide en qué se va el alto de la hoja al imprimir.
 *
 * Existe porque sin esto se ajusta a ciegas: pasé un buen rato cambiando la altura del gráfico
 * sin ningún efecto, porque la regla no se estaba aplicando —el módulo CSS declaraba `width: 100%`
 * con la misma especificidad y ganaba por orden de carga— y no había forma de notarlo mirando el
 * PDF. La primera medición lo dijo en un segundo: el gráfico medía 13.8cm cuando le pedía 8.6.
 *
 * El ancho de la ventana es el ancho imprimible real (25.7cm de una A4 horizontal con margen de
 * 1cm). Medir a 1280px da números optimistas: más ancho, menos envolturas, y la suma cierra
 * cuando en papel no cabe.
 *
 * Uso, con la API y el frontend arriba:
 *   node scripts/medir-hoja.mjs "$(token de una reclutadora)" [id]
 */

import { chromium } from 'playwright-core';

const token = process.argv[2];
const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 971, height: 900 } });
await page.addInitScript((t) => { window.__EXPORT_ACCESS_TOKEN__ = t; }, token);
await page.goto(`http://localhost:3000/hoja/${process.argv[3] ?? 1}`, { waitUntil: 'networkidle' });
await page.waitForSelector('[data-sheet-ready="true"]');
await page.emulateMedia({ media: 'print' });
await page.waitForTimeout(400);

const medidas = await page.evaluate(() => {
  const cm = (px) => +(px / 37.7952755906).toFixed(2);   // 1cm = 96/2.54 px
  const out = [];
  const cuerpo = document.querySelector('.sheetBody');
  for (const hijo of cuerpo.children) {
    out.push({ que: hijo.tagName + '.' + (hijo.className || '').split(' ')[0].slice(0, 28),
               alto: cm(hijo.getBoundingClientRect().height) });
  }
  const svg = document.querySelector('[data-chart="snapshot"]');
  const cs = getComputedStyle(svg);
  out.push({ que: `  svg: alto=${cs.height} ancho=${cs.width} minAncho=${cs.minWidth} maxAncho=${cs.maxWidth}`,
             alto: cm(svg.getBoundingClientRect().height) });
  const pie = document.querySelector('.sheetFoot');
  out.push({ que: 'pie', alto: cm(pie.getBoundingClientRect().height) });
  const total = cm(document.querySelector('.sheet').getBoundingClientRect().height);
  return { partes: out, total };
});

console.log('Altura útil de una A4 horizontal con margen de 1cm: 19.0 cm\n');
for (const p of medidas.partes) console.log(`  ${p.alto.toString().padStart(6)} cm   ${p.que}`);
console.log(`\n  ${medidas.total} cm   TOTAL`);
await browser.close();
