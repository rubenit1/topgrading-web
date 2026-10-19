'use client';

import { RequirePermission } from '@/components/auth/RequirePermission';
import { Perm } from '@/lib/auth/perm';

/**
 * Ver las cuentas pide USER_READ (`GET /user`). Crear, dar de baja y restablecer contraseñas pide
 * USER_MANAGE, y cambiar los permisos de alguien PERMISSION_MANAGE: lo decide cada control.
 */
export default function UsuariosLayout({ children }: { children: React.ReactNode }) {
  return <RequirePermission perm={Perm.userRead}>{children}</RequirePermission>;
}
