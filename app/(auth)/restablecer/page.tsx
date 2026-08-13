'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { resetPassword } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import form from '../ingresar/page.module.css';
import styles from './page.module.css';

type ResetForm = { newPassword: string; confirmation: string };

function ResetPasswordForm() {
  const router = useRouter();
  const enlace = useSearchParams().get('token');

  // El token es una credencial de un solo uso y la barra de direcciones es el peor sitio para
  // guardarla: queda en el historial (que muchos navegadores sincronizan a la nube), a la vista
  // de quien mire la pantalla, y en el `Referer` de cualquier subrecurso. Se copia a memoria en
  // el primer render y se borra de la URL enseguida.
  //
  // `replaceState` en vez del router de Next: aquí sólo se reescribe la barra de direcciones, sin
  // volver a montar el componente ni perder el token que se acaba de guardar.
  const [token] = useState(enlace);
  const [failure, setFailure] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const failureRef = useRef<HTMLParagraphElement>(null);
  const expiredRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (enlace) window.history.replaceState(null, '', '/restablecer');
  }, [enlace]);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ResetForm>();

  // Sin token no hay nada que restablecer: pedir otro es el único camino, y ofrecer el formulario
  // sólo llevaría a escribir una contraseña que la API va a rechazar.
  useEffect(() => {
    if (!token) router.replace('/recuperar');
  }, [token, router]);

  async function onSubmit(values: ResetForm) {
    if (!token) return;
    setFailure(null);

    try {
      await resetPassword(token, values.newPassword);
      router.replace('/ingresar?restablecida=1');
    } catch (error) {
      if (error instanceof ApiError && error.is(ErrorCode.invalidResetToken)) {
        // Reintentar con el mismo enlace no puede funcionar, así que el formulario sobra.
        setExpired(true);
        requestAnimationFrame(() => expiredRef.current?.focus());
        return;
      }

      setFailure(
        error instanceof ApiError && error.is(ErrorCode.weakPassword)
          ? (error.detail ?? 'La contraseña no cumple la política.')
          : 'No se pudo restablecer la contraseña. Intente de nuevo.',
      );
      requestAnimationFrame(() => failureRef.current?.focus());
    }
  }

  if (!token) return null;

  if (expired) {
    return (
      <div ref={expiredRef} tabIndex={-1} className={styles.notice}>
        <h1 className={styles.title}>Este enlace ya no sirve</h1>
        <p>
          Los enlaces para restablecer la contraseña caducan al poco tiempo, y cada uno sirve una
          sola vez. Pida uno nuevo para continuar.
        </p>
        <p className={styles.actions}>
          <Link href="/recuperar">Pedir un enlace nuevo</Link>
        </p>
      </div>
    );
  }

  return (
    <>
      <h1 className={styles.title}>Elegir una contraseña nueva</h1>
      <p className={styles.intro}>
        Con este enlace puede fijar la contraseña con la que ingresará de ahora en adelante.
      </p>

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <label className={form.field}>
          <span className={form.label}>Contraseña nueva</span>
          <input
            type="password"
            autoComplete="new-password"
            autoFocus
            aria-invalid={errors.newPassword ? 'true' : undefined}
            aria-describedby={errors.newPassword ? 'new-password-error' : undefined}
            {...register('newPassword', {
              required: 'Escriba la contraseña nueva.',
              // La política real vive en la API y responde 40004 con la razón; esto sólo evita
              // un viaje condenado de antemano.
              minLength: { value: 12, message: 'Use al menos 12 caracteres.' },
            })}
          />
          {errors.newPassword && (
            <span id="new-password-error" className={form.fieldError}>
              {errors.newPassword.message}
            </span>
          )}
        </label>

        <label className={form.field}>
          <span className={form.label}>Repita la contraseña nueva</span>
          <input
            type="password"
            autoComplete="new-password"
            aria-invalid={errors.confirmation ? 'true' : undefined}
            aria-describedby={errors.confirmation ? 'confirmation-error' : undefined}
            {...register('confirmation', {
              required: 'Repita la contraseña nueva.',
              validate: (value) => value === watch('newPassword') || 'Las contraseñas no coinciden.',
            })}
          />
          {errors.confirmation && (
            <span id="confirmation-error" className={form.fieldError}>
              {errors.confirmation.message}
            </span>
          )}
        </label>

        {failure && (
          <p ref={failureRef} tabIndex={-1} className={form.error} role="alert">
            {failure}
          </p>
        )}

        <button type="submit" className={form.submit} disabled={isSubmitting}>
          {isSubmitting ? 'Guardando…' : 'Guardar contraseña'}
        </button>
      </form>
    </>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
