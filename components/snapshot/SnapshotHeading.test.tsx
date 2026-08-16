// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { SnapshotHeading } from './SnapshotHeading';
import type { SheetHeader } from '@/lib/api/snapshot';

describe('SnapshotHeading', () => {
  // Sin esto el DOM de una prueba sobrevive a la siguiente. No se notaba mientras cada prueba
  // buscaba un nombre distinto, y explota en cuanto dos buscan el mismo texto.
  afterEach(cleanup);

  it('renders candidate facts and omits salary expectation when null', () => {
    const header: SheetHeader = {
      applicationId: 1,
      candidateName: 'Carlos Gómez',
      clientName: 'Banco Industrial',
      positionName: 'Director de Riesgos',
      salaryExpectation: null,
    };

    render(<SnapshotHeading header={header} generatedOn="2026-08-15" />);

    expect(screen.getByText('Carlos Gómez')).toBeDefined();
    expect(screen.getByText('Banco Industrial')).toBeDefined();
    expect(screen.getByText('Director de Riesgos')).toBeDefined();
    expect(screen.queryByText('Pretensión')).toBeNull();
  });

  // El nombre del informe no es decoración: identifica el documento que se entrega al cliente y
  // se fijó por una razón legal. Si alguien lo cambia sin querer, esto tiene que fallar.
  it('names the report exactly', () => {
    const header: SheetHeader = {
      applicationId: 3,
      candidateName: 'Ana Pérez',
      clientName: 'Cliente',
      positionName: 'Puesto',
      salaryExpectation: null,
    };

    render(<SnapshotHeading header={header} generatedOn="2026-08-15" />);

    expect(screen.getByText('ASSERTIVE 360 TALENT PROFILE')).toBeDefined();
  });

  it('renders formatted salary expectation when present', () => {
    const header: SheetHeader = {
      applicationId: 2,
      candidateName: 'María Rodríguez',
      clientName: 'Cervecería Centro Americana',
      positionName: 'Gerente Financiera',
      salaryExpectation: 25000,
    };

    render(<SnapshotHeading header={header} generatedOn="2026-08-15" />);

    expect(screen.getByText('María Rodríguez')).toBeDefined();
    expect(screen.getByText('Pretensión')).toBeDefined();
    // Currency format in es-GT includes Q and 25,000
    expect(screen.getByText(/Q\s*25,000/)).toBeDefined();
  });
});
