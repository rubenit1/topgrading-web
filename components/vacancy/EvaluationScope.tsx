'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ChevronDown, Search } from 'lucide-react';
import {
  getCultureQuestions,
  getVacancyCompetencies,
  setCultureQuestions,
  setVacancyCompetencies,
  vacancyKeys,
} from '@/lib/api/vacancy';
import { catalogKeys, listCompetencies, type Competency } from '@/lib/api/catalog';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { Button, ErrorNote, TextInput } from '@/components/ui/Ui';
import styles from './EvaluationScope.module.css';

/** The Snapshot layout has room for three, and that is where the cap comes from. */
const MAX_CULTURE_QUESTIONS = 3;

/** The server refuses anything longer. */
const MAX_QUESTION_LENGTH = 500;

/**
 * What a vacancy evaluates: its competencies and its culture questions.
 *
 * Both were copied from the position template when the process opened and are independent from it
 * since — editing here never rewrites the template, and that is the one thing about this model
 * nobody had ever told the recruiter.
 *
 * Two separate saves on purpose: they are two endpoints, and a single button that fires both can
 * fail halfway and leave nobody knowing which half landed.
 */
export function EvaluationScope({
  vacancyId,
  templateName,
  open,
  canEditCompetencies,
  canEditCulture,
  hasApplications,
}: {
  vacancyId: number;
  /** Null en las vacantes creadas eligiendo competencias, sin plantilla. */
  templateName: string | null;
  open: boolean;
  /**
   * Si la API le aceptaría a esta persona cambiar cada parte. Sin el permiso la sección se lee igual
   * que la de un proceso cerrado: se ve qué se evalúa, sin botón para cambiarlo.
   */
  canEditCompetencies: boolean;
  canEditCulture: boolean;
  /** Undefined while the shortlist is still loading. */
  hasApplications: boolean | undefined;
}) {
  return (
    <section aria-labelledby="alcance" className={styles.section}>
      <div className={styles.head}>
        <h2 id="alcance" className={styles.title}>
          Qué se evalúa
        </h2>
        <p className={styles.subtitle}>
          {templateName ? (
            <>
              Se copiaron de la plantilla <strong>{templateName}</strong> al abrir el proceso.
              Cambiarlas aquí no toca la plantilla.
            </>
          ) : (
            'Se eligieron al crear la vacante y se pueden ajustar mientras el proceso siga abierto.'
          )}
        </p>
      </div>

      <Competencies
        vacancyId={vacancyId}
        editable={open && canEditCompetencies}
        hasApplications={hasApplications}
      />
      <CultureQuestions vacancyId={vacancyId} editable={open && canEditCulture} />
    </section>
  );
}

/* ── competencias ─────────────────────────────────────────────────────────── */

