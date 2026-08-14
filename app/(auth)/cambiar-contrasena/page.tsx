'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { changePassword } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { useSession } from '@/lib/auth/session';
import { Button, ErrorNote, Field, PasswordInput, TableSkeleton } from '@/components/ui/Ui';
import styles from './page.module.css';

type ChangeForm = { currentPassword: string; newPassword: string; confirmation: string };

/**
 * Reachable while signed in, and unavoidable when the account still carries the generated
 * password: the API blocks everything else with a policy until it changes, so any other screen
 * would only produce 403s.
 */
export default function ChangePasswordPage() {
  const { user, loading, signOut } = useSession();
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ChangeForm>();

  useEffect(() => {
    if (!loading && !user) router.replace('/ingresar');
  }, [loading, user, router]);

  async function onSubmit(values: ChangeForm) {
    setFailure(null);

    try {
      await changePassword(values.currentPassword, values.newPassword);

      // Changing the password revokes every session, this one included — a stolen session must
      // not outlive the change meant to cut it. So the only honest next step is signing in again.
      await signOut();
      router.replace('/ingresar?cambiada=1');
    } catch (error) {
      if (error instanceof ApiError && error.is(ErrorCode.weakPassword)) {
        setFailure(error.detail ?? 'La contraseña no cumple la política.');
        return;
      }
      if (error instanceof ApiError && error.status === 401) {
        setFailure('La contraseña actual no es correcta.');
        return;
      }
      setFailure('No se pudo cambiar la contraseña. Intente de nuevo.');
    }
  }

  if (loading || !user) return <TableSkeleton columns={1} rows={3} />;

  return (
    <>
      <h1 className={styles.title}>Cambiar contraseña</h1>
      {user.mustChangePassword && (
        <p className={styles.hint}>
          Su contraseña fue generada por el sistema. Debe cambiarla antes de continuar.
        </p>
      )}

      <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate>
        <Field label="Contraseña actual" error={errors.currentPassword?.message}>
          {(fieldProps) => (
            <PasswordInput
              {...fieldProps}
              autoComplete="current-password"
              {...register('currentPassword', { required: 'Escriba su contraseña actual.' })}
            />
          )}
        </Field>

        <Field label="Contraseña nueva" error={errors.newPassword?.message}>
          {(fieldProps) => (
            <PasswordInput
              {...fieldProps}
              autoComplete="new-password"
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
          Cambiar contraseña
        </Button>
      </form>
    </>
  );
}
