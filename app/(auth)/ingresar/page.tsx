'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { ApiError } from '@/lib/api/client';
import { homeFor, useSession } from '@/lib/auth/session';
import { Button, ErrorNote, Field, PasswordInput, TextInput } from '@/components/ui/Ui';
import styles from './page.module.css';

type LoginForm = { email: string; password: string };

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
      setFailure(
        error instanceof ApiError && error.status === 401
          ? 'Correo o contraseña incorrectos.'
          : 'No se pudo conectar. Intente de nuevo en un momento.',
      );
    }
  }

  return (
    <>
      <h1 className={styles.title}>Ingrese a su cuenta</h1>

      {notice && !failure && (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      )}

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

        <div className={styles.passwordField}>
          <Field label="Contraseña" error={errors.password?.message}>
            {(fieldProps) => (
              <PasswordInput
                {...fieldProps}
                autoComplete="current-password"
                {...register('password', { required: 'Escriba su contraseña.' })}
              />
            )}
          </Field>
          <Link className={styles.recover} href="/recuperar">
            ¿Olvidó su contraseña?
          </Link>
        </div>

        {failure && <ErrorNote>{failure}</ErrorNote>}

        <Button type="submit" variant="primary" loading={isSubmitting} className={styles.submitFull}>
          Ingresar
        </Button>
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
