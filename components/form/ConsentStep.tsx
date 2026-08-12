'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { acceptConsent } from '@/lib/api/form';
import { Button, ErrorNote } from '@/components/ui/Ui';
import styles from './Wizard.module.css';

/**
 * First, before a single question. What follows asks for salaries and for the name and telephone
 * of former supervisors — people who never agreed to be in this system — so the honest order is
 * to say what will be done with all of it, and then ask.
 *
 * TEXTO PROVISIONAL. Está escrito en lenguaje llano y refleja lo que el sistema realmente hace,
 * pero no lo ha revisado un abogado. Debe validarse antes de usarlo con candidatos reales.
 */
export function ConsentStep({
  applicationId,
  accepted,
  onDone,
}: {
  applicationId: number;
  accepted: boolean;
  onDone: () => void;
}) {
  const [checked, setChecked] = useState(accepted);
  const [failed, setFailed] = useState(false);

  const accept = useMutation({
    mutationFn: () => acceptConsent(applicationId),
    onSuccess: onDone,
    onError: () => setFailed(true),
  });

  return (
    <section className={styles.step} aria-labelledby="consent-title">
      <h1 id="consent-title" className={styles.stepTitle}>
        Antes de empezar
      </h1>

      <p className={styles.stepLead}>
        Vamos a pedirle su historial de trabajo con más detalle del que suele llevar un currículum.
        Esto es lo que le vamos a preguntar y por qué.
      </p>

      <dl className={styles.explain}>
        <dt>Su salario en cada empleo</dt>
        <dd>
          La gráfica que resume su trayectoria se dibuja sobre el salario a lo largo del tiempo. Es
          lo que permite ver una carrera en ascenso de un vistazo.
        </dd>

        <dt>Por qué salió de cada trabajo</dt>
        <dd>
          Incluye renuncias, decisiones mutuas y desvinculaciones. Un motivo incómodo no lo
          descalifica; lo que se valora es la consistencia de la historia completa.
        </dd>

        <dt>Cómo lo calificaba su jefe, y cómo contactarlo</dt>
        <dd>
          Le pediremos el nombre, el puesto y un teléfono o correo de cada jefe directo.{' '}
          <strong>Esas personas van a ser contactadas</strong> para conversar sobre su desempeño.
          Es la parte central del método y conviene que lo sepa desde ahora.
        </dd>
      </dl>

      <p className={styles.stepNote}>
        Sus datos se usan únicamente para este proceso de selección y se comparten con la empresa
        que contrata. Puede pedir que se corrijan o se eliminen escribiéndole a la persona que le
        envió la invitación. Sus respuestas quedan guardadas conforme las escribe, y una vez que
        envíe el formulario ya no podrá modificarlo.
      </p>

      <label className={styles.check}>
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => setChecked(event.target.checked)}
        />
        <span>
          Entiendo qué datos se me piden, autorizo su uso para este proceso y acepto que se
          contacte a los jefes que indique.
        </span>
      </label>

      {failed && <ErrorNote>No se pudo guardar. Revise su conexión e intente de nuevo.</ErrorNote>}

      <div className={styles.actions}>
        <Button
          variant="primary"
          className={styles.wide}
          disabled={!checked}
          loading={accept.isPending}
          onClick={() => (accepted ? onDone() : accept.mutate())}
        >
          Continuar
        </Button>
      </div>
    </section>
  );
}
