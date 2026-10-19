'use client';

import { RequirePermission } from '@/components/auth/RequirePermission';
import { Perm } from '@/lib/auth/perm';

/** Búsqueda y expediente: `GET /candidate` y `GET /candidate/{id}` piden CANDIDATE_READ. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequirePermission perm={Perm.candidateRead}>{children}</RequirePermission>;
}
