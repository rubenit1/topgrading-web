import { describe, test, expect } from 'vitest';
import { toSheet } from './snapshot';
import type { Snapshot } from './snapshot';

describe('toSheet Data Privacy', () => {
  test('toSheet correctly strips sensitive internal data and flags', () => {
    const rawSnapshot: Snapshot = {
      header: {
        applicationId: 42,
        candidateId: 10,
        vacancyId: 101,
        clientId: 202,
        candidateName: 'Juan Pérez',
        clientName: 'Assertive Client',
        positionName: 'Director de IT',
        statusCode: 'HIRED',
        statusName: 'Contratado',
        submittedAt: '2026-08-12T15:30:00Z',
        competencyAverage: 4.5,
        examScore: 92,
        decisionReason: 'Excelente calce cultural y experiencia comprobada.',
        decidedAt: '2026-08-12T16:00:00Z',
        hasPhoto: true,
        photoUrl: '/api/candidate/10/photo?token=sample_token',
      },
      generatedOn: '2026-08-12T17:00:00Z',
      timeline: {
        from: '2020-01-01',
        to: '2026-08-12',
        years: [2020, 2021, 2022, 2023, 2024, 2025, 2026],
      },
      salary: {
        min: 10000,
        max: 40000,
        step: 10000,
        ticks: [10000, 20000, 30000, 40000],
      },
      companies: [
        { letter: 'A', name: 'Compañía A' },
      ],
      blocks: [
        {
          jobId: 1,
          positionNumber: 1,
          companyLetter: 'A',
          companyName: 'Compañía A',
          positionName: 'Gerente',
          startDate: '2020-01-01',
          endDate: '2026-08-12',
          isCurrent: true,
          monthlySalary: 30000,
          months: 80,
          leavingReasonCode: 'STILL_EMPLOYED',
          leavingReasonLabel: 'Sigue trabajando',
          supervisorRatingCode: '5',
          supervisorRatingLabel: 'Excelente',
          ratingColorHex: '#2E7D32',
        },
      ],
      gaps: [],
      flags: [
        {
          code: 'GAP_LONG',
          name: 'Brecha prolongada',
          detail: 'Brecha de 3 meses entre empleo 1 y 2',
        },
      ],
    };

    const sheet = toSheet(rawSnapshot);

    // Assert that the sheet has ONLY the allowed header properties
    expect(sheet.header).toEqual({
      applicationId: 42,
      candidateId: 10,
      candidateName: 'Juan Pérez',
      clientName: 'Assertive Client',
      positionName: 'Director de IT',
      salaryExpectation: undefined,
      hasPhoto: true,
      photoUrl: '/api/candidate/10/photo?token=sample_token',
    });

    // Verify that the internal/auditing fields are NOT present
    const headerKeys = Object.keys(sheet.header);
    expect(headerKeys).not.toContain('vacancyId');
    expect(headerKeys).not.toContain('clientId');
    expect(headerKeys).not.toContain('statusCode');
    expect(headerKeys).not.toContain('statusName');
    expect(headerKeys).not.toContain('submittedAt');
    expect(headerKeys).not.toContain('competencyAverage');
    expect(headerKeys).not.toContain('examScore');
    expect(headerKeys).not.toContain('decisionReason');
    expect(headerKeys).not.toContain('decidedAt');

    // Verify flags are stripped completely
    expect(sheet).not.toHaveProperty('flags');

    // Verify safe visual layout info is preserved
    expect(sheet.generatedOn).toBe(rawSnapshot.generatedOn);
    expect(sheet.timeline).toEqual(rawSnapshot.timeline);
    expect(sheet.salary).toEqual(rawSnapshot.salary);
    expect(sheet.companies).toEqual(rawSnapshot.companies);
    expect(sheet.blocks).toEqual(rawSnapshot.blocks);
    expect(sheet.gaps).toEqual(rawSnapshot.gaps);
  });
});
