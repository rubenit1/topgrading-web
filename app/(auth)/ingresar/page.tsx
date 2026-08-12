'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { ApiError } from '@/lib/api/client';
import { useSession, homeFor } from '@/lib/auth/session';
import styles from './page.module.css';

type LoginForm = { email: string; password: string };

function LoginForm() {
  const { signIn } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const [failure, setFailure] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>();

  async function onSubmit(values: LoginForm) {
    setFailure(null);

    try {
      const user = await signIn(values.email, values.password);

      if (user.mustChangePassword) {
        router.replace('/cambiar-contrasena');
        return;
      }

      // Only internal paths: a `next` pointing anywhere else is an open redirect waiting to be
      // pasted into an e-mail.
      const next = params.get('next');
      const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : null;
      router.replace(safeNext ?? homeFor(user.role));
    } catch (error) {
      // The API answers one generic 401 for a wrong password, an unknown address, a locked or an
      // expired account — on purpose. Saying more here would undo that.
      setFailure(
        error instanceof ApiError && error.status === 401
          ? 'Correo o contraseña incorrectos.'
          : 'No se pudo conectar. Intente de nuevo en un momento.',
      );
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <label className={styles.field}>
        <span className={styles.label}>Correo</span>
        <input
          type="email"
          autoComplete="username"
          autoFocus
          aria-invalid={errors.email ? 'true' : undefined}
          {...register('email', { required: 'Escriba su correo.' })}
        />
        {errors.email && <span className={styles.fieldError}>{errors.email.message}</span>}
      </label>

      <label className={styles.field}>
        <span className={styles.label}>Contraseña</span>
        <input
          type="password"
          autoComplete="current-password"
          aria-invalid={errors.password ? 'true' : undefined}
          {...register('password', { required: 'Escriba su contraseña.' })}
        />
        {errors.password && <span className={styles.fieldError}>{errors.password.message}</span>}
      </label>

      {failure && (
        <p className={styles.error} role="alert">
          {failure}
        </p>
      )}

      <button type="submit" className={styles.submit} disabled={isSubmitting}>
        {isSubmitting ? 'Ingresando…' : 'Ingresar'}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
