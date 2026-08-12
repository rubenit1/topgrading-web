'use client';

import { use, useMemo } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { formKeys, getMyApplications, getReview } from '@/lib/api/form';
import { WizardShell } from '@/components/form/WizardShell';
import styles from './page.module.css';

/**
 * The candidate's form. Saved page by page against the API, so progress survives a closed
 * browser, a dead battery or a bus ride — this is filled from a phone, in one sitting or five.
 */
export default function WizardPage({ params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId: raw } = use(params);
  const applicationId = Number(raw);

  const review = useQuery({
    queryKey: formKeys.review(applicationId),
    queryFn: () => getReview(applicationId),
    retry: false,
  });

  const applications = useQuery({
    queryKey: formKeys.applications,
    queryFn: getMyApplications,
  });

  const application = useMemo(
    () => applications.data?.find((item) => item.applicationId === applicationId),
    [applications.data, applicationId],
  );

  if (review.isPending) {
    return (
      <main className={styles.page}>
        <p className={styles.muted}>Un momento…</p>
      </main>
    );
  }

  if (review.isError) {
    return (
      <main className={styles.page}>
        <h1 className={styles.title}>No encontramos este formulario</h1>
        <p className={styles.muted}>
          Puede que el enlace esté incompleto. <Link href="/formulario">Volver al inicio</Link>.
        </p>
      </main>
    );
  }

  if (application && !application.writable) return <AlreadySent />;

  return (
    <WizardShell
      applicationId={applicationId}
      review={review.data}
      positionName={application?.positionName}
      clientName={application?.clientName}
    />
  );
}

/**
 * After sending there is nothing to change: the recruiter is already working from these answers,
 * and a Snapshot built on them may already be in a client's inbox. Saying so plainly beats a
 * disabled form the candidate keeps poking at.
 */
function AlreadySent() {
  return (
    <main className={styles.page}>
      <h1 className={styles.title}>Su historial ya fue enviado</h1>
      <p className={styles.lead}>
        Gracias. La reclutadora ya lo tiene y se pondrá en contacto con usted. A partir del envío
        el formulario no se puede modificar.
      </p>
      <p className={styles.muted}>
        Si necesita corregir algo, escríbale a la persona que le envió la invitación.
      </p>
      <Link href="/formulario" className={styles.back}>
        Volver
      </Link>
    </main>
  );
}
