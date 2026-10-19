'use client';

import { RequirePermission } from '@/components/auth/RequirePermission';
import { Perm } from '@/lib/auth/perm';

/**
 * La ficha de una empresa se lee con CATALOG_READ (`GET /client/{id}` y su histórico), como la
 * lista. Lo que se puede hacer adentro lo decide cada control: editar con CLIENT_MANAGE, dar de baja
 * o reactivar con CATALOG_MANAGE.
 */
export default function ClientsLayout({ children }: { children: React.ReactNode }) {
  return <RequirePermission perm={Perm.catalogRead}>{children}</RequirePermission>;
}
