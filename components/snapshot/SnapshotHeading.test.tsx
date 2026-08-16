// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SnapshotHeading } from './SnapshotHeading';
import type { SheetHeader } from '@/lib/api/snapshot';

describe('SnapshotHeading', () => {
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
