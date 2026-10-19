'use client';

import { RequirePermission } from '@/components/auth/RequirePermission';
import { Perm } from '@/lib/auth/perm';

/** Todo `/report` pide REPORT_READ. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequirePermission perm={Perm.reportRead}>{children}</RequirePermission>;
}
