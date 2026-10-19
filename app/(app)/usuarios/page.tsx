'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { KeyRound, Plus, ShieldCheck } from 'lucide-react';
import {
  createUser,
  deactivateUser,
  listUsers,
  resetUserPassword,
  roleLabels,
  userKeys,
  type StaffUser,
} from '@/lib/api/users';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { useSession } from '@/lib/auth/session';
import {
  Button,
  EmptyState,
  ErrorNote,
  Field,
  InlineConfirm,
  PageHeader,
  Select,
  TableShell,
  TableSkeleton,
  TextInput,
} from '@/components/ui/Ui';
import { Perm } from '@/lib/auth/perm';
import { useCan } from '@/lib/auth/permissions';
import styles from './page.module.css';

/**
 * Las cuentas internas y qué puede hacer cada una.
 *
 * El rol define los permisos base y se pueden gestionar excepciones granulares por persona
 * (la negación gana siempre). La API verifica cada permiso en cada petición del servidor.
 */
export default function UsuariosPage() {
  const [creating, setCreating] = useState(false);
  // Crear cuentas, darlas de baja y restablecer contraseñas pide USER_MANAGE; ver la lista, USER_READ
  // (lo pide el layout).
  const canManage = useCan()(Perm.userManage);
  const users = useQuery({ queryKey: userKeys.list(null), queryFn: () => listUsers() });

  // Los candidatos tienen cuenta, pero no son personal: se dan de alta al inscribirlos.
  const staff = (users.data ?? []).filter((user) => user.roleCode !== 'CANDIDATE');

  return (
    <>
      <PageHeader
        title="Usuarios y permisos"
        subtitle="Las cuentas del equipo. El rol trae los permisos base; abrí una cuenta para ver los suyos y, si podés, ajustarlos."
        actions={
          canManage && (
            <Button variant="primary" onClick={() => setCreating((value) => !value)}>
              <Plus size={16} aria-hidden />
              Nueva cuenta
            </Button>
          )
        }
      />

      <section className={styles.roles} aria-label="Qué trae cada rol">
        <div className={styles.role}>
          <ShieldCheck size={16} aria-hidden />
          <div>
            <strong>Admin</strong>
            <span>Todo lo de reclutadora, más las cuentas del equipo, sus permisos y la administración del catálogo.</span>
          </div>
        </div>
        <div className={styles.role}>
          <ShieldCheck size={16} aria-hidden />
          <div>
            <strong>Reclutadora</strong>
            <span>Vacantes, candidatos, evaluación, el Talent Profile y las empresas cliente. Ve todos los procesos: la base es compartida.</span>
          </div>
        </div>
        <div className={styles.role}>
          <ShieldCheck size={16} aria-hidden />
          <div>
            <strong>Candidato</strong>
            <span>Sólo su propio formulario. Nunca ve evaluaciones, otros candidatos ni vacantes.</span>
          </div>
        </div>
      </section>

      {creating && canManage && <NewUserForm onDone={() => setCreating(false)} />}

      {users.isPending && <TableSkeleton columns={5} />}
      {users.isError && <ErrorNote>No se pudieron cargar las cuentas.</ErrorNote>}

      {users.data && staff.length === 0 && (
        <EmptyState
          title="No hay cuentas del equipo"
          body="Las cuentas de reclutadora se crean aquí; las de candidato se crean solas al inscribir a alguien en una vacante."
        />
      )}

      {staff.length > 0 && (
        <TableShell>
          <thead>
            <tr>
              <th scope="col">Nombre</th>
              <th scope="col">Correo</th>
              <th scope="col">Rol</th>
              <th scope="col">Último ingreso</th>
              <th scope="col" aria-label="Acciones" />
            </tr>
          </thead>
          <tbody>
            {staff.map((user) => (
              <UserRow key={user.id} user={user} canManage={canManage} />
            ))}
          </tbody>
        </TableShell>
      )}
    </>
  );
}

