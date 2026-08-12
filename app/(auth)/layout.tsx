import Image from 'next/image';
import styles from './layout.module.css';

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
          <p className={styles.tagline}>Plataforma Topgrading</p>
        </header>
        {children}
      </div>
    </main>
  );
}
