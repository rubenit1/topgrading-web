'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { saveEducation, type FormEducation, type SaveEducationBody } from '@/lib/api/form';
import {
  catalogKeys,
  listEducationLevelStatuses,
  listUniversities,
  type EducationLevelStatus,
} from '@/lib/api/catalog';
import { Button, ErrorNote, Field, Select, TextInput } from '@/components/ui/Ui';
import styles from './Wizard.module.css';

/**
 * Diversificado es el único nivel que se cursa en un colegio, y los colegios no tienen catálogo:
 * ahí la institución siempre se escribe a mano. Los niveles universitarios eligen del catálogo o
 * marcan "Otra" y la escriben. El esquema lo exige con un CHECK, así que la pantalla ofrece
 * exactamente lo que la base acepta en vez de dejar que el guardado falle.
 */
const DIVERSIFICADO_LEVEL_ID = 1;

/** Valor centinela del select de universidad. Vacío es "sin elegir"; esto es "no está en la lista". */
const OTHER_UNIVERSITY = 'otra';

/** Cinco años de estudio a la cadencia de cada régimen, igual que chk_education_term_bounds. */
const TERM_MAX: Record<string, number> = { S: 10, T: 20 };

const TERM_LABEL: Record<string, string> = { S: 'Semestre', T: 'Trimestre' };

type LevelDraft = {
  /** Id del catálogo como texto, '' sin elegir, o OTHER_UNIVERSITY. */
  university: string;
  institution: string;
  programName: string;
  statusId: string;
  termRegime: string;
  termNumber: string;
};

function draftFromLevel(level: FormEducation): LevelDraft {
  return {
    university: level.universityId != null ? String(level.universityId) : level.institution ? OTHER_UNIVERSITY : '',
    institution: level.institution ?? '',
    programName: level.programName ?? '',
    statusId: level.educationStatusId != null ? String(level.educationStatusId) : '',
    termRegime: level.termRegime ?? '',
    termNumber: level.termNumber != null ? String(level.termNumber) : '',
  };
}

