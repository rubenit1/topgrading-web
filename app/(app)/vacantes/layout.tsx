'use client';

import { RequirePermission } from '@/components/auth/RequirePermission';
import { Perm } from '@/lib/auth/perm';

/** Lista y detalle de vacantes: `GET /vacancy` y `GET /vacancy/{id}` piden VACANCY_READ. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequirePermission perm={Perm.vacancyRead}>{children}</RequirePermission>;
}
