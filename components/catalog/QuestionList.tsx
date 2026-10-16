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
  /** Lo último que quedó guardado en el servidor. */
  const persisted = useRef(text);
  /** Lo que va en camino, o null si no hay envío en curso. Nunca hay dos a la vez. */
  const inFlight = useRef<string | null>(null);
  /** Lo que la Admin quiere guardado y todavía no salió, o null si no hay nada pendiente. */
  const wanted = useRef<string | null>(null);
  /** Dada de baja (o en camino de serlo): no sale nada y las respuestas se ignoran. */
  const removed = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>(unsavedText !== undefined ? 'failed' : 'idle');

  /**
   * Un solo modelo: se guarda al salir del campo (o con Enter). Los envíos van de a uno: con dos
   * PUT en carrera el servidor podía quedarse con el viejo mientras la pantalla decía "Guardado"
   * con el nuevo.
   *
   * Dos piezas y nada más: `pump` decide si sale algo, y `finish` se ejecuta al volver cualquier
   * envío, libera el turno siempre (antes de cualquier otra cosa) y vuelve a llamar a `pump`.
   * Lo pendiente vive en un solo lugar, `wanted`.
   *
   * Sin useMutation a propósito: la respuesta puede llegar con la fila ya cerrada, y el aviso de
   * falla tiene que llegarle igual a la fila, que sigue montada.
   */
  function pump() {
    if (removed.current || inFlight.current !== null) return;

    const next = wanted.current;
    wanted.current = null;
    if (next === null || next === persisted.current) {
      // Nada que mandar: si quedó "Guardando…" de un envío ignorado, se apaga.
      setSaveState((state) => (state === 'saving' ? 'idle' : state));
      return;
    }

    inFlight.current = next;
    setSaveState('saving');
    updateQuestion(id, next).then(
      () => finish(next, true),
      () => finish(next, false),
    );
  }

  function finish(sent: string, ok: boolean) {
    inFlight.current = null;
    if (removed.current) return;

    if (!ok) {
      // Lo que se pierde es lo más nuevo: lo pendiente, o lo que acaba de fallar.
      const lost = wanted.current ?? sent;
      wanted.current = null;
      // Si mientras tanto volvió al texto guardado, no se perdió nada: el servidor ya lo tiene.
      if (lost === persisted.current) {
        setSaveState('idle');
        onSaved?.(id);
        return;
      }
      setSaveState('failed');
      onSaveFailed?.(id, { text: lost, position });
      return;
    }

    persisted.current = sent;
    onSaved?.(id);
    if (wanted.current !== null && wanted.current !== sent) {
      pump();
      return;
    }
    wanted.current = null;
    // "Guardado" sólo si lo que está en el campo es lo último que quedó guardado.
    setSaveState(current.current.trim() === sent ? 'saved' : 'idle');
    onChanged();
  }

  const remove = useMutation({
    mutationFn: () => deactivateQuestion(id),
    onMutate: () => {
      // Nada de lo pendiente tiene sentido para una pregunta dada de baja, y una falla tardía
      // mostraría un "No se guardó" sobre algo que ya no existe.
      removed.current = true;
      wanted.current = null;
    },
    onSuccess: () => {
      setError(null);
      onSaved?.(id);
      onChanged();
    },
    onError: () => {
      removed.current = false;
      setError('No se pudo dar de baja la pregunta.');
      // La respuesta de lo que iba en camino se ignoró: lo que está en el campo vuelve a salir.
      const shown = current.current.trim();
      wanted.current = shown === '' ? null : shown;
      pump();
    },
  });

  function commit() {
    const next = value.trim();
    // Vaciar el campo no borra la pregunta: para eso está la X. Vuelve a lo que va en camino o a
    // lo último guardado, y lo pendiente se descarta.
    if (next === '') {
      const restore = inFlight.current ?? persisted.current;
      wanted.current = null;
      setValue(restore);
      current.current = restore;
      if (inFlight.current === null) {
        setSaveState('idle');
        onSaved?.(id);
      }
      return;
    }

    // Volver al texto guardado también descarta lo pendiente, y con eso el aviso de la fila.
    if (inFlight.current === null && next === persisted.current) {
      wanted.current = null;
      setSaveState('idle');
      onSaved?.(id);
      return;
    }

    wanted.current = next;
    pump();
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
