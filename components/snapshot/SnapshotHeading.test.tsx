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
      candidateId: 10,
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
      candidateId: 11,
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
      candidateId: 10,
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

  it('renders photo img tag when hasPhoto is true', () => {
    const header: SheetHeader = {
      applicationId: 5,
      candidateId: 42,
      candidateName: 'Luis Morales',
      clientName: 'Progreso',
      positionName: 'Jefe de Planta',
      salaryExpectation: null,
      hasPhoto: true,
    };

    render(<SnapshotHeading header={header} generatedOn="2026-08-15" />);

    const img = screen.getByAltText('Fotografía de Luis Morales');
    expect(img).toBeDefined();
    expect(img.getAttribute('src')).toBe('/api/candidate/42/photo');
  });

  it('renders photo with signed photoUrl when present', () => {
    const header: SheetHeader = {
      applicationId: 7,
      candidateId: 44,
      candidateName: 'Mario Vargas',
      clientName: 'Progreso',
      positionName: 'Jefe de Logística',
      salaryExpectation: null,
      hasPhoto: true,
      photoUrl: '/api/candidate/44/photo?token=test_token_123',
    };

    render(<SnapshotHeading header={header} generatedOn="2026-08-15" />);

    const img = screen.getByAltText('Fotografía de Mario Vargas');
    expect(img).toBeDefined();
    expect(img.getAttribute('src')).toBe('/api/candidate/44/photo?token=test_token_123');
  });

  it('omits photo img tag when hasPhoto is false or absent', () => {
    const header: SheetHeader = {
      applicationId: 6,
      candidateId: 43,
      candidateName: 'Elena Ramos',
      clientName: 'Progreso',
      positionName: 'Jefa de Calidad',
      salaryExpectation: null,
      hasPhoto: false,
    };

    render(<SnapshotHeading header={header} generatedOn="2026-08-15" />);

    expect(screen.queryByRole('img')).toBeNull();
  });
});
