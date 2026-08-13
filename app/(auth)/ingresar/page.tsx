'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { ApiError } from '@/lib/api/client';
import { useSession, homeFor } from '@/lib/auth/session';
import styles from './page.module.css';

type LoginForm = { email: string; password: string };

const EMAIL_ERROR_ID = 'email-error';
const PASSWORD_ERROR_ID = 'password-error';
const FAILURE_ID = 'login-error';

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
  // A new object on every attempt on purpose: two failures with the same text must move the focus
  // twice, and a plain string would leave the second one silent.
  const [failure, setFailure] = useState<{ message: string } | null>(null);
  const [passwordShown, setPasswordShown] = useState(false);
  const failureRef = useRef<HTMLParagraphElement>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>();

  // Without this the focus stays on the button and someone using a screen reader never learns the
  // attempt failed. Invalid fields need no equivalent: the form library already focuses the first.
  useEffect(() => {
    if (failure) failureRef.current?.focus();
  }, [failure]);

  const notice =
    params.get('cambiada') === '1'
      ? 'Su contraseña se cambió. Ingrese con la nueva.'
      : params.get('restablecida') === '1'
        ? 'Su contraseña se restableció. Ingrese con la nueva.'
        : null;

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
      setFailure({
        message:
          error instanceof ApiError && error.status === 401
            ? 'Correo o contraseña incorrectos.'
            : 'No se pudo conectar. Intente de nuevo en un momento.',
      });
    }
  }

  return (
    <>
      <h1 className={styles.title}>Ingrese a su cuenta</h1>

      {/* El aviso se retira en cuanto hay un fallo: dos mensajes contradictorios a la vez dejan
          dudando sobre cuál es el estado actual. */}
      {notice && !failure && (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="email">
            Correo
          </label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            autoFocus
            aria-invalid={errors.email ? 'true' : undefined}
            aria-describedby={errors.email ? EMAIL_ERROR_ID : undefined}
            {...register('email', { required: 'Escriba su correo.' })}
          />
          {errors.email && (
            <span className={styles.fieldError} id={EMAIL_ERROR_ID}>
              {errors.email.message}
            </span>
          )}
        </div>

        {/*
          Rejilla en vez de un contenedor por fila: el enlace se ve arriba, a la altura de la
          etiqueta, pero va después del campo en el DOM. Con la estructura anterior el tabulador
          saltaba del correo al enlace y sólo después a la contraseña, que es un desvío justo en
          el tramo que todo el mundo recorre. El orden visual lo decide el CSS; el del teclado, el
          documento, y tienen que poder diferir.
        */}
        <div className={styles.passwordField}>
          <label className={styles.label} htmlFor="password">
            Contraseña
          </label>
          <div className={styles.passwordBox}>
            <input
              id="password"
              type={passwordShown ? 'text' : 'password'}
              autoComplete="current-password"
              className={styles.passwordInput}
              aria-invalid={errors.password ? 'true' : undefined}
              aria-describedby={errors.password ? PASSWORD_ERROR_ID : undefined}
              {...register('password', { required: 'Escriba su contraseña.' })}
            />
            <button
              type="button"
              className={styles.reveal}
              aria-label={passwordShown ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              onClick={() => setPasswordShown((shown) => !shown)}
            >
              {passwordShown ? 'Ocultar' : 'Mostrar'}
            </button>
          </div>
          <Link className={styles.recover} href="/recuperar">
            ¿Olvidó su contraseña?
          </Link>
          {errors.password && (
            <span className={styles.fieldError} id={PASSWORD_ERROR_ID}>
              {errors.password.message}
            </span>
          )}
        </div>

        {failure && (
          <p className={styles.error} role="alert" id={FAILURE_ID} tabIndex={-1} ref={failureRef}>
            {failure.message}
          </p>
        )}

        <button type="submit" className={styles.submit} disabled={isSubmitting}>
          {isSubmitting ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
    </>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
