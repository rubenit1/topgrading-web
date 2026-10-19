'use client';

import { RequirePermission } from '@/components/auth/RequirePermission';
import { Perm } from '@/lib/auth/perm';

/** Historial y comparativo: `GET /snapshot/{id}` y `/snapshot/compare` piden SNAPSHOT_READ. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequirePermission perm={Perm.snapshotRead}>{children}</RequirePermission>;
}
