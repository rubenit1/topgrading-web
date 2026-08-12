'use client';

import { RequireRole } from '@/components/auth/RequireRole';
import './sheet.css';

/**
 * The sheet that leaves Assertive.
 *
 * A route of its own rather than a print mode of the recruiter's page, and the difference is not
 * cosmetic: what the client receives is defined by what this tree can reach. The internal numbers
 * — competency average, exam, flags, the written reason for the decision — are not passed down
 * here, so no future edit can put them on a client's PDF by accident.
 *
 * Still behind the staff session: only Assertive generates it. The client never logs in; they get
 * the printed result by e-mail.
 */
export default function SheetLayout({ children }: { children: React.ReactNode }) {
  return <RequireRole allow={['ADMIN', 'RECRUITER']}>{children}</RequireRole>;
}
