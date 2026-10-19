'use client';

import React, { use, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Mail } from 'lucide-react';
import {
  candidateKeys,
  getCandidate,
  listCandidateApplications,
  resendCredentials,
  updateCandidateContact,
} from '@/lib/api/candidate';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { maskNationalId } from '@/lib/format/nationalId';
import {
  Button,
  ErrorNote,
  Field,
  LoadFailure,
  PageHeader,
  RowAction,
  RowActions,
  StatusTag,
  TableShell,
  ReadOnlyFacts,
  TableSkeleton,
  TextInput,
} from '@/components/ui/Ui';
import { Perm } from '@/lib/auth/perm';
import { useCan } from '@/lib/auth/permissions';
import styles from './page.module.css';

/**
 * La ficha de una persona: sus datos de contacto y todos los procesos en los que ha estado.
 *
 * La persona vive una sola vez en la base aunque participe en varias vacantes — por eso esta
 * pantalla existe. Cada proceso, en cambio, arranca de cero: el historial se llena de nuevo, y un
 * Snapshot ya entregado no cambia por algo que el candidato edite después.
 */
export default function CandidatoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const candidateId = Number(id);
  const [showDpi, setShowDpi] = useState(false);
  const can = useCan();
  const seesProcesses = can(Perm.applicationRead); // GET /application?candidateId

  const candidate = useQuery({
    queryKey: candidateKeys.one(candidateId),
    queryFn: () => getCandidate(candidateId),
    retry: false,
  });

  const processes = useQuery({
    queryKey: candidateKeys.processes(candidateId),
    queryFn: () => listCandidateApplications(candidateId),
    enabled: candidate.isSuccess && seesProcesses,
  });

  if (candidate.isPending) return <TableSkeleton columns={4} />;
  if (candidate.isError) {
    return (
      <LoadFailure
        error={candidate.error}
        missingText="No se encontró a esta persona en la base de datos."
        backHref="/candidatos"
        backLabel="Volver a la lista de candidatos"
      />
    );
  }

  const data = candidate.data;

  return (
    <>
      <PageHeader
        title={data.fullName}
        subtitle={
          <>
            <span className={styles.dpiWrap}>
              DPI {showDpi ? data.nationalId : maskNationalId(data.nationalId)}
              <button
                type="button"
                className={styles.revealDpi}
                onClick={() => setShowDpi((v) => !v)}
                aria-label={showDpi ? 'Ocultar DPI' : 'Ver DPI completo'}
              >
                {showDpi ? 'Ocultar' : 'Ver DPI completo'}
              </button>
            </span>
            {' · '}
            {data.applicationCount}{' '}
            {data.applicationCount === 1 ? 'proceso' : 'procesos'}
            {data.openCount > 0 && ` · ${data.openCount} en curso`}
          </>
        }
        // Reenviar el acceso es `POST /candidate/{id}/resend-credentials`: CANDIDATE_CREATE.
        actions={can(Perm.candidateCreate) && <ResendButton candidateId={candidateId} />}
      />

      <div className={styles.columnas}>
        {seesProcesses && (
          <section aria-labelledby="procesos">
            <h2 id="procesos" className={styles.titulo}>
              Procesos
            </h2>

            {processes.isPending && <TableSkeleton columns={3} rows={2} />}

            {processes.data?.length === 0 && (
              <p className={styles.vacio}>Todavía no participa en ningún proceso.</p>
            )}

            {processes.data && processes.data.length > 0 && (
              <TableShell>
                <thead>
                  <tr>
                    <th scope="col">Vacante</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Señales</th>
                    <th scope="col" aria-label="Acciones" />
                  </tr>
                </thead>
                <tbody>
                  {processes.data.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <span className={styles.puesto}>{p.positionName}</span>
                        <span className={styles.cliente}>{p.clientName}</span>
                      </td>
                      <td>
                        <StatusTag code={p.statusCode} name={p.statusName} />
                      </td>
                      <td className={styles.muted}>
                        {p.flagCount > 0 ? `${p.flagCount}` : '—'}
                      </td>
                      <td>
                        <RowActions>
                          {p.submittedAt && can(Perm.evaluationRead) && (
                            <RowAction href={`/evaluacion/${p.id}`} primary>
                              Evaluar
                            </RowAction>
                          )}
                          {can(Perm.snapshotRead) && (
                            <RowAction href={`/perfil/${p.id}`}>
                              Ver historial
                            </RowAction>
                          )}
                        </RowActions>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </TableShell>
            )}
          </section>
        )}

        {/* Corregir nombre o correo es `PUT /candidate/{id}/contact`: CANDIDATE_UPDATE. */}
        {can(Perm.candidateUpdate) ? (
          <ContactForm candidateId={candidateId} fullName={data.fullName} email={data.email} />
        ) : (
          <section aria-labelledby="contacto" className={styles.contacto}>
            <h2 id="contacto" className={styles.titulo}>
              Contacto
            </h2>
            <ReadOnlyFacts
              facts={[
                { label: 'Nombre', value: data.fullName },
                { label: 'Correo', value: data.email },
              ]}
            />
          </section>
        )}
      </div>
    </>
  );
}

