'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Briefcase, Users, BookOpen, LogOut, ShieldCheck, BarChart3 } from 'lucide-react';
import { RequireArea } from '@/components/auth/RequireArea';
import { Perm, type PermCode } from '@/lib/auth/perm';
import { useCan } from '@/lib/auth/permissions';
import { useSession } from '@/lib/auth/session';
import styles from './layout.module.css';

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  /** El permiso del endpoint con que se carga la pantalla. Sin él, la pantalla sería un 403. */
  perm: PermCode | null;
};

const nav: NavItem[] = [
  // El tablero es el inicio del área: siempre está, y adentro muestra lo que sus permisos dejan.
  { href: '/', label: 'Tablero', icon: LayoutDashboard, perm: null },
  { href: '/vacantes', label: 'Vacantes', icon: Briefcase, perm: Perm.vacancyRead },
  { href: '/candidatos', label: 'Candidatos', icon: Users, perm: Perm.candidateRead },
  { href: '/reportes', label: 'Reportes', icon: BarChart3, perm: Perm.reportRead },
  { href: '/catalogos', label: 'Catálogos', icon: BookOpen, perm: Perm.catalogRead },
  { href: '/usuarios', label: 'Usuarios', icon: ShieldCheck, perm: Perm.userRead },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireArea area="staff">
      <Shell>{children}</Shell>
    </RequireArea>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { user, signOut } = useSession();
  const can = useCan();
  const pathname = usePathname();

  // Ocultar un enlace es cortesía, no protección: la API vuelve a comprobar cada permiso. Lo que
  // importa es no esconderle a nadie lo que sí puede usar, ni ofrecerle lo que no.
  const visible = nav.filter((item) => item.perm === null || can(item.perm));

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
          {visible.map(({ href, label, icon: Icon }) => {
            const isActive = pathname === href || (href !== '/' && pathname.startsWith(href));
            return (
              <Link
                key={href}
                href={href}
                className={isActive ? `${styles.link} ${styles.linkActive}` : styles.link}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon size={18} aria-hidden />
                {label}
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
