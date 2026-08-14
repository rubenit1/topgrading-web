// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InterviewSection } from './InterviewSection';
import type { Interview, ReferenceCheck } from '@/lib/api/evaluation';

vi.mock('@/lib/api/evaluation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/evaluation')>();
  return {
    ...actual,
    saveInterview: vi.fn().mockResolvedValue({ message: 'Interview saved.' }),
    saveReferenceCheck: vi.fn().mockResolvedValue({ message: 'Reference check saved.' }),
  };
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const mockInterviews: Interview[] = [
  {
    jobId: 101,
    sortOrder: 1,
    companyName: 'Logística Central',
    positionName: 'Gerente de Operaciones',
    supervisorName: 'Lic. Estrada',
    declaredReasonCode: 'A',
    successes: 'Crecimiento del 20%',
    failures: null,
    supervisorStrengths: 'Liderazgo',
    supervisorWeaknesses: null,
    overallPerformance: 'Destacado',
    realLeavingReason: null,
  },
];

const mockReferenceChecks: ReferenceCheck[] = [
  {
    jobId: 101,
    sortOrder: 1,
    companyName: 'Logística Central',
    positionName: 'Gerente de Operaciones',
    startDate: '2020-01-01',
    endDate: '2023-01-01',
    declaredSupervisorName: 'Lic. Estrada',
    declaredSupervisorTitle: 'Director',
    declaredSupervisorPhone: '5555-1234',
    declaredSupervisorEmail: 'estrada@example.com',
    declaredRatingCode: '5',
    declaredRatingLabel: 'Excelente',
    declaredRatingColorHex: '#22c55e',
    referenceCheckId: 501,
    outcomeCode: 'C',
    outcomeLabel: 'Contactado',
    contactedAt: '2026-08-14T00:00:00Z',
    verifiedRatingCode: '3',
    verifiedRatingLabel: 'Bueno',
    verifiedRatingColorHex: '#eab308',
    verifiedPosition: 'Gerente de Operaciones',
    verifiedDatesMatch: true,
    notes: 'Supervisor confirmó desempeño promedio.',
    ratingMatches: false,
    discrepancy: true,
  },
];

describe('InterviewSection with TORC Reference Checks (PLAN-TORC.md T-2)', () => {
  it('renders declared supervisor details and declared rating badge visibly', () => {
    render(
      <InterviewSection
        applicationId={1}
        interviews={mockInterviews}
        referenceChecks={mockReferenceChecks}
        editable={true}
      />,
    );

    // Job header
    expect(screen.getByText(/Gerente de Operaciones · Logística Central/)).toBeDefined();

    // Declared supervisor info
    expect(screen.getAllByText(/Lic\. Estrada/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/5555-1234/)).toBeDefined();
    expect(screen.getByText(/estrada@example\.com/)).toBeDefined();

    // Declared rating badge '5'
    expect(screen.getAllByText('5').length).toBeGreaterThanOrEqual(1);
  });

  it('renders discrepancy indicator when verified rating differs from declared rating', () => {
    render(
      <InterviewSection
        applicationId={1}
        interviews={mockInterviews}
        referenceChecks={mockReferenceChecks}
        editable={true}
      />,
    );

    // Declared 5 vs Verified 3
    const discrepancyNote = screen.getByText(/Discrepancia en calificación/i);
    expect(discrepancyNote).toBeDefined();
    expect(screen.getByText(/El candidato declaró 5 \(Excelente\), pero la referencia otorgó 3/i)).toBeDefined();
  });

  it('hides verified rating scale when outcome is not contacted', () => {
    const uncontactedChecks: ReferenceCheck[] = [
      {
        ...mockReferenceChecks[0],
        outcomeCode: 'N',
        outcomeLabel: 'No contactado',
        verifiedRatingCode: null,
        discrepancy: false,
      },
    ];

    render(
      <InterviewSection
        applicationId={1}
        interviews={mockInterviews}
        referenceChecks={uncontactedChecks}
        editable={true}
      />,
    );

    // Outcome select value is N
    const select = screen.getByRole('combobox', { name: 'Resultado de la llamada' }) as HTMLSelectElement;
    expect(select.value).toBe('N');

    // ScaleInput for verified rating should not be rendered
    expect(screen.queryByRole('radiogroup', { name: 'Calificación otorgada por el supervisor' })).toBeNull();
  });
});