/** Lo que va al servidor, o null si a esta fila todavía le falta lo mínimo para existir. */
function toBody(level: FormEducation, draft: LevelDraft): SaveEducationBody | null {
  const isSchool = level.educationLevelId === DIVERSIFICADO_LEVEL_ID;
  const programName = draft.programName.trim();
  const institution = draft.institution.trim();

  // El CHECK del esquema no admite una fila sin lugar de estudio ni sin programa.
  const fromCatalogue = !isSchool && draft.university !== '' && draft.university !== OTHER_UNIVERSITY;
  const hasPlace = fromCatalogue || institution !== '';
  if (programName === '' || !hasPlace) return null;

  const statusId = draft.statusId === '' ? null : Number(draft.statusId);
  const withTerm = draft.termRegime !== '' && draft.termNumber !== '';

  return {
    educationLevelId: level.educationLevelId,
    universityId: fromCatalogue ? Number(draft.university) : null,
    institution: fromCatalogue ? null : institution,
    programName,
    educationStatusId: statusId,
    // Van juntos o ninguno: chk_education_term_nullability rechaza uno solo.
    termRegime: withTerm ? draft.termRegime : null,
    termNumber: withTerm ? Number(draft.termNumber) : null,
  };
}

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
  const [drafts, setDrafts] = useState<Record<number, LevelDraft>>(() =>
    Object.fromEntries(education.map((level) => [level.educationLevelId, draftFromLevel(level)])),
  );
  const [failed, setFailed] = useState(false);

  const universities = useQuery({
    queryKey: catalogKeys.universities(),
    queryFn: listUniversities,
    staleTime: Infinity,
  });

  const levelStatuses = useQuery({
    queryKey: catalogKeys.educationLevelStatuses(),
    queryFn: listEducationLevelStatuses,
    staleTime: Infinity,
  });

  /** Estados agrupados por nivel, en el orden del catálogo. */
  const statusesByLevel = useMemo(() => {
    const grouped: Record<number, EducationLevelStatus[]> = {};
    for (const row of levelStatuses.data ?? []) {
      (grouped[row.educationLevelId] ??= []).push(row);
    }
    for (const rows of Object.values(grouped)) rows.sort((a, b) => a.sortOrder - b.sortOrder);
    return grouped;
  }, [levelStatuses.data]);

  const saveAll = useMutation({
    mutationFn: async () => {
      setFailed(false);
      const pending = education
        .map((level) => {
          const draft = drafts[level.educationLevelId];
          return draft ? toBody(level, draft) : null;
        })
        .filter((body): body is SaveEducationBody => body !== null)
        .map((body) => saveEducation(applicationId, body));

      if (pending.length > 0) {
        await Promise.all(pending);
        onSaved();
      }
    },
    onSuccess: onNext,
    onError: () => setFailed(true),
  });

  function updateDraft(levelId: number, patch: Partial<LevelDraft>) {
    setDrafts((prev) => ({ ...prev, [levelId]: { ...prev[levelId], ...patch } }));
  }

  const catalogueFailed = universities.isError || levelStatuses.isError;

  return (
    <section className={styles.step} aria-labelledby="education-title">
      <h1 id="education-title" className={styles.stepTitle}>
        Su formación
      </h1>
      <p className={styles.stepLead}>
        Los niveles marcados como obligatorios hay que llenarlos. El resto, solo si aplica.
      </p>

      {catalogueFailed && (
        <ErrorNote
          onRetry={() => {
            if (universities.isError) universities.refetch();
            if (levelStatuses.isError) levelStatuses.refetch();
          }}
        >
          No se pudo cargar la lista de universidades y estados. Sin ella no se puede completar esta
          sección.
        </ErrorNote>
      )}

      <div className={styles.levels}>
        {education.map((level) => {
          const draft = drafts[level.educationLevelId] ?? draftFromLevel(level);
          const isSchool = level.educationLevelId === DIVERSIFICADO_LEVEL_ID;
          const statuses = statusesByLevel[level.educationLevelId] ?? [];
          const chosenStatus = statuses.find((s) => String(s.educationStatusId) === draft.statusId);
          const showOtherInput = !isSchool && draft.university === OTHER_UNIVERSITY;
          const termMax = TERM_MAX[draft.termRegime] ?? 0;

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

              {isSchool ? (
                <Field label="Colegio o instituto">
                  {(fieldProps) => (
                    <TextInput
                      {...fieldProps}
                      value={draft.institution}
                      onChange={(event) =>
                        updateDraft(level.educationLevelId, { institution: event.target.value })
                      }
                      placeholder="Nombre del establecimiento"
                      autoComplete="off"
                    />
                  )}
                </Field>
              ) : (
                <>
                  <Field label="Universidad">
                    {(fieldProps) => (
                      <Select
                        {...fieldProps}
                        value={draft.university}
                        disabled={universities.isPending}
                        onChange={(event) =>
                          updateDraft(level.educationLevelId, {
                            university: event.target.value,
                            // Cambiar de universidad del catálogo borra lo escrito para "Otra":
                            // dejarlo haría que el guardado mandara las dos cosas.
                            institution: event.target.value === OTHER_UNIVERSITY ? draft.institution : '',
                          })
                        }
                      >
                        <option value="">Elija una universidad</option>
                        {(universities.data ?? []).map((university) => (
                          <option key={university.id} value={String(university.id)}>
                            {university.name}
                          </option>
                        ))}
                        <option value={OTHER_UNIVERSITY}>Otra (no está en la lista)</option>
                      </Select>
                    )}
                  </Field>

                  {showOtherInput && (
                    <Field label="¿Cuál?">
                      {(fieldProps) => (
                        <TextInput
                          {...fieldProps}
                          value={draft.institution}
                          onChange={(event) =>
                            updateDraft(level.educationLevelId, { institution: event.target.value })
                          }
                          placeholder="Nombre de la universidad"
                          autoComplete="off"
                        />
                      )}
                    </Field>
                  )}
                </>
              )}

              <Field label="Carrera o programa">
                {(fieldProps) => (
                  <TextInput
                    {...fieldProps}
                    value={draft.programName}
                    onChange={(event) =>
                      updateDraft(level.educationLevelId, { programName: event.target.value })
                    }
                    placeholder={isSchool ? 'Bachillerato en Ciencias y Letras' : 'Administración de Empresas'}
                    autoComplete="off"
                  />
                )}
              </Field>

              <Field label="Estado" hint="En qué punto está de estos estudios.">
                {(fieldProps) => (
                  <Select
                    {...fieldProps}
                    value={draft.statusId}
                    disabled={levelStatuses.isPending}
                    onChange={(event) => {
                      const next = statuses.find(
                        (s) => String(s.educationStatusId) === event.target.value,
                      );
                      updateDraft(level.educationLevelId, {
                        statusId: event.target.value,
                        // Un estado que ya no pide término no puede arrastrar el anterior: el
                        // esquema rechaza un término sobre "Finalizada".
                        termRegime: next?.needsTerm ? draft.termRegime : '',
                        termNumber: next?.needsTerm ? draft.termNumber : '',
                      });
                    }}
                  >
                    <option value="">Elija una opción</option>
                    {statuses.map((status) => (
                      <option key={status.educationStatusId} value={String(status.educationStatusId)}>
                        {status.statusName}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>

              {chosenStatus?.needsTerm && (
                <div className={styles.termRow}>
                  <Field label="Régimen">
                    {(fieldProps) => (
                      <Select
                        {...fieldProps}
                        value={draft.termRegime}
                        onChange={(event) =>
                          updateDraft(level.educationLevelId, {
                            termRegime: event.target.value,
                            // El máximo cambia con el régimen; un número fuera de rango lo
                            // rechazaría la base, así que se descarta al cambiar.
                            termNumber: '',
                          })
                        }
                      >
                        <option value="">Elija</option>
                        <option value="S">Semestres</option>
                        <option value="T">Trimestres</option>
                      </Select>
                    )}
                  </Field>

                  <Field label={draft.termRegime ? `¿Cuál ${TERM_LABEL[draft.termRegime].toLowerCase()}?` : 'Número'}>
                    {(fieldProps) => (
                      <Select
                        {...fieldProps}
                        value={draft.termNumber}
                        disabled={draft.termRegime === ''}
                        onChange={(event) =>
                          updateDraft(level.educationLevelId, { termNumber: event.target.value })
                        }
                      >
                        <option value="">—</option>
                        {Array.from({ length: termMax }, (_, index) => index + 1).map((number) => (
                          <option key={number} value={String(number)}>
                            {number}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                </div>
              )}
            </fieldset>
          );
        })}
      </div>

      {failed && (
        <ErrorNote>No se pudo guardar la información. Revise su conexión e intente de nuevo.</ErrorNote>
      )}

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
