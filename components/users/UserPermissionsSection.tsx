'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';
import {
  getUserPermissions,
  saveUserPermissions,
  userKeys,
  type PermissionMatrixItem,
  type SavePermissionOverride,
} from '@/lib/api/users';
import { ApiError } from '@/lib/api/problem';
import { Button, ErrorNote, TableSkeleton } from '@/components/ui/Ui';
import styles from './UserPermissions.module.css';

interface Props {
  userId: number;
  userFullName: string;
  isSelf: boolean;
  /** Si la API le aceptaría a quien mira guardar ajustes (PERMISSION_MANAGE). */
  canManage: boolean;
}

export function UserPermissionsSection({ userId, userFullName, isSelf, canManage }: Props) {
  // Nadie edita sus propios permisos, y sin PERMISSION_MANAGE no se edita ninguno.
  const readOnly = isSelf || !canManage;
  const queryClient = useQueryClient();
  const [localOverrides, setLocalOverrides] = useState<Record<number, boolean | null>>({});
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: matrix, isPending, isError } = useQuery({
    queryKey: userKeys.permissions(userId),
    queryFn: () => getUserPermissions(userId),
  });

  const categories = useMemo(() => {
    if (!matrix) return [];
    const grouped = new Map<string, PermissionMatrixItem[]>();
    for (const item of matrix) {
      const list = grouped.get(item.category) ?? [];
      list.push(item);
      grouped.set(item.category, list);
    }
    return Array.from(grouped.entries()).map(([category, items]) => ({
      category,
      items: items.sort((a, b) => a.sortOrder - b.sortOrder),
    }));
  }, [matrix]);

  // Track whether any local changes exist compared to server data
  const hasChanges = useMemo(() => {
    if (!matrix) return false;
    for (const item of matrix) {
      if (item.permissionId in localOverrides) {
        const currentLocal = localOverrides[item.permissionId];
        if (currentLocal !== item.grantedOverride) {
          return true;
        }
      }
    }
    return false;
  }, [matrix, localOverrides]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!matrix) return;
      const payload: SavePermissionOverride[] = matrix.map((item) => {
        const override = item.permissionId in localOverrides
          ? localOverrides[item.permissionId]
          : item.grantedOverride;
        return {
          permissionId: item.permissionId,
          granted: override,
        };
      });
      return saveUserPermissions(userId, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userKeys.permissions(userId) });
      setLocalOverrides({});
      setSaveSuccess(true);
      setErrorMessage(null);
      setTimeout(() => setSaveSuccess(false), 4000);
    },
    onError: (err: unknown) => {
      setSaveSuccess(false);
      if (err instanceof ApiError) {
        setErrorMessage(err.detail || err.message);
      } else if (err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('No se pudieron guardar los permisos.');
      }
    },
  });

  const handleOverrideChange = (permissionId: number, value: string) => {
    setSaveSuccess(false);
    setErrorMessage(null);
    let parsed: boolean | null = null;
    if (value === 'true') parsed = true;
    else if (value === 'false') parsed = false;
    else parsed = null;

    setLocalOverrides((prev) => ({
      ...prev,
      [permissionId]: parsed,
    }));
  };

  if (isPending) return <TableSkeleton columns={3} />;
  if (isError) return <ErrorNote>No se pudieron cargar los permisos de esta cuenta.</ErrorNote>;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h2 className={styles.title}>Permisos de {userFullName}</h2>
        <p className={styles.subtitle}>
          El rol otorga los permisos base. Las excepciones permiten conceder o revocar permisos individuales para esta cuenta (la negación gana siempre).
        </p>
      </div>

      {!isSelf && !canManage && (
        <div className={styles.lockoutNotice}>
          <ShieldAlert size={16} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 6 }} />
          Tu cuenta puede ver estos permisos, pero no cambiarlos.
        </div>
      )}

      {isSelf && (
        <div className={styles.lockoutNotice}>
          <ShieldAlert size={16} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 6 }} />
          No puede editar sus propios permisos. Otro administrador debe realizar cualquier ajuste sobre su cuenta.
        </div>
      )}

      {categories.map(({ category, items }) => (
        <div key={category} className={styles.categoryCard}>
          <div className={styles.categoryHeader}>{category}</div>
          <div className={styles.permissionList}>
            {items.map((item) => {
              const currentOverride = item.permissionId in localOverrides
                ? localOverrides[item.permissionId]
                : item.grantedOverride;

              const isEffective = currentOverride !== null && currentOverride !== undefined
                ? currentOverride
                : item.fromRole;

              return (
                <div key={item.permissionId} className={styles.permissionItem}>
                  <div className={styles.permissionInfo}>
                    <div className={styles.permissionNameRow}>
                      <span className={styles.permissionName}>{item.name}</span>
                      <span
                        className={`${styles.roleBadge} ${
                          item.fromRole ? styles.roleGranted : styles.roleDenied
                        }`}
                      >
                        Rol: {item.fromRole ? 'Concedido' : 'No incluido'}
                      </span>
                    </div>
                    {item.description && (
                      <span className={styles.permissionDesc}>{item.description}</span>
                    )}
                  </div>

                  <div className={styles.overrideControl}>
                    <select
                      className={styles.select}
                      disabled={readOnly || saveMutation.isPending}
                      value={
                        currentOverride === true
                          ? 'true'
                          : currentOverride === false
                          ? 'false'
                          : 'role'
                      }
                      onChange={(e) => handleOverrideChange(item.permissionId, e.target.value)}
                    >
                      <option value="role">Por rol ({item.fromRole ? 'Concedido' : 'No incluido'})</option>
                      <option value="true">Concedido aparte (+)</option>
                      <option value="false">Negado aparte (–)</option>
                    </select>

                    <div className={styles.effectiveStatus}>
                      {isEffective ? (
                        <span className={styles.statusActive}>
                          <CheckCircle2 size={13} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 2 }} />
                          Efectivo
                        </span>
                      ) : (
                        <span className={styles.statusInactive}>
                          <XCircle size={13} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 2 }} />
                          Sin acceso
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {errorMessage && <ErrorNote>{errorMessage}</ErrorNote>}

      {!readOnly && (
        <div className={styles.actions}>
          {saveSuccess && (
            <span className={styles.saveOk}>
              <Check size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />
              Permisos actualizados correctamente
            </span>
          )}
          <Button
            variant="primary"
            disabled={!hasChanges}
            loading={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            Guardar permisos
          </Button>
        </div>
      )}
    </div>
  );
}
