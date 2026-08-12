'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { BarChart3, Mail, UserPlus } from 'lucide-react';
import {
  getVacancy,
  getVacancyCompetencies,
  setVacancyOpen,
  vacancyKeys,
} from '@/lib/api/vacancy';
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

  const vacancy = useQuery({ queryKey: vacancyKeys.one(vacancyId), queryFn: () => getVacancy(vacancyId) });
  const competencies = useQuery({
    queryKey: vacancyKeys.competencies(vacancyId),
    queryFn: () => getVacancyCompetencies(vacancyId),
  });
  const applications = useQuery({
    queryKey: applicationKeys.byVacancy(vacancyId),
    queryFn: () => listApplicationsByVacancy(vacancyId),
  });

  const toggleOpen = useMutation({
    mutationFn: (open: boolean) => setVacancyOpen(vacancyId, open),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['vacancy'] }),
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
            {data.clientName} · {data.templateName} · {competencies.data?.length ?? data.competencyCount}{' '}
            competencias · a cargo de {data.recruiterName}
          </>
        }
        actions={
          <>
            <Button onClick={() => setEnrolling((value) => !value)}>
              <UserPlus size={16} aria-hidden />
              Inscribir candidato
            </Button>
            <Button
              variant={data.open ? 'danger' : 'secondary'}
              loading={toggleOpen.isPending}
              onClick={() => toggleOpen.mutate(!data.open)}
            >
              {data.open ? 'Cerrar proceso' : 'Reabrir proceso'}
            </Button>
          </>
        }
      />

      {!data.open && (
        <p className={styles.closedNote}>
          Este proceso está cerrado. Los historiales siguen disponibles para consultar.
        </p>
      )}

      {enrolling && <EnrolForm vacancyId={vacancyId} onDone={() => setEnrolling(false)} />}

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

        {applications.data?.length === 0 && (
          <EmptyState
            title="Todavía no hay nadie en este proceso"
            body="Al inscribir a una persona se le crea la cuenta y se le envían las credenciales para que llene su historial profesional."
            action={
              <Button variant="primary" onClick={() => setEnrolling(true)}>
                Inscribir al primero
              </Button>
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
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!submitted || (!checked && selected.length >= MAX_COMPARED)}
                        onChange={() => toggleSelection(application.id)}
                        aria-label={`Comparar a ${application.candidateName}`}
                      />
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
                      {submitted && (
                        <Link href={`/evaluacion/${application.id}`} className={styles.action}>
                          Evaluar
                        </Link>
                      )}
                      <Link href={`/snapshot/${application.id}`} className={styles.action}>
                        Ver historial
                      </Link>
                      <ResendButton candidateId={application.candidateId} />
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
    <Button
      variant="ghost"
      loading={resend.isPending}
      disabled={sent}
      onClick={() => resend.mutate()}
      title="Reenviar el correo con las credenciales"
    >
      <Mail size={14} aria-hidden />
      {sent ? 'Enviado' : 'Reenviar acceso'}
    </Button>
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
      {result && <p className={styles.ok}>{result}</p>}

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
