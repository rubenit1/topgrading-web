'use client';

import { RequireRole } from '@/components/auth/RequireRole';

/** Sólo Admin, igual que la API: todas las escrituras de esta pantalla son AdminOnly. */
export default function UsuariosLayout({ children }: { children: React.ReactNode }) {
  return <RequireRole allow={['ADMIN']}>{children}</RequireRole>;
}
