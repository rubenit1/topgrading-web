'use client';

import { useMemo, useState } from 'react';
import { saveScores, type CompetencyScore } from '@/lib/api/evaluation';
import { useAutosave } from '@/lib/useAutosave';
import { SaveIndicator } from './SaveIndicator';
import styles from './Evaluation.module.css';

const SCALE = [1, 2, 3, 4, 5];

/**
 * The competency sheet. An Executive profile is 29 of them, so this is the densest surface in
 * the product and the one where speed matters: she scores while she talks.
 *
 * Grouped by category and scored with five buttons per row rather than a dropdown — a dropdown
 * is two interactions and hides the scale, and the scale is what keeps her consistent between
 * the first competency and the twenty-ninth.
 */
export function ScoreSheet({
  applicationId,
  scores,
  editable,
  onSaved,
}: {
  applicationId: number;
  scores: CompetencyScore[];
  editable: boolean;
  onSaved: () => void;
}) {
  const [local, setLocal] = useState<Record<number, number>>(() =>
    Object.fromEntries(
      scores.filter((score) => score.score !== null).map((score) => [score.competencyId, score.score!]),
    ),
  );

  const autosave = useAutosave<Record<number, number>>(async (value) => {
    await saveScores(
      applicationId,
      Object.entries(value).map(([competencyId, score]) => ({
        competencyId: Number(competencyId),
        score,
      })),
    );
    onSaved();
  });

  const byCategory = useMemo(() => {
    const groups = new Map<string, CompetencyScore[]>();
    for (const score of scores) {
      const list = groups.get(score.categoryName) ?? [];
      list.push(score);
      groups.set(score.categoryName, list);
    }
    return [...groups.entries()];
  }, [scores]);

  const scored = Object.keys(local).length;

  function setScore(competencyId: number, score: number) {
    const next = { ...local, [competencyId]: score };
    setLocal(next);
    autosave.schedule(next);
  }

  return (
    <section className={styles.section} aria-labelledby="competencias">
      <div className={styles.sectionHead}>
        <h2 id="competencias" className={styles.sectionTitle}>
          Competencias
        </h2>
        <div className={styles.sectionMeta}>
          <span className={styles.progressText} data-numeric>
            {scored} de {scores.length} calificadas
          </span>
          <SaveIndicator state={autosave.state} />
        </div>
      </div>

      {byCategory.map(([category, list]) => (
        <div key={category} className={styles.group}>
          <h3 className={styles.groupTitle}>{category}</h3>

          <ul className={styles.rows}>
            {list.map((competency) => (
              <li key={competency.competencyId} className={styles.scoreRow}>
                <div className={styles.scoreName}>
                  <span className={styles.scoreNumber} data-numeric>
                    {competency.number}
                  </span>
                  <span>
                    {competency.name}
                    <span className={styles.definition}>{competency.definition}</span>
                  </span>
                </div>

                <fieldset className={styles.scale} disabled={!editable}>
                  <legend className="sr-only">Calificación de {competency.name}</legend>
                  {SCALE.map((value) => {
                    const active = local[competency.competencyId] === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        className={active ? `${styles.scaleButton} ${styles.scaleActive}` : styles.scaleButton}
                        aria-pressed={active}
                        aria-label={`${value} de 5`}
                        disabled={!editable}
                        onClick={() => setScore(competency.competencyId, value)}
                      >
                        {value}
                      </button>
                    );
                  })}
                </fieldset>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
