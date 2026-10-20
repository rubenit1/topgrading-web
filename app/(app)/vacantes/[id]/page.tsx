'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart3, Mail, UserPlus } from 'lucide-react';
import { getVacancy, listVacancyCloseReasons, setVacancyOpen, vacancyKeys } from '@/lib/api/vacancy';
import { formatSalary } from '@/lib/snapshot/geometry';
import { applicationKeys, listApplicationsByVacancy, PAGE_SIZE } from '@/lib/api/application';
import {
  candidateKeys,
  enrolCandidate,
  getCandidate,
  resendCredentials,
  searchCandidates,
} from '@/lib/api/candidate';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { maskNationalId } from '@/lib/format/nationalId';
import {
  Button,
  EmptyState,
  ErrorNote,
  Field,
  PageHeader,
  Select,
  StatusTag,
  TableShell,
  TableSkeleton,
  TextInput,
} from '@/components/ui/Ui';
import { EvaluationScope } from '@/components/vacancy/EvaluationScope';
import { Perm } from '@/lib/auth/perm';
import { useCan } from '@/lib/auth/permissions';
import styles from './page.module.css';

/** The most the client will look at on one sheet, and what the API accepts. */
const MAX_COMPARED = 3;

/**
 * The hub of a process: who is in the shortlist, where each of them stands, and the way into the
 * Snapshot — individually, or two or three side by side, which is the deliverable the owner asked
 * for by name.
 *
 * El `key` no es decorativo. En el App Router, ir de /vacantes/1 a /vacantes/2 reconcilia este
 * mismo componente en vez de remontarlo, así que sin él sobreviven la selección para comparar, el
 * formulario abierto, la confirmación de cierre y —lo peor— el estado "estas preguntas ya no se
 * pueden cambiar", que aparecería en una vacante donde nadie respondió nada.
 */
export default function VacancyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Vacancy key={id} vacancyId={Number(id)} />;
}