function ResendButton({ candidateId }: { candidateId: number }) {
  const [sent, setSent] = useState(false);
  const resend = useMutation({
    mutationFn: () => resendCredentials(candidateId),
    onSuccess: () => setSent(true),
  });

  return (
    <Button loading={resend.isPending} disabled={sent} onClick={() => resend.mutate()}>
      <Mail size={16} aria-hidden />
      {sent ? 'Acceso reenviado' : 'Reenviar acceso'}
    </Button>
  );
}

function ContactForm({
  candidateId,
  fullName,
  email,
}: {
  candidateId: number;
  fullName: string;
  email: string;
}) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm({ defaultValues: { fullName, email } });

  const save = useMutation({
    mutationFn: (values: { fullName: string; email: string }) =>
      updateCandidateContact(candidateId, values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: candidateKeys.one(candidateId) });
      setSaved(true);
    },
    // Por código, no por status: 409 cubre varios conflictos distintos y afirmar "ese correo ya
    // pertenece a otra cuenta" ante cualquiera de ellos sería inventar la causa.
    onError: (error) =>
      setFailure(
        error instanceof ApiError && error.is(ErrorCode.duplicateEmail)
          ? 'Ese correo ya pertenece a otra cuenta.'
          : 'No se pudo guardar.',
      ),
  });

  return (
    <section aria-labelledby="contacto" className={styles.contacto}>
      <h2 id="contacto" className={styles.titulo}>
        Contacto
      </h2>

      <form
        method="post"
        className={styles.formulario}
        onSubmit={handleSubmit((values) => {
          setFailure(null);
          setSaved(false);
          return save.mutateAsync(values);
        })}
      >
        <Field label="Nombre" error={errors.fullName?.message}>
          {(fieldProps) => (
            <TextInput
              {...fieldProps}
              {...register('fullName', { required: 'El nombre no puede quedar vacío.' })}
            />
          )}
        </Field>

        <Field
          label="Correo"
          hint="Quien controla el correo controla la cuenta: cambiarlo cierra todas sus sesiones y queda registrado."
          error={errors.email?.message}
        >
          {(fieldProps) => (
            <TextInput
              {...fieldProps}
              type="email"
              {...register('email', {
                required: 'El correo no puede quedar vacío.',
                pattern: { value: /^[^@\s]+@[^@\s]+\.[^@\s]+$/, message: 'Ese correo no es válido.' },
              })}
            />
          )}
        </Field>

        {failure && <ErrorNote>{failure}</ErrorNote>}
        {saved && <p className={styles.ok}>Guardado.</p>}

        <Button type="submit" disabled={!isDirty} loading={save.isPending}>
          Guardar cambios
        </Button>
      </form>
    </section>
  );
}
