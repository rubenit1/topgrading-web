'use client';

import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { acceptConsent, getCurrentTerms, formKeys } from '@/lib/api/form';
import { Button, ErrorNote } from '@/components/ui/Ui';
import styles from './Wizard.module.css';

/**
 * First, before a single question. What follows asks for salaries and for the name and telephone
 * of former supervisors — people who never agreed to be in this system — so the honest order is
 * to say what will be done with all of it, and then ask.
 */
export function ConsentStep({
  applicationId,
  accepted,
  termsAccepted,
  onDone,
}: {
  applicationId: number;
  accepted: boolean;
  termsAccepted?: boolean;
  termsVersion?: string | null;
  onDone: () => void;
}) {
  const [consentChecked, setConsentChecked] = useState(accepted);
  const [termsChecked, setTermsChecked] = useState(!!termsAccepted);
  const [failed, setFailed] = useState(false);

  const { data: terms } = useQuery({
    queryKey: formKeys.terms,
    queryFn: getCurrentTerms,
  });

  const accept = useMutation({
    mutationFn: () => acceptConsent(applicationId, { termsVersionId: terms?.id }),
    onSuccess: onDone,
    onError: () => setFailed(true),
  });

  const canProceed = consentChecked && termsChecked;
  const alreadySaved = accepted && termsAccepted;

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

      <h2 className={styles.termsHeading}>
        {terms?.title ?? 'Términos, condiciones y aviso de privacidad'}
        {terms?.version && <span className={styles.termsVersionTag}>v{terms.version}</span>}
      </h2>

      <div
        className={styles.termsBox}
        role="region"
        aria-label="Términos y condiciones y aviso de privacidad"
        tabIndex={0}
      >
        {terms?.body ? (
          terms.body.split('\n\n').map((paragraph, idx) => (
            <p key={idx} className={styles.termsParagraph}>
              {paragraph}
            </p>
          ))
        ) : (
          <p className={styles.termsParagraph}>Cargando términos y condiciones...</p>
        )}
      </div>

      <div className={styles.checksGroup}>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={consentChecked}
            onChange={(event) => setConsentChecked(event.target.checked)}
          />
          <span>
            Entiendo qué datos se me piden, autorizo su uso para este proceso y acepto que se
            contacte a los jefes que indique.
          </span>
        </label>

        <label className={styles.check}>
          <input
            type="checkbox"
            checked={termsChecked}
            onChange={(event) => setTermsChecked(event.target.checked)}
          />
          <span>
            He leído y acepto los términos, condiciones y aviso de privacidad
            {terms?.version ? ` (versión ${terms.version})` : ''}.
          </span>
        </label>
      </div>

      {failed && <ErrorNote>No se pudo guardar. Revise su conexión e intente de nuevo.</ErrorNote>}

      <div className={styles.actions}>
        <Button
          variant="primary"
          className={styles.wide}
          disabled={!canProceed}
          loading={accept.isPending}
          onClick={() => (alreadySaved ? onDone() : accept.mutate())}
        >
          Continuar
        </Button>
      </div>
    </section>
  );
}
