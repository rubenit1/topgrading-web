'use client';

import React, { use } from 'react';
import { useQuery } from '@tanstack/react-query';
import { listUsers, roleLabels, userKeys } from '@/lib/api/users';
import { ApiError, ErrorCode } from '@/lib/api/problem';
import { useSession } from '@/lib/auth/session';
import { LoadFailure, PageHeader, TableSkeleton } from '@/components/ui/Ui';
import { UserPermissionsSection } from '@/components/users/UserPermissionsSection';
import { Perm } from '@/lib/auth/perm';
import { useCan } from '@/lib/auth/permissions';
import styles from './page.module.css';

export default function UsuarioDetallePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const userId = Number(id);
  const { user: currentUser } = useSession();
  // `PUT /user/{id}/permissions` pide PERMISSION_MANAGE. Leerlos, USER_READ, como esta pantalla.
  const canManagePermissions = useCan()(Perm.permissionManage);

  const users = useQuery({
    queryKey: userKeys.list(null),
    queryFn: () => listUsers(),
  });

  if (users.isPending) return <TableSkeleton columns={4} />;
  if (users.isError) {
    return (
      <LoadFailure
        error={users.error}
        missingText="No se pudo cargar la información del usuario."
        backHref="/usuarios"
        backLabel="Volver a la lista de usuarios"
      />
    );
  }

  const staffUser = (users.data ?? []).find((u) => u.id === userId);

  if (!staffUser) {
    return (
      <LoadFailure
        error={new ApiError(404, ErrorCode.notFound, 'Usuario no encontrado')}
        missingText="No se encontró esta cuenta de usuario en el sistema."
        backHref="/usuarios"
        backLabel="Volver a la lista de usuarios"
      />
    );
  }

  const isSelf = currentUser?.id != null
    ? currentUser.id === staffUser.id
    : currentUser?.fullName === staffUser.fullName;

  return (
    <>
      <PageHeader
        title={staffUser.fullName}
        subtitle={`${roleLabels[staffUser.roleCode] ?? staffUser.roleCode} · ${staffUser.email}`}
        back={{ href: '/usuarios', label: 'Volver a usuarios' }}
      />

      <div className={styles.userDetails}>
        <div className={styles.userGrid}>
          <div className={styles.fieldItem}>
            <span className={styles.fieldLabel}>Correo electrónico</span>
            <span className={styles.fieldValue}>{staffUser.email}</span>
          </div>
          <div className={styles.fieldItem}>
            <span className={styles.fieldLabel}>Rol asignado</span>
            <span className={styles.fieldValue}>{roleLabels[staffUser.roleCode] ?? staffUser.roleCode}</span>
          </div>
          <div className={styles.fieldItem}>
            <span className={styles.fieldLabel}>Estado de la cuenta</span>
            <span className={styles.fieldValue}>{staffUser.active ? 'Activa' : 'Inactiva'}</span>
          </div>
          <div className={styles.fieldItem}>
            <span className={styles.fieldLabel}>Último acceso</span>
            <span className={styles.fieldValue}>
              {staffUser.lastLoginAt ? new Date(staffUser.lastLoginAt).toLocaleString('es-GT') : 'Nunca ha ingresado'}
            </span>
          </div>
        </div>
      </div>

      <UserPermissionsSection
        userId={staffUser.id}
        userFullName={staffUser.fullName}
        isSelf={isSelf}
        canManage={canManagePermissions}
      />
    </>
  );
}
