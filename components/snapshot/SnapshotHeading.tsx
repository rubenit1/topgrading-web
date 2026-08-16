/* eslint-disable @next/next/no-img-element */
import React from 'react';
import type { SheetHeader } from '@/lib/api/snapshot';
import { formatDate, formatSalary } from '@/lib/snapshot/geometry';
import styles from './SnapshotHeading.module.css';

/**
 * The header bar of spec §5.1, worded as the owner's own document words it. Facts on one line:
 * who, when it was drawn, for which company, for which position, and salary expectation if set.
 *
 * It carries no evaluation data on purpose. The same component sits on the sheet the client
 * receives, and what the recruiter concluded is not part of what the client is handed.
 */
export function SnapshotHeading({
  header,
  generatedOn,
}: {
  header: SheetHeader;
  generatedOn: string;
}) {
  return (
    <header className={styles.heading}>
      {/* El nombre formal del informe. Es lo que se entrega al cliente y lo único que va en
          versales: no es un título decorativo, identifica el documento. */}
      <p className={styles.kicker}>ASSERTIVE 360 TALENT PROFILE</p>
      <div className={styles.mainRow}>
        {header.hasPhoto && header.candidateId > 0 && (
          <img
            src={header.photoUrl ?? `/api/candidate/${header.candidateId}/photo`}
            alt={`Fotografía de ${header.candidateName}`}
            className={styles.photo}
            onError={() => {
              console.error(`Error al cargar la fotografía del candidato ${header.candidateId}`);
            }}
          />
        )}
        <div className={styles.titleAndFacts}>
          <h1 className={styles.name}>{header.candidateName}</h1>
          <dl className={styles.facts}>
            <div className={styles.fact}>
              <dt>Compañía</dt>
              <dd>{header.clientName}</dd>
            </div>
            <div className={styles.fact}>
              <dt>Posición</dt>
              <dd>{header.positionName}</dd>
            </div>
            <div className={styles.fact}>
              <dt>Fecha</dt>
              <dd>{formatDate(generatedOn)}</dd>
            </div>
            {header.salaryExpectation != null && (
              <div className={styles.fact}>
                <dt>Pretensión</dt>
                <dd>{formatSalary(header.salaryExpectation)}</dd>
              </div>
            )}
          </dl>
        </div>
      </div>
    </header>
  );
}
