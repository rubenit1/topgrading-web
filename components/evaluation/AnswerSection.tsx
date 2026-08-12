'use client';

import { useState } from 'react';
import { useAutosave } from '@/lib/useAutosave';
import { SaveIndicator } from './SaveIndicator';
import styles from './Evaluation.module.css';

type Answer = { questionId: number; questionText: string; group?: string; answerText: string | null };

/**
 * Free-text answers, whether they belong to a competency or to the vacancy's own culture
 * questions. Both shapes are the same list of question and answer, so they share one component
 * rather than two that drift apart.
 */
export function AnswerSection({
  id,
  title,
  emptyNote,
  answers,
  editable,
  save,
}: {
  id: string;
  title: string;
  emptyNote: string;
  answers: Answer[];
  editable: boolean;
  save: (answers: { questionId: number; answerText: string }[]) => Promise<unknown>;
}) {
  const [local, setLocal] = useState<Record<number, string>>(() =>
    Object.fromEntries(answers.map((answer) => [answer.questionId, answer.answerText ?? ''])),
  );

  const autosave = useAutosave<Record<number, string>>((value) =>
    save(
      Object.entries(value)
        // An empty box is an unanswered question, not an answer of "": sending it would store a
        // blank row and make the question look attended to.
        .filter(([, text]) => text.trim() !== '')
        .map(([questionId, answerText]) => ({ questionId: Number(questionId), answerText })),
    ),
  );

  function update(questionId: number, text: string) {
    const next = { ...local, [questionId]: text };
    setLocal(next);
    autosave.schedule(next);
  }

  const groups = answers.reduce<Map<string, Answer[]>>((map, answer) => {
    const key = answer.group ?? '';
    map.set(key, [...(map.get(key) ?? []), answer]);
    return map;
  }, new Map());

  return (
    <section className={styles.section} aria-labelledby={id}>
      <div className={styles.sectionHead}>
        <h2 id={id} className={styles.sectionTitle}>
          {title}
        </h2>
        <SaveIndicator state={autosave.state} />
      </div>

      {answers.length === 0 && <p className={styles.empty}>{emptyNote}</p>}

      {[...groups.entries()].map(([group, list]) => (
        <div key={group} className={styles.group}>
          {group && <h3 className={styles.groupTitle}>{group}</h3>}

          <div className={styles.jobFields}>
            {list.map((answer) => (
              <label key={answer.questionId} className={styles.textField}>
                <span className={styles.textLabel}>{answer.questionText}</span>
                <textarea
                  className={styles.textarea}
                  rows={3}
                  disabled={!editable}
                  value={local[answer.questionId] ?? ''}
                  onChange={(event) => update(answer.questionId, event.target.value)}
                  onBlur={() => autosave.flush()}
                />
              </label>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
