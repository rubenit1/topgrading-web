'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, Plus } from 'lucide-react';
import { submitForm, type FormReview } from '@/lib/api/form';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { Button, ErrorNote } from '@/components/ui/Ui';
import type { Step } from './WizardShell';
import styles from './Wizard.module.css';

/**
 * The last look before it becomes final. What is missing comes from the server, listed here
 * rather than discovered after pressing the button — and the button says what it does, because
 * after this the form cannot be changed.
 */
export function ReviewStep({
  applicationId,
  review,
  canAddJob,
  onAddJob,
  onEditStep,
  onBack,
}: {
  applicationId: number;
  review: FormReview;
  canAddJob: boolean;
  onAddJob: () => void;
  onEditStep: (step: Step) => void;
  onBack: () => void;
}) {
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);

  const submit = useMutation({
    mutationFn: () => submitForm(applicationId),
    onSuccess: () => router.replace('/formulario'),
    onError: (error) => {
      if (error instanceof ApiError && error.is(ErrorCode.applicationFrozen)) {
        // Already sent — a double tap, or a second tab. Nothing went wrong.
        router.replace('/formulario');
        return;
      }
      setFailure('No se pudo enviar. Revise su conexión e intente de nuevo.');
    },
  });

  return (
    <section className={styles.step} aria-labelledby="review-title">
      <h1 id="review-title" className={styles.stepTitle}>
        Revise antes de enviar
      </h1>
      <p className={styles.stepLead}>
        Después de enviar no podrá modificar nada. Tóquelo para corregir lo que haga falta.
      </p>

      {review.blockers.length > 0 && (
        <div className={styles.blockers}>
          <p className={styles.blockersTitle}>
            <AlertCircle size={18} aria-hidden /> Falta esto para poder enviar
          </p>
          <ul>
            {review.blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        </div>
      )}

      <h2 className={styles.summaryTitle}>Formación</h2>
      <ul className={styles.summary}>
        {review.education
          .filter((level) => level.institution)
          .map((level) => (
            <li key={level.educationLevelId}>
              <button
                type="button"
                className={styles.summaryRow}
                onClick={() => onEditStep({ kind: 'education' })}
              >
                <span className={styles.summaryMain}>{level.programName}</span>
                <span className={styles.summaryAside}>
                  {level.levelName} · {level.institution}
                </span>
              </button>
            </li>
          ))}
        {review.education.every((level) => !level.institution) && (
          <li className={styles.summaryEmpty}>Todavía no ha registrado su formación.</li>
        )}
      </ul>

      <h2 className={styles.summaryTitle}>Empleos</h2>
      <ul className={styles.summary}>
        {review.jobs.map((job) => (
          <li key={job.sortOrder}>
            <button
              type="button"
              className={styles.summaryRow}
              onClick={() => onEditStep({ kind: 'job', sortOrder: job.sortOrder })}
            >
              <span className={styles.summaryMain}>
                {job.positionName} · {job.companyName}
              </span>
              <span className={styles.summaryAside}>
                {job.startDate.slice(0, 7)} — {job.endDate ? job.endDate.slice(0, 7) : 'actual'}
              </span>
            </button>
          </li>
        ))}
        {review.jobs.length === 0 && (
          <li className={styles.summaryEmpty}>Todavía no ha registrado ningún empleo.</li>
        )}
      </ul>

      {canAddJob && (
        <Button onClick={onAddJob} className={styles.addJob}>
          <Plus size={16} aria-hidden />
          Agregar otro empleo
        </Button>
      )}

      {failure && <ErrorNote>{failure}</ErrorNote>}

      <div className={styles.actions}>
        <Button type="button" onClick={onBack}>
          Atrás
        </Button>
        <Button
          variant="primary"
          className={styles.grow}
          disabled={!review.canSubmit}
          loading={submit.isPending}
          onClick={() => submit.mutate()}
        >
          Enviar mi historial
        </Button>
      </div>

      {!review.canSubmit && (
        <p className={styles.stepNote}>
          El botón se habilita cuando no quede nada pendiente de la lista de arriba.
        </p>
      )}
    </section>
  );
}
