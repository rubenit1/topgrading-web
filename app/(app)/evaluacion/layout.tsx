'use client';

import { RequirePermission } from '@/components/auth/RequirePermission';
import { Perm } from '@/lib/auth/perm';

/** La evaluación se lee con EVALUATION_READ; guardar (EVALUATION_SAVE) lo decide cada sección. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequirePermission perm={Perm.evaluationRead}>{children}</RequirePermission>;
}
