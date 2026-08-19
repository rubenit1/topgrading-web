// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SnapshotTable } from './SnapshotChart';
import { SheetChronology } from './SheetChronology';
import type { SnapshotSheet } from '../../lib/api/snapshot';

afterEach(cleanup);

/**
 * El servidor entrega los empleos del más antiguo al más reciente (fn_snapshot_block_list ordena
 * por start_date). Las tablas los muestran al revés, como un currículum. Sin esta prueba el orden
 * es invisible: nada falla si alguien lo devuelve a cronológico, y el cambio pasa desapercibido
 * hasta que la propietaria lo nota en una hoja ya enviada.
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

describe('Orden del historial en el Snapshot', () => {
  it('la tabla de detalle lista el empleo más reciente primero', () => {
    const { container } = render(<SnapshotTable snapshot={sheet} className="visible" />);
    const rows = rowOrder(container);

    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('Empresa Reciente');
    expect(rows[1]).toContain('Empresa Antigua');
  });

  it('conserva el número de posición del gráfico, que no se renumera al invertir', () => {
    // El gráfico sigue siendo cronológico, así que la fila tiene que poder ubicarse ahí: el
    // empleo más reciente es el 2 aunque aparezca de primero en la tabla.
    const { container } = render(<SnapshotTable snapshot={sheet} className="visible" />);
    const firstCell = container.querySelectorAll('tbody tr')[0]?.querySelector('td');

    expect(firstCell?.textContent).toBe('2');
  });

  it('la trayectoria en palabras también va del más reciente al más antiguo, con la brecha en medio', () => {
    const { container } = render(<SheetChronology snapshot={sheet} />);
    const rows = rowOrder(container);

    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain('Empresa Reciente');
    expect(rows[1]).toContain('Sin empleo');
    expect(rows[2]).toContain('Empresa Antigua');
  });
});
