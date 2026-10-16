'use client';

import { RequireRole } from '@/components/auth/RequireRole';

/**
 * Sólo Admin. La API deja a la reclutadora leer empresas (CATALOG_READ) y hasta crearlas y
 * editarlas (CLIENT_MANAGE), pero la ficha de una empresa es un formulario de edición y en este
 * catálogo escribir es de Admin. La reclutadora ya elige y da de alta la empresa desde la vacante.
 */
export default function ClientsLayout({ children }: { children: React.ReactNode }) {
  return <RequireRole allow={['ADMIN']}>{children}</RequireRole>;
}
