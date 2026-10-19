'use client';

import { RequirePermission } from '@/components/auth/RequirePermission';
import { Perm } from '@/lib/auth/perm';

/** La versión imprimible de los reportes: REPORT_READ, igual que la pantalla. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequirePermission perm={Perm.reportRead}>{children}</RequirePermission>;
}
