'use client';

import { useState } from 'react';
import { saveInterview, type Interview, type InterviewBody } from '@/lib/api/evaluation';
import { useAutosave } from '@/lib/useAutosave';
import { SaveIndicator } from './SaveIndicator';
import styles from './Evaluation.module.css';

const FIELDS: { key: keyof InterviewBody; label: string; hint?: string }[] = [
  { key: 'successes', label: 'Logros' },
  { key: 'failures', label: 'Errores o fracasos' },
  { key: 'supervisorStrengths', label: 'Fortalezas según su jefe' },
  { key: 'supervisorWeaknesses', label: 'Áreas de mejora según su jefe' },
  { key: 'overallPerformance', label: 'Desempeño general' },
  {
    key: 'realLeavingReason',
    label: 'Motivo real de salida',
    hint: 'Puede diferir del que declaró el candidato. Ahí es donde suele estar la señal.',
  },
];

/**
 * The CIDS findings, one panel per job. This is what the recruiter writes while she talks to the
 * candidate and to their former supervisors, so it autosaves: a conversation does not happen
 * twice.
 */
export function InterviewSection({
  applicationId,
  interviews,
  editable,
}: {
  applicationId: number;
  interviews: Interview[];
  editable: boolean;
}) {
  return (
    <section className={styles.section} aria-labelledby="entrevista">
      <div className={styles.sectionHead}>
        <h2 id="entrevista" className={styles.sectionTitle}>
          Entrevista por empleo
        </h2>
      </div>

      {interviews.length === 0 && (
        <p className={styles.empty}>Este historial no tiene empleos registrados.</p>
      )}

      <div className={styles.jobs}>
        {interviews.map((interview) => (
          <JobPanel
            key={interview.jobId}
            applicationId={applicationId}
            interview={interview}
            editable={editable}
          />
        ))}
      </div>
    </section>
  );
}

function JobPanel({
  applicationId,
  interview,
  editable,
}: {
  applicationId: number;
  interview: Interview;
  editable: boolean;
}) {
  const [values, setValues] = useState<InterviewBody>({
    successes: interview.successes,
    failures: interview.failures,
    supervisorStrengths: interview.supervisorStrengths,
    supervisorWeaknesses: interview.supervisorWeaknesses,
    overallPerformance: interview.overallPerformance,
    realLeavingReason: interview.realLeavingReason,
  });

  const autosave = useAutosave<InterviewBody>((body) =>
    saveInterview(applicationId, interview.jobId, body),
  );

  function update(key: keyof InterviewBody, value: string) {
    const next = { ...values, [key]: value };
    setValues(next);
    autosave.schedule(next);
  }

  return (
    <article className={styles.job}>
      <header className={styles.jobHead}>
        <div>
          <h3 className={styles.jobTitle}>
            {interview.positionName} · {interview.companyName}
          </h3>
          <p className={styles.jobMeta}>
            Jefe: {interview.supervisorName} · salida declarada:{' '}
            <span data-numeric>{interview.declaredReasonCode}</span>
          </p>
        </div>
        <SaveIndicator state={autosave.state} />
      </header>

      <div className={styles.jobFields}>
        {FIELDS.map((field) => (
          <label key={field.key} className={styles.textField}>
            <span className={styles.textLabel}>{field.label}</span>
            {field.hint && <span className={styles.textHint}>{field.hint}</span>}
            <textarea
              className={styles.textarea}
              rows={3}
              disabled={!editable}
              value={values[field.key] ?? ''}
              onChange={(event) => update(field.key, event.target.value)}
              onBlur={() => autosave.flush()}
            />
          </label>
        ))}
      </div>
    </article>
  );
}
