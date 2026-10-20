'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import {
  candidateKeys,
  createCandidate,
  enrolCandidate,
  searchCandidates,
  type EnrolResult,
} from '@/lib/api/candidate';
import { applicationKeys } from '@/lib/api/application';
import { listVacancies, vacancyKeys, type Vacancy } from '@/lib/api/vacancy';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { Perm } from '@/lib/auth/perm';
import { useCan } from '@/lib/auth/permissions';
import { isValidNationalId, validateNationalId } from '@/lib/validation/nationalId';
import { Button, ErrorNote, Field, PageHeader, Select, TextInput } from '@/components/ui/Ui';
import styles from './page.module.css';

type FormValues = {
  nationalId: string;
  fullName: string;
  email: string;
  vacancyId: string;
};

/** Lo que pasó al guardar, dicho con lo que la reclutadora necesita para seguir. */
type Outcome =
  | { kind: 'pool' }
  | { kind: 'enrolled'; vacancy: Vacancy; result: EnrolResult };

/**
 * Las vacantes abiertas agrupadas por empresa, empresas y puestos en orden alfabético. La
 * reclutadora piensa "la plaza de jefe de planta de Polinsa": busca primero la empresa y adentro
 * el puesto, que es justo lo que da un grupo por empresa.
 */
function groupByClient(vacancies: Vacancy[]): [string, Vacancy[]][] {
  const byClient = new Map<string, Vacancy[]>();
  for (const vacancy of vacancies) {
    const list = byClient.get(vacancy.clientName) ?? [];
    list.push(vacancy);
    byClient.set(vacancy.clientName, list);
  }
  const compare = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' });
  return [...byClient.entries()]
    .sort(([a], [b]) => compare(a, b))
    .map(([client, list]) => [client, list.sort((a, b) => compare(a.positionName, b.positionName))]);
}

const processName = (vacancy: Vacancy) => `${vacancy.positionName} (${vacancy.clientName})`;

/** `useSearchParams` necesita su límite de Suspense para que la ruta no deje de prerenderizarse. */
export default function NewCandidatePage() {
  return (
    <Suspense fallback={null}>
      <NewCandidate />
    </Suspense>
  );
}

