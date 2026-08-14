'use client';

import React, { useState } from 'react';
import {
  saveInterview,
  saveReferenceCheck,
  type Interview,
  type InterviewBody,
  type ReferenceCheck,
  type SaveReferenceCheckBody,
} from '@/lib/api/evaluation';
import { useAutosave } from '@/lib/useAutosave';
import { ScaleInput, Select, TextInput } from '@/components/ui/Ui';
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

const SUPERVISOR_RATING_OPTIONS = [
  { value: '5', label: '5', hint: '5 · Excelente' },
  { value: '4', label: '4', hint: '4 · Muy bueno' },
  { value: '3', label: '3', hint: '3 · Bueno' },
  { value: '2', label: '2', hint: '2 · Regular' },
  { value: '1', label: '1', hint: '1 · Deficiente' },
  { value: 'I', label: 'I', hint: 'I · Sin información' },
];

/**
 * The CIDS findings and TORC reference verification, one panel per job. This is what the recruiter
 * writes while she talks to the candidate and to their former supervisors, so it autosaves:
 * a conversation does not happen twice.
 */
export function InterviewSection({
  applicationId,
  interviews,
  referenceChecks = [],
  editable,
}: {
  applicationId: number;
  interviews: Interview[];
  referenceChecks?: ReferenceCheck[];
  editable: boolean;
}) {
  const refChecksByJobId = new Map(referenceChecks.map((rc) => [rc.jobId, rc]));

  return (
    <section className={styles.section} aria-labelledby="entrevista">
      <div className={styles.sectionHead}>
        <h2 id="entrevista" className={styles.sectionTitle}>
          Entrevista por empleo y verificación de referencias (TORC)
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
            referenceCheck={refChecksByJobId.get(interview.jobId)}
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
  referenceCheck,
  editable,
}: {
  applicationId: number;
  interview: Interview;
  referenceCheck?: ReferenceCheck;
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

  const [refValues, setRefValues] = useState<SaveReferenceCheckBody>({
    outcomeCode: referenceCheck?.outcomeCode ?? 'P',
    contactedAt: referenceCheck?.contactedAt ?? null,
    verifiedRatingCode: referenceCheck?.verifiedRatingCode ?? null,
    verifiedPosition: referenceCheck?.verifiedPosition ?? null,
    verifiedDatesMatch: referenceCheck?.verifiedDatesMatch ?? null,
    notes: referenceCheck?.notes ?? '',
  });

  const interviewAutosave = useAutosave<InterviewBody>((body) =>
    saveInterview(applicationId, interview.jobId, body),
  );

  const refAutosave = useAutosave<SaveReferenceCheckBody>((body) =>
    saveReferenceCheck(applicationId, interview.jobId, body),
  );

  function update(key: keyof InterviewBody, value: string) {
    const next = { ...values, [key]: value };
    setValues(next);
    interviewAutosave.schedule(next);
  }

  function updateRef(patch: Partial<SaveReferenceCheckBody>) {
    const next = { ...refValues, ...patch };
    // If outcome is not 'C' (Contactado), ensure verifiedRatingCode is null per DB constraint
    if (next.outcomeCode !== 'C') {
      next.verifiedRatingCode = null;
    }
    setRefValues(next);
    refAutosave.schedule(next);
  }

  const declaredRating = referenceCheck?.declaredRatingCode;
  const verifiedRating = refValues.verifiedRatingCode;
  const hasDiscrepancy =
    refValues.outcomeCode === 'C' &&
    verifiedRating !== null &&
    declaredRating !== undefined &&
    verifiedRating !== declaredRating;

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
        <SaveIndicator state={interviewAutosave.state} />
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
              onBlur={() => interviewAutosave.flush()}
            />
          </label>
        ))}
      </div>

      <div className={styles.torcSection}>
        <div className={styles.torcHead}>
          <h4 className={styles.torcTitle}>Llamada de referencia (TORC)</h4>
          <SaveIndicator state={refAutosave.state} />
        </div>

        <div className={styles.torcDeclared}>
          <span>
            Jefe declarado:{' '}
            <strong>{referenceCheck?.declaredSupervisorName || interview.supervisorName}</strong>
            {referenceCheck?.declaredSupervisorTitle && ` (${referenceCheck.declaredSupervisorTitle})`}
          </span>
          {referenceCheck?.declaredSupervisorPhone && (
            <span>· Tel: <strong>{referenceCheck.declaredSupervisorPhone}</strong></span>
          )}
          {referenceCheck?.declaredSupervisorEmail && (
            <span>· Email: <strong>{referenceCheck.declaredSupervisorEmail}</strong></span>
          )}
          <span>
            · Calificación declarada:{' '}
            <span
              className={styles.torcDeclaredBadge}
              style={{
                background: referenceCheck?.declaredRatingColorHex || 'var(--border-strong)',
                color: '#fff',
              }}
            >
              {referenceCheck?.declaredRatingCode ?? '—'}
            </span>
            {referenceCheck?.declaredRatingLabel && ` · ${referenceCheck.declaredRatingLabel}`}
          </span>
        </div>

        <div className={styles.torcGrid}>
          <label className={styles.textField}>
            <span className={styles.textLabel}>Resultado de la llamada</span>
            <Select
              disabled={!editable}
              value={refValues.outcomeCode}
              onChange={(e) => updateRef({ outcomeCode: e.target.value })}
            >
              <option value="P">Pendiente</option>
              <option value="C">Contactado</option>
              <option value="N">No contactado</option>
              <option value="R">Se negó a dar referencia</option>
            </Select>
          </label>

          {refValues.outcomeCode === 'C' && (
            <>
              <div className={styles.textField}>
                <span className={styles.textLabel}>Calificación verificada</span>
                <ScaleInput<string>
                  label="Calificación otorgada por el supervisor"
                  options={SUPERVISOR_RATING_OPTIONS}
                  value={refValues.verifiedRatingCode ?? null}
                  disabled={!editable}
                  onChange={(val) => updateRef({ verifiedRatingCode: val })}
                />
              </div>

              <label className={styles.textField}>
                <span className={styles.textLabel}>Puesto verificado</span>
                <TextInput
                  disabled={!editable}
                  value={refValues.verifiedPosition ?? ''}
                  placeholder="Puesto confirmado por la empresa"
                  onChange={(e) => updateRef({ verifiedPosition: e.target.value })}
                  onBlur={() => refAutosave.flush()}
                />
              </label>

              <label className={styles.textField}>
                <span className={styles.textLabel}>¿Coinciden las fechas?</span>
                <Select
                  disabled={!editable}
                  value={
                    refValues.verifiedDatesMatch === null
                      ? ''
                      : refValues.verifiedDatesMatch
                        ? 'true'
                        : 'false'
                  }
                  onChange={(e) =>
                    updateRef({
                      verifiedDatesMatch:
                        e.target.value === '' ? null : e.target.value === 'true',
                    })
                  }
                >
                  <option value="">Sin verificar</option>
                  <option value="true">Sí coinciden</option>
                  <option value="false">Discrepan</option>
                </Select>
              </label>
            </>
          )}
        </div>

        <label className={styles.textField}>
          <span className={styles.textLabel}>Notas de la llamada de referencia</span>
          <textarea
            className={styles.textarea}
            rows={2}
            disabled={!editable}
            placeholder="Comentarios, tono del supervisor, detalles confirmados o motivos señalados..."
            value={refValues.notes ?? ''}
            onChange={(e) => updateRef({ notes: e.target.value })}
            onBlur={() => refAutosave.flush()}
          />
        </label>

        {hasDiscrepancy && (
          <div className={styles.discrepancyBox}>
            <strong>Discrepancia en calificación:</strong> El candidato declaró {declaredRating} ({referenceCheck?.declaredRatingLabel}), pero la referencia otorgó {verifiedRating}.
          </div>
        )}
      </div>
    </article>
  );
}
