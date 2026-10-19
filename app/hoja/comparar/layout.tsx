'use client';

import { RequirePermission } from '@/components/auth/RequirePermission';
import { Perm } from '@/lib/auth/perm';

/** La lámina comparativa sale de `GET /snapshot/compare`: SNAPSHOT_READ. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequirePermission perm={Perm.snapshotRead}>{children}</RequirePermission>;
}
