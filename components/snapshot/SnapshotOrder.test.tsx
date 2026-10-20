// @vitest-environment jsdom
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SnapshotChart, SnapshotTable, YearAxisStrip } from './SnapshotChart';
import { SheetChronology } from './SheetChronology';
import type { SnapshotSheet } from '../../lib/api/snapshot';

afterEach(cleanup);

/**
 * El historial se lee CRONOLÓGICO, del empleo más antiguo al más reciente, en todas sus vistas: el
 * gráfico y su eje de años (hoja, perfil, comparativa e impresión usan los mismos componentes),
 * la tabla de detalle y "La trayectoria, en palabras". La decisión vive en lib/snapshot/order.ts.
 *
 * Se invirtió en agosto de 2026 y la propietaria pidió volver atrás. Sin estas pruebas el orden es
 * invisible: nada falla si alguien lo voltea otra vez, y se nota recién en una hoja ya enviada.
 * Cada prueba falla si se cambia HISTORY_ORDER a 'newest-first'.
 */
const sheet: SnapshotSheet = {
  header: {
    applicationId: 1,
    candidateId: 1,
    candidateName: 'Ana Prueba',
    clientName: 'Assertive',
    positionName: 'Gerente',
  },
  generatedOn: '2026-08-18',
  timeline: { from: '2015-01-01', to: '2026-08-18', years: [2015, 2026] },
  salary: { min: 5000, max: 20000, step: 5000, ticks: [5000, 20000] },
  companies: [
    { letter: 'A', name: 'Empresa Antigua' },
    { letter: 'B', name: 'Empresa Reciente' },
  ],
  blocks: [
    {
      jobId: 1,
      positionNumber: 1,
      companyLetter: 'A',
      companyName: 'Empresa Antigua',
      positionName: 'Analista',
      startDate: '2015-01-01',
      endDate: '2018-01-01',
      isCurrent: false,
      monthlySalary: 5000,
      months: 36,
      leavingReasonCode: 'R',
      leavingReasonLabel: 'Renuncia',
      supervisorRatingCode: '3',
      supervisorRatingLabel: 'Bueno',
      ratingColorHex: '#888888',
    },
    {
      jobId: 2,
      positionNumber: 2,
      companyLetter: 'B',
      companyName: 'Empresa Reciente',
      positionName: 'Jefa de Área',
      startDate: '2019-01-01',
      endDate: '2026-08-18',
      isCurrent: true,
      monthlySalary: 18000,
      months: 90,
      leavingReasonCode: 'N',
      leavingReasonLabel: 'Aún laborando',
      supervisorRatingCode: '5',
      supervisorRatingLabel: 'Excelente',
      ratingColorHex: '#2E7D32',
    },
  ],
  gaps: [{ from: '2018-01-01', to: '2019-01-01', months: 12 }],
};

function rowOrder(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('tbody tr')).map(
    (tr) => tr.textContent?.replace(/\s+/g, ' ').trim() ?? '',
  );
}

/** La misma hoja con los empleos y las brechas al revés de como los manda el servidor. */
const shuffled: SnapshotSheet = { ...sheet, blocks: [...sheet.blocks].reverse(), gaps: [...sheet.gaps] };

function blockX(container: HTMLElement, company: string): number {
  const group = Array.from(container.querySelectorAll('g[role="button"]')).find((g) =>
    g.getAttribute('aria-label')?.includes(company),
  );
  const rect = group?.querySelector('rect');
  if (!rect) throw new Error(`No se dibujó el bloque de ${company}`);
  return Number(rect.getAttribute('x'));
}

function yearLabels(container: HTMLElement): { year: number; x: number }[] {
  return Array.from(container.querySelectorAll('text'))
    .filter((text) => /^\d{4}$/.test(text.textContent ?? ''))
    .map((text) => ({ year: Number(text.textContent), x: Number(text.getAttribute('x')) }));
}

describe('Orden del historial en el Snapshot: cronológico', () => {
  it('la tabla de detalle lista primero el empleo más antiguo', () => {
    const { container } = render(<SnapshotTable snapshot={sheet} className="visible" />);
    const rows = rowOrder(container);

    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('Empresa Antigua');
    expect(rows[1]).toContain('Empresa Reciente');
  });

  it('la tabla ordena por fecha aunque el servidor mande los empleos al revés', () => {
    const { container } = render(<SnapshotTable snapshot={shuffled} className="visible" />);
    const rows = rowOrder(container);

    expect(rows[0]).toContain('Empresa Antigua');
    expect(rows[1]).toContain('Empresa Reciente');
  });

  it('el número de posición de la tabla coincide con el del gráfico: la fila 1 es el empleo 1', () => {
    const { container } = render(<SnapshotTable snapshot={sheet} className="visible" />);
    const firstCells = Array.from(container.querySelectorAll('tbody tr')).map(
      (tr) => tr.querySelector('td')?.textContent,
    );

    expect(firstCells).toEqual(['1', '2']);
  });

  it('la trayectoria en palabras va del más antiguo al más reciente, con la brecha en medio', () => {
    const { container } = render(<SheetChronology snapshot={shuffled} />);
    const rows = rowOrder(container);

    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain('Empresa Antigua');
    expect(rows[1]).toContain('Sin empleo');
    expect(rows[2]).toContain('Empresa Reciente');
  });

  it('en el gráfico el empleo más antiguo queda a la izquierda y la brecha entre los dos', () => {
    const { container } = render(<SnapshotChart snapshot={sheet} />);
    const oldX = blockX(container, 'Empresa Antigua');
    const newX = blockX(container, 'Empresa Reciente');
    const gap = container.querySelector('rect[fill^="url("]');

    expect(oldX).toBeLessThan(newX);
    expect(Number(gap?.getAttribute('x'))).toBeGreaterThan(oldX);
    expect(Number(gap?.getAttribute('x'))).toBeLessThan(newX);
  });

  it('el eje de años del gráfico corre de izquierda a derecha, del más antiguo al más reciente', () => {
    const { container } = render(<SnapshotChart snapshot={sheet} />);
    const labels = yearLabels(container);

    expect(labels.map((label) => label.year)).toEqual([2015, 2026]);
    expect(labels[0].x).toBeLessThan(labels[1].x);
  });

  it('el eje compartido de la comparativa también corre del más antiguo al más reciente', () => {
    const { container } = render(<YearAxisStrip timeline={sheet.timeline} />);
    const labels = yearLabels(container);

    expect(labels.map((label) => label.year)).toEqual([2015, 2026]);
    expect(labels[0].x).toBeLessThan(labels[1].x);
  });
});