function NewCandidate() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const can = useCan();

  // Elegir la vacante es leer las abiertas (GET /vacancy, VACANCY_READ). Inscribir es
  // POST /candidate/enrol, que la API cuida con CANDIDATE_CREATE; se pide también CANDIDATE_READ,
  // igual que en el detalle de la vacante, porque después del guardado el camino natural es abrir
  // la ficha de la persona. Sin alguno de los tres, la pantalla registra en el banco como siempre.
  const canEnrol = can(Perm.vacancyRead) && can(Perm.candidateCreate) && can(Perm.candidateRead);

  const linkedVacancyId = Number(searchParams.get('vacante')) || null;

  const [failure, setFailure] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const vacancies = useQuery({
    queryKey: vacancyKeys.list(true, null),
    queryFn: () => listVacancies({ open: true }),
    enabled: canEnrol,
  });

  const groups = useMemo(() => groupByClient(vacancies.data ?? []), [vacancies.data]);
  const linkedVacancy = vacancies.data?.find((v) => v.id === linkedVacancyId) ?? null;
  // El enlace puede venir de una vacante que se cerró entre que se copió y se abrió. Se avisa en vez
  // de dejar el campo vacío sin explicación.
  const linkedIsGone = canEnrol && linkedVacancyId !== null && vacancies.isSuccess && !linkedVacancy;
  // Con el enlace de una vacante pero sin permiso para inscribir, ignorarlo en silencio haría
  // creer que la persona quedó en el proceso.
  const linkedNotAllowed = linkedVacancyId !== null && !canEnrol;

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    getFieldState,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: { nationalId: '', fullName: '', email: '', vacancyId: '' },
  });

  // La vacante del enlace se elige cuando la lista llega, que puede ser después de que la
  // reclutadora empezó a escribir: se toca sólo ese campo, y sólo si ella no lo cambió ya.
  useEffect(() => {
    if (linkedVacancy && !getFieldState('vacancyId').isDirty) {
      setValue('vacancyId', String(linkedVacancy.id));
    }
  }, [linkedVacancy, getFieldState, setValue]);

  const selectedId = Number(watch('vacancyId')) || null;
  const selected = vacancies.data?.find((v) => v.id === selectedId) ?? null;

  // Con vacante elegida, un DPI que ya existe no da error: la API inscribe a esa persona con su
  // cuenta e ignora el nombre y el correo escritos. Se averigua antes de guardar para que la
  // reclutadora vea a quién va a inscribir, y no lo descubra después (un DPI mal tecleado
  // inscribiría a otra persona). La búsqueda por DPI queda auditada como cualquier otra.
  const typedDpi = (watch('nationalId') ?? '').trim();
  const dpiLookup = useQuery({
    queryKey: candidateKeys.search(typedDpi),
    queryFn: () => searchCandidates(typedDpi),
    enabled: canEnrol && selected !== null && isValidNationalId(typedDpi),
  });
  const dpiOwner =
    selected && isValidNationalId(typedDpi) && dpiLookup.data
      ? (dpiLookup.data.find((c) => c.nationalIdLast4 === typedDpi.slice(-4)) ?? null)
      : null;

  function explain(error: unknown, enrolling: boolean): string {
    // Cada colisión se corrige distinto, así que cada una tiene su código y su mensaje: un DPI
    // repetido significa que la persona ya está en el banco (hay que buscarla, no volver a
    // crearla); un correo repetido significa que ese buzón es de otra cuenta y hay que cambiarlo.
    if (error instanceof ApiError && error.is(ErrorCode.duplicateNationalId)) {
      return 'Ese DPI ya está registrado en el banco de talentos. Buscalo en Candidatos en vez de volver a crearlo.';
    }
    if (error instanceof ApiError && error.is(ErrorCode.duplicateEmail)) {
      return 'Ese correo ya pertenece a otra cuenta. Escribí uno distinto para esta persona.';
    }
    if (enrolling && error instanceof ApiError && error.is(ErrorCode.vacancyClosed)) {
      return 'Esa vacante se cerró mientras llenabas el formulario. Elegí otra o dejala sin vacante.';
    }
    if (enrolling && error instanceof ApiError && error.is(ErrorCode.duplicate)) {
      return 'Esta persona ya está inscrita en esa vacante. No hace falta volver a inscribirla.';
    }
    if (enrolling && error instanceof ApiError && error.is(ErrorCode.targetAccountDeactivated)) {
      return 'Ese DPI es de una cuenta dada de baja. Reactivala desde Usuarios antes de inscribirla.';
    }
    if (enrolling && error instanceof ApiError && error.is(ErrorCode.notFound)) {
      return 'Esa vacante ya no existe. Elegí otra o dejala sin vacante.';
    }
    return enrolling
      ? 'No se pudo registrar ni inscribir al candidato. Revisá los datos e intentá de nuevo.'
      : 'No se pudo registrar al candidato. Revisá los datos e intentá de nuevo.';
  }

  const create = useMutation({
    mutationFn: createCandidate,
    // El alta tiene un solo camino de éxito: la persona se creó. Un DPI ya registrado sale por
    // 40905 y un correo ajeno por 40906, los dos por onError.
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: candidateKeys.search('') });
      setOutcome({ kind: 'pool' });
    },
    onError: (error) => setFailure(explain(error, false)),
  });

  // Un solo paso y un solo correo: la persona se crea y queda inscrita en la misma llamada. Antes
  // había que registrarla acá y después inscribirla desde la vacante.
  const enrol = useMutation({
    mutationFn: (input: { values: FormValues; vacancy: Vacancy }) =>
      enrolCandidate({
        nationalId: input.values.nationalId,
        fullName: input.values.fullName,
        email: input.values.email,
        vacancyId: input.vacancy.id,
      }),
    onSuccess: (data, input) => {
      queryClient.invalidateQueries({ queryKey: candidateKeys.search('') });
      queryClient.invalidateQueries({ queryKey: applicationKeys.byVacancy(input.vacancy.id) });
      queryClient.invalidateQueries({ queryKey: vacancyKeys.one(input.vacancy.id) });
      setOutcome({
        kind: 'enrolled',
        vacancy: input.vacancy,
        result: data,
      });
    },
    onError: (error) => setFailure(explain(error, true)),
  });

  function startOver() {
    setOutcome(null);
    setFailure(null);
    reset({
      nationalId: '',
      fullName: '',
      email: '',
      vacancyId: linkedVacancy ? String(linkedVacancy.id) : '',
    });
  }

  return (
    <>
      <PageHeader
        title="Nuevo candidato"
        subtitle={
          canEnrol
            ? 'Registrá a una persona en el banco de talentos y, si ya sabés para qué proceso es, inscribila de una vez.'
            : 'Registrá a una persona en el banco de talento global de Assertive Selection.'
        }
        back={{ href: '/candidatos', label: 'Candidatos' }}
      />

      <section className={styles.formSection} aria-label="Formulario de registro">
        {outcome ? (
          <Result outcome={outcome} onAnother={startOver} />
        ) : (
          <form
            method="post"
            className={styles.form}
            onSubmit={handleSubmit((values) => {
              setFailure(null);
              if (selected) return enrol.mutateAsync({ values, vacancy: selected }).catch(() => {});
              const { nationalId, fullName, email } = values;
              return create.mutateAsync({ nationalId, fullName, email }).catch(() => {});
            })}
          >
            <Field
              label="DPI"
              hint="13 dígitos, tal como aparece en el documento oficial."
              error={errors.nationalId?.message}
            >
              {(field) => (
                <TextInput
                  {...field}
                  autoFocus
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="1234567890123"
                  {...register('nationalId', {
                    required: 'Escribí el DPI.',
                    validate: validateNationalId,
                  })}
                />
              )}
            </Field>

            <Field label="Nombre completo" error={errors.fullName?.message}>
              {(field) => (
                <TextInput
                  {...field}
                  autoComplete="off"
                  placeholder="Nombre y Apellidos"
                  {...register('fullName', { required: 'Escribí el nombre completo.' })}
                />
              )}
            </Field>

            <Field
              label="Correo electrónico"
              hint="Dirección donde recibirá la información de acceso."
              error={errors.email?.message}
            >
              {(field) => (
                <TextInput
                  {...field}
                  type="email"
                  autoComplete="off"
                  placeholder="candidato@ejemplo.com"
                  {...register('email', {
                    required: 'Escribí el correo electrónico.',
                    pattern: {
                      value: /^[^@\s]+@[^@\s]+\.[^@\s]+$/,
                      message: 'Ese correo no tiene un formato válido.',
                    },
                  })}
                />
              )}
            </Field>

            {canEnrol && (
              <Field
                label="Vacante (opcional)"
                hint={
                  vacancies.isSuccess && vacancies.data.length === 0
                    ? 'No hay vacantes abiertas en este momento. Queda sólo en el banco de talentos.'
                    : 'Sólo vacantes abiertas, agrupadas por empresa.'
                }
              >
                {(field) => (
                  <Select
                    {...field}
                    disabled={vacancies.isPending}
                    {...register('vacancyId')}
                  >
                    <option value="">
                      {vacancies.isPending ? 'Cargando vacantes…' : 'Sin vacante, sólo al banco de talentos'}
                    </option>
                    {groups.map(([client, list]) => (
                      <optgroup key={client} label={client}>
                        {list.map((vacancy) => (
                          <option key={vacancy.id} value={vacancy.id}>
                            {vacancy.positionName}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </Select>
                )}
              </Field>
            )}

            {canEnrol && vacancies.isError && (
              <ErrorNote onRetry={() => vacancies.refetch()}>
                No se pudieron cargar las vacantes abiertas. Podés registrarlo sólo en el banco o
                reintentar.
              </ErrorNote>
            )}

            {linkedNotAllowed && (
              <p className={styles.notice} role="status">
                Llegaste desde una vacante, pero tu usuario no puede inscribir candidatos. Se
                registra sólo en el banco de talentos; pedí que lo inscriban desde la vacante.
              </p>
            )}

            {linkedIsGone && (
              <p className={styles.notice} role="status">
                La vacante del enlace ya no está abierta. Elegí otra o registralo sólo en el banco
                de talentos.
              </p>
            )}

            {/* Qué va a pasar, antes de que pase: con una vacante elegida el guardado hace dos cosas
                y manda un correo, y eso no se deshace con un clic. */}
            <p className={styles.preview} aria-live="polite">
              {selected && dpiOwner ? (
                <>
                  Este DPI ya es de <strong>{dpiOwner.fullName}</strong>. Se inscribirá a esa persona
                  en <strong>{processName(selected)}</strong> con su cuenta, y no se usarán el
                  nombre ni el correo escritos.
                </>
              ) : selected ? (
                <>
                  Queda en el banco de talentos e inscrito en <strong>{processName(selected)}</strong>.
                  Le llega un solo correo con su acceso para ese proceso. Si su DPI ya estaba
                  registrado, se inscribe con la cuenta que ya tiene.
                </>
              ) : (
                <>Queda en el banco de talentos y le llega un correo con su acceso a la plataforma.</>
              )}
            </p>

            {failure && <ErrorNote>{failure}</ErrorNote>}

            <div className={styles.formActions}>
              <Link href="/candidatos">
                <Button type="button" variant="ghost">
                  Cancelar
                </Button>
              </Link>
              <Button type="submit" variant="primary" loading={create.isPending || enrol.isPending}>
                {selected ? 'Registrar e inscribir' : 'Registrar candidato'}
              </Button>
            </div>
          </form>
        )}
      </section>
    </>
  );
}

function Result({ outcome, onAnother }: { outcome: Outcome; onAnother: () => void }) {
  if (outcome.kind === 'pool') {
    return (
      <div className={styles.okState}>
        <p className={styles.ok} role="status">
          Candidato registrado en el banco de talentos. Se le envió el acceso por correo.
        </p>
        <div className={styles.formActions}>
          <Link href="/candidatos" className={styles.linkSecondary}>
            Volver a la lista de candidatos
          </Link>
          <button type="button" className={styles.linkGhost} onClick={onAnother}>
            Registrar otro
          </button>
        </div>
      </div>
    );
  }

  const { vacancy, result } = outcome;
  const { candidateId, fullName, isNewPerson, credentialsIssued, credentialsSent } = result;
  const process = <strong>{processName(vacancy)}</strong>;
  return (
    <div className={styles.okState}>
      <p className={styles.ok} role="status">
        {isNewPerson ? (
          credentialsSent ? (
            <>
              Listo. Se registró a <strong>{fullName}</strong> y quedó inscrito en {process}. Le
              llegó un correo con su acceso para ese proceso.
            </>
          ) : (
            <>
              Se registró a <strong>{fullName}</strong> y quedó inscrito en {process}, pero el correo
              con su acceso no salió. Reenvialo desde la vacante con Reenviar acceso.
            </>
          )
        ) : (
          // El DPI ya era de alguien: la API inscribió a esa persona con su cuenta y no tocó su
          // nombre ni su correo. Se nombra a quien quedó inscrito, que puede no ser quien se tipeó.
          <>
            Ese DPI es de <strong>{fullName}</strong>; se la inscribió en {process} con su cuenta.
            Su nombre y correo no cambiaron.{' '}
            {credentialsIssued && credentialsSent
              ? 'Como nunca había entrado, le mandamos un acceso nuevo a su correo registrado.'
              : credentialsIssued
                ? 'Como nunca había entrado se le generó un acceso nuevo, pero el correo no salió: reenvialo desde la vacante.'
                : 'No se le mandó otro correo.'}
          </>
        )}
      </p>
      <div className={styles.formActions}>
        <Link href={`/vacantes/${vacancy.id}`} className={styles.linkPrimary}>
          Ir a la vacante
        </Link>
        <Link href={`/candidatos/${candidateId}`} className={styles.linkSecondary}>
          Ver candidato
        </Link>
        <button type="button" className={styles.linkGhost} onClick={onAnother}>
          Registrar otro
        </button>
      </div>
    </div>
  );
}
