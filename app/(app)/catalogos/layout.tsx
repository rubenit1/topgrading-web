'use client';

import { RequireRole } from '@/components/auth/RequireRole';

/**
 * Admin y reclutadora. La API les da CATALOG_READ a las dos, y la reclutadora necesita leer qué
 * evalúa cada competencia para elegirlas al crear una vacante. Escribir sigue siendo de Admin
 * (CATALOG_MANAGE): la página oculta, no deshabilita, todo control de escritura para quien no lo
 * es. Las empresas cliente siguen siendo sólo de Admin, ver clientes/layout.tsx.
 */
export default function CatalogLayout({ children }: { children: React.ReactNode }) {
  return <RequireRole allow={['ADMIN', 'RECRUITER']}>{children}</RequireRole>;
}
