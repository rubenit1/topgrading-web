'use client';

import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import styles from './Ui.module.css';

/**
 * The shared vocabulary. One button shape, one field shape, one empty state, used everywhere.
 *
 * In a tool people open every day, consistency is the affordance: a "guardar" that looks
 * different on two screens means one of them is wrong, and the recruiter pays for it by having to
 * look twice.
 */

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
};

export function Button({
  variant = 'secondary',
  loading = false,
  children,
  className,
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={[styles.button, styles[variant], className].filter(Boolean).join(' ')}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {children}
    </button>
  );
}

type FieldProps = {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
};

export function Field({ label, hint, error, children }: FieldProps) {
  return (
    <label className={styles.field} data-error={error ? 'true' : undefined}>
      <span className={styles.fieldLabel}>{label}</span>
      {hint && <span className={styles.fieldHint}>{hint}</span>}
      {children}
      {error && <span className={styles.fieldError}>{error}</span>}
    </label>
  );
}

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={[styles.input, className].filter(Boolean).join(' ')} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={[styles.input, styles.select, className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </select>
  );
}

/**
 * Empty states teach the screen instead of announcing an absence. "Todavía no hay vacantes" says
 * nothing; saying what a vacancy is for and offering the first one does.
 */
export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className={styles.empty}>
      <p className={styles.emptyTitle}>{title}</p>
      <p className={styles.emptyBody}>{body}</p>
      {action}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p className={styles.errorNote} role="alert">
      {children}
    </p>
  );
}

/**
 * A process state. Deliberately quiet: these are stages of work, not achievements, and colouring
 * eight of them would turn every list into a traffic light.
 */
export function StatusTag({ code, name }: { code: string; name: string }) {
  const closed = code === 'ACCEPTED' || code === 'REJECTED';
  const waiting = code === 'INVITED' || code === 'FILLING';

  return (
    <span
      className={[styles.tag, closed && styles.tagClosed, waiting && styles.tagWaiting]
        .filter(Boolean)
        .join(' ')}
    >
      {name}
    </span>
  );
}

export function TableShell({ children, caption }: { children: ReactNode; caption?: string }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        {caption && <caption className={styles.tableCaption}>{caption}</caption>}
        {children}
      </table>
    </div>
  );
}

/** Rows of the shape the real table will have, so the page does not jump when data lands. */
export function TableSkeleton({ rows = 4, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div className={styles.tableWrap} role="status" aria-label="Cargando">
      <table className={styles.table}>
        <tbody>
          {Array.from({ length: rows }).map((_, row) => (
            <tr key={row}>
              {Array.from({ length: columns }).map((__, column) => (
                <td key={column}>
                  <span className={styles.skeletonCell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * `back` es para las pantallas de detalle: se llega a ellas desde un listado y salir por la barra
 * lateral obliga a acordarse de cuál era. Opcional para que ninguna pantalla existente cambie.
 */
export function PageHeader({
  title,
  subtitle,
  actions,
  back,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <header className={styles.pageHeader}>
      <div>
        {back && (
          <Link href={back.href} className={styles.pageBack}>
            <ChevronLeft size={14} aria-hidden />
            {back.label}
          </Link>
        )}
        <h1 className={styles.pageTitle}>{title}</h1>
        {subtitle && <p className={styles.pageSubtitle}>{subtitle}</p>}
      </div>
      {actions && <div className={styles.pageActions}>{actions}</div>}
    </header>
  );
}