function UserRow({ user, canManage }: { user: StaffUser; canManage: boolean }) {
  const queryClient = useQueryClient();
  const { user: yo } = useSession();
  const [aviso, setAviso] = useState<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['user'] });

  const esYo = yo?.id != null ? yo.id === user.id : yo?.fullName === user.fullName;

  const baja = useMutation({
    mutationFn: () => deactivateUser(user.id),
    onSuccess: refresh,
    onError: () => setAviso('No se pudo dar de baja a esta cuenta.'),
  });

  const reset = useMutation({
    mutationFn: () => resetUserPassword(user.id),
    onSuccess: () => setAviso('Contraseña restablecida. Le llega por correo.'),
    onError: () => setAviso('No se pudo restablecer la contraseña.'),
  });

  return (
    <tr className={user.active ? undefined : styles.inactivo}>
      <td>
        {/* La ficha muestra sus permisos efectivos y, a quien puede, deja ajustarlos. */}
        <Link href={`/usuarios/${user.id}`} className={styles.nombre}>
          {user.fullName}
        </Link>
        {esYo && <span className={styles.tuCuenta}>tu cuenta</span>}
        {!user.active && <span className={styles.tuCuenta}>inactiva</span>}
        {user.mustChangePassword && (
          <span className={styles.pendiente}>debe cambiar su contraseña</span>
        )}
      </td>
      <td className={styles.muted}>{user.email}</td>
      <td>{roleLabels[user.roleCode] ?? user.roleCode}</td>
      <td className={styles.muted}>
        {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleDateString('es-GT') : 'nunca'}
      </td>
      <td className={styles.acciones}>
        {!canManage ? null : aviso ? (
          <span className={styles.aviso}>{aviso}</span>
        ) : (
          <>
            <Button variant="ghost" loading={reset.isPending} onClick={() => reset.mutate()}>
              <KeyRound size={14} aria-hidden />
              Restablecer contraseña
            </Button>
            {user.active && !esYo && (
              <InlineConfirm
                trigger={(openConfirm) => (
                  <Button variant="ghost" onClick={openConfirm}>
                    Dar de baja
                  </Button>
                )}
                consequence={`Dar de baja a ${user.fullName} desactivará su acceso. Esta acción no se puede deshacer automáticamente desde la interfaz.`}
                confirmLabel="Confirmar baja"
                pending={baja.isPending}
                onConfirm={() => baja.mutate()}
              />
            )}
          </>
        )}
      </td>
    </tr>
  );
}

type Values = { fullName: string; email: string; roleCode: string };

function NewUserForm({ onDone }: { onDone: () => void }) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({ defaultValues: { roleCode: 'RECRUITER' } });

  const create = useMutation({
    mutationFn: createUser,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user'] });
      setDone(true);
    },
    onError: (error) =>
      setFailure(
        error instanceof ApiError && error.is(ErrorCode.duplicateEmail)
          ? 'Ya existe una cuenta con ese correo.'
          : 'No se pudo crear la cuenta.',
      ),
  });

  if (done) {
    return (
      <div className={styles.form}>
        <p className={styles.ok}>
          Cuenta creada. La contraseña se genera sola y <strong>no se muestra aquí</strong>: viaja
          por correo, y por eso nadie más que la persona la conoce.
        </p>
        <p className={styles.warn}>
          El envío de correo todavía no está conectado, así que por ahora hay que restablecerle la
          contraseña desde la fila de su cuenta y entregársela por otro medio.
        </p>
        <div className={styles.formActions}>
          <Button onClick={onDone}>Cerrar</Button>
        </div>
      </div>
    );
  }

  return (
    <form method="post" className={styles.form} onSubmit={handleSubmit((values) => create.mutateAsync(values))}>
      <div className={styles.formGrid}>
        <Field label="Nombre completo" error={errors.fullName?.message}>
          {(fieldProps) => (
            <TextInput
              {...fieldProps}
              autoFocus
              {...register('fullName', { required: 'Escribí el nombre.' })}
            />
          )}
        </Field>

        <Field label="Correo" error={errors.email?.message}>
          {(fieldProps) => (
            <TextInput
              {...fieldProps}
              type="email"
              {...register('email', {
                required: 'Escribí el correo.',
                pattern: { value: /^[^@\s]+@[^@\s]+\.[^@\s]+$/, message: 'Ese correo no es válido.' },
              })}
            />
          )}
        </Field>

        <Field label="Rol" hint="Define qué puede hacer.">
          {(fieldProps) => (
            <Select {...fieldProps} {...register('roleCode')}>
              <option value="RECRUITER">Reclutadora</option>
              <option value="ADMIN">Admin</option>
            </Select>
          )}
        </Field>
      </div>

      {failure && <ErrorNote>{failure}</ErrorNote>}

      <div className={styles.formActions}>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={create.isPending}>
          Crear cuenta
        </Button>
      </div>
    </form>
  );
}
