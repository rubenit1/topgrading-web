'use client';

import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import {
  addQuestion,
  catalogKeys,
  deactivateQuestion,
  getQuestions,
  updateQuestion,
} from '@/lib/api/catalog';
import { Button, ErrorNote, InlineConfirm, SaveIndicator, TextInput } from '@/components/ui/Ui';
import type { SaveState } from '@/lib/useAutosave';
import styles from './Catalog.module.css';

/**
 * The interview questions of one competency. These are the whole point of the catalogue: without
 * them the evaluation screen has a competency to score and nothing to ask about it, which is the
 * state the seed ships in today.
 */
/** Un cambio a una pregunta que no llegó al servidor, con su número de orden en la lista. */
export type UnsavedEdit = { text: string; position: number };

export function QuestionList({
  competencyId,
  unsaved,
  onSaveFailed,
  onSaved,
}: {
  competencyId: number;
  /** Lo que no se guardó la vez anterior: al reabrir la fila cada pregunta arranca con eso. */
  unsaved?: ReadonlyMap<number, UnsavedEdit>;
  /** Recibe el texto que no se pudo guardar. Lo muestra quien sigue montado si se cierra la fila. */
  onSaveFailed?: (questionId: number, edit: UnsavedEdit) => void;
  onSaved?: (questionId: number) => void;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState('');
  const [failed, setFailed] = useState(false);

  const questions = useQuery({
    queryKey: catalogKeys.questions(competencyId),
    queryFn: () => getQuestions(competencyId),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: catalogKeys.questions(competencyId) });
    // The count lives on the competency row above, so it has to be refetched too.
    queryClient.invalidateQueries({ queryKey: ['competency'] });
  };

  const add = useMutation({
    mutationFn: () => addQuestion(competencyId, draft.trim()),
    onSuccess: () => {
      setDraft('');
      refresh();
    },
    onError: () => setFailed(true),
  });

  return (
    <div className={styles.questions}>
      {questions.isPending && <p className={styles.loading}>Cargando preguntas…</p>}

      {questions.data?.length === 0 && (
        <p className={styles.noQuestions}>
          Esta competencia todavía no tiene preguntas. Sin ellas, la reclutadora puede calificarla
          pero no tiene qué preguntar para sustentar la nota.
        </p>
      )}

      <ul className={styles.questionList}>
        {questions.data?.map((question, index) => (
          <QuestionRow
            key={question.id}
            position={index + 1}
            unsavedText={unsaved?.get(question.id)?.text}
            id={question.id}
            text={question.questionText}
            onChanged={refresh}
            onSaveFailed={onSaveFailed}
            onSaved={onSaved}
          />
        ))}
      </ul>

      <form method="post"
        className={styles.addRow}
        onSubmit={(event) => {
          event.preventDefault();
          setFailed(false);
          if (draft.trim()) add.mutate();
        }}
      >
        <TextInput
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Ej.: Cuénteme de una ocasión en la que defendió una decisión impopular."
          aria-label="Nueva pregunta"
        />
        <Button type="submit" disabled={draft.trim() === ''} loading={add.isPending}>
          <Plus size={16} aria-hidden />
          Agregar
        </Button>
      </form>

      {failed && <ErrorNote>No se pudo agregar la pregunta.</ErrorNote>}
    </div>
  );
}

/**
 * Las mismas preguntas, para quien sólo puede leerlas. Sin un solo control de escritura: la
 * reclutadora tiene CATALOG_READ pero no CATALOG_MANAGE, y un botón que responde 403 es peor que
 * no tener botón.
 */
export function QuestionReadList({ competencyId }: { competencyId: number }) {
  const questions = useQuery({
    queryKey: catalogKeys.questions(competencyId),
    queryFn: () => getQuestions(competencyId),
  });

  return (
    <div className={styles.questions}>
      {questions.isPending && <p className={styles.loading}>Cargando preguntas…</p>}

      {questions.isError && (
        <ErrorNote onRetry={() => questions.refetch()}>No se pudieron cargar las preguntas.</ErrorNote>
      )}

      {questions.data?.length === 0 && (
        <p className={styles.noQuestions}>
          Esta competencia todavía no tiene preguntas de entrevista cargadas.
        </p>
      )}

      {questions.data && questions.data.length > 0 && (
        <ol className={styles.readList} aria-label="Preguntas de entrevista">
          {questions.data.map((question) => (
            <li key={question.id}>{question.questionText}</li>
          ))}
        </ol>
      )}
    </div>
  );
}

