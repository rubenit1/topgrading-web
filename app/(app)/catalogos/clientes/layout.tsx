'use client';

import { RequirePermission } from '@/components/auth/RequirePermission';
import { Perm } from '@/lib/auth/perm';

/** Las fichas de empresa todavía son un formulario de edición: quien administra el catálogo. */
export default function ClientsLayout({ children }: { children: React.ReactNode }) {
  return <RequirePermission perm={Perm.catalogManage}>{children}</RequirePermission>;
}
