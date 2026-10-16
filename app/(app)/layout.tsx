'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Briefcase, Users, BookOpen, LogOut, ShieldCheck, BarChart3 } from 'lucide-react';
import { RequireRole } from '@/components/auth/RequireRole';
import { useSession, isAdmin } from '@/lib/auth/session';
import styles from './layout.module.css';

type NavItem = {
  href: string;
  label: string;
  /** Lo que ve la reclutadora cuando la página le muestra menos que a Admin. */
  recruiterLabel?: string;
  icon: typeof LayoutDashboard;
  adminOnly: boolean;
};

const nav: NavItem[] = [
  { href: '/', label: 'Tablero', icon: LayoutDashboard, adminOnly: false },
  { href: '/vacantes', label: 'Vacantes', icon: Briefcase, adminOnly: false },
  { href: '/candidatos', label: 'Candidatos', icon: Users, adminOnly: false },
  { href: '/reportes', label: 'Reportes', icon: BarChart3, adminOnly: false },
  // La reclutadora sólo ve ahí el catálogo de competencias, así que el enlace dice eso.
  { href: '/catalogos', label: 'Catálogos', recruiterLabel: 'Competencias', icon: BookOpen, adminOnly: false },
  { href: '/usuarios', label: 'Usuarios', icon: ShieldCheck, adminOnly: true },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole allow={['ADMIN', 'RECRUITER']}>
      <Shell>{children}</Shell>
    </RequireRole>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { user, signOut } = useSession();
  const pathname = usePathname();

  // Ocultar un enlace es cortesía, no protección: la API vuelve a comprobar cada permiso. El
  // catálogo lo ven las dos (CATALOG_READ); Usuarios sigue siendo sólo de Admin.
  const admin = user !== null && isAdmin(user.role);
  const visible = nav.filter((item) => !item.adminOnly || admin);

  return (
    <div className={styles.shell}>
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-accent focus:text-accent-contrast focus:rounded">
        Saltar al contenido principal
      </a>

      <aside className={styles.sidebar}>
        <Link href="/" className={styles.brand} aria-label="Assertive Selection, ir al tablero">
          <Image
            src="/assertive-logo.png"
            alt="Assertive Selection"
            width={417}
            height={131}
            priority
            className={styles.brandLogo}
          />
        </Link>

        <nav className={styles.nav}>
          {visible.map(({ href, label, recruiterLabel, icon: Icon }) => {
            const isActive = pathname === href || (href !== '/' && pathname.startsWith(href));
            return (
              <Link
                key={href}
                href={href}
                className={isActive ? `${styles.link} ${styles.linkActive}` : styles.link}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon size={18} aria-hidden />
                {admin ? label : (recruiterLabel ?? label)}
              </Link>
            );
          })}
        </nav>

        <div className={styles.footer}>
          <span className={styles.user}>{user?.fullName}</span>
          <button type="button" className={styles.signOut} onClick={signOut}>
            <LogOut size={16} aria-hidden />
            Salir
          </button>
        </div>
      </aside>

      <main id="main-content" className={styles.content}>{children}</main>
    </div>
  );
}
