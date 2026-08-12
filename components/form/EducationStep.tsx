'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { saveEducation, type FormEducation } from '@/lib/api/form';
import { Button, ErrorNote, Field, TextInput } from '@/components/ui/Ui';
import styles from './Wizard.module.css';

/**
 * The education levels the process asks for. The list and which of them are required come from
 * the server, so this page never hard-codes what "complete" means.
 */
export function EducationStep({
  applicationId,
  education,
  onSaved,
  onBack,
  onNext,
}: {
  applicationId: number;
  education: FormEducation[];
  onSaved: () => void;
  onBack: () => void;
  onNext: () => void;
}) {
  return (
    <section className={styles.step} aria-labelledby="education-title">
      <h1 id="education-title" className={styles.stepTitle}>
        Su formación
      </h1>
      <p className={styles.stepLead}>
        Los niveles marcados como obligatorios hay que llenarlos. El resto, solo si aplica.
      </p>

      <div className={styles.levels}>
        {education.map((level) => (
          <LevelForm
            key={level.educationLevelId}
            applicationId={applicationId}
            level={level}
            onSaved={onSaved}
          />
        ))}
      </div>

      <div className={styles.actions}>
        <Button onClick={onBack}>Atrás</Button>
        <Button variant="primary" className={styles.grow} onClick={onNext}>
          Continuar
        </Button>
      </div>
    </section>
  );
}

function LevelForm({
  applicationId,
  level,
  onSaved,
}: {
  applicationId: number;
  level: FormEducation;
  onSaved: () => void;
}) {
  const [institution, setInstitution] = useState(level.institution ?? '');
  const [programName, setProgramName] = useState(level.programName ?? '');
  const [progress, setProgress] = useState(level.progress ?? '');
  const [failed, setFailed] = useState(false);

  const save = useMutation({
    mutationFn: () =>
      saveEducation(applicationId, {
        educationLevelId: level.educationLevelId,
        institution: institution.trim(),
        programName: programName.trim(),
        progress: progress.trim() || null,
      }),
    onSuccess: onSaved,
    onError: () => setFailed(true),
  });

  const filled = institution.trim() !== '' && programName.trim() !== '';
  const dirty =
    institution !== (level.institution ?? '') ||
    programName !== (level.programName ?? '') ||
    progress !== (level.progress ?? '');

  return (
    <fieldset className={styles.level}>
      <legend className={styles.levelName}>
        {level.levelName}
        {level.required ? (
          <span className={styles.required}>obligatorio</span>
        ) : (
          <span className={styles.optional}>si aplica</span>
        )}
      </legend>

      <Field label="Institución">
        <TextInput
          value={institution}
          onChange={(event) => setInstitution(event.target.value)}
          placeholder="Colegio, universidad…"
          autoComplete="off"
        />
      </Field>

      <Field label="Carrera o programa">
        <TextInput
          value={programName}
          onChange={(event) => setProgramName(event.target.value)}
          placeholder="Bachillerato, Administración de Empresas…"
          autoComplete="off"
        />
      </Field>

      <Field label="Estado" hint="Cerrado, en curso, graduado…">
        <TextInput
          value={progress}
          onChange={(event) => setProgress(event.target.value)}
          autoComplete="off"
        />
      </Field>

      {failed && <ErrorNote>No se pudo guardar este nivel.</ErrorNote>}

      <Button
        onClick={() => {
          setFailed(false);
          save.mutate();
        }}
        disabled={!filled || !dirty}
        loading={save.isPending}
      >
        {save.isSuccess && !dirty ? 'Guardado' : 'Guardar'}
      </Button>
    </fieldset>
  );
}
