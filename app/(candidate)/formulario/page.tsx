'use client';

import { useSession } from '@/lib/auth/session';

/**
 * Placeholder for the wizard (step 4 of Fase 8). It exists already because the role guard and
 * the forced password change both need somewhere to land a candidate.
 */
export default function CandidateFormPage() {
  const { user } = useSession();

  return (
    <main style={{ padding: '2rem', maxWidth: '38rem', margin: '0 auto' }}>
      <h1 style={{ fontSize: '1.375rem' }}>Hola, {user?.fullName}</h1>
      <p style={{ color: 'var(--text-muted)' }}>
        Su formulario de historial profesional estará disponible aquí.
      </p>
    </main>
  );
}
