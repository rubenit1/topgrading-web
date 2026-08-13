'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { changePassword } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { useSession } from '@/lib/auth/session';
import styles from '../ingresar/page.module.css';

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

  if (loading || !user) return null;

  return (
    <>
      <h1 className={styles.title}>Cambiar contraseña</h1>
      {user.mustChangePassword && (
        <p className={styles.hint} style={{ marginTop: 0, marginBottom: '1.25rem' }}>
          Su contraseña fue generada por el sistema. Debe cambiarla antes de continuar.
        </p>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <label className={styles.field}>
          <span className={styles.label}>Contraseña actual</span>
          <input
            type="password"
            autoComplete="current-password"
            aria-invalid={errors.currentPassword ? 'true' : undefined}
            aria-describedby={errors.currentPassword ? 'current-password-error' : undefined}
            {...register('currentPassword', { required: 'Escriba su contraseña actual.' })}
          />
          {errors.currentPassword && (
            <span id="current-password-error" className={styles.fieldError}>
              {errors.currentPassword.message}
            </span>
          )}
        </label>

        <label className={styles.field}>
          <span className={styles.label}>Contraseña nueva</span>
          <input
            type="password"
            autoComplete="new-password"
            aria-invalid={errors.newPassword ? 'true' : undefined}
            aria-describedby={errors.newPassword ? 'new-password-error' : undefined}
            {...register('newPassword', {
              required: 'Escriba la contraseña nueva.',
              // The real policy lives in the API and answers 40004 with the reason; this only
              // saves an obviously doomed round trip.
              minLength: { value: 12, message: 'Use al menos 12 caracteres.' },
            })}
          />
          {errors.newPassword && (
            <span id="new-password-error" className={styles.fieldError}>
              {errors.newPassword.message}
            </span>
          )}
        </label>

        <label className={styles.field}>
          <span className={styles.label}>Repita la contraseña nueva</span>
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
            <span id="confirmation-error" className={styles.fieldError}>
              {errors.confirmation.message}
            </span>
          )}
        </label>

        {failure && (
          <p className={styles.error} role="alert">
            {failure}
          </p>
        )}

        <button type="submit" className={styles.submit} disabled={isSubmitting}>
          {isSubmitting ? 'Guardando…' : 'Cambiar contraseña'}
        </button>
      </form>
    </>
  );
}
