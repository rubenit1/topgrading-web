'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Plus } from 'lucide-react';
import {
  createVacancy,
  listClients,
  listRecruiters,
  listVacancies,
  vacancyKeys,
} from '@/lib/api/vacancy';
import { formatSalary } from '@/lib/snapshot/geometry';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { catalogKeys, listCompetencies } from '@/lib/api/catalog';
import { CompetencySearch, EditableList } from '@/components/vacancy/EvaluationScope';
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
import styles from './page.module.css';

type Filter = 'open' | 'closed' | 'all';

export default function VacanciesPage() {
  const [filter, setFilter] = useState<Filter>('open');
  const [creating, setCreating] = useState(false);

  const open = filter === 'all' ? null : filter === 'open';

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
          <Button variant="primary" onClick={() => setCreating((value) => !value)}>
            <Plus size={16} aria-hidden />
            Nueva vacante
          </Button>
        }
      />

      {/* Inline rather than a modal: creating a vacancy is a normal step of the work, and a
          dialog would hide the list she is comparing against while she types. */}
      {creating && <NewVacancyForm onDone={() => setCreating(false)} />}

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
              <Button variant="primary" onClick={() => setCreating(true)}>
                Crear la primera
              </Button>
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

/** Al crear todavía no hay nada calificado que proteger. */
const NOTHING_SCORED: ReadonlySet<number> = new Set();

type FormValues = {
  clientId: string;
  positionName: string;
  recruiterId: string;
  salaryMin: string;
  salaryMax: string;
};

function NewVacancyForm({ onDone }: { onDone: () => void }) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [term, setTerm] = useState('');
  // El aviso de "elegí al menos una" espera al primer intento de guardar, como los demás campos.
  const [triedSubmit, setTriedSubmit] = useState(false);

  const clients = useQuery({ queryKey: vacancyKeys.clients, queryFn: listClients });
  const recruiters = useQuery({ queryKey: vacancyKeys.recruiters, queryFn: listRecruiters });
  // Misma clave que el editor del detalle: el catálogo queda en caché para cuando lo abra.
  const catalog = useQuery({
    queryKey: catalogKeys.competencies(true),
    queryFn: () => listCompetencies(true),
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
    formState: { errors, isSubmitting },
  } = useForm<FormValues>();

  const create = useMutation({
    mutationFn: createVacancy,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vacancy'] });
      onDone();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.is(ErrorCode.duplicate)) {
        setFailure('Ya existe una vacante con ese puesto para esta empresa.');
        return;
      }
      // Al crear, fn_crud_vacancy sólo devuelve 40401 por una competencia retirada del catálogo
      // entre que se cargó la lista y se guardó. Reintentar igual fallaría otra vez.
      if (error instanceof ApiError && error.is(ErrorCode.notFound)) {
        setFailure(
          'Una de las competencias elegidas se retiró del catálogo mientras armabas la vacante. ' +
            'Recargá la página y volvé a elegirlas.',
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
    if (selected.size === 0) return;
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
      className={styles.form}
      onSubmit={(event) => {
        setTriedSubmit(true);
        setFailure(null);
        return submit(event);
      }}
    >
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
          label="Rango salarial ofrecido — mínimo"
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

        <Field label="Rango salarial ofrecido — máximo" error={errors.salaryMax?.message}>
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
          <CompetencySearch term={term} onChange={setTerm} />
        </div>

        <EditableList
          catalog={catalog}
          selected={selected}
          scored={NOTHING_SCORED}
          term={term}
          onToggle={toggle}
        />

        {missingCompetencies && (
          <p id="nueva-vacante-competencias-error" className={styles.fieldError} role="alert">
            Elegí al menos una competencia: sin ellas no hay contra qué evaluar a los candidatos.
          </p>
        )}
      </section>

      {failure && <ErrorNote>{failure}</ErrorNote>}

      <div className={styles.formActions}>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={isSubmitting || create.isPending}>
          Crear vacante
        </Button>
      </div>
    </form>
  );
}
