'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { decide, saveExam, type EvaluationSummary } from '@/lib/api/evaluation';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { useAutosave } from '@/lib/useAutosave';
import { Button, ErrorNote, Field, InlineConfirm, TextInput } from '@/components/ui/Ui';
import { SaveIndicator } from './SaveIndicator';
import styles from './Evaluation.module.css';

const MIN_REASON = 20;

/**
 * The exam mark and the decision that closes the process.
 *
 * The written reason is required by the platform, not by a validator's habit: this system never
 * labels anyone A/B/C, so this paragraph is the only record of why a person was hired or turned
 * down. Six months later it is the only thing anyone can go back to.
 */
export function DecisionPanel({
  applicationId,
  summary,
  editable,
  onChanged,
}: {
  applicationId: number;
  summary: EvaluationSummary;
  editable: boolean;
  onChanged: () => void;
}) {
  const [exam, setExam] = useState(summary.examScore?.toString() ?? '');
  const [accepted, setAccepted] = useState<boolean | null>(null);
  const [reason, setReason] = useState('');
  const [failure, setFailure] = useState<string | null>(null);

  const examSave = useAutosave<string>(async (value) => {
    const parsed = value.trim() === '' ? null : Number(value);
    await saveExam(applicationId, parsed);
    onChanged();
  });

  const close = useMutation({
    mutationFn: () => decide(applicationId, accepted!, reason.trim()),
    onSuccess: onChanged,
    onError: (error) => {
      if (error instanceof ApiError && error.is(ErrorCode.decisionClosed)) {
        setFailure('Este proceso ya tiene una decisión registrada.');
        onChanged();
        return;
      }
      setFailure('No se pudo registrar la decisión. Intentá de nuevo.');
    },
  });

  const examInvalid = exam.trim() !== '' && (Number.isNaN(Number(exam)) || Number(exam) < 0 || Number(exam) > 100);
  const reasonTooShort = reason.trim().length < MIN_REASON;

  if (summary.decidedAt) return <ClosedDecision summary={summary} />;

  return (
    <section className={styles.section} aria-labelledby="decision">
      <div className={styles.sectionHead}>
        <h2 id="decision" className={styles.sectionTitle}>
          Examen y decisión
        </h2>
        <SaveIndicator state={examSave.state} />
      </div>

      <div className={styles.examRow}>
        <Field
          label="Nota del examen"
          hint="De 0 a 100. Opcional."
          error={examInvalid ? 'Debe estar entre 0 y 100.' : undefined}
        >
          <TextInput
            inputMode="numeric"
            value={exam}
            disabled={!editable}
            onChange={(event) => {
              setExam(event.target.value);
              if (!Number.isNaN(Number(event.target.value))) examSave.schedule(event.target.value);
            }}
            onBlur={() => examSave.flush()}
            className={styles.examInput}
          />
        </Field>
      </div>

      <div className={styles.decision}>
        <p className={styles.decisionLead}>
          Cerrar el proceso es definitivo: después no se puede modificar nada de la evaluación.
        </p>

        <div className={styles.decisionChoice} role="radiogroup" aria-label="Decisión del proceso">
          <button
            type="button"
            role="radio"
            className={accepted === true ? `${styles.choiceBig} ${styles.choiceAccept}` : styles.choiceBig}
            aria-checked={accepted === true}
            tabIndex={accepted === true || accepted === null ? 0 : -1}
            disabled={!editable}
            onClick={() => setAccepted(true)}
          >
            Aceptar candidato
          </button>
          <button
            type="button"
            role="radio"
            className={accepted === false ? `${styles.choiceBig} ${styles.choiceReject}` : styles.choiceBig}
            aria-checked={accepted === false}
            tabIndex={accepted === false ? 0 : -1}
            disabled={!editable}
            onClick={() => setAccepted(false)}
          >
            No continuar
          </button>
        </div>

        <label className={styles.textField}>
          <span className={styles.textLabel}>Razón de la decisión</span>
          <span className={styles.textHint}>
            Es el único registro de por qué se decidió así. Escribilo pensando en quien lo lea dentro
            de seis meses.
          </span>
          <textarea
            className={styles.textarea}
            rows={4}
            disabled={!editable || accepted === null}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>

        {failure && <ErrorNote>{failure}</ErrorNote>}

        <InlineConfirm
          trigger={(openConfirm) => (
            <Button
              variant="primary"
              disabled={!editable || accepted === null || reasonTooShort}
              onClick={openConfirm}
            >
              Cerrar el proceso
            </Button>
          )}
          consequence="Cerrar el proceso es definitivo e irreversible: después no se puede modificar nada de la evaluación ni de la decisión."
          confirmLabel="Confirmar y cerrar el proceso"
          pending={close.isPending}
          onConfirm={() => {
            setFailure(null);
            close.mutate();
          }}
        />

        {accepted !== null && reasonTooShort && (
          <p className={styles.textHint}>
            Escribí la razón para poder cerrar. Una frase completa, no una palabra.
          </p>
        )}
      </div>
    </section>
  );
}

function ClosedDecision({ summary }: { summary: EvaluationSummary }) {
  const accepted = summary.statusCode === 'ACCEPTED';

  return (
    <section className={styles.section} aria-labelledby="decision">
      <div className={styles.sectionHead}>
        <h2 id="decision" className={styles.sectionTitle}>
          Decisión
        </h2>
      </div>

      <div className={styles.closed}>
        <p className={styles.closedVerdict}>
          {accepted ? 'Candidato aceptado' : 'No continúa en el proceso'}
        </p>
        <blockquote className={styles.closedReason}>{summary.decisionReason}</blockquote>
        <p className={styles.closedMeta}>
          Registrada por {summary.decidedByName ?? 'la reclutadora'}
          {summary.decidedAt && ` · ${new Date(summary.decidedAt).toLocaleDateString('es-GT')}`}
        </p>
      </div>
    </section>
  );
}
