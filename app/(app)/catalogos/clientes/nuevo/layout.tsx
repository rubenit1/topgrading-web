'use client';

import { RequirePermission } from '@/components/auth/RequirePermission';
import { Perm } from '@/lib/auth/perm';

/**
 * Sólo sirve para `POST /client`, que pide CLIENT_MANAGE.
 *
 * Ojo: esta ruta vive dentro de `/catalogos`, cuyo layout ya pide CATALOG_READ. Quien tenga
 * CLIENT_MANAGE sin CATALOG_READ no llega acá: rebota al inicio antes. Es a propósito, porque
 * después de crear la empresa la pantalla lleva a su ficha, y la ficha se lee con CATALOG_READ.
 * Ninguna otra pantalla crea empresas.
 */
export default function NewClientLayout({ children }: { children: React.ReactNode }) {
  return <RequirePermission perm={Perm.clientManage}>{children}</RequirePermission>;
}
