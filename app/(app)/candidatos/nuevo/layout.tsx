'use client';

import { RequirePermission } from '@/components/auth/RequirePermission';
import { Perm } from '@/lib/auth/perm';

/** Sólo sirve para `POST /candidate/create`, que pide CANDIDATE_CREATE. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequirePermission perm={Perm.candidateCreate}>{children}</RequirePermission>;
}
