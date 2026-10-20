import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test, expect } from 'vitest';
import {
  AA_TEXT,
  INK_DARK,
  INK_DARK_HEX,
  INK_LIGHT,
  INK_LIGHT_HEX,
  inkFor,
  readableInk,
  xOf,
  yOf,
  blockRect,
  bandRect,
  yearTicks,
  isEmpty,
} from './geometry';
import type { TimelineAxis, SalaryAxis, SnapshotBlock } from '@/lib/api/snapshot';

describe('Geometry & Contrast Tests', () => {
  test('isEmpty returns correct values', () => {
    expect(isEmpty({ blocks: [] })).toBe(true);
    expect(
      isEmpty({
        blocks: [
          {
            jobId: 1,
            positionNumber: 1,
            companyLetter: 'A',
            companyName: 'A',
            positionName: 'A',
            startDate: '2020-01-01',
            endDate: '2020-05-01',
            isCurrent: false,
            monthlySalary: 5000,
            months: 4,
            leavingReasonCode: 'A',
            leavingReasonLabel: 'A',
            supervisorRatingCode: '5',
            supervisorRatingLabel: 'A',
            ratingColorHex: '#2E7D32',
          },
        ],
      })
    ).toBe(false);
  });

  test('xOf correctly projects dates', () => {
    const timeline: TimelineAxis = {
      from: '2020-01-01',
      to: '2020-12-31',
      years: [2020],
    };
    // plotLeft = 132, plotWidth = 1120 - 132 - 24 = 964
    // El eje es cronológico (lib/snapshot/order.ts): la fecha inicial queda contra el borde
    // izquierdo y la final contra el derecho. Si alguien lo vuelve a invertir, esto falla.
    const startX = xOf('2020-01-01', timeline);
    const endX = xOf('2020-12-31', timeline);
    const midX = xOf('2020-07-02', timeline);

    expect(startX).toBe(132);
    expect(endX).toBe(1096);
    expect(midX).toBeCloseTo(615.32, 1);
    expect(startX).toBeLessThan(endX);
  });

  test('yOf correctly projects salaries', () => {
    const salaryAxis: SalaryAxis = {
      min: 10000,
      max: 50000,
      step: 10000,
      ticks: [10000, 20000, 30000, 40000, 50000],
    };

    // plotTop = 16, plotHeight = 300, plotBottom = 316
    expect(yOf(10000, salaryAxis)).toBe(316);
    expect(yOf(50000, salaryAxis)).toBe(16);
    expect(yOf(30000, salaryAxis)).toBe(166);
  });

  test('blockRect creates coordinates correctly', () => {
    const timeline: TimelineAxis = {
      from: '2020-01-01',
      to: '2020-12-31',
      years: [2020],
    };
    const salaryAxis: SalaryAxis = {
      min: 10000,
      max: 50000,
      step: 10000,
      ticks: [10000, 20000, 30000, 40000, 50000],
    };

    const block: SnapshotBlock = {
      jobId: 1,
      positionNumber: 1,
      companyLetter: 'A',
      companyName: 'Banco',
      positionName: 'Analista',
      startDate: '2020-01-01',
      endDate: '2020-07-01',
      isCurrent: false,
      monthlySalary: 30000,
      months: 6,
      leavingReasonCode: 'A',
      leavingReasonLabel: 'Renuncia',
      supervisorRatingCode: '5',
      supervisorRatingLabel: 'Excelente',
      ratingColorHex: '#2E7D32',
    };

    const rect = blockRect(block, timeline, salaryAxis);

    // Cronológico: el borde izquierdo del bloque es su fecha de INICIO y el empleo se dibuja hacia
    // la derecha, hacia el futuro. El ancho positivo se afirma aparte: es lo que se rompería en
    // silencio si el tramo volviera a calcularse como `fin - inicio` con el eje invertido.
    expect(rect.x).toBe(132);
    expect(rect.x).toBeCloseTo(xOf('2020-01-01', timeline), 5);
    expect(rect.y).toBe(166);
    expect(rect.width).toBeCloseTo(964 * (182 / 365), 0); // approx 6 months out of 12
    expect(rect.width).toBeGreaterThan(0);
    expect(rect.height).toBe(150); // 316 - 166 = 150
  });

  test('cada banda queda alineada con su bloque', () => {
    // Si una sola figura siguiera otro sentido que las demás, la banda de un empleo quedaría bajo
    // el bloque de otro y la hoja diría mentiras sin que nada se viera roto.
    const timeline: TimelineAxis = { from: '2015-01-01', to: '2026-08-18', years: [2015, 2026] };
    const salaryAxis: SalaryAxis = { min: 5000, max: 20000, step: 5000, ticks: [5000, 20000] };
    const block: SnapshotBlock = {
      jobId: 1,
      positionNumber: 1,
      companyLetter: 'A',
      companyName: 'Banco',
      positionName: 'Analista',
      startDate: '2016-03-01',
      endDate: '2019-09-01',
      isCurrent: false,
      monthlySalary: 9000,
      months: 42,
      leavingReasonCode: 'R',
      leavingReasonLabel: 'Renuncia',
      supervisorRatingCode: '4',
      supervisorRatingLabel: 'Muy bueno',
      ratingColorHex: '#2E7D32',
    };
    const rect = blockRect(block, timeline, salaryAxis);

    for (const band of ['rating', 'leaving', 'position', 'company'] as const) {
      const segment = bandRect(block, timeline, band);
      expect(segment.x).toBeCloseTo(rect.x, 5);
      expect(segment.width).toBeCloseTo(rect.width, 5);
    }
  });

  test('yearTicks filters to avoid collisions', () => {
    const timeline: TimelineAxis = {
      from: '2000-01-01',
      to: '2020-12-31',
      years: Array.from({ length: 21 }, (_, i) => 2000 + i),
    };
    const ticks = yearTicks(timeline, 100); // require 100px space
    expect(ticks.length).toBeLessThan(21);
    expect(ticks[0].year).toBe(2000);
    expect(ticks[ticks.length - 1].year).toBe(2020);
  });

  test('el eje de años corre de izquierda a derecha, del más antiguo al más reciente', () => {
    const timeline: TimelineAxis = {
      from: '2011-01-01',
      to: '2026-08-18',
      years: Array.from({ length: 16 }, (_, i) => 2011 + i),
    };
    const ticks = yearTicks(timeline);
    const xs = ticks.map((tick) => tick.x);

    expect(ticks[0].year).toBe(2011);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    expect(xs[0]).toBeLessThan(xs[xs.length - 1]);
  });

  // ── contraste ────────────────────────────────────────────────────────────────
  // Estos dos leen los tokens reales de globals.css en vez de una copia escrita a mano. Una copia
  // se queda vieja en silencio: la escalera vive en CSS, y un test que afirma sobre valores
  // transcritos sigue verde aunque alguien pinte los bloques de amarillo.

  test('cada peldaño de la escalera de compañías puede llevar su letra encima', () => {
    const tokens = readTokens();

    for (let slot = 1; slot <= 5; slot += 1) {
      const fill = tokens[`--company-${slot}`];
      const ink = tokens[`--company-${slot}-ink`];
      expect(fill, `falta --company-${slot} en globals.css`).toBeDefined();

      const ratio = contrastOf(oklchToHex(fill), oklchToHex(ink));
      expect(ratio, `--company-${slot} sobre su tinta da ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(
        AA_TEXT,
      );
    }
  });

  test('las dos tintas declaradas en hex coinciden con las que se pintan', () => {
    // inkFor mide con el hex; los componentes pintan con el OKLCH. Si se separan, la medición
    // deja de describir lo que se ve — que es exactamente el error que tenía el código.
    const tokens = { INK_DARK, INK_LIGHT };

    expect(oklchToHex(tokens.INK_DARK).toLowerCase()).toBe(INK_DARK_HEX.toLowerCase());
    expect(oklchToHex(tokens.INK_LIGHT).toLowerCase()).toBe(INK_LIGHT_HEX.toLowerCase());
  });

  test('inkFor elige la mejor tinta y dice la verdad sobre si alcanza AA', () => {
    // Un tono medio puede no alcanzar 4.5:1 contra NINGUNA de las dos tintas. La función debe
    // reportarlo, no elegir la menos mala en silencio: los colores salen de un catálogo que la
    // administradora puede editar.
    const impossible = inkFor('#808080');
    expect(impossible.ratio).toBeLessThan(AA_TEXT);
    expect(impossible.passes).toBe(false);

    const solid = inkFor('#0C2B6B');
    expect(solid.passes).toBe(true);
    expect(solid.ink).toBe(INK_LIGHT);

    expect(readableInk('#0C2B6B')).toBe(solid.ink);
  });

  test('un color mal formado no revienta el gráfico', () => {
    const result = inkFor('no-es-un-color');
    expect(result.passes).toBe(false);
    expect(result.ink).toBe(INK_DARK);
  });
});

// ── utilidades del test ────────────────────────────────────────────────────────

/** Lee las variables de :root tal como están en el CSS que se sirve. */
function readTokens(): Record<string, string> {
  const css = readFileSync(resolve(__dirname, '../../app/globals.css'), 'utf8');
  const tokens: Record<string, string> = {};

  for (const [, name, value] of css.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/gi)) {
    tokens[name.trim()] = value.trim();
  }

  return tokens;
}

/** oklch(L% C H) a #rrggbb. Suficiente para medir contraste. */
function oklchToHex(value: string): string {
  const match = value.match(/oklch\(\s*([\d.]+)%\s+([\d.]+)\s+([\d.]+)/i);
  if (!match) return value;

  const [, l, c, h] = match;
  const L = Number(l) / 100;
  const C = Number(c);
  const H = (Number(h) * Math.PI) / 180;

  const a = C * Math.cos(H);
  const b = C * Math.sin(H);

  const lc = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mc = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const sc = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;

  const linear = [
    4.0767416621 * lc - 3.3077115913 * mc + 0.2309699292 * sc,
    -1.2684380046 * lc + 2.6097574011 * mc - 0.3413193965 * sc,
    -0.0041960863 * lc - 0.7034186147 * mc + 1.707614701 * sc,
  ];

  const channel = (v: number) => {
    const clamped = Math.min(Math.max(v, 0), 1);
    const encoded = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
    return Math.round(encoded * 255)
      .toString(16)
      .padStart(2, '0');
  };

  return `#${linear.map(channel).join('')}`;
}

function contrastOf(a: string, b: string): number {
  const lum = (hex: string) => {
    const value = hex.replace('#', '');
    const ch = (start: number) => {
      const srgb = parseInt(value.slice(start, start + 2), 16) / 255;
      return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * ch(0) + 0.7152 * ch(2) + 0.0722 * ch(4);
  };

  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
