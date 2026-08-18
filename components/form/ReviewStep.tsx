'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, Plus } from 'lucide-react';
import { submitForm, saveSalaryExpectation, type FormReview } from '@/lib/api/form';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { Button, ErrorNote, Field, TextInput } from '@/components/ui/Ui';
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
  onSaved,
  onAddJob,
  onEditStep,
  onBack,
}: {
  applicationId: number;
  review: FormReview;
  canAddJob: boolean;
  /** Vuelve a leer la revisión. La lista de pendientes y `canSubmit` los decide el servidor. */
  onSaved: () => void;
  onAddJob: () => void;
  onEditStep: (step: Step) => void;
  onBack: () => void;
}) {
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);
  const [salaryInput, setSalaryInput] = useState(() =>
    review.salaryExpectation != null ? String(review.salaryExpectation) : '',
  );

  // Releer después de guardar no es cosmético: la pretensión es uno de los pendientes, y sin
  // refrescar la revisión el botón de enviar se queda deshabilitado contra un `canSubmit` viejo.
  // El candidato escribía su pretensión y no pasaba nada.
  const saveSalary = useMutation({
    mutationFn: (val: number | null) =>
      saveSalaryExpectation(applicationId, { salaryExpectation: val }),
    onSuccess: onSaved,
  });

  const handleSalaryBlur = () => {
    const trimmed = salaryInput.trim();
    const parsed = trimmed === '' ? null : Number(trimmed);
    if (parsed === null || (!isNaN(parsed) && parsed >= 0)) {
      if (parsed !== review.salaryExpectation) {
        saveSalary.mutate(parsed);
      }
    }
  };

  const submit = useMutation({
    mutationFn: async () => {
      const trimmed = salaryInput.trim();
      const parsed = trimmed === '' ? null : Number(trimmed);
      if (parsed !== review.salaryExpectation && (parsed === null || (!isNaN(parsed) && parsed >= 0))) {
        await saveSalaryExpectation(applicationId, { salaryExpectation: parsed });
      }
      return submitForm(applicationId);
    },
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

  // El servidor devuelve una entrada por nivel del catálogo, llena o no. `id` es lo que distingue
  // una fila guardada de un hueco por llenar.
  const filledEducation = review.education.filter((level) => level.id !== null);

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

      <h2 className={styles.summaryTitle}>Fotografía</h2>
      <ul className={styles.summary}>
        <li>
          <button
            type="button"
            className={styles.summaryRow}
            onClick={() => onEditStep({ kind: 'photo' })}
          >
            <span className={styles.summaryMain}>
              {review.hasPhoto ? 'Fotografía adjunta' : 'Sin fotografía (opcional)'}
            </span>
            <span className={styles.summaryAside}>
              {review.hasPhoto
                ? 'Toque para ver o cambiar su fotografía'
                : 'Toque si desea adjuntar una imagen'}
            </span>
          </button>
        </li>
      </ul>

      <h2 className={styles.summaryTitle}>Formación</h2>
      <ul className={styles.summary}>
        {/* El nivel está lleno si tiene fila, no si tiene `institution`: desde V018 una carrera
            universitaria del catálogo deja `institution` en null y guarda `universityName`.
            Filtrar por institution escondía del resumen toda carrera elegida del catálogo. */}
        {filledEducation.map((level) => (
          <li key={level.educationLevelId}>
            <button
              type="button"
              className={styles.summaryRow}
              onClick={() => onEditStep({ kind: 'education' })}
            >
              <span className={styles.summaryMain}>{level.programName}</span>
              <span className={styles.summaryAside}>
                {[level.levelName, level.universityName ?? level.institution, level.statusName]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </button>
          </li>
        ))}
        {filledEducation.length === 0 && (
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

      <h2 className={styles.summaryTitle}>Pretensión salarial</h2>
      <div className={styles.form}>
        <Field
          label="Pretensión mensual estimada"
          hint="En quetzales (GTQ). Su expectativa salarial bruta mensual para esta posición (obligatoria para enviar)."
        >
          <TextInput
            type="number"
            min="0"
            step="100"
            placeholder="Ej. 15000"
            value={salaryInput}
            onChange={(e) => setSalaryInput(e.target.value)}
            onBlur={handleSalaryBlur}
          />
        </Field>
      </div>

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
