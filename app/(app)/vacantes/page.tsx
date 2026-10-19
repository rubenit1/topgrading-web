'use client';

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Plus, X } from 'lucide-react';
import {
  createVacancy,
  getVacancyCompetencies,
  listClients,
  listRecruiters,
  listVacancies,
  vacancyKeys,
  type Vacancy,
} from '@/lib/api/vacancy';
import { formatSalary } from '@/lib/snapshot/geometry';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { catalogKeys, listCompetencies } from '@/lib/api/catalog';
import {
  CompetencySearch,
  ConfirmPanel,
  EditableList,
  findRetiredAfterRefresh,
  listNames,
  OnlySelectedToggle,
} from '@/components/vacancy/EvaluationScope';
import {
  Button,
  EmptyState,
  ErrorNote,
  Field,
  PageHeader,
  QueryState,
  RowAction,
  RowActions,
  Select,
  TableShell,
  TableSkeleton,
  TextInput,
} from '@/components/ui/Ui';
import { Perm } from '@/lib/auth/perm';
import { useCan } from '@/lib/auth/permissions';
import styles from './page.module.css';

type Filter = 'open' | 'closed' | 'all';

export default function VacanciesPage() {
  const [filter, setFilter] = useState<Filter>('open');
  const [creating, setCreating] = useState(false);
  const form = useRef<NewVacancyFormHandle>(null);
  // El ref va en un envoltorio y no en el botón: Button pasa `ref` al <button> en tiempo de
  // ejecución (React 19 lo trata como prop y Button lo esparce), pero su tipo no lo declara y TS lo
  // rechaza. Agregarlo es tocar Ui.tsx, compartido con otras pantallas; queda para cuando se pueda.
  const headerAction = useRef<HTMLSpanElement>(null);
  const wasCreating = useRef(false);

  const headerButton = () => headerAction.current?.querySelector('button');

  // Al cerrarse el formulario desde adentro («Cancelar», «Descartar») el botón que tenía el foco
  // desaparece con él y el foco cae al <body>. Se devuelve al botón de cabecera, que es el que lo
  // abrió y el que lo vuelve a abrir.
  useEffect(() => {
    if (wasCreating.current && !creating) {
      const active = document.activeElement;
      if (!active || active === document.body) headerButton()?.focus();
    }
    wasCreating.current = creating;
  }, [creating]);

  const open = filter === 'all' ? null : filter === 'open';

  // `POST /vacancy` pide VACANCY_CREATE, y el formulario necesita leer empresas y competencias
  // (CATALOG_READ): sin eso no hay qué elegir y el botón abriría un formulario imposible de llenar.
  const can = useCan();
  const canCreate = can(Perm.vacancyCreate) && can(Perm.catalogRead);

  const vacancies = useQuery({
    queryKey: vacancyKeys.list(open, null),
    queryFn: () => listVacancies({ open }),
  });

  return (
    <>
      <PageHeader
        title="Vacantes"
        subtitle="Cada vacante es un proceso: sus competencias se fijan al crearla y sus candidatos se evalúan contra ellas."
        actions={
          canCreate &&
          // Abierto, el mismo botón cierra, y lo dice: «Nueva vacante» sobre un formulario ya
          // abierto se leía como «empezar otra» y descartaba en silencio lo que había. Es un solo
          // elemento que cambia de texto, no dos: así el foco no se pierde al alternar.
          // Patrón disclosure: el botón dice si el formulario está abierto y cuál es.
          <span ref={headerAction} className={styles.headerAction}>
            <Button
              variant={creating ? 'secondary' : 'primary'}
              aria-expanded={creating}
              aria-controls={creating ? NEW_VACANCY_FORM_ID : undefined}
              onClick={() => (creating ? form.current?.requestClose() : setCreating(true))}
            >
              {creating ? <X size={16} aria-hidden /> : <Plus size={16} aria-hidden />}
              {creating ? 'Cerrar formulario' : 'Nueva vacante'}
            </Button>
          </span>
        }
      />

      {/* Inline rather than a modal: creating a vacancy is a normal step of the work, and a
          dialog would hide the list she is comparing against while she types. */}
      {creating && canCreate && (
        <NewVacancyForm
          ref={form}
          headerButton={headerButton}
          onDone={() => setCreating(false)}
        />
      )}

      <div className={styles.filters} role="group" aria-label="Filtrar vacantes">
        {(
          [
            ['open', 'Abiertas'],
            ['closed', 'Cerradas'],
            ['all', 'Todas'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={filter === value ? `${styles.filter} ${styles.filterActive}` : styles.filter}
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>

      <QueryState
        query={vacancies}
        skeleton={<TableSkeleton columns={6} />}
        errorText="No se pudieron cargar las vacantes."
        empty={
          <EmptyState
            title={filter === 'open' ? 'No hay vacantes abiertas' : 'No hay vacantes que mostrar'}
            body="Una vacante define el puesto, la empresa que contrata y las competencias que se van a evaluar. Es el punto de partida de todo el proceso."
            action={
              canCreate ? (
                <Button variant="primary" onClick={() => setCreating(true)}>
                  Crear la primera
                </Button>
              ) : undefined
            }
          />
        }
      >
        {(data) => (
          <TableShell>
            <thead>
              <tr>
                <th scope="col">Puesto</th>
                <th scope="col">Empresa</th>
                <th scope="col">Competencias</th>
                <th scope="col">Reclutadora</th>
                <th scope="col">Rango salarial</th>
                <th scope="col">Candidatos</th>
                <th scope="col" aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {data.map((vacancy) => (
                <tr key={vacancy.id}>
                  <td>
                    <Link href={`/vacantes/${vacancy.id}`} className={styles.rowLink}>
                      {vacancy.positionName}
                    </Link>
                    {!vacancy.open && <span className={styles.closed}>cerrada</span>}
                  </td>
                  <td>{vacancy.clientName}</td>
                  {/* La plantilla dejó de ser el dato: desde V022 casi ninguna vacante tiene. */}
                  <td className={styles.muted} data-numeric>
                    {vacancy.competencyCount}
                  </td>
                  <td className={styles.muted}>{vacancy.recruiterName}</td>
                  <td data-numeric className={styles.muted}>
                    {formatSalary(vacancy.salaryMin)} – {formatSalary(vacancy.salaryMax)}
                  </td>
                  <td data-numeric>{vacancy.applicationCount}</td>
                  <td>
                    <RowActions>
                      <RowAction href={`/vacantes/${vacancy.id}`} primary>
                        Ver vacante
                      </RowAction>
                    </RowActions>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        )}
      </QueryState>
    </>
  );
}

const NEW_VACANCY_FORM_ID = 'nueva-vacante';

/** Al crear todavía no hay nada calificado que proteger. */
const NOTHING_SCORED: ReadonlySet<number> = new Set();

/** Lo que trae una vacante de partida, ya separado entre lo que se puede precargar y lo que no. */
type SourceProposal = {
  vacancyId: string;
  label: string;
  ids: number[];
  /** Nombres de las que esa vacante evalúa pero ya se dieron de baja del catálogo. */
  dropped: string[];
};

function competencias(count: number) {
  return count === 1 ? '1 competencia' : `${count} competencias`;
}

type FormValues = {
  clientId: string;
  positionName: string;
  recruiterId: string;
  salaryMin: string;
  salaryMax: string;
};

/** Lo que la cabecera le puede pedir al formulario: cerrarse, preguntando si hay algo cargado. */
type NewVacancyFormHandle = { requestClose: () => void };

function NewVacancyForm({
  ref,
  headerButton,
  onDone,
}: {
  ref?: Ref<NewVacancyFormHandle>;
  /** Adónde vuelve el foco cuando la pregunta de descartar la abrió la cabecera. */
  headerButton: () => HTMLElement | null | undefined;
  onDone: () => void;
}) {
  const actionsRef = useRef<HTMLDivElement>(null);
  // Marcado al entrar al envío, de forma sincrónica: `create.isPending` es del render anterior y
  // la validación es asíncrona, así que dos submits seguidos pasaban los dos. Se libera si falla.
  const submitting = useRef(false);
  // Al descartar, el foco lo devuelve la página (el formulario desaparece); el panel no lo toca,
  // para que haya un solo responsable.
  const discarding = useRef(false);

  function discard() {
    discarding.current = true;
    onDone();
  }
  const sourceRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const router = useRouter();
  const competenciesRef = useRef<HTMLElement>(null);
  // Dónde se preguntó si descartar: arriba si lo pidió la cabecera, abajo si fue «Cancelar». La
  // pregunta aparece junto a lo que se tocó, no en la otra punta de un formulario largo.
  const [discardAsked, setDiscardAsked] = useState<'top' | 'bottom' | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [term, setTerm] = useState('');
  const [onlyChosen, setOnlyChosen] = useState(false);
  // «Partir de»: lo que muestra el desplegable, la vacante que se aplicó por última vez, la que
  // espera confirmación y lo que no se pudo precargar.
  const [sourceId, setSourceId] = useState('');
  const [appliedSourceId, setAppliedSourceId] = useState('');
  const [pendingSource, setPendingSource] = useState<SourceProposal | null>(null);
  const [sourceNote, setSourceNote] = useState<string | null>(null);
  const [sourceFailure, setSourceFailure] = useState<string | null>(null);
  const latestPick = useRef('');
  // La selección vigente, para leerla cuando llega una respuesta: el `selected` de la clausura es
  // el de cuando se eligió la vacante, y lo marcado mientras cargaba se pisaba sin preguntar.
  const selectedNow = useRef(selected);
  selectedNow.current = selected;
  // El aviso de "elegí al menos una" espera al primer intento de guardar, como los demás campos.
  const [triedSubmit, setTriedSubmit] = useState(false);

  const clients = useQuery({ queryKey: vacancyKeys.clients, queryFn: listClients });
  const recruiters = useQuery({ queryKey: vacancyKeys.recruiters, queryFn: listRecruiters });
  // Misma clave que el editor del detalle: el catálogo queda en caché para cuando lo abra.
  const catalog = useQuery({
    queryKey: catalogKeys.competencies(true),
    queryFn: () => listCompetencies(true),
  });
  // Todas, cerradas incluidas: una vacante cerrada es justamente el puesto que se vuelve a abrir.
  const pastVacancies = useQuery({
    queryKey: vacancyKeys.list(null, null),
    queryFn: () => listVacancies({ open: null }),
  });

  const missingCompetencies = triedSubmit && selected.size === 0;

  function toggle(competencyId: number) {
    setSelected((value) => {
      const next = new Set(value);
      if (next.has(competencyId)) next.delete(competencyId);
      else next.add(competencyId);
      return next;
    });
  }

  const {
    register,
    handleSubmit,
    getValues,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>();

  const clientId = watch('clientId');
  const values = watch();
  const hasContent =
    selected.size > 0 || Object.values(values).some((value) => String(value ?? '').trim() !== '');

  /**
   * Cerrar con algo cargado pregunta antes: el formulario lleva un rato armarlo (los datos y diez
   * o veinte competencias elegidas) y un clic de más lo tiraba entero. Vacío, cierra sin más.
   */
  function requestClose(from: 'top' | 'bottom') {
    if (hasContent) setDiscardAsked(from);
    else onDone();
  }

  useImperativeHandle(ref, () => ({ requestClose: () => requestClose('top') }));

  const discardConsequence =
    selected.size === 0
      ? '¿Descartar la vacante a medio armar? Se pierde lo que cargaste.'
      : `¿Descartar la vacante a medio armar? Se pierde lo que cargaste, incluidas ${
          selected.size === 1 ? 'la competencia elegida' : `las ${selected.size} competencias elegidas`
        }.`;

  function applySource(proposal: SourceProposal) {
    setSelected(new Set(proposal.ids));
    setAppliedSourceId(proposal.vacancyId);
    setSourceId(proposal.vacancyId);
    setPendingSource(null);
    setSourceNote(
      proposal.dropped.length === 0
        ? null
        : proposal.dropped.length === 1
          ? `No se precargó ${listNames(proposal.dropped)}: se dio de baja del catálogo.`
          : `No se precargaron ${listNames(proposal.dropped)}: se dieron de baja del catálogo.`,
    );
  }

  /**
   * Precargar reemplaza la selección: no se suma, porque «partir de» es empezar desde ahí. Si ya
   * había algo marcado se pregunta antes, en línea; si no, se aplica de una.
   *
   * Sólo se precargan las activas: el servidor rechaza la vacante entera (40401) si una de las
   * competencias se dio de baja, y precargarla sería armarle el error a la reclutadora.
   */
  async function pickSource(vacancyId: string) {
    setSourceId(vacancyId);
    setSourceFailure(null);
    setPendingSource(null);
    latestPick.current = vacancyId;
    if (!vacancyId) return;

    const source = pastVacancies.data?.find((vacancy) => String(vacancy.id) === vacancyId);
    let items;
    try {
      items = await queryClient.fetchQuery({
        queryKey: vacancyKeys.competencies(Number(vacancyId)),
        queryFn: () => getVacancyCompetencies(Number(vacancyId)),
      });
    } catch {
      if (latestPick.current !== vacancyId) return;
      setSourceId(appliedSourceId);
      setSourceFailure('No se pudieron traer las competencias de esa vacante. Probá de nuevo.');
      return;
    }
    // Si eligió otra mientras esta cargaba, gana la última.
    if (latestPick.current !== vacancyId) return;

    const active = new Set(
      (catalog.data ?? []).filter((item) => item.active).map((item) => item.id),
    );
    const proposal: SourceProposal = {
      vacancyId,
      label: source?.positionName ?? 'esa vacante',
      ids: items.filter((item) => active.has(item.competencyId)).map((item) => item.competencyId),
      dropped: items.filter((item) => !active.has(item.competencyId)).map((item) => item.name),
    };

    if (proposal.ids.length === 0) {
      setSourceId(appliedSourceId);
      setSourceFailure(
        'Esa vacante no tiene competencias activas para precargar: todas se dieron de baja.',
      );
      return;
    }

    const current = selectedNow.current;
    const same =
      proposal.ids.length === current.size && proposal.ids.every((id) => current.has(id));
    if (current.size === 0 || same) applySource(proposal);
    else setPendingSource(proposal);
  }

  function keepMine() {
    setPendingSource(null);
    setSourceId(appliedSourceId);
  }

  const create = useMutation({
    mutationFn: createVacancy,
    // Recién creada, lo que sigue es configurarla e inscribir candidatos: eso pasa en su detalle.
    // Volver al listado obligaba a buscarla para entrar.
    onSuccess: ({ id }) => {
      queryClient.invalidateQueries({ queryKey: ['vacancy'] });
      router.push(`/vacantes/${id}`);
    },
    onError: async (error, variables) => {
      submitting.current = false;
      if (error instanceof ApiError && error.is(ErrorCode.duplicate)) {
        setFailure('Ya existe una vacante con ese puesto para esta empresa.');
        return;
      }
      // Al crear, fn_crud_vacancy sólo devuelve 40401 por una competencia dada de baja entre que
      // se cargó la lista y se guardó. Reintentar igual fallaría otra vez, y mandar a recargar
      // tiraba el formulario entero: se recarga el catálogo, se desmarcan solas las que ya no
      // están activas y lo demás queda como estaba.
      if (error instanceof ApiError && error.is(ErrorCode.notFound)) {
        const retired = await findRetiredAfterRefresh(queryClient, variables.competencyIds);
        if (retired === null) {
          setFailure(
            'No se pudo crear la vacante: una de las competencias elegidas ya no está disponible y ' +
              'no se pudo recargar el catálogo para saber cuál. Intentá de nuevo.',
          );
          return;
        }
        if (retired.length === 0) {
          setFailure(
            'Una de las competencias elegidas ya no está en el catálogo, pero no se pudo averiguar ' +
              'cuál. Revisá la lista y volvé a intentar.',
          );
          return;
        }
        const gone = new Set(retired.map((item) => item.id));
        setSelected((value) => new Set([...value].filter((id) => !gone.has(id))));
        const names = listNames(retired.map((item) => item.name));
        setFailure(
          retired.length === 1
            ? `${names} se dio de baja del catálogo y se desmarcó. Lo demás quedó como estaba: revisá las competencias y volvé a crear la vacante.`
            : `${names} se dieron de baja del catálogo y se desmarcaron. Lo demás quedó como estaba: revisá las competencias y volvé a crear la vacante.`,
        );
        return;
      }
      setFailure('No se pudo crear la vacante. Intentá de nuevo.');
    },
  });

  // react-hook-form no ve la selección: vive en un Set, no en un input registrado. Por eso se
  // valida aparte y antes, y se marca el intento también cuando los campos fallan.
  // `mutate` y no `mutateAsync`: el fallo ya lo muestra onError, y con la promesa handleSubmit lo
  // relanzaba como rechazo sin manejar.
  const submit = handleSubmit((values) => {
    // El botón deshabilitado no alcanza: un submit puede llegar por otra vía (Enter en un campo,
    // un doble clic que entra antes del render).
    if (submitting.current) return;
    // Los campos inválidos los enfoca react-hook-form; si lo único que falta son competencias, el
    // foco va al bloque, que con cincuenta filas puede estar fuera de la pantalla.
    if (selected.size === 0) {
      competenciesRef.current?.focus();
      return;
    }
    submitting.current = true;
    create.mutate({
      clientId: Number(values.clientId),
      positionName: values.positionName.trim(),
      competencyIds: [...selected],
      recruiterId: Number(values.recruiterId),
      salaryMin: Number(values.salaryMin),
      salaryMax: Number(values.salaryMax),
    });
  });

  return (
    <form method="post"
      id={NEW_VACANCY_FORM_ID}
      className={styles.form}
      onSubmit={(event) => {
        setTriedSubmit(true);
        setFailure(null);
        setDiscardAsked(null);
        return submit(event);
      }}
    >
      {discardAsked === 'top' && (
        <ConfirmPanel
          consequence={discardConsequence}
          cancelLabel="Seguir editando"
          confirmLabel="Descartar"
          onCancel={() => setDiscardAsked(null)}
          onConfirm={discard}
          restoreFocus={() => (discarding.current ? null : headerButton())}
        />
      )}

      <div className={styles.formGrid}>
        <Field label="Puesto" error={errors.positionName?.message}>
          {(fieldProps) => (
            <TextInput
              {...fieldProps}
              autoFocus
              placeholder="Gerente de Operaciones"
              {...register('positionName', { required: 'Escribí el nombre del puesto.' })}
            />
          )}
        </Field>

        <Field label="Empresa" error={errors.clientId?.message}>
          {(fieldProps) => (
            <Select {...fieldProps} {...register('clientId', { required: 'Elegí la empresa que contrata.' })}>
              <option value="">Elegir…</option>
              {clients.data
                ?.filter((client) => client.active)
                .map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
            </Select>
          )}
        </Field>

        <Field label="Reclutadora a cargo" error={errors.recruiterId?.message}>
          {(fieldProps) => (
            <Select {...fieldProps} {...register('recruiterId', { required: 'Elegí quién lleva el proceso.' })}>
              <option value="">Elegir…</option>
              {recruiters.data?.map((recruiter) => (
                <option key={recruiter.id} value={recruiter.id}>
                  {recruiter.fullName}
                </option>
              ))}
            </Select>
          )}
        </Field>

        {/* Comercial, no funcional: el candidato y la empresa cliente nunca ven este rango. Se
            pide acá y no cambia después, mismo tratamiento que el cliente o el perfil. */}
        <Field
          label="Rango salarial ofrecido: mínimo"
          hint="En quetzales (GTQ). No lo ve el candidato ni la empresa."
          error={errors.salaryMin?.message}
        >
          {(fieldProps) => (
            <TextInput
              {...fieldProps}
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              placeholder="5000"
              {...register('salaryMin', {
                required: 'Escribí el mínimo del rango.',
                min: { value: 0, message: 'No puede ser negativo.' },
              })}
            />
          )}
        </Field>

        <Field label="Rango salarial ofrecido: máximo" error={errors.salaryMax?.message}>
          {(fieldProps) => (
            <TextInput
              {...fieldProps}
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              placeholder="8000"
              {...register('salaryMax', {
                required: 'Escribí el máximo del rango.',
                min: { value: 0, message: 'No puede ser negativo.' },
                validate: (value) =>
                  Number(value) >= Number(getValues('salaryMin')) ||
                  'El máximo no puede ser menor que el mínimo.',
              })}
            />
          )}
        </Field>
      </div>

      {/* Se eligen acá y quedan fijas al crear; después se ajustan desde el detalle mientras
          el proceso siga abierto. No hay plantilla de por medio (V022). */}
      <section
        ref={competenciesRef}
        tabIndex={-1}
        className={styles.competencies}
        aria-labelledby="nueva-vacante-competencias"
        aria-describedby={missingCompetencies ? 'nueva-vacante-competencias-error' : undefined}
      >
        <div className={styles.competenciesHead}>
          <div>
            <h3 id="nueva-vacante-competencias" className={styles.competenciesTitle}>
              Competencias a evaluar
            </h3>
            <p className={styles.competenciesCount} data-numeric>
              {selected.size === 1 ? '1 elegida' : `${selected.size} elegidas`}
            </p>
          </div>
          <div className={styles.competenciesTools}>
            <OnlySelectedToggle pressed={onlyChosen} onChange={setOnlyChosen} />
            <CompetencySearch term={term} onChange={setTerm} />
          </div>
        </div>

        {/* Sin vacantes anteriores no hay de dónde partir, y un desplegable vacío sólo estorba. */}
        {(pastVacancies.data?.length ?? 0) > 0 && (
          <div ref={sourceRef} className={styles.source}>
            <Field
              label="Partir de"
              hint="Precarga las competencias de otra vacante, abierta o cerrada. Después se ajustan."
            >
              {(fieldProps) => (
                <Select
                  {...fieldProps}
                  value={sourceId}
                  // Por `data` y no por `isSuccess`: una recarga fallida deja la consulta en error
                  // con el catálogo anterior, que sigue sirviendo, y el campo quedaba trabado.
                  disabled={catalog.data === undefined}
                  onChange={(event) => pickSource(event.target.value)}
                >
                  <option value="">Ninguna, elijo a mano</option>
                  {sourceGroups(pastVacancies.data ?? [], clientId).map(([groupLabel, list]) => (
                    <optgroup key={groupLabel} label={groupLabel}>
                      {list.map((vacancy) => (
                        <option key={vacancy.id} value={vacancy.id}>
                          {sourceOptionLabel(vacancy, clientId)}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </Select>
              )}
            </Field>

            {pendingSource && (
              <ConfirmPanel
                consequence={`¿Reemplazar ${
                  selected.size === 1
                    ? 'la competencia que elegiste'
                    : `las ${selected.size} competencias que elegiste`
                } por ${
                  pendingSource.ids.length === 1 ? 'la' : `las ${pendingSource.ids.length}`
                } de «${pendingSource.label}»? Lo que marcaste a mano se pierde.`}
                cancelLabel="Conservar las mías"
                confirmLabel="Reemplazar"
                onCancel={keepMine}
                onConfirm={() => applySource(pendingSource)}
                restoreFocus={() => sourceRef.current?.querySelector('select')}
              />
            )}
            {sourceNote && !pendingSource && <p className={styles.sourceNote}>{sourceNote}</p>}
            {sourceFailure && <ErrorNote>{sourceFailure}</ErrorNote>}
          </div>
        )}

        <EditableList
          catalog={catalog}
          selected={selected}
          scored={NOTHING_SCORED}
          term={term}
          onlySelected={onlyChosen}
          onToggle={toggle}
        />

        {missingCompetencies && (
          <p id="nueva-vacante-competencias-error" className={styles.fieldError} role="alert">
            Elegí al menos una competencia: sin ellas no hay contra qué evaluar a los candidatos.
          </p>
        )}
      </section>

      {failure && <ErrorNote>{failure}</ErrorNote>}

      {discardAsked === 'bottom' ? (
        <ConfirmPanel
          consequence={discardConsequence}
          cancelLabel="Seguir editando"
          confirmLabel="Descartar"
          onCancel={() => setDiscardAsked(null)}
          onConfirm={discard}
          // «Cancelar» vuelve a aparecer en el lugar del panel. Si se descartó, ya no existe, y el
          // foco lo devuelve la página al botón de cabecera.
          restoreFocus={() => (discarding.current ? null : actionsRef.current?.querySelector('button'))}
        />
      ) : (
        <div ref={actionsRef} className={styles.formActions}>
          <Button type="button" variant="ghost" onClick={() => requestClose('bottom')}>
            Cancelar
          </Button>
          {/* También tras el éxito: mientras navega al detalle el formulario sigue en pantalla, y
              un segundo clic creaba otra vacante (o chocaba con el duplicado). */}
          <Button
            type="submit"
            variant="primary"
            loading={isSubmitting || create.isPending || create.isSuccess}
          >
            Crear vacante
          </Button>
        </div>
      )}
    </form>
  );
}

/**
 * Las de la empresa elegida van primero: lo más probable es que se repita un puesto de la misma
 * empresa. Sin empresa elegida, una sola lista.
 */
function sourceGroups(vacancies: Vacancy[], clientId: string): [string, Vacancy[]][] {
  const own = vacancies.filter((vacancy) => clientId && String(vacancy.clientId) === clientId);
  const others = vacancies.filter((vacancy) => !own.includes(vacancy));
  if (own.length === 0) return [['Vacantes anteriores', others]];
  const groups: [string, Vacancy[]][] = [[`De ${own[0].clientName}`, own]];
  if (others.length > 0) groups.push(['De otras empresas', others]);
  return groups;
}

function sourceOptionLabel(vacancy: Vacancy, clientId: string) {
  const parts = [vacancy.positionName];
  if (String(vacancy.clientId) !== clientId) parts.push(vacancy.clientName);
  parts.push(competencias(vacancy.competencyCount));
  return parts.join(' · ') + (vacancy.open ? '' : ' (cerrada)');
}
