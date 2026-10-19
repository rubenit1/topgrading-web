'use client';

import { RequirePermission } from '@/components/auth/RequirePermission';
import { Perm } from '@/lib/auth/perm';

/**
 * Leer el catálogo pide CATALOG_READ. Escribir lo decide cada control con el permiso exacto de su
 * endpoint: la página oculta, no deshabilita, lo que la API no le aceptaría a esta persona.
 */
export default function CatalogLayout({ children }: { children: React.ReactNode }) {
  return <RequirePermission perm={Perm.catalogRead}>{children}</RequirePermission>;
}