function Vacancy({ vacancyId }: { vacancyId: number }) {
  const queryClient = useQueryClient();

  // Cada control aparece si la API aceptaría lo que hace, con el permiso exacto de su endpoint.
  const can = useCan();
  const seesApplications = can(Perm.applicationRead); // GET /application?vacancyId
  const canReopen = can(Perm.vacancyUpdate); // PUT /vacancy/{id}/open
  // Cerrar va por el mismo PUT, pero pide un motivo, y los motivos salen de
  // `GET /catalog/VACANCY_CLOSE_REASON` (CATALOG_READ): sin ellos no hay cómo cerrar.
  const canClose = can(Perm.vacancyUpdate) && can(Perm.catalogRead);
  // Inscribir es buscar en el banco (CANDIDATE_READ) y adjuntar (POST /candidate/enrol,
  // CANDIDATE_CREATE). Con uno solo el formulario se queda a medias.
  const canEnrol = can(Perm.candidateCreate) && can(Perm.candidateRead);
  const canResend = can(Perm.candidateCreate); // POST /candidate/{id}/resend-credentials
  const seesSnapshot = can(Perm.snapshotRead); // historial, hoja y lámina comparativa
  const canEvaluate = can(Perm.evaluationRead);

  const [selected, setSelected] = useState<number[]>([]);
  const [enrolling, setEnrolling] = useState(false);
  const [confirmingClose, setConfirmingClose] = useState(false);
  const [closeReasonId, setCloseReasonId] = useState('');
  const [finalSalary, setFinalSalary] = useState('');
  const [closeError, setCloseError] = useState<string | null>(null);

  const vacancy = useQuery({ queryKey: vacancyKeys.one(vacancyId), queryFn: () => getVacancy(vacancyId) });
  const applications = useQuery({
    queryKey: applicationKeys.byVacancy(vacancyId),
    queryFn: () => listApplicationsByVacancy(vacancyId),
    enabled: seesApplications,
  });
  const closeReasons = useQuery({
    queryKey: vacancyKeys.closeReasons,
    queryFn: listVacancyCloseReasons,
    enabled: confirmingClose && canClose,
  });

  const selectedReason = closeReasons.data?.find((reason) => reason.id === Number(closeReasonId));

  const toggleOpen = useMutation({
    mutationFn: (input: { open: boolean; closeReasonId?: number; finalSalary?: number }) =>
      setVacancyOpen(vacancyId, input.open, input.closeReasonId, input.finalSalary),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vacancy'] });
      setConfirmingClose(false);
      setCloseReasonId('');
      setFinalSalary('');
      setCloseError(null);
    },
  });

  function submitClose() {
    if (!closeReasonId) {
      setCloseError('Elegí el motivo de cierre.');
      return;
    }
    if (selectedReason?.requiresSalary && !(Number(finalSalary) > 0)) {
      setCloseError('Ese motivo exige el salario final acordado.');
      return;
    }
    setCloseError(null);
    toggleOpen.mutate({
      open: false,
      closeReasonId: Number(closeReasonId),
      finalSalary: selectedReason?.requiresSalary ? Number(finalSalary) : undefined,
    });
  }

  // Un 500 o una caída de red no son "no existe". Decirle a la reclutadora que la vacante no está
  // cuando el servidor se cayó la manda a buscar un problema que no tiene.
  if (vacancy.isError) {
    const missing = vacancy.error instanceof ApiError && vacancy.error.status === 404;

    return (
      <>
        <ErrorNote>
          {missing
            ? 'Esta vacante no existe o fue dada de baja.'
            : 'No se pudo cargar la vacante. Puede ser un problema momentáneo del servidor.'}
        </ErrorNote>
        <p className={styles.backNote}>
          <Link href="/vacantes">Volver a las vacantes</Link>
        </p>
      </>
    );
  }

  if (vacancy.isPending) return <TableSkeleton columns={5} />;

  const data = vacancy.data;
  // Only a submitted history can be drawn, so anyone still filling theirs in cannot be compared.
  const comparable = (applications.data ?? []).filter((application) => application.submittedAt !== null);

  // La selección se poda contra la lista vigente, no sólo al pintar los nombres: si alguien deja
  // de ser comparable entre refrescos, el contador decía "2 de 3" con un nombre y el enlace se
  // llevaba un id muerto a la lámina.
  const picked = selected.filter((id) => comparable.some((application) => application.id === id));
  const pickedNames = picked.map(
    (id) => comparable.find((application) => application.id === id)!.candidateName,
  );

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
        back={{ href: '/vacantes', label: 'Vacantes' }}
        subtitle={
          <>
            {data.clientName} ·{' '}
            {data.templateName && `${data.templateName} · `}
            {data.competencyCount} competencias
            {/* De quién es el proceso no es un pie de página: la base es compartida y saber a
                quién preguntarle es la mitad de retomar el trabajo de otra. */}
            <span className={styles.owner}>
              A cargo de <strong>{data.recruiterName}</strong>
            </span>
          </>
        }
        actions={
          data.open ? (
            (canEnrol || canClose) && (
              <>
                {canEnrol && (
                  <Button
                    onClick={() => setEnrolling((value) => !value)}
                    aria-expanded={enrolling}
                  >
                    <UserPlus size={16} aria-hidden />
                    Inscribir candidato
                  </Button>
                )}
                {/* Cerrar es reversible con el botón que ocupa su mismo lugar, así que no va en rojo:
                    un rojo que no significa peligro enseña a ignorar el rojo que sí. Lo que sí hace
                    falta es decir qué se apaga, porque apaga tres cosas. */}
                {canClose && (
                  <Button onClick={() => setConfirmingClose(true)}>Cerrar proceso</Button>
                )}
              </>
            )
          ) : (
            // Reabrir la vacante de un cliente retirado lo rechaza el servidor siempre
            // (`fn_crud_vacancy`, opción O). Ofrecer el botón invita a reintentar algo que nunca
            // va a funcionar, y el dato para saberlo ya viene en el DTO.
            canReopen && data.clientActive && (
              <Button
                variant="primary"
                loading={toggleOpen.isPending}
                onClick={() => toggleOpen.mutate({ open: true })}
              >
                Reabrir proceso
              </Button>
            )
          )
        }
      />

      {confirmingClose && canClose && data.open && (
        <div className={styles.confirm} role="group" aria-label="Confirmar cierre del proceso">
          <p className={styles.confirmText}>
            Al cerrar, este proceso queda solo para consultar: no se podrá inscribir a nadie ni
            evaluar. Se puede reabrir después, pero el motivo y el salario final se piden de nuevo.
          </p>

          <div className={styles.closeFields}>
            <Field label="Motivo de cierre">
              {(fieldProps) => (
                <Select
                  {...fieldProps}
                  value={closeReasonId}
                  onChange={(event) => {
                    setCloseReasonId(event.target.value);
                    setCloseError(null);
                  }}
                >
                  <option value="">Elegir…</option>
                  {closeReasons.data?.map((reason) => (
                    <option key={reason.id} value={reason.id}>
                      {reason.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            {closeReasons.isError && (
              <ErrorNote onRetry={() => closeReasons.refetch()}>
                No se pudieron cargar los motivos de cierre.
              </ErrorNote>
            )}

            {/* Solo Contratado lo pide (fn_crud_vacancy, opción O): un monto sin contratación no
                significa nada y contaminaría cualquier promedio calculado sobre vacantes cerradas. */}
            {selectedReason?.requiresSalary && (
              <Field
                label="Salario final acordado"
                hint="En quetzales (GTQ). No lo ve el candidato ni la empresa."
              >
                {(fieldProps) => (
                  <TextInput
                    {...fieldProps}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    placeholder="7000"
                    value={finalSalary}
                    onChange={(event) => {
                      setFinalSalary(event.target.value);
                      setCloseError(null);
                    }}
                  />
                )}
              </Field>
            )}
          </div>

          {closeError && <ErrorNote>{closeError}</ErrorNote>}

          <div className={styles.confirmActions}>
            <Button
              variant="ghost"
              onClick={() => {
                setConfirmingClose(false);
                setCloseReasonId('');
                setFinalSalary('');
                setCloseError(null);
              }}
            >
              Cancelar
            </Button>
            <Button variant="primary" loading={toggleOpen.isPending} onClick={submitClose}>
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
          nadie ni evaluar.{' '}
          {canReopen &&
            (data.clientActive
              ? 'Reabrilo para retomarlo.'
              : 'No se puede reabrir mientras el cliente esté dado de baja.')}
          {data.closeReasonName && (
            <>
              {' '}
              Motivo: <strong>{data.closeReasonName}</strong>
              {data.finalSalary != null && <> · Salario final: {formatSalary(data.finalSalary)}</>}.
            </>
          )}
        </p>
      )}

      {enrolling && canEnrol && data.open && <EnrolForm vacancyId={vacancyId} onDone={() => setEnrolling(false)} />}

      {/* "Candidatos" a secas ya significa otra cosa en la barra lateral: todas las personas de la
          base. Acá son las de este proceso. (El id decía `terna`, que sería exacto sólo cuando son
          tres.) */}
      {seesApplications && (
        <section aria-labelledby="candidatos-proceso">
          <div className={styles.sectionHead}>
            <h2 id="candidatos-proceso" className={styles.sectionTitle}>
              Candidatos de este proceso
            </h2>
          </div>

          {/* La lámina comparativa es lo que la propietaria pidió por nombre, y vivía como una pista
              de 13 px dentro del encabezado. Ahora ocupa una franja propia que dice a quiénes lleva
              elegidos — antes eso había que leerlo casilla por casilla.

              Un solo hueco con dos contenidos, y reservado desde que comparar es posible: si la
              franja apareciera al marcar la primera casilla, empujaría la tabla justo cuando la mano
              va hacia la segunda. */}
          {seesSnapshot && comparable.length >= 2 && (
            <div className={styles.compareSlot}>
              {picked.length === 0 ? (
                <span className={styles.compareHint}>
                  Elegí 2 o 3 para armar la lámina comparativa
                </span>
              ) : (
                <div className={styles.selectionBar} role="region" aria-label="Selección para comparar">
                  <div className={styles.selectionWho}>
                    <span className={styles.selectionCount} data-numeric>
                      {picked.length} de {MAX_COMPARED}
                    </span>
                    <span className={styles.selectionNames}>{pickedNames.join(' · ')}</span>
                  </div>

                  <div className={styles.selectionActions}>
                    <Button variant="ghost" onClick={() => setSelected([])}>
                      Quitar selección
                    </Button>
                    {/* Un enlace, no un botón: lleva a otra pantalla. Con uno solo elegido todavía
                        no hay comparación, y decirlo sirve más que un control apagado y mudo. */}
                    {picked.length >= 2 ? (
                      <Link
                        href={`/perfil/comparar?ids=${picked.join(',')}`}
                        className={styles.compareLink}
                      >
                        <BarChart3 size={16} aria-hidden />
                        Comparar {picked.length}
                      </Link>
                    ) : (
                      <span className={styles.selectionPending}>
                        Elegí a alguien más para comparar
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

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
                data.open && canEnrol ? (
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
                  {seesSnapshot && (
                    <th scope="col" className={styles.pick}>
                      <span className="sr-only">Comparar</span>
                    </th>
                  )}
                  <th scope="col">Candidato</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Señales</th>
                  <th scope="col">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {applications.data.map((application) => {
                  const submitted = application.submittedAt !== null;
                  const checked = picked.includes(application.id);

                  return (
                    <tr key={application.id}>
                      {seesSnapshot && (
                        <td className={styles.pick}>
                          {/* La etiqueta existe para el área de clic: la casilla nativa mide ~13 px y
                              WCAG 2.2 AA (2.5.8) pide 24. */}
                          {/* La razón por la que la casilla está apagada viaja con la casilla. Antes
                              había que cruzarla con una etiqueta gris de la columna de al lado, o
                              adivinar. */}
                          <label className={styles.pickTarget} title={pickReason(application, checked, picked.length)}>
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!submitted || (!checked && picked.length >= MAX_COMPARED)}
                              onChange={() => toggleSelection(application.id)}
                              aria-label={pickReason(application, checked, picked.length)}
                            />
                          </label>
                        </td>
                      )}
                      <td>
                        <span className={styles.name}>{application.candidateName}</span>
                        {!submitted && <span className={styles.pending}>aún no envía</span>}
                      </td>
                      <td>
                        <StatusTag code={application.statusCode} name={application.statusName} />
                      </td>
                      <td>
                        {/* Era el dato más cargado de la fila y el único que no llevaba a ninguna
                            parte. El historial las lista una por una, que es lo que hace falta para
                            preparar la entrevista. */}
                        {application.flagCount > 0 ? (
                          seesSnapshot ? (
                            <Link href={`/perfil/${application.id}`} className={styles.flags}>
                              {application.flagCount}{' '}
                              {application.flagCount === 1 ? 'inconsistencia' : 'inconsistencias'}
                            </Link>
                          ) : (
                            <span>
                              {application.flagCount}{' '}
                              {application.flagCount === 1 ? 'inconsistencia' : 'inconsistencias'}
                            </span>
                          )
                        ) : (
                          <span className={styles.muted}>—</span>
                        )}
                      </td>
                      <td className={styles.rowActions}>
                        <div className={styles.rowActionsInner}>
                          {/* Cuatro acciones del mismo peso no son una fila, son un menú. Evaluar es
                              lo que sigue para quien ya envió; el resto acompaña. */}
                          {submitted && data.open && canEvaluate && (
                            <Link
                              href={`/evaluacion/${application.id}`}
                              className={`${styles.action} ${styles.actionPrimary}`}
                            >
                              Evaluar
                            </Link>
                          )}
                          {seesSnapshot && (
                            <Link href={`/perfil/${application.id}`} className={styles.action}>
                              Ver historial
                            </Link>
                          )}
                          {/* Quien ya envió su historial no necesita volver a entrar, y en un proceso
                              cerrado no entra nadie. */}
                          {!submitted && data.open && canResend && (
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

          {seesSnapshot && comparable.length < 2 && (applications.data?.length ?? 0) > 0 && (
            <p className={styles.compareNote}>
              Para comparar hacen falta al menos dos historiales enviados. Por ahora hay{' '}
              {comparable.length}.
            </p>
          )}

          {/* El endpoint tope es 100 por página y la respuesta no trae el total, así que no se puede
              paginar de verdad sin cambiar la API. Lo que sí se puede es no truncar en silencio. */}
          {applications.data?.length === PAGE_SIZE && (
            <p className={styles.compareNote}>
              Se muestran los primeros {PAGE_SIZE} candidatos de este proceso.
            </p>
          )}
        </section>
      )}

      {/* Debajo de la terna: el trabajo diario de esta pantalla es la lista de candidatos. La
          configuración se abre sola cuando todavía no hay nadie, que es cuando se configura. */}
      <EvaluationScope
        vacancyId={vacancyId}
        templateName={data.templateName}
        open={data.open}
        // PUT /vacancy/{id}/competencies y /culturequestions piden VACANCY_UPDATE. Elegir
        // competencias además lee el catálogo completo (CATALOG_READ).
        canEditCompetencies={can(Perm.vacancyUpdate) && can(Perm.catalogRead)}
        canEditCulture={can(Perm.vacancyUpdate)}
        // Desde `isSuccess`, no desde `data`: si la lista falla, `undefined` dejaría la sección
        // sin auto-abrir para siempre, justo en la vacante nueva para la que existe el auto-abrir.
        hasApplications={applications.isSuccess ? applications.data.length > 0 : undefined}
      />
    </>
  );
}

/**
 * Qué dice la casilla de comparar. Cuando está apagada, dice por qué: un control deshabilitado sin
 * explicación deja a la reclutadora probando clics para descubrir la regla.
 */
function pickReason(
  application: { candidateName: string; submittedAt: string | null },
  checked: boolean,
  selectedCount: number,
): string {
  if (application.submittedAt === null) {
    return `${application.candidateName} todavía no envía su historial, así que no se puede comparar`;
  }
  if (!checked && selectedCount >= MAX_COMPARED) {
    return `Ya elegiste ${MAX_COMPARED}. Quitá a alguien para comparar a ${application.candidateName}`;
  }
  return `Comparar a ${application.candidateName}`;
}

/**
 * Sin `onError` el fallo se tragaba entero y la reclutadora se quedaba creyendo que el correo
 * salió. Ojo con lo que se le dice: este endpoint sólo puede devolver 40401 y 40302, así que
 * cualquier mensaje más específico que eso estaría inventando una causa.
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
      // Los únicos códigos que este endpoint puede devolver son 40401 y 40302
      // (`fn_auth_resend_candidate_credentials`). El 429 no trae `errorCode` propio: lo pone el
      // limitador global y `toApiError` lo sintetiza, así que se mira el status.
      if (error instanceof ApiError && error.is(ErrorCode.targetNotCandidate)) {
        setFailure('Esa cuenta no es la de un candidato, así que no se le puede reenviar acceso.');
        return;
      }
      if (error instanceof ApiError && error.status === 429) {
        setFailure('Demasiados intentos seguidos. Esperá un momento y volvé a probar.');
        return;
      }
      setFailure('No se reenvió el acceso. Intentá de nuevo.');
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

/**
 * The picked candidate's DPI, shown as confirmation and never as an input. `fn_candidate_enrol`
 * ignores the name and e-mail of anyone who already exists — rewriting them would let a recruiter
 * point a stranger's account at an address they control and take it over via "forgot password" —
 * so an editable field here would be a lie. The listing withholds the DPI on purpose (it never
 * dumps the whole roster's identity documents), so it arrives through the audited single-record
 * read, and stays masked until someone deliberately asks to see it.
 */
function PickedCandidateDpi({ nationalId }: { nationalId: string }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <div className={styles.pickedField}>
      <span className={styles.pickedLabel}>DPI</span>
      <span className={styles.pickedValue} data-numeric>
        {revealed ? nationalId : maskNationalId(nationalId)}
        <button
          type="button"
          className={styles.revealDpi}
          onClick={() => setRevealed((v) => !v)}
          aria-label={revealed ? 'Ocultar DPI' : 'Ver DPI completo'}
        >
          {revealed ? 'Ocultar' : 'Ver DPI completo'}
        </button>
      </span>
    </div>
  );
}

/**
 * Inscribir es adjuntar a alguien que ya existe en el banco de talentos, nada más. Antes esta
 * misma pantalla también dejaba crear a la persona escribiendo DPI, nombre y correo, y ese doble
 * camino era el problema: la reclutadora tecleaba el DPI de alguien ya registrado, el servidor lo
 * rechazaba por duplicado, y no había forma de salir de ahí sin borrar todo y buscarlo. Registrar
 * a una persona nueva es su propia pantalla (/candidatos/nuevo), donde el DPI se escribe una vez.
 */
function EnrolForm({ vacancyId, onDone }: { vacancyId: number; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  // Quién quedó elegido del banco. Su DPI no viene en la búsqueda (el listado no reparte
  // documentos de identidad), así que sólo guardamos el id y lo resolvemos con la lectura auditada.
  const [pickedId, setPickedId] = useState<number | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(searchTerm), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const existingCandidates = useQuery({
    queryKey: candidateKeys.search(searchQuery),
    queryFn: () => searchCandidates(searchQuery),
    enabled: searchQuery.trim().length >= 2 && pickedId === null,
  });

  // La lectura por id es la única que devuelve el DPI, y queda auditada. Se dispara sólo cuando la
  // reclutadora eligió deliberadamente a esa persona: es el uso previsto de esa excepción.
  const picked = useQuery({
    queryKey: candidateKeys.one(pickedId ?? 0),
    queryFn: () => getCandidate(pickedId!),
    enabled: pickedId !== null,
  });

  const enrol = useMutation({
    mutationFn: enrolCandidate,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: applicationKeys.byVacancy(vacancyId) });
      queryClient.invalidateQueries({ queryKey: candidateKeys.search('') });
      // Aquí siempre se inscribe a alguien que ya existía. Que se generen credenciales sólo pasa si
      // nunca entró y su temporal venció; que no salgan es un SMTP caído y pide reenviar.
      setResult(
        data.credentialsIssued && data.credentialsSent
          ? 'Listo. Como nunca había entrado y su acceso venció, le mandamos uno nuevo a su correo registrado.'
          : data.credentialsIssued
            ? 'Quedó inscrita, pero el correo con su acceso nuevo no salió. Usá Reenviar acceso en su fila.'
            : 'Listo. Ya tenía cuenta en la plataforma, así que entra con la contraseña que ya usa.',
      );
      setSearchTerm('');
      setShowDropdown(false);
      setPickedId(null);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.is(ErrorCode.duplicate)) {
        setFailure('Esta persona ya está inscrita en esta vacante.');
        return;
      }
      // Los dos casos salían como 42201 y no había forma de distinguirlos; ahora cada uno tiene
      // su código registrado, así que el mensaje puede afirmar la causa real.
      if (error instanceof ApiError && error.is(ErrorCode.vacancyClosed)) {
        setFailure('Esta vacante se cerró. Reabrila para poder inscribir a alguien.');
        return;
      }
      if (error instanceof ApiError && error.is(ErrorCode.targetAccountDeactivated)) {
        setFailure('La cuenta de esa persona está dada de baja. Reactivala desde Usuarios.');
        return;
      }
      setFailure('No se pudo inscribir. Revisá los datos e intentá de nuevo.');
    },
  });

  function selectCandidate(id: number) {
    setFailure(null);
    setResult(null);
    setPickedId(id);
    setShowDropdown(false);
    setSearchTerm('');
  }

  function clearSelection() {
    setPickedId(null);
    setFailure(null);
  }

  function submitPicked(event: React.FormEvent) {
    event.preventDefault();
    if (!picked.data) return;
    setFailure(null);
    setResult(null);
    enrol.mutate({
      nationalId: picked.data.nationalId,
      fullName: picked.data.fullName,
      email: picked.data.email,
      vacancyId,
    });
  }

  // La búsqueda sólo consulta con dos caracteres o más; hasta entonces "no hay resultados" sería
  // mentira, y ofrecer registrar a alguien nuevo sobre una búsqueda vacía invita a duplicarlo.
  const searched = searchQuery.trim().length >= 2;
  const noMatches = searched && existingCandidates.isSuccess && existingCandidates.data.length === 0;

  return (
    <form method="post" className={styles.form} onSubmit={submitPicked}>
      {pickedId === null ? (
        <div className={styles.searchBox}>
          <Field
            label="Buscar en banco de talentos"
            hint="Escribí nombre, DPI o correo. Sólo se inscribe a alguien que ya esté registrado."
          >
            {(field) => (
              <TextInput
                {...field}
                // El formulario aparece porque la reclutadora acaba de pedirlo; llevar el foco al
                // buscador evita que quien navega por teclado no sepa que apareció.
                autoFocus
                type="search"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setShowDropdown(true);
                }}
                placeholder="Buscar por nombre, DPI o correo…"
                autoComplete="off"
              />
            )}
          </Field>

          {showDropdown && existingCandidates.data && existingCandidates.data.length > 0 && (
            <div className={styles.dropdown} role="listbox">
              {existingCandidates.data.map((c) => (
                <div
                  key={c.id}
                  className={styles.dropdownItem}
                  role="option"
                  aria-selected={false}
                  onClick={() => selectCandidate(c.id)}
                >
                  {/* El documento completo no viaja en el listado a propósito. Los últimos cuatro
                      dígitos junto al correo alcanzan para no inscribir a la persona equivocada
                      cuando dos se llaman casi igual. */}
                  <span className={styles.dropdownName}>{c.fullName}</span>
                  <span className={styles.dropdownMeta}>
                    ⋯{c.nationalIdLast4} · {c.email}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* La salida cuando la persona todavía no existe. Lleva a "Nuevo candidato" con esta
              vacante ya elegida, así el registro y la inscripción son un solo paso y un solo
              correo, en vez de registrar, volver acá y buscarla. */}
          {noMatches ? (
            <div className={styles.noMatches}>
              <p className={styles.pickedNote}>
                Nadie coincide con esa búsqueda. Si es la primera vez que esta persona entra a un
                proceso, registrala con esta vacante ya elegida: queda inscrita de una vez.
              </p>
              <Link href={`/candidatos/nuevo?vacante=${vacancyId}`} className={styles.compareLink}>
                Nuevo candidato para esta vacante
              </Link>
            </div>
          ) : (
            <p className={styles.pickedNote}>
              ¿Es alguien nuevo?{' '}
              <Link href={`/candidatos/nuevo?vacante=${vacancyId}`}>
                Registralo e inscribilo en esta vacante
              </Link>
            </p>
          )}
        </div>
      ) : (
        // Persona del banco: solo lectura. No se editan sus datos aquí — el enrolamiento los ignora
        // para alguien que ya existe, y cambiar su correo es una operación aparte, auditada.
        <div className={styles.picked}>
          {picked.isPending ? (
            <p className={styles.pickedNote}>Cargando datos del candidato…</p>
          ) : picked.isError ? (
            <ErrorNote onRetry={() => picked.refetch()}>
              No se pudo cargar al candidato seleccionado.
            </ErrorNote>
          ) : (
            <>
              <div className={styles.pickedHead}>
                <span className={styles.pickedName}>{picked.data.fullName}</span>
                <button type="button" className={styles.retry} onClick={clearSelection}>
                  Elegir otro
                </button>
              </div>
              <div className={styles.pickedGrid}>
                <PickedCandidateDpi nationalId={picked.data.nationalId} />
                <div className={styles.pickedField}>
                  <span className={styles.pickedLabel}>Correo</span>
                  <span className={styles.pickedValue}>{picked.data.email}</span>
                </div>
              </div>
              <p className={styles.pickedNote}>
                Ya tiene cuenta: entra con la contraseña que ya usa y llena su historial desde cero
                para este proceso. Para corregir su nombre o correo, usá Candidatos.
              </p>
            </>
          )}
        </div>
      )}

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
        <Button
          type="submit"
          variant="primary"
          loading={enrol.isPending}
          // Sin alguien elegido no hay a quién adjuntar, y con alguien elegido hay que esperar a
          // que llegue su DPI: la búsqueda no lo devuelve y el enrolamiento lo necesita.
          disabled={!picked.data}
        >
          Inscribir
        </Button>
      </div>
    </form>
  );
}
