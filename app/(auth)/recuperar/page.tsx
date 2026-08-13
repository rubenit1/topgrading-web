'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { forgotPassword } from '@/lib/api/auth';
import form from '../ingresar/page.module.css';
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
        <h1 className={styles.title}>Su solicitud quedó registrada</h1>

        <p>
          <span className={styles.plainly}>
            La plataforma todavía no envía correos, así que no le llegará ningún mensaje con el
            enlace.
          </span>{' '}
          Se lo decimos ahora para que no se quede esperando.
        </p>

        <p>
          Escríbale a la reclutadora que le entregó sus datos de ingreso, por el mismo medio en
          que se los envió. Ella lleva su proceso y es la persona a quien acudir por esto.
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
        Escriba el correo con el que ingresa a la plataforma y le indicaremos cómo seguir.
      </p>

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <label className={form.field}>
          <span className={form.label}>Correo</span>
          <input
            type="email"
            autoComplete="username"
            autoFocus
            aria-invalid={errors.email ? 'true' : undefined}
            aria-describedby={errors.email ? 'email-error' : undefined}
            {...register('email', { required: 'Escriba su correo.' })}
          />
          {errors.email && (
            <span id="email-error" className={form.fieldError}>
              {errors.email.message}
            </span>
          )}
        </label>

        {failure && (
          <p ref={failureRef} tabIndex={-1} className={form.error} role="alert">
            {failure}
          </p>
        )}

        <button type="submit" className={form.submit} disabled={isSubmitting}>
          {isSubmitting ? 'Enviando…' : 'Continuar'}
        </button>
      </form>

      <p className={form.hint}>
        <Link href="/ingresar">Volver al ingreso</Link>
      </p>
    </>
  );
}
