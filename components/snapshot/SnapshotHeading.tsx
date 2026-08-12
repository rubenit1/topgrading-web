import type { SnapshotHeader } from '@/lib/api/snapshot';
import { formatDate } from '@/lib/snapshot/geometry';
import styles from './SnapshotHeading.module.css';

/**
 * The header bar of spec §5.1, worded as the owner's own document words it. Four facts, one line:
 * who, when it was drawn, for which company, for which position.
 *
 * It carries no evaluation data on purpose. The same component sits on the sheet the client
 * receives, and what the recruiter concluded is not part of what the client is handed.
 */
export function SnapshotHeading({
  header,
  generatedOn,
}: {
  header: SnapshotHeader;
  generatedOn: string;
}) {
  return (
    <header className={styles.heading}>
      <p className={styles.kicker}>Resumen Historial Profesional</p>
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
      </dl>
    </header>
  );
}
