'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { formKeys, getFormCatalog, saveJob, type FormJob } from '@/lib/api/form';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { findJobOverlap, overlapMessage, type JobPeriod } from '@/lib/validation/jobOverlap';
import { Button, ErrorNote, Field, MonthField, TextInput } from '@/components/ui/Ui';
import { readableInk } from '@/lib/snapshot/geometry';
import styles from './Wizard.module.css';

type Values = {
  companyName: string;
  positionName: string;
  startMonth: string;
  endMonth: string;
  monthlySalary: string;
  leavingReasonCode: string;
  supervisorRatingCode: string;
  supervisorName: string;
  supervisorTitle: string;
  supervisorPhone: string;
  supervisorEmail: string;
};

/** Month precision: nobody remembers the day they started, and the chart draws months. */
const toDate = (month: string) => (month ? `${month}-01` : null);
const toMonth = (date: string | null | undefined) => (date ? date.slice(0, 7) : '');
/** `MonthField` entrega `2024-` mientras falta el mes: eso todavía no es una fecha. */
const isMonth = (value: string) => /^\d{4}-\d{2}$/.test(value);

/**
 * One job, one screen. It matches the API — which saves a job by its position in the history —
 * and it fits a phone: eleven fields in a single scroll is where people give up.
 */
export function JobStep({
  applicationId,
  sortOrder,
  total,
  job,
  history,
  onSaved,
  onBack,
  onNext,
}: {
  applicationId: number;
  sortOrder: number;
  total: number;
  job?: FormJob;
  /**
   * Los empleos ya guardados, para no dejar guardar uno que se superponga con otro. Puede
   * incluir este mismo: se excluye por `sortOrder`. Obligatorio a propósito: con un valor por
   * omisión, olvidarlo en la pantalla apagaba la regla sin que nada fallara.
   */
  history: readonly JobPeriod[];
  onSaved: () => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const [failure, setFailure] = useState<string | null>(null);

  const reasons = useQuery({
    queryKey: formKeys.catalog('LEAVING_REASON'),
    queryFn: () => getFormCatalog('LEAVING_REASON'),
    staleTime: 30 * 60 * 1000,
  });

  const ratings = useQuery({
    queryKey: formKeys.catalog('SUPERVISOR_RATING'),
    queryFn: () => getFormCatalog('SUPERVISOR_RATING'),
    staleTime: 30 * 60 * 1000,
  });

  const {
    register,
    handleSubmit,
    watch,
    // Lo piden los dos `<Controller>` de los meses: `MonthField` es un control compuesto y no se
    // puede registrar con `register`.
    control,
    setError,
    formState: { errors },
  } = useForm<Values>({
    defaultValues: {
      companyName: job?.companyName ?? '',
      positionName: job?.positionName ?? '',
      startMonth: toMonth(job?.startDate),
      endMonth: toMonth(job?.endDate),
      monthlySalary: job ? String(job.monthlySalary) : '',
      leavingReasonCode: job?.leavingReasonCode ?? '',
      supervisorRatingCode: job?.supervisorRatingCode ?? '',
      supervisorName: job?.supervisorName ?? '',
      supervisorTitle: job?.supervisorTitle ?? '',
      supervisorPhone: job?.supervisorPhone ?? '',
      supervisorEmail: job?.supervisorEmail ?? '',
    },
  });

  // "Aún laborando" and an end date are the same fact stated twice; the API refuses them together.
  const stillThere = watch('leavingReasonCode') === 'N';

  /**
   * Dos empleos en las mismas fechas no se guardan (misma regla que la API, código 42204). El
   * mensaje va junto a la fecha que cae dentro del otro empleo y lo nombra, para que el candidato
   * sepa cuál de los dos revisar sin tener que ir a buscarlo.
   */
  const overlapIn = (form: Values, field: 'start' | 'end') => {
    const open = form.leavingReasonCode === 'N';
    if (!isMonth(form.startMonth) || (!open && !isMonth(form.endMonth))) return true;
    // Fin antes que inicio es otro error, y lo dice "Hasta": no se reporta como traslape.
    if (!open && form.endMonth < form.startMonth) return true;

    // Las fechas tal como están guardadas no se comparan con los demás (igual que la API): con un
    // traslape guardado antes de la regla, el empleo correcto no se podía guardar sin cambios y
    // el candidato nunca llegaba al otro para corregirlo. El pendiente de la revisión sigue
    // impidiendo el envío hasta que uno de los dos se corrija.
    if (
      job &&
      toMonth(job.startDate) === form.startMonth &&
      (open ? job.endDate === null : toMonth(job.endDate) === form.endMonth)
    ) {
      return true;
    }

    const hit = findJobOverlap(
      { sortOrder, startDate: toDate(form.startMonth)!, endDate: open ? null : toDate(form.endMonth) },
      history,
    );
    return !hit || hit.field !== field || overlapMessage(hit.other);
  };

  const datesOverlap = [errors.startMonth?.type, errors.endMonth?.type].some(
    (type) => type === 'overlap' || type === 'server',
  );

  const save = useMutation({
    mutationFn: (values: Values) =>
      saveJob(applicationId, sortOrder, {
        companyName: values.companyName.trim(),
        positionName: values.positionName.trim(),
        startDate: toDate(values.startMonth)!,
        endDate: stillThere ? null : toDate(values.endMonth),
        monthlySalary: Number(values.monthlySalary),
        leavingReasonCode: values.leavingReasonCode,
        supervisorRatingCode: values.supervisorRatingCode,
        supervisorName: values.supervisorName.trim(),
        supervisorTitle: values.supervisorTitle.trim(),
        supervisorPhone: values.supervisorPhone.trim() || null,
        supervisorEmail: values.supervisorEmail.trim() || null,
      }),
    onSuccess: () => {
      onSaved();
      onNext();
    },
    onError: (error) => {
      // La pantalla ya revisa los traslapes con lo que tiene; si aun así llega este código es que
      // el historial cambió en otra pestaña. Se dice lo que se sabe y se relee el historial: al
      // volver a intentar, la regla local ya nombra el empleo con el que choca.
      if (error instanceof ApiError && error.is(ErrorCode.jobDatesOverlap)) {
        onSaved();
        setError('startMonth', {
          type: 'server',
          message: 'Estas fechas se superponen con otro empleo de su historial. Revise las fechas.',
        });
        return;
      }

      setFailure(
        error instanceof ApiError && error.status === 400
          ? 'Revise las fechas y los datos de su jefe: falta algo o no coincide.'
          : 'No se pudo guardar. Revise su conexión e intente de nuevo.',
      );
    },
  });

  return (
    <section className={styles.step} aria-labelledby="job-title">
      <h1 id="job-title" className={styles.stepTitle}>
        Empleo {sortOrder} de {total}
      </h1>
      <p className={styles.stepLead}>
        Del más antiguo al más reciente. Si trabajó en varios puestos dentro de una misma empresa,
        cada puesto va por separado.
      </p>

      <form method="post"
        className={styles.form}
        onSubmit={handleSubmit((values) => {
          setFailure(null);
          // `onError` ya muestra el fallo; sin el catch el rechazo además escapaba de
          // `handleSubmit` como promesa sin atender.
          return save.mutateAsync(values).catch(() => undefined);
        })}
      >
        <Field label="Empresa" error={errors.companyName?.message}>
          <TextInput
            autoComplete="off"
            {...register('companyName', { required: 'Escriba el nombre de la empresa.' })}
          />
        </Field>

        <Field label="Puesto" error={errors.positionName?.message}>
          <TextInput
            autoComplete="off"
            {...register('positionName', { required: 'Escriba su puesto.' })}
          />
        </Field>

        <div className={styles.pair}>
          <Controller
            control={control}
            name="startMonth"
            rules={{
              required: 'Indique el mes de inicio.',
              validate: {
                month: (value) => isMonth(value) || 'Indique el mes de inicio.',
                overlap: (_value, form) => overlapIn(form, 'start'),
              },
              deps: ['endMonth'],
            }}
            render={({ field }) => (
              <MonthField
                ref={field.ref}
                label="Desde"
                error={errors.startMonth?.message}
                value={field.value ?? ''}
                onChange={field.onChange}
              />
            )}
          />

          <Controller
            control={control}
            name="endMonth"
            rules={{
              validate: {
                // `isMonth` y no sólo "no vacío": volver a "Mes" deja `2024-`, que el servidor
                // rechaza con un 400 genérico.
                required: (value) => stillThere || isMonth(value) || 'Indique el mes en que salió.',
                order: (value, form) =>
                  stillThere ||
                  !isMonth(form.startMonth) ||
                  value >= form.startMonth ||
                  'El mes en que salió no puede ser anterior al de inicio.',
                overlap: (_value, form) => overlapIn(form, 'end'),
              },
              deps: ['startMonth'],
            }}
            render={({ field }) => (
              <MonthField
                ref={field.ref}
                label="Hasta"
                hint={stillThere ? 'Sigue trabajando ahí' : undefined}
                error={errors.endMonth?.message}
                value={field.value ?? ''}
                disabled={stillThere}
                onChange={field.onChange}
              />
            )}
          />
        </div>

        <Field
          label="Salario mensual"
          hint="En quetzales. Es la altura de su gráfica de trayectoria."
          error={errors.monthlySalary?.message}
        >
          <TextInput
            inputMode="decimal"
            placeholder="8000"
            {...register('monthlySalary', {
              required: 'Escriba el salario que devengaba.',
              validate: (value) => Number(value) > 0 || 'Escriba un monto válido.',
            })}
          />
        </Field>

        <fieldset className={styles.choices}>
          <legend className={styles.choicesLabel}>¿Por qué salió?</legend>
          {reasons.data?.map((reason) => (
            <label key={reason.code} className={styles.choice}>
              <input
                type="radio"
                value={reason.code}
                {...register('leavingReasonCode', {
                  required: true,
                  // "Aún laborando" cambia el fin del empleo: el traslape se vuelve a revisar.
                  deps: ['startMonth', 'endMonth'],
                })}
              />
              <span>{reason.name}</span>
            </label>
          ))}
          {errors.leavingReasonCode && (
            <span className={styles.choiceError}>Elija una opción.</span>
          )}
        </fieldset>

        <fieldset className={styles.choices}>
          <legend className={styles.choicesLabel}>
            ¿Cómo calificaría su jefe su desempeño en ese puesto?
          </legend>
          {ratings.data?.map((rating) => (
            <label key={rating.code} className={styles.choice}>
              <input
                type="radio"
                value={rating.code}
                {...register('supervisorRatingCode', { required: true })}
              />
              <span>
                {/* La tinta se calcula del color, no se fija en blanco: sobre el dorado del 3 y
                    el gris de "sin información", el blanco no alcanza el contraste mínimo. */}
                <span
                  className={styles.ratingCode}
                  style={{
                    background: rating.extra ?? undefined,
                    color: rating.extra ? readableInk(rating.extra) : undefined,
                  }}
                >
                  {rating.code}
                </span>
                {rating.name}
              </span>
            </label>
          ))}
          {errors.supervisorRatingCode && (
            <span className={styles.choiceError}>Elija una opción.</span>
          )}
        </fieldset>

        <div className={styles.torc}>
          <h2 className={styles.torcTitle}>Su jefe directo en ese puesto</h2>
          <p className={styles.torcNote}>
            Como le anticipamos al inicio, vamos a conversar con esta persona sobre su desempeño.
          </p>

          <Field label="Nombre" error={errors.supervisorName?.message}>
            <TextInput
              autoComplete="off"
              {...register('supervisorName', { required: 'Escriba el nombre de su jefe.' })}
            />
          </Field>

          <Field label="Puesto de su jefe" error={errors.supervisorTitle?.message}>
            <TextInput
              autoComplete="off"
              {...register('supervisorTitle', { required: 'Escriba el puesto que ocupaba.' })}
            />
          </Field>

          <div className={styles.pair}>
            <Field label="Teléfono" error={errors.supervisorPhone?.message}>
              <TextInput
                inputMode="tel"
                autoComplete="off"
                {...register('supervisorPhone', {
                  validate: (value, form) =>
                    value.trim() !== '' ||
                    form.supervisorEmail.trim() !== '' ||
                    'Deje al menos un teléfono o un correo.',
                })}
              />
            </Field>

            <Field label="Correo">
              <TextInput type="email" autoComplete="off" {...register('supervisorEmail')} />
            </Field>
          </div>
        </div>

        {/* Junto al botón, además del mensaje en la fecha: en el teléfono "Desde" queda muy arriba
            y quien toca "Guardar" sólo ve que no pasó nada. */}
        {datesOverlap && (
          <ErrorNote>Revise las fechas: se superponen con otro empleo.</ErrorNote>
        )}

        {failure && <ErrorNote>{failure}</ErrorNote>}

        <div className={styles.actions}>
          <Button type="button" onClick={onBack}>
            Atrás
          </Button>
          <Button type="submit" variant="primary" className={styles.grow} loading={save.isPending}>
            Guardar y continuar
          </Button>
        </div>
      </form>
    </section>
  );
}
