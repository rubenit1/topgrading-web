'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Company, SnapshotSheet } from '../../lib/api/snapshot';
import { getCatalog, referenceFactualSummary, snapshotKeys } from '../../lib/api/snapshot';
import { companyFill, companyInk, inkFor } from '../../lib/snapshot/geometry';
import { byReadingOrder } from '../../lib/snapshot/order';
import styles from './SnapshotLegend.module.css';

/**
 * Si las escalas ya llegaron. La hoja no debe imprimirse antes: las leyendas se piden por red, y
 * un PDF con los encabezados puestos y nada debajo es peor que uno sin leyendas.
 */
export function useLegendReady(): boolean {
  const ratings = useQuery({
    queryKey: snapshotKeys.catalog('SUPERVISOR_RATING'),
    queryFn: () => getCatalog('SUPERVISOR_RATING'),
    staleTime: 30 * 60 * 1000,
  });
  const reasons = useQuery({
    queryKey: snapshotKeys.catalog('LEAVING_REASON'),
    queryFn: () => getCatalog('LEAVING_REASON'),
    staleTime: 30 * 60 * 1000,
  });

  return ratings.isSuccess && reasons.isSuccess;
}

/**
 * Leyenda común de escalas (Evaluación de desempeño y Motivo de salida).
 * Se renderiza una sola vez en la primera página o al inicio del comparativo.
 */
export function SharedCatalogLegend() {
  const ratings = useQuery({
    queryKey: snapshotKeys.catalog('SUPERVISOR_RATING'),
    queryFn: () => getCatalog('SUPERVISOR_RATING'),
    staleTime: 30 * 60 * 1000,
  });

  const reasons = useQuery({
    queryKey: snapshotKeys.catalog('LEAVING_REASON'),
    queryFn: () => getCatalog('LEAVING_REASON'),
    staleTime: 30 * 60 * 1000,
  });

  return (
    <div className={styles.legends}>
      <section className={styles.legend}>
        <h3 className={styles.title}>Evaluación de desempeño</h3>
        <ul className={styles.items}>
          {ratings.data?.map((rating) => {
            const inkInfo = inkFor(rating.extra ?? '#ffffff');
            return (
              <li key={rating.code} className={styles.item}>
                <span
                  className={styles.swatch}
                  style={{
                    background: rating.extra ?? 'var(--surface-sunken)',
                    color: inkInfo.ink,
                  }}
                  data-contrast-warning={!inkInfo.passes ? 'true' : undefined}
                  title={!inkInfo.passes ? 'Contraste de color por debajo del estándar WCAG AA' : undefined}
                  aria-hidden="true"
                >
                  {rating.code}
                </span>
                {rating.name}
              </li>
            );
          })}
        </ul>
      </section>

      <section className={styles.legend}>
        <h3 className={styles.title}>Motivo de salida</h3>
        <ul className={styles.items}>
          {reasons.data?.map((reason) => (
            <li key={reason.code} className={styles.item}>
              <span className={`${styles.swatch} ${styles.swatchNeutral}`} aria-hidden="true">
                {reason.code}
              </span>
              {reason.name}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function ReferenceCheckSupportLine({ snapshot }: { snapshot: SnapshotSheet }) {
  const summary = referenceFactualSummary(snapshot.blocks);
  if (!summary) return null;

  return (
    <div className={styles.referenceSummary} data-testid="torc-reference-line">
      <span className={styles.referenceSummaryLabel}>Llamadas de referencia (TORC):</span>{' '}
      <span className={styles.referenceSummaryText}>{summary}</span>
    </div>
  );
}

/**
 * Leyenda de posiciones y compañías específica para un candidato.
 * Cada candidato en la lámina comparativa lleva sus propias compañías rotuladas.
 */
export function CandidateCompanyLegend({ snapshot }: { snapshot: SnapshotSheet }) {
  return (
    <div className={styles.companyLegend}>
      <section className={styles.legend}>
        <h3 className={styles.title}>Posiciones y compañías</h3>
        <ul className={styles.items}>
          {snapshot.companies.map((company) => (
            <CompanyEntry key={company.letter} company={company} snapshot={snapshot} />
          ))}
        </ul>
      </section>
      <ReferenceCheckSupportLine snapshot={snapshot} />
    </div>
  );
}

/**
 * Leyenda completa para la hoja de un solo candidato.
 */
export function SnapshotLegend({ snapshot }: { snapshot: SnapshotSheet }) {
  return (
    <div className={styles.legendContainer}>
      <div className={styles.legends}>
        <SharedCatalogLegendContent />
        <section className={styles.legend}>
          <h3 className={styles.title}>Posiciones y compañías</h3>
          <ul className={styles.items}>
            {snapshot.companies.map((company) => (
              <CompanyEntry key={company.letter} company={company} snapshot={snapshot} />
            ))}
          </ul>
        </section>
      </div>
      <ReferenceCheckSupportLine snapshot={snapshot} />
    </div>
  );
}

function SharedCatalogLegendContent() {
  const ratings = useQuery({
    queryKey: snapshotKeys.catalog('SUPERVISOR_RATING'),
    queryFn: () => getCatalog('SUPERVISOR_RATING'),
    staleTime: 30 * 60 * 1000,
  });

  const reasons = useQuery({
    queryKey: snapshotKeys.catalog('LEAVING_REASON'),
    queryFn: () => getCatalog('LEAVING_REASON'),
    staleTime: 30 * 60 * 1000,
  });

  return (
    <>
      <section className={styles.legend}>
        <h3 className={styles.title}>Evaluación de desempeño</h3>
        <ul className={styles.items}>
          {ratings.data?.map((rating) => {
            const inkInfo = inkFor(rating.extra ?? '#ffffff');
            return (
              <li key={rating.code} className={styles.item}>
                <span
                  className={styles.swatch}
                  style={{
                    background: rating.extra ?? 'var(--surface-sunken)',
                    color: inkInfo.ink,
                  }}
                  data-contrast-warning={!inkInfo.passes ? 'true' : undefined}
                  title={!inkInfo.passes ? 'Contraste de color por debajo del estándar WCAG AA' : undefined}
                  aria-hidden="true"
                >
                  {rating.code}
                </span>
                {rating.name}
              </li>
            );
          })}
        </ul>
      </section>

      <section className={styles.legend}>
        <h3 className={styles.title}>Motivo de salida</h3>
        <ul className={styles.items}>
          {reasons.data?.map((reason) => (
            <li key={reason.code} className={styles.item}>
              <span className={`${styles.swatch} ${styles.swatchNeutral}`} aria-hidden="true">
                {reason.code}
              </span>
              {reason.name}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function CompanyEntry({ company, snapshot }: { company: Company; snapshot: SnapshotSheet }) {
  const positions = [...snapshot.blocks]
    .sort((a, b) => byReadingOrder(a.startDate, b.startDate))
    .filter((block) => block.companyLetter === company.letter)
    .map((block) => `${block.positionNumber}. ${block.positionName}`);

  return (
    <li className={styles.item}>
      <span
        className={styles.swatch}
        style={{ background: companyFill(company.letter), color: companyInk(company.letter) }}
        aria-hidden="true"
      >
        {company.letter}
      </span>
      <span>
        {company.name}
        <span className={styles.positions}>{positions.join(' · ')}</span>
      </span>
    </li>
  );
}
