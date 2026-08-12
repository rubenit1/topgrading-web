'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Check } from 'lucide-react';
import { formKeys, getMyApplications } from '@/lib/api/form';
import { useSession } from '@/lib/auth/session';
import styles from './page.module.css';

/**
 * Where the candidate lands. Almost always one process, so this is a door rather than a list —
 * but someone who applied before can have two, and sending them into the wrong one would mean
 * filling the whole history twice.
 */
export default function MyApplicationsPage() {
  const { user, signOut } = useSession();

  const applications = useQuery({
    queryKey: formKeys.applications,
    queryFn: getMyApplications,
  });

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <p className={styles.brand}>Assertive Selection</p>
        <button type="button" className={styles.signOut} onClick={signOut}>
          Salir
        </button>
      </header>

      <h1 className={styles.title}>Hola, {user?.fullName?.split(' ')[0]}</h1>

      {applications.isPending && <p className={styles.muted}>Un momento…</p>}

      {applications.isError && (
        <p className={styles.error}>
          No pudimos cargar su información. Revise su conexión e intente de nuevo.
        </p>
      )}

      {applications.data?.length === 0 && (
        <p className={styles.muted}>
          Todavía no hay un proceso asignado a su cuenta. Si esperaba encontrar uno, escriba a la
          persona que le envió la invitación.
        </p>
      )}

      {applications.data && applications.data.length > 0 && (
        <>
          <p className={styles.lead}>
            {applications.data.length === 1
              ? 'Este es el proceso en el que participa.'
              : 'Estos son los procesos en los que participa. Cada uno lleva su propio historial.'}
          </p>

          <ul className={styles.list}>
            {applications.data.map((application) => (
              <li key={application.applicationId}>
                {application.writable ? (
                  <Link
                    href={`/formulario/${application.applicationId}`}
                    className={styles.card}
                  >
                    <span>
                      <strong className={styles.position}>{application.positionName}</strong>
                      <span className={styles.company}>{application.clientName}</span>
                    </span>
                    <span className={styles.cta}>
                      Continuar <ArrowRight size={18} aria-hidden />
                    </span>
                  </Link>
                ) : (
                  <div className={`${styles.card} ${styles.cardDone}`}>
                    <span>
                      <strong className={styles.position}>{application.positionName}</strong>
                      <span className={styles.company}>{application.clientName}</span>
                    </span>
                    <span className={styles.done}>
                      <Check size={18} aria-hidden /> Enviado
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
