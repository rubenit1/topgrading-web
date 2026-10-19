'use client';

import { RequirePermission } from '@/components/auth/RequirePermission';
import { Perm } from '@/lib/auth/perm';

/** Sólo sirve para `POST /client`, que pide CLIENT_MANAGE. */
export default function NewClientLayout({ children }: { children: React.ReactNode }) {
  return <RequirePermission perm={Perm.clientManage}>{children}</RequirePermission>;
}
