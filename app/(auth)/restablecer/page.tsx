'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { resetPassword } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { Button, ErrorNote, Field, PasswordInput, TableSkeleton } from '@/components/ui/Ui';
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

  if (!token) return <TableSkeleton columns={1} rows={2} />;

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

      <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate>
        <Field label="Contraseña nueva" error={errors.newPassword?.message}>
          {(fieldProps) => (
            <PasswordInput
              {...fieldProps}
              autoComplete="new-password"
              autoFocus
              {...register('newPassword', {
                required: 'Escriba la contraseña nueva.',
                minLength: { value: 12, message: 'Use al menos 12 caracteres.' },
              })}
            />
          )}
        </Field>

        <Field label="Repita la contraseña nueva" error={errors.confirmation?.message}>
          {(fieldProps) => (
            <PasswordInput
              {...fieldProps}
              autoComplete="new-password"
              {...register('confirmation', {
                required: 'Repita la contraseña nueva.',
                deps: ['newPassword'],
                validate: (value) => value === watch('newPassword') || 'Las contraseñas no coinciden.',
              })}
            />
          )}
        </Field>

        {failure && <ErrorNote>{failure}</ErrorNote>}

        <Button type="submit" variant="primary" loading={isSubmitting} className={styles.submitFull}>
          Guardar contraseña
        </Button>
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