function Competencies({
  vacancyId,
  editable,
  hasApplications,
}: {
  vacancyId: number;
  /** Proceso abierto y permiso para cambiarlo. */
  editable: boolean;
  hasApplications: boolean | undefined;
}) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<boolean | null>(null);
  const [selection, setSelection] = useState<Set<number> | null>(null);
  const [term, setTerm] = useState('');
  const [onlyChosen, setOnlyChosen] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const chosen = useQuery({
    queryKey: vacancyKeys.competencies(vacancyId),
    queryFn: () => getVacancyCompetencies(vacancyId),
  });

  // A vacancy with nobody in it yet is being configured right now, so the section opens itself.
  // `editing` stays null until the recruiter decides, and `hasApplications` settles when the
  // shortlist lands — no effect needed.
  const isEditing = editable && (editing ?? hasApplications === false);

  /**
   * Se pide el catálogo COMPLETO, inactivas incluidas, y después se filtran.
   *
   * Con sólo las activas, una competencia que la Admin dio de baja pero que esta vacante todavía
   * evalúa no se dibujaba en ninguna fila: no había cómo desmarcarla, y como el servidor rechaza
   * cualquier lista que la contenga (40401), el alcance de esa vacante quedaba imposible de editar
   * para siempre. Se muestra sólo si ya está en el conjunto, marcada, para poder sacarla.
   */
  const catalog = useQuery({
    queryKey: catalogKeys.competencies(true),
    queryFn: () => listCompetencies(true),
    enabled: isEditing,
  });

  const baseline = useMemo(
    () => new Set((chosen.data ?? []).map((item) => item.competencyId)),
    [chosen.data],
  );
  const scored = useMemo(
    () =>
      new Set((chosen.data ?? []).filter((item) => item.scored).map((item) => item.competencyId)),
    [chosen.data],
  );

  const current = selection ?? baseline;
  const dirty =
    current.size !== baseline.size || [...current].some((id) => !baseline.has(id));

  const save = useMutation({
    mutationFn: (ids: number[]) => setVacancyCompetencies(vacancyId, ids),
    onMutate: () => setFailure(null),
    onSuccess: (_, ids) => {
      // Por prefijo: cubre las competencias, la vacante y el listado, que muestra
      // `competencyCount` y quedaba con el conteo viejo al volver.
      queryClient.invalidateQueries({ queryKey: ['vacancy'] });
      setSaved(
        ids.length === 1
          ? 'Listo. Esta vacante evalúa 1 competencia.'
          : `Listo. Esta vacante evalúa ${ids.length} competencias.`,
      );
      setSelection(null);
      setEditing(false);
      setTerm('');
      setOnlyChosen(false);
    },
    onError: async (error, ids) => {
      if (!(error instanceof ApiError && error.is(ErrorCode.notFound))) {
        setFailure(competencyFailure(error));
        return;
      }
      // 40401 lo da tanto una competencia dada de baja como una vacante que ya no está, y el
      // código no las separa. El catálogo recargado sí: si alguna de las que se mandaban ya no
      // está activa, fue eso, y se desmarca sola en vez de mandar a recargar la página.
      const retired = await findRetiredAfterRefresh(queryClient, ids);
      if (retired === null) {
        setFailure(
          'No se pudieron guardar las competencias: algo de lo que se mandaba ya no está ' +
            'disponible y no se pudo recargar el catálogo para saber qué. Nada cambió; intentá de nuevo.',
        );
        return;
      }
      if (retired.length === 0) {
        setFailure(competencyFailure(error));
        return;
      }

      // Una ya calificada no se puede quitar (42201) y con ella adentro el servidor rechaza la
      // lista entera (40401): el alcance queda trabado hasta que alguien la reactive. Desmarcar
      // las otras no lo destraba, pero se hace igual para que lo que quede pendiente sea sólo eso.
      const stuck = retired.filter((item) => scored.has(item.id));
      const removable = retired.filter((item) => !scored.has(item.id));
      const gone = new Set(removable.map((item) => item.id));
      if (gone.size > 0) {
        setSelection((value) => new Set([...(value ?? baseline)].filter((id) => !gone.has(id))));
      }

      // Neutro a propósito: pudo darse de baja antes de abrir el editor, no sólo mientras.
      const parts: string[] = [];
      if (removable.length > 0) {
        const names = listNames(removable.map((item) => item.name));
        parts.push(
          removable.length === 1
            ? `${names} se dio de baja del catálogo y se desmarcó.`
            : `${names} se dieron de baja del catálogo y se desmarcaron.`,
        );
      }
      if (stuck.length > 0) {
        const names = listNames(stuck.map((item) => item.name));
        parts.push(
          stuck.length === 1
            ? `${names} ya se calificó y se dio de baja: mientras siga en esta vacante no se puede guardar ningún cambio, y quitarla borraría su calificación. Pedile a quien administra el catálogo que la reactive.`
            : `${names} ya se calificaron y se dieron de baja: mientras sigan en esta vacante no se puede guardar ningún cambio, y quitarlas borraría sus calificaciones. Pedile a quien administra el catálogo que las reactive.`,
        );
      } else {
        parts.push('Revisá la selección y guardá de nuevo.');
      }
      setFailure(parts.join(' '));
    },
  });

  function toggle(competencyId: number) {
    setSelection((value) => {
      const next = new Set(value ?? baseline);
      if (next.has(competencyId)) next.delete(competencyId);
      else next.add(competencyId);
      return next;
    });
    setSaved(null);
  }

  function cancel() {
    setSelection(null);
    setEditing(false);
    setTerm('');
    setOnlyChosen(false);
    setFailure(null);
    save.reset();
  }

  if (chosen.isPending) return <ListSkeleton />;

  if (chosen.isError) {
    return (
      <ErrorNote>
        No se pudo cargar lo que evalúa esta vacante.{' '}
        <button type="button" className={styles.retry} onClick={() => chosen.refetch()}>
          Reintentar
        </button>
      </ErrorNote>
    );
  }

  const total = isEditing ? current.size : (chosen.data?.length ?? 0);

  return (
    <div className={styles.block}>
      <div className={styles.blockHead}>
        <p className={styles.count} data-numeric>
          {total === 1 ? '1 competencia' : `${total} competencias`}
        </p>

        {editable && !isEditing && (
          // El "listo, se guardó" se limpia al volver a editar, no al cancelar: si no, entrar y
          // salir sin tocar nada lo hacía reaparecer como si se acabara de guardar.
          <Button
            onClick={() => {
              setSaved(null);
              setEditing(true);
            }}
          >
            Editar competencias
          </Button>
        )}

        {isEditing && (
          <div className={styles.tools}>
            <OnlySelectedToggle pressed={onlyChosen} onChange={setOnlyChosen} />
            <CompetencySearch term={term} onChange={setTerm} />
          </div>
        )}
      </div>

      {saved && !isEditing && (
        <p className={styles.ok} role="status">
          {saved}
        </p>
      )}

      {isEditing ? (
        <EditableList
          catalog={catalog}
          selected={current}
          scored={scored}
          term={term}
          onlySelected={onlyChosen}
          onToggle={toggle}
        />
      ) : (
        <ReadableList items={chosen.data ?? []} />
      )}

      {failure && <ErrorNote>{failure}</ErrorNote>}

      {isEditing && (
        <div className={styles.actions}>
          {current.size === 0 && (
            <p className={styles.blocker}>
              Una vacante tiene que evaluar al menos una competencia.
            </p>
          )}
          <Button variant="ghost" onClick={cancel}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            loading={save.isPending}
            disabled={!dirty || current.size === 0}
            onClick={() => save.mutate([...current])}
          >
            Guardar competencias
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * The scored guard is enforced by disabling those checkboxes, so a 42201 here means somebody
 * scored one of them while this list was open. Saying that is the whole point: "no se pudo
 * guardar" would send the recruiter looking for a mistake she did not make.
 */
function competencyFailure(error: unknown): string {
  // La vacante pudo cerrarse desde otra sesión mientras esta lista estaba abierta.
  if (error instanceof ApiError && error.is(ErrorCode.vacancyClosed)) {
    return 'Esta vacante se cerró mientras editabas. Un proceso cerrado ya no cambia lo que evalúa.';
  }
  if (error instanceof ApiError && error.is(ErrorCode.businessRule)) {
    return 'Mientras editabas, alguien calificó una de las competencias que estabas quitando. Ya no se puede quitar: recargá la lista y volvé a intentar.';
  }
  // Llega acá sólo si el catálogo recargado no explica el 40401 (ver `onError`): entonces lo
  // que ya no está es la vacante misma, y recargar no la va a traer de vuelta.
  if (error instanceof ApiError && error.is(ErrorCode.notFound)) {
    return 'No se pudo guardar: esta vacante ya no está disponible. Volvé al listado de vacantes.';
  }
  return 'No se pudieron guardar las competencias. Nada cambió; intentá de nuevo.';
}

function ReadableList({
  items,
}: {
  items: { competencyId: number; number: number; name: string; categoryName: string; scored: boolean }[];
}) {
  const groups = groupByCategory(items);

  return (
    <div className={styles.groups}>
      {groups.map(([category, list]) => (
        <div key={category} className={styles.group}>
          <p className={styles.groupName}>
            {category} <span className={styles.groupCount} data-numeric>{list.length}</span>
          </p>
          <ul className={styles.items}>
            {list.map((item) => (
              <li key={item.competencyId} className={styles.item}>
                <span className={styles.number} data-numeric>
                  {item.number}
                </span>
                {item.name}
                {item.scored && <span className={styles.scoredTag}>ya calificada</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** El mismo buscador al crear la vacante y al editar su alcance. */
export function CompetencySearch({
  term,
  onChange,
}: {
  term: string;
  onChange: (term: string) => void;
}) {
  return (
    <label className={styles.search}>
      <Search size={15} aria-hidden className={styles.searchIcon} />
      <span className="sr-only">Buscar competencia</span>
      <TextInput
        type="search"
        value={term}
        placeholder="Buscar competencia"
        onChange={(event) => onChange(event.target.value)}
        className={styles.searchInput}
      />
    </label>
  );
}

/**
 * «Ver solo las elegidas»: con cincuenta competencias en pantalla, repasar las ocho marcadas
 * obligaba a recorrer la lista entera. Botón con `aria-pressed`, como los filtros del listado.
 */
export function OnlySelectedToggle({
  pressed,
  onChange,
}: {
  pressed: boolean;
  onChange: (pressed: boolean) => void;
}) {
  return (
    <button
      type="button"
      className={styles.onlyChosen}
      aria-pressed={pressed}
      onClick={() => onChange(!pressed)}
    >
      Ver solo las elegidas
    </button>
  );
}

/**
 * Exportada para el formulario de nueva vacante: crear y editar el alcance son la misma decisión
 * y tienen que verse igual. Al crear no hay nada calificado, así que `scored` llega vacío.
 *
 * Cada categoría se pliega desde su título. El conteo «x de y» queda a la vista aun plegada,
 * porque es lo que se mira para saber si a una categoría le falta algo.
 */
export function EditableList({
  catalog,
  selected,
  scored,
  term,
  onlySelected = false,
  onToggle,
}: {
  catalog: ReturnType<typeof useQuery<Awaited<ReturnType<typeof listCompetencies>>>>;
  selected: ReadonlySet<number>;
  scored: ReadonlySet<number>;
  term: string;
  onlySelected?: boolean;
  onToggle: (competencyId: number) => void;
}) {
  const baseId = useId();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());

  // «Ver solo las elegidas» congela lo que muestra al activarse: si desmarcar hiciera desaparecer
  // la fila, un clic equivocado no se podría deshacer. Lo que se marque después (al precargar)
  // también se ve. Se ajusta durante el render, al cambiar la prop, sin efecto de por medio.
  const [frozen, setFrozen] = useState<ReadonlySet<number> | null>(() =>
    onlySelected ? new Set(selected) : null,
  );
  const [frozenFor, setFrozenFor] = useState(onlySelected);
  if (frozenFor !== onlySelected) {
    setFrozenFor(onlySelected);
    setFrozen(onlySelected ? new Set(selected) : null);
  }
  const shownWhenOnlySelected = (id: number) => selected.has(id) || (frozen?.has(id) ?? false);

  function toggleGroup(category: string) {
    setCollapsed((value) => {
      const next = new Set(value);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  }

  if (catalog.isPending) return <ListSkeleton />;

  // Sólo sin datos: una recarga que falla (la del 40401, o al volver a la pestaña) deja `isError`
  // con la lista anterior todavía en `data`, y cambiarla por el aviso tiraba la selección de vista.
  if (catalog.isError && catalog.data === undefined) {
    return (
      <ErrorNote>
        No se pudo cargar el catálogo de competencias.{' '}
        <button type="button" className={styles.retry} onClick={() => catalog.refetch()}>
          Reintentar
        </button>
      </ErrorNote>
    );
  }

  const needle = fold(term.trim());
  // Una competencia dada de baja sólo aparece si esta vacante todavía la evalúa: hay que poder
  // sacarla, pero no volver a agregarla.
  const offered = (catalog.data ?? []).filter((item) => item.active || selected.has(item.id));
  const groups = groupByCategory(offered);

  const visible = groups
    .map(([category, list]) => {
      const matches = list.filter(
        (item) =>
          (!onlySelected || shownWhenOnlySelected(item.id)) &&
          (!needle || matchesTerm(item, needle)),
      );
      return [category, list, matches] as const;
    })
    .filter(([, , matches]) => matches.length > 0);

  // Tres vacíos distintos, y cada uno pide algo distinto: dar de alta competencias, elegir
  // alguna, o buscar otra cosa.
  if (offered.length === 0) {
    return (
      <p className={styles.blocker}>
        El catálogo no tiene competencias activas. Quien administra el catálogo las da de alta en Catálogos.
      </p>
    );
  }

  if (visible.length === 0) {
    return (
      <p className={styles.blocker}>
        {needle
          ? `Ninguna ${onlySelected ? 'de las elegidas ' : ''}coincide con «${term.trim()}».`
          : 'Todavía no hay ninguna elegida.'}
      </p>
    );
  }

  return (
    <div className={styles.groups}>
      {visible.map(([category, list, matches], index) => {
        const chosenHere = list.filter((item) => selected.has(item.id)).length;
        const isOpen = !collapsed.has(category);
        const listId = `${baseId}-group-${index}`;

        return (
          <fieldset key={category} className={styles.group}>
            <legend className={styles.groupName}>
              <button
                type="button"
                className={styles.groupToggle}
                aria-expanded={isOpen}
                aria-controls={listId}
                onClick={() => toggleGroup(category)}
              >
                <ChevronDown
                  size={14}
                  aria-hidden
                  className={styles.groupChevron}
                  data-open={isOpen || undefined}
                />
                {category}
              </button>
              <span className={styles.groupCount} data-numeric>
                {chosenHere} de {list.length}
              </span>
              {/* Plegada no esconde lo que se está buscando: avisa que adentro hay coincidencias. */}
              {!isOpen && needle && (
                <span className={styles.groupCount} data-numeric>
                  · {matches.length === 1 ? '1 coincide' : `${matches.length} coinciden`}
                </span>
              )}
            </legend>
            <ul id={listId} className={styles.items} hidden={!isOpen}>
              {matches.map((item) => (
                <CompetencyChoice
                  key={item.id}
                  item={item}
                  checked={selected.has(item.id)}
                  locked={scored.has(item.id)}
                  onToggle={onToggle}
                />
              ))}
            </ul>
          </fieldset>
        );
      })}
    </div>
  );
}

/**
 * Una fila del selector. La definición va debajo del nombre porque el nombre solo no alcanza para
 * elegir: «Juicio» y «Toma de decisiones» suenan a lo mismo hasta que se lee qué mide cada una.
 *
 * Se recorta a dos líneas para que cincuenta filas no se vuelvan un muro; el recorte es sólo
 * visual, así que el lector de pantalla la oye entera, y con el puntero el `title` la muestra
 * completa. La casilla se nombra con el número y el nombre, y la definición la describe: metida
 * en el nombre, cada casilla se anunciaba con un párrafo.
 */
function CompetencyChoice({
  item,
  checked,
  locked,
  onToggle,
}: {
  item: Competency;
  checked: boolean;
  locked: boolean;
  onToggle: (competencyId: number) => void;
}) {
  const id = useId();
  const definition = item.definition?.trim();

  return (
    <li>
      <label className={styles.choice} data-locked={locked || undefined}>
        <input
          type="checkbox"
          checked={checked}
          disabled={locked}
          aria-labelledby={`${id}-name`}
          aria-describedby={definition ? `${id}-definition` : undefined}
          onChange={() => onToggle(item.id)}
        />
        <span className={styles.choiceText}>
          <span id={`${id}-name`} className={styles.choiceName}>
            <span className={styles.number} data-numeric>
              {item.number}
            </span>{' '}
            {item.name}
            {/* Se explica en palabras, no con un ícono: es una razón, no una insignia. */}
            {/* El espacio va fuera de la etiqueta: adentro, el nombre accesible quedaba pegado
                («Juiciodada de baja»). */}
            {locked && (
              <>
                {' '}
                <span className={styles.scoredTag}>ya calificada</span>
              </>
            )}
            {!item.active && (
              <>
                {' '}
                <span className={styles.scoredTag}>dada de baja</span>
              </>
            )}
          </span>
          {definition && (
            <span id={`${id}-definition`} className={styles.definition} title={definition}>
              {definition}
            </span>
          )}
        </span>
      </label>
    </li>
  );
}

/**
 * Minúsculas y sin tildes: «decision» tiene que encontrar «Toma de decisiones» y «liderazgo»
 * a «Liderazgo». NFD separa la tilde de la letra y después se quita la marca suelta.
 */
function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/** Por nombre, número, categoría o definición: se busca por lo que se recuerda, no por el rótulo. */
function matchesTerm(item: Competency, needle: string): boolean {
  return (
    fold(item.name).includes(needle) ||
    String(item.number).includes(needle) ||
    fold(item.categoryName).includes(needle) ||
    fold(item.definition ?? '').includes(needle)
  );
}

/* ── preguntas de cultura ─────────────────────────────────────────────────── */

/**
 * Up to three, replaced as a set, and frozen for good once a candidate has answered them. The read
 * endpoint returns `frozen: true` when answers exist in application_culture_answer, so the form is
 * locked upfront and the edit button is disabled/hidden from the start.
 */
function CultureQuestions({ vacancyId, editable }: { vacancyId: number; editable: boolean }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [drafts, setDrafts] = useState<string[] | null>(null);
  const [localFrozen, setLocalFrozen] = useState(false);
  const [saved, setSaved] = useState(false);

  const questions = useQuery({
    queryKey: vacancyKeys.cultureQuestions(vacancyId),
    queryFn: () => getCultureQuestions(vacancyId),
  });

  const isFrozen = localFrozen || (questions.data ?? []).some((q) => q.frozen);

  const baseline = useMemo(
    () => (questions.data ?? []).map((question) => question.questionText),
    [questions.data],
  );
  const current = drafts ?? baseline;

  // Lo que realmente se manda: sin espacios y sin las vacías. La comparación tiene que hacerse
  // sobre esto, o vaciar el tercer campo deja "Guardar" habilitado sin que nada haya cambiado.
  const cleaned = useMemo(
    () => current.map((text) => text.trim()).filter((text) => text.length > 0),
    [current],
  );

  const save = useMutation({
    mutationFn: () => setCultureQuestions(vacancyId, cleaned),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: vacancyKeys.cultureQuestions(vacancyId) });
      setDrafts(null);
      setEditing(false);
      setSaved(true);
    },
    onError: (error) => {
      // Dejar el formulario abierto bajo el aviso de "ya no se pueden cambiar" invita a apretar
      // Guardar otra vez para recibir la misma negativa. Se cierra y se dice por qué.
      if (error instanceof ApiError && error.is(ErrorCode.businessRule)) {
        setLocalFrozen(true);
        setEditing(false);
        setDrafts(null);
      }
    },
  });

  const dirty =
    cleaned.length !== baseline.length || cleaned.some((text, index) => text !== baseline[index]);

  const tooLong = cleaned.some((text) => text.length > MAX_QUESTION_LENGTH);

  function edit(index: number, value: string) {
    const next = [...(drafts ?? baseline)];
    while (next.length <= index) next.push('');
    next[index] = value;
    setDrafts(next);
    setSaved(false);
  }

  if (questions.isPending) return <ListSkeleton rows={2} />;

  /**
   * Sin esta rama, una lectura fallida se veía idéntica a "no hay ninguna": `data` en undefined
   * daba una lista vacía, la pantalla ofrecía "Agregar preguntas" y, como el PUT reemplaza el
   * conjunto entero, guardar una borraba las que sí existían y la reclutadora nunca vio. Un vacío
   * que en realidad es un error no es una pantalla muda: acá cuesta datos.
   */
  if (questions.isError) {
    return (
      <div className={styles.block}>
        <ErrorNote>
          No se pudieron cargar las preguntas de cultura, así que no se pueden editar sin arriesgar
          las que ya haya.{' '}
          <button type="button" className={styles.retry} onClick={() => questions.refetch()}>
            Reintentar
          </button>
        </ErrorNote>
      </div>
    );
  }

  return (
    <div className={styles.block}>
      <div className={styles.blockHead}>
        <p className={styles.count}>
          {baseline.length === 0
            ? 'Sin preguntas de cultura'
            : baseline.length === 1
              ? '1 pregunta de cultura'
              : `${baseline.length} preguntas de cultura`}
        </p>
        {editable && !editing && !isFrozen && questions.isSuccess && (
          <Button
            onClick={() => {
              setSaved(false);
              setEditing(true);
            }}
          >
            {baseline.length === 0 ? 'Agregar preguntas' : 'Editar preguntas'}
          </Button>
        )}
      </div>

      {saved && !editing && (
        <p className={styles.ok} role="status">
          Listo. Se guardaron las preguntas de cultura.
        </p>
      )}

      {isFrozen && (
        <p className={styles.blocker}>
          Estas preguntas ya no se pueden cambiar: un candidato las respondió y sus respuestas
          apuntan a ellas.
        </p>
      )}

      {!editing &&
        (baseline.length === 0 ? (
          <p className={styles.emptyNote}>
            Esta vacante no tiene preguntas de cultura. Son opcionales, hasta tres.
          </p>
        ) : (
          <ol className={styles.questions}>
            {baseline.map((text, index) => (
              <li key={index} className={styles.question}>
                {text}
              </li>
            ))}
          </ol>
        ))}

      {editing && (
        <div className={styles.questionForm}>
          {Array.from({ length: MAX_CULTURE_QUESTIONS }).map((_, index) => (
            <label key={index} className={styles.questionField}>
              <span className={styles.questionLabel}>Pregunta {index + 1}</span>
              <TextInput
                value={current[index] ?? ''}
                maxLength={MAX_QUESTION_LENGTH}
                placeholder={index === 0 ? '¿Qué tipo de ambiente de trabajo te hace rendir?' : ''}
                onChange={(event) => edit(index, event.target.value)}
              />
            </label>
          ))}
          <p className={styles.hint}>
            Las que se dejen en blanco no se guardan. Se pueden cambiar hasta que el primer
            candidato las responda.
          </p>
        </div>
      )}

      {save.isError && !isFrozen && (
        <ErrorNote>
          {save.error instanceof ApiError && save.error.is(ErrorCode.vacancyClosed)
            ? 'Esta vacante se cerró mientras editabas. Un proceso cerrado ya no cambia sus preguntas.'
            : 'No se pudieron guardar las preguntas. Nada cambió; intentá de nuevo.'}
        </ErrorNote>
      )}

      {editing && (
        <div className={styles.actions}>
          <Button
            variant="ghost"
            onClick={() => {
              setDrafts(null);
              setEditing(false);
              save.reset();
            }}
          >
            Cancelar
          </Button>
          <Button
            variant="primary"
            loading={save.isPending}
            disabled={!dirty || tooLong}
            onClick={() => save.mutate()}
          >
            Guardar preguntas
          </Button>
        </div>
      )}
    </div>
  );
}

/* ── compartido ───────────────────────────────────────────────────────────── */

/**
 * Después de un 40401 al guardar competencias: vuelve a pedir el catálogo y devuelve cuáles de
 * `ids` ya no están activas, con su nombre. Lista vacía si todas siguen activas (el 40401 vino
 * por otra cosa); `null` si el catálogo no se pudo recargar, que no es lo mismo: ahí no se sabe
 * nada, y tratarlo como «todas activas» hacía afirmar que la vacante ya no existía.
 *
 * Mandar a recargar la página tiraba todo lo cargado en el formulario por una sola competencia;
 * con esto se desmarca esa y el resto queda donde estaba.
 */
export async function findRetiredAfterRefresh(
  queryClient: QueryClient,
  ids: readonly number[],
): Promise<{ id: number; name: string }[] | null> {
  const key = catalogKeys.competencies(true);
  // Lo de antes sirve para nombrar una que desapareció del catálogo en lugar de quedar inactiva.
  const before = queryClient.getQueryData<Competency[]>(key) ?? [];
  await queryClient.invalidateQueries({ queryKey: key, exact: true });

  // Si la recarga falló, `data` sigue siendo la vieja y no dice nada nuevo: no se adivina.
  if (queryClient.getQueryState(key)?.status !== 'success') return null;

  const fresh = queryClient.getQueryData<Competency[]>(key) ?? [];
  const byId = new Map([...before, ...fresh].map((item) => [item.id, item]));
  const active = new Set(fresh.filter((item) => item.active).map((item) => item.id));

  return ids
    .filter((id) => !active.has(id))
    .map((id) => ({ id, name: byId.get(id)?.name ?? `la competencia ${id}` }));
}

/** «A», «A y B», «A, B y C». */
export function listNames(names: readonly string[]): string {
  const quoted = names.map((name) => `«${name}»`);
  return quoted.length <= 1
    ? (quoted[0] ?? '')
    : `${quoted.slice(0, -1).join(', ')} y ${quoted[quoted.length - 1]}`;
}

/**
 * InlineConfirm abre desde su propio botón; acá la pregunta la dispara otra cosa (elegir una
 * vacante de partida, cerrar el formulario desde la cabecera), así que se controla desde afuera.
 * Se ve igual a propósito. Los botones son `type="button"`: viven dentro del formulario de nueva
 * vacante, y el `submit` por defecto creaba la vacante al responder la pregunta.
 *
 * El grupo se nombra con la pregunta misma: «Confirmar» no le decía nada a quien llega con el
 * lector de pantalla. Escape es la respuesta segura (`onCancel`), la que no pierde nada.
 */
export function ConfirmPanel({
  consequence,
  confirmLabel,
  cancelLabel = 'Cancelar',
  onConfirm,
  onCancel,
  restoreFocus,
}: {
  consequence: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  /**
   * A dónde vuelve el foco al cerrarse: el control que abrió la pregunta, o algo sensato si ese ya
   * no existe. Se consulta al desmontar, cuando el DOM ya refleja la respuesta.
   */
  restoreFocus?: () => HTMLElement | null | undefined;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const questionId = useId();
  const restore = useRef(restoreFocus);
  restore.current = restoreFocus;

  // El foco va a la pregunta: si no, quien usa teclado sigue parado en el control que la abrió y
  // no se entera de que algo espera respuesta. Al cerrarse, el foco quedaba en un botón que ya no
  // existe, o sea en el <body>, y había que tabular desde el principio de la página.
  useEffect(() => {
    panel.current?.focus();
    return () => {
      // Sólo si el foco se perdió con el panel: si ya está en otra parte (se escribió en un
      // campo y se apretó Enter), moverlo sería robárselo.
      const active = document.activeElement;
      if (active && active !== document.body) return;
      const target = restore.current?.();
      if (target?.isConnected) target.focus();
    };
  }, []);

  return (
    <div
      className={styles.confirm}
      role="group"
      aria-labelledby={questionId}
      ref={panel}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onCancel();
        }
      }}
    >
      <p id={questionId} className={styles.confirmText}>
        {consequence}
      </p>
      <div className={styles.confirmActions}>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button type="button" variant="primary" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
}

function groupByCategory<T extends { categoryName: string }>(items: T[]): [string, T[]][] {
  const groups = new Map<string, T[]>();

  for (const item of items) {
    const list = groups.get(item.categoryName);
    if (list) list.push(item);
    else groups.set(item.categoryName, [item]);
  }

  return [...groups];
}

function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className={styles.skeleton} role="status" aria-label="Cargando">
      {Array.from({ length: rows }).map((_, row) => (
        <span key={row} className={styles.skeletonRow} />
      ))}
    </div>
  );
}
