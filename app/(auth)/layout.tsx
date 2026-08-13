import Image from 'next/image';
import styles from './layout.module.css';

// Server Component: process.env se resuelve aquí en cada render, no se inlinea en el build
// como pasaría con NEXT_PUBLIC_*. force-dynamic evita que Next congele este valor al
// prerenderizar la ruta como estática (mismo defecto que ya pagamos con la URL de la API).
export const dynamic = 'force-dynamic';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className={styles.shell}>
      <div className={styles.card}>
        <header className={styles.header}>
          <Image
            src="/assertive-logo.png"
            alt="Assertive Selection"
            width={417}
            height={131}
            priority
            className={styles.brand}
          />
          <p className={styles.tagline}>Portal de Selección de Talento</p>
        </header>
        {children}
        <footer className={styles.footer}>
          <p className={styles.helpLine}>
            {/* No hay buzón de soporte y es una decisión, no un pendiente (2026-08-13): Assertive
                es una sola empresa y el contacto es la persona que creó la cuenta, así que el texto
                de respaldo es exacto. `SUPPORT_EMAIL` queda disponible por si algún día existe uno;
                si se define, esta línea lo usa sola. */}
            {process.env.SUPPORT_EMAIL ? (
              <>
                ¿No puede ingresar? Escriba a{' '}
                <a href={`mailto:${process.env.SUPPORT_EMAIL}`} className={styles.helpLink}>
                  {process.env.SUPPORT_EMAIL}
                </a>
              </>
            ) : (
              '¿No puede ingresar? Contacte a la persona de Assertive que le creó su cuenta.'
            )}
          </p>
        </footer>
      </div>
    </main>
  );
}
