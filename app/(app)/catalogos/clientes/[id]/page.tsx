'use client';

import React, { use, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import {
  catalogKeys,
  deactivateClient,
  getClient,
  getClientMonthlyHistory,
  reactivateClient,
  updateClient,
  type ClientInput,
} from '@/lib/api/catalog';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import {
  Button,
  EmptyState,
  ErrorNote,
  Field,
  InlineConfirm,
  PageHeader,
  ReadOnlyFacts,
  StatusTag,
  TableShell,
  TableSkeleton,
  TextInput,
} from '@/components/ui/Ui';
import { Perm } from '@/lib/auth/perm';
import { useCan } from '@/lib/auth/permissions';
import styles from './page.module.css';

function formatMonth(monthStr: string): string {
  try {
    const [year, month] = monthStr.split('-').map(Number);
    const date = new Date(year, (month || 1) - 1, 1);
    const name = date.toLocaleDateString('es-GT', { month: 'long', year: 'numeric' });
    return name.charAt(0).toUpperCase() + name.slice(1);
  } catch {
    return monthStr;
  }
}

export default function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const clientId = Number(resolvedParams.id);
  const queryClient = useQueryClient();
  const can = useCan();
  // Editar es `PUT /client/{id}` (CLIENT_MANAGE); dar de baja y reactivar, CATALOG_MANAGE.
  const canEdit = can(Perm.clientManage);
  const canToggleActive = can(Perm.catalogManage);

  const [failure, setFailure] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const clientQuery = useQuery({
    queryKey: catalogKeys.client(clientId),
    queryFn: () => getClient(clientId),
    enabled: !Number.isNaN(clientId) && clientId > 0,
  });

  const monthlyQuery = useQuery({
    queryKey: catalogKeys.clientMonthly(clientId, 12),
    queryFn: () => getClientMonthlyHistory(clientId, 12),
    enabled: !Number.isNaN(clientId) && clientId > 0,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ClientInput>();

  useEffect(() => {
    if (clientQuery.data) {
      reset({
        name: clientQuery.data.name,
        nit: clientQuery.data.nit ?? '',
        contactName: clientQuery.data.contactName ?? '',
        contactPhone1: clientQuery.data.contactPhone1 ?? '',
        contactPhone2: clientQuery.data.contactPhone2 ?? '',
        email: clientQuery.data.email ?? '',
      });
    }
  }, [clientQuery.data, reset]);

  const update = useMutation({
    mutationFn: (values: ClientInput) => updateClient(clientId, values),
    onSuccess: () => {
      setSaved(true);
      setFailure(null);
      queryClient.invalidateQueries({ queryKey: ['client'] });
      setTimeout(() => setSaved(false), 3000);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.is(ErrorCode.duplicate)) {
        setFailure('Ya existe otra empresa registrada con ese nombre o NIT.');
        return;
      }
      setFailure('No se pudieron guardar los cambios. Revisá los datos e intentá de nuevo.');
    },
  });

  const toggleActive = useMutation({
    mutationFn: () =>
      clientQuery.data?.active
        ? deactivateClient(clientId)
        : reactivateClient(clientId),
    onSuccess: () => {
      setFailure(null);
      queryClient.invalidateQueries({ queryKey: ['client'] });
    },
    onError: (error: unknown) => {
      const msg = error instanceof Error ? error.message : 'No se pudo cambiar el estado de la empresa.';
      setFailure(msg);
    },
  });

  const onSubmit = handleSubmit((data) => {
    setFailure(null);
    update.mutate({
      name: data.name.trim(),
      nit: data.nit?.trim() || null,
      contactName: data.contactName?.trim() || null,
      contactPhone1: data.contactPhone1?.trim() || null,
      contactPhone2: data.contactPhone2?.trim() || null,
      email: data.email?.trim() || null,
    });
  });

  if (clientQuery.isPending) {
    return <TableSkeleton columns={4} rows={6} />;
  }

  if (clientQuery.isError || !clientQuery.data) {
    return (
      <>
        <PageHeader
          title="Empresa cliente"
          back={{ href: '/catalogos?tab=clientes', label: 'Empresas cliente' }}
        />
        <ErrorNote onRetry={() => clientQuery.refetch()}>
          No se pudo cargar la información de la empresa cliente.
        </ErrorNote>
      </>
    );
  }

  const client = clientQuery.data;

  const toggleControl = (
    <InlineConfirm
      trigger={(open) => (
        <Button
          type="button"
          variant={client.active ? 'ghost' : 'secondary'}
          onClick={open}
        >
          {client.active ? 'Dar de baja' : 'Reactivar'}
        </Button>
      )}
      consequence={
        client.active
          ? 'La empresa no estará disponible para nuevas vacantes.'
          : 'La empresa volverá a estar activa.'
      }
      confirmLabel={client.active ? 'Dar de baja' : 'Reactivar'}
      pending={toggleActive.isPending}
      onConfirm={() => toggleActive.mutate()}
    />
  );

  return (
    <>
      <PageHeader
        title={client.name}
        subtitle="Ficha de cliente, datos de contacto e histórico mensual."
        back={{ href: '/catalogos?tab=clientes', label: 'Empresas cliente' }}
        actions={
          <StatusTag
            code={client.active ? 'ACTIVE' : 'INACTIVE'}
            name={client.active ? 'Activa' : 'De baja'}
          />
        }
      />

      {failure && <ErrorNote>{failure}</ErrorNote>}

      <div className={styles.layout}>
        {/* Columna Izquierda: Datos de la Empresa y Contacto */}
        <section className={styles.section} aria-label="Datos de la empresa">
          <h2 className={styles.sectionTitle}>Datos generales y fiscales</h2>
          {canEdit && (
            <p className={styles.sectionDescription}>
              Actualizá la razón social, número de NIT y persona de enlace.
            </p>
          )}

          {!canEdit ? (
            <>
              <ReadOnlyFacts
                facts={[
                  { label: 'Nombre de la empresa', value: client.name },
                  { label: 'NIT', value: client.nit },
                  { label: 'Persona de contacto', value: client.contactName },
                  { label: 'Teléfono principal', value: client.contactPhone1 },
                  { label: 'Teléfono secundario', value: client.contactPhone2 },
                  { label: 'Correo electrónico', value: client.email },
                ]}
              />
              {canToggleActive && <div className={styles.actionButtons}>{toggleControl}</div>}
            </>
          ) : (
            <form method="post" onSubmit={onSubmit} className={styles.form} noValidate>
              <Field
                label="Nombre de la empresa"
                error={errors.name?.message}
              >
                {(props) => (
                  <TextInput
                    {...props}
                    {...register('name', {
                      required: 'El nombre de la empresa es obligatorio.',
                      maxLength: { value: 200, message: 'Máximo 200 caracteres.' },
                    })}
                  />
                )}
              </Field>

              <Field
                label="NIT"
                hint="Opcional. Número de Identificación Tributaria (ej. 12345678-9)"
                error={errors.nit?.message}
              >
                {(props) => (
                  <TextInput
                    {...props}
                    {...register('nit', {
                      maxLength: { value: 15, message: 'Máximo 15 caracteres.' },
                      pattern: {
                        value: /^[0-9]+(-?[0-9Kk])?$/,
                        message: 'Formato de NIT inválido.',
                      },
                    })}
                  />
                )}
              </Field>

              <Field
                label="Persona de contacto"
                hint="Opcional. Nombre del enlace o persona de RRHH"
                error={errors.contactName?.message}
              >
                {(props) => (
                  <TextInput
                    {...props}
                    {...register('contactName', {
                      maxLength: { value: 200, message: 'Máximo 200 caracteres.' },
                    })}
                  />
                )}
              </Field>

              <Field
                label="Teléfono principal"
                hint="Opcional. Incluye código de país si aplica"
                error={errors.contactPhone1?.message}
              >
                {(props) => (
                  <TextInput
                    {...props}
                    type="tel"
                    {...register('contactPhone1', {
                      maxLength: { value: 20, message: 'Máximo 20 caracteres.' },
                    })}
                  />
                )}
              </Field>

              <Field
                label="Teléfono secundario"
                hint="Opcional"
                error={errors.contactPhone2?.message}
              >
                {(props) => (
                  <TextInput
                    {...props}
                    type="tel"
                    {...register('contactPhone2', {
                      maxLength: { value: 20, message: 'Máximo 20 caracteres.' },
                    })}
                  />
                )}
              </Field>

              <Field
                label="Correo electrónico"
                hint="Opcional"
                error={errors.email?.message}
              >
                {(props) => (
                  <TextInput
                    {...props}
                    type="email"
                    {...register('email', {
                      maxLength: { value: 254, message: 'Máximo 254 caracteres.' },
                    })}
                  />
                )}
              </Field>

              <div className={styles.formActions}>
                <div className={styles.actionButtons}>
                  <Button
                    type="submit"
                    variant="primary"
                    loading={update.isPending}
                    disabled={!isDirty}
                  >
                    Guardar cambios
                  </Button>

                  {canToggleActive && toggleControl}
                </div>

                {saved && <span className={styles.savedBadge}>✓ Guardado</span>}
              </div>
            </form>
          )}
        </section>

        {/* Columna Derecha: Histórico Mensual */}
        <section className={styles.section} aria-label="Histórico mensual">
          <h2 className={styles.sectionTitle}>Histórico mensual</h2>
          <p className={styles.sectionDescription}>
            Actividad de los últimos 12 meses. Los meses sin postulaciones se presentan en cero sin omitirse.
          </p>

          {monthlyQuery.isPending && <TableSkeleton columns={4} rows={6} />}

          {monthlyQuery.isError && (
            <ErrorNote onRetry={() => monthlyQuery.refetch()}>
              No se pudo cargar el histórico mensual.
            </ErrorNote>
          )}

          {monthlyQuery.data && monthlyQuery.data.length === 0 && (
            <EmptyState
              title="Sin actividad registrada"
              body="Esta empresa aún no cuenta con vacantes ni postulaciones registradas."
            />
          )}

          {monthlyQuery.data && monthlyQuery.data.length > 0 && (
            <TableShell>
              <thead>
                <tr>
                  <th scope="col">Mes</th>
                  <th scope="col">Postulaciones</th>
                  <th scope="col">Vacantes</th>
                  <th scope="col">Contrataciones</th>
                </tr>
              </thead>
              <tbody>
                {monthlyQuery.data.map((row) => (
                  <tr key={row.month}>
                    <td>{formatMonth(row.month)}</td>
                    <td data-numeric>{row.candidateCount}</td>
                    <td data-numeric>{row.vacancyCount}</td>
                    <td data-numeric>{row.hiredCount}</td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
          )}
        </section>
      </div>
    </>
  );
}
