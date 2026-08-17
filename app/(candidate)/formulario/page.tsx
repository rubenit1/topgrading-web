'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Check, LogOut, RefreshCw } from 'lucide-react';
import { formKeys, getMyApplications } from '@/lib/api/form';
import { useSession } from '@/lib/auth/session';
import { Button } from '@/components/ui/Ui';
import styles from './page.module.css';

function EmptyIllustration() {
  return (
    <svg
      className={styles.emptySvg}
      viewBox="0 0 200 150"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Sombra base */}
      <ellipse cx="100" cy="138" rx="65" ry="6" fill="oklch(30% 0.118 262 / 0.08)" />

      {/* Carpeta trasera */}
      <g transform="translate(15, 0)">
        {/* Pestaña superior */}
        <path
          d="M75 48 L98 48 L106 58 L152 58 C155.3 58 158 60.7 158 64 L158 116 C158 119.3 155.3 122 152 122 L75 122 C71.7 122 69 119.3 69 116 L69 54 C69 50.7 71.7 48 75 48 Z"
          fill="oklch(96% 0.03 226)"
          stroke="oklch(30% 0.118 262)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {/* Cuerpo de la carpeta */}
        <path
          d="M62 65 L158 65 L158 118 C158 121.3 155.3 124 152 124 L68 124 C64.7 124 62 121.3 62 118 Z"
          fill="oklch(92% 0.05 226)"
          stroke="oklch(30% 0.118 262)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </g>

      {/* Caja frontal abierta */}
      <g transform="translate(2, 5)">
        {/* Interior oscuro de la caja */}
        <polygon
          points="70,68 118,76 70,88 22,76"
          fill="oklch(30% 0.118 262 / 0.14)"
          stroke="oklch(30% 0.118 262)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {/* Solapa izquierda abierta */}
        <polygon
          points="22,76 70,68 54,54 8,62"
          fill="oklch(98% 0.01 226)"
          stroke="oklch(30% 0.118 262)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {/* Solapa derecha abierta */}
        <polygon
          points="118,76 70,68 86,54 132,62"
          fill="oklch(98% 0.01 226)"
          stroke="oklch(30% 0.118 262)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {/* Lado izquierdo de la caja */}
        <polygon
          points="22,76 70,88 70,126 22,112"
          fill="oklch(86% 0.07 226)"
          stroke="oklch(30% 0.118 262)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {/* Cara frontal derecha de la caja con expresión */}
        <polygon
          points="70,88 118,76 118,112 70,126"
          fill="oklch(93% 0.04 226)"
          stroke="oklch(30% 0.118 262)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {/* Rostro triste y expresivo en la cara frontal */}
        {/* Ojos */}
        <ellipse cx="86" cy="102" rx="2.5" ry="3.5" fill="oklch(30% 0.118 262)" />
        <ellipse cx="104" cy="98" rx="2.5" ry="3.5" fill="oklch(30% 0.118 262)" />

        {/* Cejas tristes inclinadas */}
        <path
          d="M83 96 Q86 94 89 97"
          stroke="oklch(30% 0.118 262)"
          strokeWidth="1.8"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M101 93 Q104 90 107 94"
          stroke="oklch(30% 0.118 262)"
          strokeWidth="1.8"
          strokeLinecap="round"
          fill="none"
        />

        {/* Boca curvada triste */}
        <path
          d="M91 113 Q94 107 98 111"
          stroke="oklch(30% 0.118 262)"
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
        />

        {/* Pequeña lágrima / detalle de empatía */}
        <circle cx="108" cy="105" r="1.5" fill="oklch(78% 0.132 226)" />
      </g>
    </svg>
  );
}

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

  const firstName = user?.fullName?.split(' ')[0];

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Image
          src="/assertive-logo.png"
          alt="Assertive Selection"
          width={417}
          height={131}
          priority
          className={styles.brandLogo}
        />
        <button
          type="button"
          className={styles.signOut}
          onClick={signOut}
          aria-label="Cerrar sesión"
        >
          <LogOut size={15} aria-hidden />
          <span>Salir</span>
        </button>
      </header>

      {applications.isPending && (
        <div className={styles.loadingBox}>
          <p className={styles.muted}>Cargando sus procesos…</p>
        </div>
      )}

      {applications.isError && (
        <p className={styles.error}>
          No pudimos cargar su información. Revise su conexión e intente de nuevo.
        </p>
      )}

      {applications.data?.length === 0 && (
        <div className={styles.emptyCard} data-testid="empty-applications-card">
          <div className={styles.emptyGraphic}>
            <EmptyIllustration />
          </div>
          <h1 className={styles.emptyTitle}>Sin procesos asignados</h1>
          <p className={styles.emptyLead}>
            Hola, {firstName || 'candidato'}. Todavía no tienes ningún proceso de selección asignado
            a tu cuenta. Si fuiste invitado a participar, tu evaluación aparecerá aquí tan pronto como
            sea asignada.
          </p>
          <div className={styles.emptyActions}>
            <Button
              type="button"
              variant="primary"
              loading={applications.isRefetching}
              onClick={() => applications.refetch()}
            >
              <RefreshCw
                size={14}
                aria-hidden
                className={applications.isRefetching ? styles.spin : undefined}
              />
              Comprobar de nuevo
            </Button>
          </div>
          <p className={styles.emptyHelp}>
            ¿Necesitas ayuda? Escribe a la persona que te envió la invitación.
          </p>
        </div>
      )}

      {applications.data && applications.data.length > 0 && (
        <>
          <h1 className={styles.title}>Hola, {firstName}</h1>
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
