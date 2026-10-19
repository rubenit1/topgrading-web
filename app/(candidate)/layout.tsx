'use client';

import { RequireArea } from '@/components/auth/RequireArea';

/**
 * The candidate's side of the platform. They see their own form and nothing else — not a list of
 * vacancies, not other candidates, not what the recruiter wrote about them.
 */
export default function CandidateLayout({ children }: { children: React.ReactNode }) {
  return <RequireArea area="candidate">{children}</RequireArea>;
}
