'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { forgotPassword } from '@/lib/api/auth';
import { Button, ErrorNote, Field, TextInput } from '@/components/ui/Ui';
import styles from './page.module.css';

type ForgotForm = { email: string };

/**
 * Pública: quien llega aquí es precisamente quien no puede autenticarse.
 *
 * La respuesta de la API es 202 tanto si la cuenta existe como si no, y esta pantalla sostiene
 * esa decisión: una sola confirmación, sin ramas por dirección. Cualquier variación (otro texto,
 * otro estado, otro tiempo) convertiría la pantalla en un oráculo de correos registrados.
 */
export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const failureRef = useRef<HTMLParagraphElement>(null);
  const confirmationRef = useRef<HTMLDivElement>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotForm>();

  async function onSubmit(values: ForgotForm) {
    setFailure(null);

    try {
      await forgotPassword(values.email);
      setSent(true);
      requestAnimationFrame(() => confirmationRef.current?.focus());
    } catch {
      // Un fallo aquí es de red o del servidor, nunca de la dirección escrita: no informa nada
      // sobre si la cuenta existe.
      setFailure('No se pudo enviar la solicitud. Intente de nuevo en un momento.');
      requestAnimationFrame(() => failureRef.current?.focus());
    }
  }

  if (sent) {
    return (
      <div ref={confirmationRef} tabIndex={-1} className={styles.confirmation}>
        <h1 className={styles.title}>Revise su correo</h1>

        <p>
          <span className={styles.plainly}>
            Si esa dirección corresponde a una cuenta, le acaba de llegar un mensaje con un enlace
            para elegir una contraseña nueva.
          </span>{' '}
          El enlace vence pronto y solo sirve una vez.
        </p>

        <p>
          Si no lo encuentra en unos minutos, búsquelo en el correo no deseado. Si aun así no
          aparece, escríbale a la reclutadora que le entregó sus datos de ingreso: ella lleva su
          proceso y es la persona a quien acudir.
        </p>

        <p className={styles.actions}>
          <Link href="/ingresar">Volver al ingreso</Link>
        </p>
      </div>
    );
  }

  return (
    <>
      <h1 className={styles.title}>Recuperar el acceso</h1>
      <p className={styles.intro}>
        Escriba el correo con el que ingresa a la plataforma y le enviaremos un enlace para elegir
        una contraseña nueva.
      </p>

      <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate>
        <Field label="Correo" error={errors.email?.message}>
          {(fieldProps) => (
            <TextInput
              {...fieldProps}
              type="email"
              autoComplete="username"
              autoFocus
              {...register('email', { required: 'Escriba su correo.' })}
            />
          )}
        </Field>

        {failure && <ErrorNote>{failure}</ErrorNote>}

        <Button type="submit" variant="primary" loading={isSubmitting} className={styles.submitFull}>
          Continuar
        </Button>
      </form>

      <p className={styles.hint}>
        <Link href="/ingresar">Volver al ingreso</Link>
      </p>
    </>
  );
}
