'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { ApiError } from '@/lib/api/client';
import { useSession, homeFor } from '@/lib/auth/session';
import styles from './page.module.css';

type LoginForm = { email: string; password: string };

/**
 * Where to land after signing in, if it is somewhere in this app.
 *
 * Resolved against the real origin instead of checked by prefix: `/\\evil.com` starts with a
 * single slash and passes any prefix test, but the URL standard treats a backslash as a segment
 * separator, so the browser resolves it to `//evil.com` and leaves the site. That link in an
 * e-mail lands the user off-site right after they authenticate, which is the moment they trust
 * the screen most.
 */
function safeNextPath(next: string | null): string | null {
  if (!next) return null;

  try {
    const url = new URL(next, window.location.origin);
    return url.origin === window.location.origin ? `${url.pathname}${url.search}` : null;
  } catch {
    return null;
  }
}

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

      router.replace(safeNextPath(params.get('next')) ?? homeFor(user.role));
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
