'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { saveEducation, type FormEducation } from '@/lib/api/form';
import { Button, ErrorNote, Field, TextInput } from '@/components/ui/Ui';
import styles from './Wizard.module.css';

type LevelDraft = {
  institution: string;
  programName: string;
  progress: string;
};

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
  const [drafts, setDrafts] = useState<Record<number, LevelDraft>>(() => {
    const initial: Record<number, LevelDraft> = {};
    for (const level of education) {
      initial[level.educationLevelId] = {
        institution: level.institution ?? '',
        programName: level.programName ?? '',
        progress: level.progress ?? '',
      };
    }
    return initial;
  });

  const [failed, setFailed] = useState(false);

  const saveAll = useMutation({
    mutationFn: async () => {
      setFailed(false);
      const promises: Promise<unknown>[] = [];

      for (const level of education) {
        const draft = drafts[level.educationLevelId];
        if (!draft) continue;

        const dirty =
          draft.institution.trim() !== (level.institution ?? '') ||
          draft.programName.trim() !== (level.programName ?? '') ||
          draft.progress.trim() !== (level.progress ?? '');

        const filled = draft.institution.trim() !== '' && draft.programName.trim() !== '';

        if (dirty && filled) {
          promises.push(
            saveEducation(applicationId, {
              educationLevelId: level.educationLevelId,
              institution: draft.institution.trim(),
              programName: draft.programName.trim(),
              progress: draft.progress.trim() || null,
            }),
          );
        }
      }

      if (promises.length > 0) {
        await Promise.all(promises);
        onSaved();
      }
    },
    onSuccess: onNext,
    onError: () => setFailed(true),
  });

  const updateDraft = (levelId: number, field: keyof LevelDraft, value: string) => {
    setDrafts((prev) => ({
      ...prev,
      [levelId]: {
        ...prev[levelId],
        [field]: value,
      },
    }));
  };

  return (
    <section className={styles.step} aria-labelledby="education-title">
      <h1 id="education-title" className={styles.stepTitle}>
        Su formación
      </h1>
      <p className={styles.stepLead}>
        Los niveles marcados como obligatorios hay que llenarlos. El resto, solo si aplica.
      </p>

      <div className={styles.levels}>
        {education.map((level) => {
          const draft = drafts[level.educationLevelId] ?? {
            institution: '',
            programName: '',
            progress: '',
          };

          return (
            <fieldset key={level.educationLevelId} className={styles.level}>
              <legend className={styles.levelName}>
                {level.levelName}
                {level.required ? (
                  <span className={styles.required}>obligatorio</span>
                ) : (
                  <span className={styles.optional}>si aplica</span>
                )}
              </legend>

              <Field label="Institución">
                {(fieldProps) => (
                  <TextInput
                    {...fieldProps}
                    value={draft.institution}
                    onChange={(event) =>
                      updateDraft(level.educationLevelId, 'institution', event.target.value)
                    }
                    placeholder="Colegio, universidad…"
                    autoComplete="off"
                  />
                )}
              </Field>

              <Field label="Carrera o programa">
                {(fieldProps) => (
                  <TextInput
                    {...fieldProps}
                    value={draft.programName}
                    onChange={(event) =>
                      updateDraft(level.educationLevelId, 'programName', event.target.value)
                    }
                    placeholder="Bachillerato, Administración de Empresas…"
                    autoComplete="off"
                  />
                )}
              </Field>

              <Field label="Estado" hint="Cerrado, en curso, graduado…">
                {(fieldProps) => (
                  <TextInput
                    {...fieldProps}
                    value={draft.progress}
                    onChange={(event) =>
                      updateDraft(level.educationLevelId, 'progress', event.target.value)
                    }
                    autoComplete="off"
                  />
                )}
              </Field>
            </fieldset>
          );
        })}
      </div>

      {failed && <ErrorNote>No se pudo guardar la información. Revise su conexión e intente de nuevo.</ErrorNote>}

      <div className={styles.actions}>
        <Button type="button" onClick={onBack}>
          Atrás
        </Button>
        <Button
          type="button"
          variant="primary"
          className={styles.grow}
          loading={saveAll.isPending}
          onClick={() => saveAll.mutate()}
        >
          Continuar
        </Button>
      </div>
    </section>
  );
}