function QuestionRow({
  id,
  position,
  text,
  unsavedText,
  onChanged,
  onSaveFailed,
  onSaved,
}: {
  id: number;
  position: number;
  text: string;
  /** Si hay un cambio que no se guardó, el campo arranca con él y no con el texto viejo. */
  unsavedText?: string;
  onChanged: () => void;
  onSaveFailed?: (questionId: number, edit: UnsavedEdit) => void;
  onSaved?: (questionId: number) => void;
}) {
  const [value, setValue] = useState(unsavedText ?? text);
  /** El valor de ahora, para saber al volver la respuesta si se siguió escribiendo. */
  const current = useRef(unsavedText ?? text);
  /** Dada de baja: lo que estaba en fila no sale y las respuestas tardías se ignoran. */
  const removed = useRef(false);
  /** Lo último que quedó guardado en el servidor. */
  const persisted = useRef(text);
  /** Lo que va en camino, o null si no hay envío en curso. */
  const inFlight = useRef<string | null>(null);
  /** Lo que se escribió mientras otro envío iba en camino: sale cuando ese termina. */
  const queued = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>(unsavedText !== undefined ? 'failed' : 'idle');

  /**
   * Un solo modelo: se guarda al salir del campo (o con Enter), como el resto de lo que se edita
   * en línea. Los envíos van en fila, nunca dos a la vez: con dos PUT en carrera el servidor podía
   * quedarse con el viejo mientras la pantalla decía "Guardado" con el nuevo.
   *
   * Sin useMutation a propósito: la respuesta puede llegar con la fila ya cerrada, y el aviso de
   * falla tiene que llegarle igual a la fila, que sigue montada.
   */
  function send(next: string) {
    if (removed.current) return;
    inFlight.current = next;
    setSaveState('saving');

    updateQuestion(id, next).then(
      () => {
        if (removed.current) return;
        persisted.current = next;
        inFlight.current = null;
        onSaved?.(id);

        const waiting = queued.current;
        queued.current = null;
        if (waiting !== null && waiting !== next) {
          send(waiting);
          return;
        }

        // "Guardado" sólo si lo que está en el campo es lo último que quedó guardado.
        setSaveState(current.current.trim() === next ? 'saved' : 'idle');
        onChanged();
      },
      () => {
        if (removed.current) return;
        inFlight.current = null;
        // Lo que se pierde es lo más nuevo: lo que esperaba en fila, o lo que acaba de fallar.
        const lost = queued.current ?? next;
        queued.current = null;
        setSaveState('failed');
        onSaveFailed?.(id, { text: lost, position });
      },
    );
  }

  const remove = useMutation({
    mutationFn: () => deactivateQuestion(id),
    onMutate: () => {
      // Nada de lo que estaba en fila tiene sentido para una pregunta dada de baja, y una falla
      // tardía mostraría un "No se guardó" sobre algo que ya no existe.
      removed.current = true;
      queued.current = null;
    },
    onSuccess: () => {
      setError(null);
      onSaved?.(id);
      onChanged();
    },
    onError: () => {
      removed.current = false;
      setError('No se pudo dar de baja la pregunta.');
    },
  });

  function commit() {
    const next = value.trim();
    // Vaciar el campo no borra la pregunta: para eso está la X. Vuelve al texto guardado.
    if (next === '') {
      // Vuelve a lo que va en camino o a lo último guardado, y lo que esperaba en fila no sale.
      const restore = inFlight.current ?? persisted.current;
      queued.current = null;
      setValue(restore);
      current.current = restore;
      return;
    }
    if (inFlight.current !== null) {
      // Si vuelve al texto que va en camino, al terminar no se reenvía (ver send).
      queued.current = next;
      return;
    }
    if (next === persisted.current) return;
    send(next);
  }

  return (
    <li className={styles.questionRow}>
      <TextInput
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          current.current = event.target.value;
          if (inFlight.current === null) setSaveState('idle');
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
        aria-label="Texto de la pregunta"
      />
      <SaveIndicator state={saveState} />
      <InlineConfirm
        trigger={(openConfirm) => (
          <Button
            variant="ghost"
            onClick={openConfirm}
            title="Dar de baja esta pregunta"
            aria-label="Dar de baja esta pregunta"
          >
            <X size={16} aria-hidden />
          </Button>
        )}
        consequence="Dar de baja esta pregunta la quitará del catálogo para futuras vacantes."
        confirmLabel="Dar de baja"
        pending={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
      {error && <ErrorNote>{error}</ErrorNote>}
    </li>
  );
}
