import { describe, it, expect } from 'vitest';
import { findJobOverlap, openJobEnd, overlapMessage, type JobPeriod } from './jobOverlap';

// Fijo, para que "un empleo actual llega hasta hoy" no dependa del día en que corre la prueba.
const today = new Date(2026, 9, 19); // 19 oct 2026

const job = (
  sortOrder: number,
  startDate: string,
  endDate: string | null,
  positionName = 'Analista',
  companyName = 'Banco X',
): JobPeriod => ({ sortOrder, startDate, endDate, positionName, companyName });

describe('findJobOverlap', () => {
  it('rechaza el caso de la propietaria: jun 2024 a jun 2026 y luego ago 2025 a ago 2026', () => {
    const history = [job(1, '2024-06-01', '2026-06-01')];

    const hit = findJobOverlap({ sortOrder: 2, startDate: '2025-08-01', endDate: '2026-08-01' }, history, today);

    expect(hit?.other.sortOrder).toBe(1);
    // El inicio (ago 2025) cae dentro del otro empleo: el mensaje va junto a "Desde".
    expect(hit?.field).toBe('start');
  });

  it('permite terminar un empleo y empezar el siguiente en el mismo mes', () => {
    const history = [job(1, '2024-06-01', '2026-06-01')];

    expect(findJobOverlap({ sortOrder: 2, startDate: '2026-06-01', endDate: null }, history, today)).toBeNull();
    expect(findJobOverlap({ sortOrder: 2, startDate: '2020-01-01', endDate: '2024-06-01' }, history, today)).toBeNull();
  });

  it('cuenta un empleo actual como abierto hasta el mes en curso', () => {
    const history = [job(1, '2024-06-01', null)];

    expect(findJobOverlap({ sortOrder: 2, startDate: '2025-08-01', endDate: '2026-02-01' }, history, today)).not.toBeNull();
    // Dos empleos actuales, aunque el segundo empiece este mes.
    expect(findJobOverlap({ sortOrder: 2, startDate: '2026-10-01', endDate: null }, history, today)).not.toBeNull();
    // Uno que terminó el mes en que empezó el actual no choca.
    expect(findJobOverlap({ sortOrder: 2, startDate: '2022-01-01', endDate: '2024-06-01' }, history, today)).toBeNull();
  });

  it('no compara el empleo que se edita con su propia versión guardada', () => {
    const history = [job(1, '2018-01-01', '2020-01-01'), job(2, '2020-01-01', '2023-01-01')];

    expect(findJobOverlap({ sortOrder: 2, startDate: '2020-01-01', endDate: '2023-06-01' }, history, today)).toBeNull();
    expect(findJobOverlap({ sortOrder: 1, startDate: '2018-01-01', endDate: '2021-01-01' }, history, today)?.other.sortOrder).toBe(2);
  });

  it('señala "Hasta" cuando lo que cae dentro del otro empleo es el fin', () => {
    const history = [job(1, '2022-01-01', '2024-01-01')];

    expect(findJobOverlap({ sortOrder: 2, startDate: '2020-01-01', endDate: '2023-01-01' }, history, today)?.field).toBe('end');
  });

  it('a precisión de mes: el día 1 un empleo abierto ya cubre el mes entero', () => {
    const firstOfOctober = new Date(2026, 9, 1);
    const history = [job(1, '2024-06-01', null)];

    // Con fin abierto = hoy (precisión de día) esto pasaría: '2026-10-01' < '2026-10-01' es falso.
    expect(findJobOverlap({ sortOrder: 2, startDate: '2026-10-01', endDate: '2026-10-01' }, history, firstOfOctober)).not.toBeNull();
  });

  it('rechaza un empleo que envuelve entero a otro, con el mensaje en "Hasta"', () => {
    const history = [job(1, '2022-01-01', '2024-01-01')];

    const hit = findJobOverlap({ sortOrder: 2, startDate: '2020-01-01', endDate: '2025-01-01' }, history, today);

    expect(hit?.other.sortOrder).toBe(1);
    expect(hit?.field).toBe('end');
  });

  it('el mes en curso más uno es el fin de un empleo abierto', () => {
    expect(openJobEnd(today)).toBe('2026-11-01');
    expect(openJobEnd(new Date(2026, 11, 3))).toBe('2027-01-01');
  });
});

describe('overlapMessage', () => {
  it('nombra el otro empleo y sus fechas, sin rayas', () => {
    const message = overlapMessage(job(1, '2024-06-01', '2026-06-01', 'Analista', 'Banco X'));

    expect(message).toBe('Se superpone con «Analista en Banco X» (jun 2024 a jun 2026). Revise las fechas.');
    expect(message).not.toMatch(/[—–]/);
  });

  it('dice "a la fecha" si el otro empleo sigue abierto', () => {
    expect(overlapMessage(job(1, '2024-06-01', null))).toContain('(jun 2024 a la fecha)');
  });
});
