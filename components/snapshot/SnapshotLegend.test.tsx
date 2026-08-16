// @vitest-environment jsdom
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CandidateCompanyLegend } from './SnapshotLegend';
import type { SnapshotSheet } from '../../lib/api/snapshot';
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

afterEach(() => {
  cleanup();
});

const candidate1Snapshot: SnapshotSheet = {
  header: {
    applicationId: 101,
    candidateId: 201,
    candidateName: 'Carlos Gómez',
    clientName: 'Assertive',
    positionName: 'Director IT',
  },
  generatedOn: '2026-08-13',
  timeline: { from: '2020-01-01', to: '2026-08-13', years: [2020, 2026] },
  salary: { min: 10000, max: 20000, step: 5000, ticks: [10000, 20000] },
  companies: [{ letter: 'A', name: 'Empresa C1-Alfa' }],
  blocks: [
    {
      jobId: 1,
      positionNumber: 1,
      companyLetter: 'A',
      companyName: 'Empresa C1-Alfa',
      positionName: 'Gerente General',
      startDate: '2020-01-01',
      endDate: '2026-08-13',
      isCurrent: true,
      monthlySalary: 15000,
      months: 72,
      leavingReasonCode: 'OK',
      leavingReasonLabel: 'Excelente',
      supervisorRatingCode: '5',
      supervisorRatingLabel: 'Sobresaliente',
      ratingColorHex: '#2E7D32',
    },
  ],
  gaps: [],
};

const candidate2Snapshot: SnapshotSheet = {
  header: {
    applicationId: 102,
    candidateId: 202,
    candidateName: 'María López',
    clientName: 'Assertive',
    positionName: 'Director IT',
  },
  generatedOn: '2026-08-13',
  timeline: { from: '2018-01-01', to: '2026-08-13', years: [2018, 2026] },
  salary: { min: 10000, max: 20000, step: 5000, ticks: [10000, 20000] },
  companies: [{ letter: 'X', name: 'Empresa C2-Xylos' }],
  blocks: [
    {
      jobId: 2,
      positionNumber: 1,
      companyLetter: 'X',
      companyName: 'Empresa C2-Xylos',
      positionName: 'Director Financiero',
      startDate: '2018-01-01',
      endDate: '2026-08-13',
      isCurrent: true,
      monthlySalary: 18000,
      months: 96,
      leavingReasonCode: 'OK',
      leavingReasonLabel: 'Excelente',
      supervisorRatingCode: '5',
      supervisorRatingLabel: 'Sobresaliente',
      ratingColorHex: '#2E7D32',
    },
  ],
  gaps: [],
};

describe('Comparative PDF & Candidate Company Legends (Fase 5.bis)', () => {
  it('renders individual company legends for each candidate without cross-contamination', () => {
    const { container: container1 } = render(<CandidateCompanyLegend snapshot={candidate1Snapshot} />);
    const { container: container2 } = render(<CandidateCompanyLegend snapshot={candidate2Snapshot} />);

    // Candidate 1's legend must list Empresa C1-Alfa and NOT Empresa C2-Xylos
    expect(container1.textContent).toContain('Empresa C1-Alfa');
    expect(container1.textContent).toContain('Gerente General');
    expect(container1.textContent).not.toContain('Empresa C2-Xylos');

    // Candidate 2's legend must list Empresa C2-Xylos and NOT Empresa C1-Alfa
    expect(container2.textContent).toContain('Empresa C2-Xylos');
    expect(container2.textContent).toContain('Director Financiero');
    expect(container2.textContent).not.toContain('Empresa C1-Alfa');
  });

  it('formats factual reference check summary accurately without index or percentages (PLAN-TORC.md T-3)', () => {
    const candidateWithChecks: SnapshotSheet = {
      ...candidate1Snapshot,
      blocks: [
        {
          ...candidate1Snapshot.blocks[0],
          companyLetter: 'A',
          companyName: 'Alfa Logistics',
          supervisorRatingCode: '5',
          referenceOutcomeCode: 'C',
          verifiedRatingCode: '5',
          ratingMatches: true,
          discrepancy: false,
        },
        {
          ...candidate1Snapshot.blocks[0],
          jobId: 2,
          positionNumber: 2,
          companyLetter: 'B',
          companyName: 'Beta Corp',
          supervisorRatingCode: '5',
          referenceOutcomeCode: 'C',
          verifiedRatingCode: '4',
          ratingMatches: false,
          discrepancy: true,
        },
        {
          ...candidate1Snapshot.blocks[0],
          jobId: 3,
          positionNumber: 3,
          companyLetter: 'C',
          companyName: 'Gamma SA',
          supervisorRatingCode: '4',
          referenceOutcomeCode: 'C',
          verifiedRatingCode: '4',
          ratingMatches: true,
          discrepancy: false,
        },
        {
          ...candidate1Snapshot.blocks[0],
          jobId: 4,
          positionNumber: 4,
          companyLetter: 'D',
          companyName: 'Delta SRL',
          supervisorRatingCode: '5',
          referenceOutcomeCode: 'N',
          verifiedRatingCode: null,
          ratingMatches: null,
          discrepancy: false,
        },
      ],
    };

    const { container } = render(<CandidateCompanyLegend snapshot={candidateWithChecks} />);

    // Factual line: 3 de 4 supervisores contactados; 2 coincidieron, 1 con discrepancia (Beta Corp: declaró 5, supervisor calificó 4).
    expect(container.textContent).toContain('3 de 4 supervisores contactados');
    expect(container.textContent).toContain('2 coincidieron, 1 con discrepancia (Beta Corp: declaró 5, supervisor calificó 4)');
  });

  it('renders comparative sheet in Playwright browser and asserts break-inside: avoid is active on candidate sections in print mode', async () => {
    const root = join(import.meta.dirname, '..', '..');
    const compareCss = readFileSync(join(root, 'app', 'hoja', 'comparar', 'page.module.css'), 'utf8');

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <style>${compareCss.replace(/_([a-zA-Z0-9-]+)_[a-zA-Z0-9]+/g, '$1')}</style>
        </head>
        <body>
          <div class="sheet sheetComparison">
            <section class="row" id="cand-1"><h2>Carlos Gómez</h2></section>
            <section class="row" id="cand-2"><h2>María López</h2></section>
          </div>
        </body>
      </html>
    `;

    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage();
      await page.setContent(html);
      await page.emulateMedia({ media: 'print' });

      // Evaluate computed CSS break-inside property in browser engine
      const breakInside = await page.evaluate(() => {
        const el = document.querySelector('.row');
        if (!el) return null;
        const style = window.getComputedStyle(el);
        return style.breakInside || style.pageBreakInside;
      });

      expect(breakInside).toBe('avoid');
    } finally {
      await browser.close();
    }
    // Mismo motivo que en PrintIsolation.test.ts: este arranca un navegador y el límite por
    // defecto de 5 s no da margen en un runner cargado. Hoy tarda 2,7 s y pasa, que es
    // justamente cómo se ve una prueba a punto de volverse intermitente.
  }, 60_000);
});
