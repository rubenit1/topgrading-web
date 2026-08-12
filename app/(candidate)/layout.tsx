'use client';

import { RequireRole } from '@/components/auth/RequireRole';

/**
 * The candidate's side of the platform. They see their own form and nothing else — not a list of
 * vacancies, not other candidates, not what the recruiter wrote about them.
 */
export default function CandidateLayout({ children }: { children: React.ReactNode }) {
  return <RequireRole allow={['CANDIDATE']}>{children}</RequireRole>;
}
