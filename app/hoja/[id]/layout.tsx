'use client';

import { RequirePermission } from '@/components/auth/RequirePermission';
import { Perm } from '@/lib/auth/perm';

/** La hoja que se manda al cliente sale de `GET /snapshot/{id}`: SNAPSHOT_READ. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequirePermission perm={Perm.snapshotRead}>{children}</RequirePermission>;
}
