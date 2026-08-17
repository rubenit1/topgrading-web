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
  listTemplates,
  listVacancies,
  vacancyKeys,
} from '@/lib/api/vacancy';
import { formatSalary } from '@/lib/snapshot/geometry';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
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
                <th scope="col">Perfil</th>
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
                  <td className={styles.muted}>
                    {vacancy.templateName}
                    <span className={styles.count}> · {vacancy.competencyCount} competencias</span>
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

type FormValues = {
  clientId: string;
  positionName: string;
  positionTemplateId: string;
  recruiterId: string;
  salaryMin: string;
  salaryMax: string;
};

function NewVacancyForm({ onDone }: { onDone: () => void }) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);

  const clients = useQuery({ queryKey: vacancyKeys.clients, queryFn: listClients });
  const templates = useQuery({ queryKey: vacancyKeys.templates, queryFn: listTemplates });
  const recruiters = useQuery({ queryKey: vacancyKeys.recruiters, queryFn: listRecruiters });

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
      setFailure(
        error instanceof ApiError && error.is(ErrorCode.duplicate)
          ? 'Ya existe una vacante con ese puesto para esta empresa.'
          : 'No se pudo crear la vacante. Intentá de nuevo.',
      );
    },
  });

  const templateOptions = templates.data ?? [];

  return (
    <form method="post"
      className={styles.form}
      onSubmit={handleSubmit((values) =>
        create.mutateAsync({
          clientId: Number(values.clientId),
          positionName: values.positionName.trim(),
          positionTemplateId: Number(values.positionTemplateId),
          recruiterId: Number(values.recruiterId),
          salaryMin: Number(values.salaryMin),
          salaryMax: Number(values.salaryMax),
        }),
      )}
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

        <Field
          label="Perfil de competencias"
          hint="Se copia al crear la vacante y después no cambia, aunque se edite la plantilla."
          error={errors.positionTemplateId?.message}
        >
          {(fieldProps) => (
            <Select
              {...fieldProps}
              {...register('positionTemplateId', { required: 'Elegí el perfil.' })}
            >
              <option value="">Elegir…</option>
              {templateOptions.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name} ({template.competencyCount})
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

      {failure && <ErrorNote>{failure}</ErrorNote>}

      {templateOptions.length > 0 &&
        templateOptions.every((template) => template.competencyCount === 0) && (
          <p className={styles.warn}>
            Los perfiles todavía no tienen competencias asignadas. La vacante se puede crear, pero
            no habrá nada que evaluar hasta que se carguen.
          </p>
        )}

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
