'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { BarChart3, Mail, UserPlus } from 'lucide-react';
import { getVacancy, setVacancyOpen, vacancyKeys } from '@/lib/api/vacancy';
import { applicationKeys, listApplicationsByVacancy } from '@/lib/api/application';
import { candidateKeys, enrolCandidate, resendCredentials } from '@/lib/api/candidate';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import {
  Button,
  EmptyState,
  ErrorNote,
  Field,
  PageHeader,
  StatusTag,
  TableShell,
  TableSkeleton,
  TextInput,
} from '@/components/ui/Ui';
import { EvaluationScope } from '@/components/vacancy/EvaluationScope';
import styles from './page.module.css';

/** The most the client will look at on one sheet, and what the API accepts. */
const MAX_COMPARED = 3;

/**
 * The hub of a process: who is in the shortlist, where each of them stands, and the way into the
 * Snapshot — individually, or two or three side by side, which is the deliverable the owner asked
 * for by name.
 */
export default function VacancyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const vacancyId = Number(id);
  const queryClient = useQueryClient();

  const [selected, setSelected] = useState<number[]>([]);
  const [enrolling, setEnrolling] = useState(false);
  const [confirmingClose, setConfirmingClose] = useState(false);

  const vacancy = useQuery({ queryKey: vacancyKeys.one(vacancyId), queryFn: () => getVacancy(vacancyId) });
  const applications = useQuery({
    queryKey: applicationKeys.byVacancy(vacancyId),
    queryFn: () => listApplicationsByVacancy(vacancyId),
  });

  const toggleOpen = useMutation({
    mutationFn: (open: boolean) => setVacancyOpen(vacancyId, open),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vacancy'] });
      setConfirmingClose(false);
    },
  });

  if (vacancy.isError) return <ErrorNote>No se encontró la vacante.</ErrorNote>;
  if (vacancy.isPending) return <TableSkeleton columns={4} />;

  const data = vacancy.data;
  // Only a submitted history can be drawn, so anyone still filling theirs in cannot be compared.
  const comparable = (applications.data ?? []).filter((application) => application.submittedAt !== null);

  function toggleSelection(applicationId: number) {
    setSelected((current) =>
      current.includes(applicationId)
        ? current.filter((value) => value !== applicationId)
        : current.length >= MAX_COMPARED
          ? current
          : [...current, applicationId],
    );
  }

  return (
    <>
      <PageHeader
        title={data.positionName}
        subtitle={
          <>
            {data.clientName} · {data.templateName} · {data.competencyCount} competencias · a cargo
            de {data.recruiterName}
          </>
        }
        actions={
          data.open ? (
            <>
              <Button
                onClick={() => setEnrolling((value) => !value)}
                aria-expanded={enrolling}
              >
                <UserPlus size={16} aria-hidden />
                Inscribir candidato
              </Button>
              {/* Cerrar es reversible con el botón que ocupa su mismo lugar, así que no va en rojo:
                  un rojo que no significa peligro enseña a ignorar el rojo que sí. Lo que sí hace
                  falta es decir qué se apaga, porque apaga tres cosas. */}
              <Button onClick={() => setConfirmingClose(true)}>Cerrar proceso</Button>
            </>
          ) : (
            <Button
              variant="primary"
              loading={toggleOpen.isPending}
              onClick={() => toggleOpen.mutate(true)}
            >
              Reabrir proceso
            </Button>
          )
        }
      />

      {confirmingClose && data.open && (
        <div className={styles.confirm} role="group" aria-label="Confirmar cierre del proceso">
          <p className={styles.confirmText}>
            Al cerrar, este proceso queda solo para consultar: no se podrá inscribir a nadie,
            evaluar ni reenviar accesos. Se puede reabrir después.
          </p>
          <div className={styles.confirmActions}>
            <Button variant="ghost" onClick={() => setConfirmingClose(false)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              loading={toggleOpen.isPending}
              onClick={() => toggleOpen.mutate(false)}
            >
              Cerrar proceso
            </Button>
          </div>
        </div>
      )}

      {toggleOpen.isError && (
        <ErrorNote>
          No se pudo cambiar el estado del proceso. Sigue como estaba; intentá de nuevo.
        </ErrorNote>
      )}

      {!data.open && (
        <p className={styles.closedNote}>
          Este proceso está cerrado: se puede consultar y comparar historiales, pero no inscribir a
          nadie, evaluar ni reenviar accesos. Reabrilo para retomarlo.
        </p>
      )}

      {enrolling && data.open && <EnrolForm vacancyId={vacancyId} onDone={() => setEnrolling(false)} />}

      <section aria-labelledby="terna">
        <div className={styles.sectionHead}>
          <h2 id="terna" className={styles.sectionTitle}>
            Candidatos
          </h2>

          {/* The comparison lives here because a shortlist is what gets compared: the sheet is
              for one vacancy, and the API refuses to mix them. */}
          <div className={styles.compareBar}>
            <span className={styles.compareHint}>
              {selected.length === 0
                ? `Elegí 2 o 3 para armar la lámina comparativa`
                : `${selected.length} de ${MAX_COMPARED} elegidos`}
            </span>
            {/* Un enlace, no un botón: lleva a otra pantalla. Deshabilitado se rinde como texto
                para que no quede un enlace que no lleva a ninguna parte. */}
            {selected.length >= 2 ? (
              <Link
                href={`/snapshot/comparar?ids=${selected.join(',')}`}
                className={styles.compareLink}
              >
                <BarChart3 size={16} aria-hidden />
                Comparar
              </Link>
            ) : (
              <span className={`${styles.compareLink} ${styles.compareLinkOff}`} aria-disabled="true">
                <BarChart3 size={16} aria-hidden />
                Comparar
              </span>
            )}
          </div>
        </div>

        {applications.isPending && <TableSkeleton columns={5} />}

        {/* Sin esta rama la pantalla quedaba muda al fallar la consulta: `isPending` en falso y
            `data` en undefined no dibujan ni tabla, ni vacío, ni error. */}
        {applications.isError && (
          <ErrorNote>
            No se pudo cargar la lista de candidatos.{' '}
            <button type="button" className={styles.retry} onClick={() => applications.refetch()}>
              Reintentar
            </button>
          </ErrorNote>
        )}

        {applications.data?.length === 0 && (
          <EmptyState
            title="Todavía no hay nadie en este proceso"
            body="Al inscribir a una persona se le crea la cuenta y se le envían las credenciales para que llene su historial profesional."
            action={
              data.open ? (
                <Button variant="primary" onClick={() => setEnrolling(true)}>
                  Inscribir al primero
                </Button>
              ) : undefined
            }
          />
        )}

        {applications.data && applications.data.length > 0 && (
          <TableShell>
            <thead>
              <tr>
                <th scope="col" className={styles.pick}>
                  <span className="sr-only">Comparar</span>
                </th>
                <th scope="col">Candidato</th>
                <th scope="col">Estado</th>
                <th scope="col">Señales</th>
                <th scope="col" />
              </tr>
            </thead>
            <tbody>
              {applications.data.map((application) => {
                const submitted = application.submittedAt !== null;
                const checked = selected.includes(application.id);

                return (
                  <tr key={application.id}>
                    <td className={styles.pick}>
                      {/* La etiqueta existe para el área de clic: la casilla nativa mide ~13 px y
                          WCAG 2.2 AA (2.5.8) pide 24. */}
                      <label className={styles.pickTarget}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!submitted || (!checked && selected.length >= MAX_COMPARED)}
                          onChange={() => toggleSelection(application.id)}
                          aria-label={`Comparar a ${application.candidateName}`}
                        />
                      </label>
                    </td>
                    <td>
                      <span className={styles.name}>{application.candidateName}</span>
                      {!submitted && <span className={styles.pending}>aún no envía</span>}
                    </td>
                    <td>
                      <StatusTag code={application.statusCode} name={application.statusName} />
                    </td>
                    <td>
                      {application.flagCount > 0 ? (
                        <span className={styles.flags}>
                          {application.flagCount}{' '}
                          {application.flagCount === 1 ? 'inconsistencia' : 'inconsistencias'}
                        </span>
                      ) : (
                        <span className={styles.muted}>—</span>
                      )}
                    </td>
                    <td className={styles.rowActions}>
                      <div className={styles.rowActionsInner}>
                        {submitted && data.open && (
                          <Link href={`/evaluacion/${application.id}`} className={styles.action}>
                            Evaluar
                          </Link>
                        )}
                        <Link href={`/snapshot/${application.id}`} className={styles.action}>
                          Ver historial
                        </Link>
                        {/* Quien ya envió su historial no necesita volver a entrar, y en un proceso
                            cerrado no entra nadie. */}
                        {!submitted && data.open && (
                          <ResendButton candidateId={application.candidateId} />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </TableShell>
        )}

        {comparable.length < 2 && (applications.data?.length ?? 0) > 0 && (
          <p className={styles.compareNote}>
            Para comparar hacen falta al menos dos historiales enviados. Por ahora hay{' '}
            {comparable.length}.
          </p>
        )}
      </section>

      {/* Debajo de la terna: el trabajo diario de esta pantalla es la lista de candidatos. La
          configuración se abre sola cuando todavía no hay nadie, que es cuando se configura. */}
      <EvaluationScope
        vacancyId={vacancyId}
        templateName={data.templateName}
        open={data.open}
        hasApplications={applications.data && applications.data.length > 0}
      />
    </>
  );
}

/**
 * El reenvío tiene límite del lado del servidor, así que el caso frecuente no es el fallo de red:
 * es "ya se reenvió demasiadas veces". Sin `onError` ese era justo el que se tragaba, y la
 * reclutadora se quedaba creyendo que el correo salió.
 */
function ResendButton({ candidateId }: { candidateId: number }) {
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const resend = useMutation({
    mutationFn: () => resendCredentials(candidateId),
    onSuccess: () => {
      setFailure(null);
      setSent(true);
    },
    onError: (error) => {
      setFailure(
        error instanceof ApiError && error.is(ErrorCode.businessRule)
          ? 'No se reenvió: ya se mandó el acceso varias veces. Probá más tarde.'
          : 'No se reenvió el acceso. Intentá de nuevo.',
      );
    },
  });

  return (
    <>
      <Button
        variant="ghost"
        loading={resend.isPending}
        disabled={sent}
        onClick={() => {
          setFailure(null);
          resend.mutate();
        }}
        title="Reenviar el correo con las credenciales"
      >
        <Mail size={14} aria-hidden />
        {sent ? 'Enviado' : 'Reenviar acceso'}
      </Button>
      {failure && (
        <span className={styles.rowError} role="alert">
          {failure}
        </span>
      )}
    </>
  );
}

type EnrolValues = { nationalId: string; fullName: string; email: string };

/**
 * Enrolment is one operation on purpose: find the person by DPI or create them, and attach them
 * to this vacancy. A returning candidate keeps their account — and fills the form again from
 * scratch, because a Snapshot already sent to a client must never change underneath.
 */
function EnrolForm({ vacancyId, onDone }: { vacancyId: number; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<EnrolValues>();

  const enrol = useMutation({
    mutationFn: enrolCandidate,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: applicationKeys.byVacancy(vacancyId) });
      queryClient.invalidateQueries({ queryKey: candidateKeys.search('') });
      setResult(
        data.credentialsSent
          ? 'Listo. Se le enviaron las credenciales por correo.'
          : 'Listo. Ya tenía cuenta en la plataforma, así que entra con la contraseña que ya usa.',
      );
      reset();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.is(ErrorCode.duplicate)) {
        setFailure('Esta persona ya está inscrita en esta vacante.');
        return;
      }
      // 42201 llega cuando la vacante se cerró desde otra sesión: la base es compartida y el
      // botón que abrió este formulario pudo dejar de existir mientras se escribía.
      if (error instanceof ApiError && error.is(ErrorCode.businessRule)) {
        setFailure('Esta vacante se cerró. Reabrila para poder inscribir a alguien.');
        return;
      }
      setFailure('No se pudo inscribir. Revisá los datos e intentá de nuevo.');
    },
  });

  return (
    <form
      className={styles.form}
      onSubmit={handleSubmit((values) => {
        setFailure(null);
        setResult(null);
        return enrol.mutateAsync({ ...values, vacancyId });
      })}
    >
      <div className={styles.formGrid}>
        <Field
          label="DPI"
          hint="13 dígitos. Es lo que reconoce a alguien que ya pasó por otro proceso."
          error={errors.nationalId?.message}
        >
          <TextInput
            inputMode="numeric"
            autoComplete="off"
            placeholder="1234567890123"
            {...register('nationalId', {
              required: 'Escribí el DPI.',
              pattern: { value: /^\d{13}$/, message: 'El DPI son 13 dígitos.' },
            })}
          />
        </Field>

        <Field label="Nombre completo" error={errors.fullName?.message}>
          <TextInput
            autoComplete="off"
            {...register('fullName', { required: 'Escribí el nombre.' })}
          />
        </Field>

        <Field
          label="Correo"
          hint="Ahí le llega el acceso para llenar su historial."
          error={errors.email?.message}
        >
          <TextInput
            type="email"
            autoComplete="off"
            {...register('email', {
              required: 'Escribí el correo.',
              pattern: { value: /^[^@\s]+@[^@\s]+\.[^@\s]+$/, message: 'Ese correo no es válido.' },
            })}
          />
        </Field>
      </div>

      {failure && <ErrorNote>{failure}</ErrorNote>}
      {result && (
        <p className={styles.ok} role="status">
          {result}
        </p>
      )}

      <div className={styles.formActions}>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cerrar
        </Button>
        <Button type="submit" variant="primary" loading={enrol.isPending}>
          Inscribir
        </Button>
      </div>
    </form>
  );
}
