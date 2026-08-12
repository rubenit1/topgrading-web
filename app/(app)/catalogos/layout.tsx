'use client';

import { RequireRole } from '@/components/auth/RequireRole';

/**
 * Admin only, matching the API: a recruiter may read the catalogue but every write here is
 * AdminOnly, and a screen whose buttons all answer 403 is worse than no screen.
 */
export default function CatalogLayout({ children }: { children: React.ReactNode }) {
  return <RequireRole allow={['ADMIN']}>{children}</RequireRole>;
}
