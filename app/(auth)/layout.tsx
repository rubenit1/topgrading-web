import styles from './layout.module.css';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className={styles.shell}>
      <div className={styles.card}>
        <header className={styles.header}>
          <h1 className={styles.brand}>Assertive Selection</h1>
          <p className={styles.tagline}>Plataforma Topgrading</p>
        </header>
        {children}
      </div>
    </main>
  );
}
