'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import type { ButtonHTMLAttributes, ComponentProps, InputHTMLAttributes, ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import Link from 'next/link';
import { AlertTriangle, Check, ChevronLeft, Loader2 } from 'lucide-react';
import { ApiError } from '../../lib/api/client';
import type { SaveState } from '../../lib/useAutosave';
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
  /** Acción al otro extremo del renglón de la etiqueta: «¿Olvidó su contraseña?» y similares. */
  action?: ReactNode;
  children:
    | ((props: {
        id: string;
        'aria-describedby': string | undefined;
        'aria-invalid': 'true' | undefined;
      }) => ReactNode)
    | ReactNode;
};

export function Field({ label, hint, error, action, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={styles.field} data-error={error ? 'true' : undefined}>
      <label className={styles.fieldLabel} htmlFor={id}>
        {label}
      </label>
      {hint && (
        <span className={styles.fieldHint} id={hintId}>
          {hint}
        </span>
      )}
      {typeof children === 'function'
        ? children({
            id,
            'aria-describedby': describedBy,
            'aria-invalid': error ? 'true' : undefined,
          })
        : children}
      {/* La acción va al final del documento y la rejilla la sube al renglón de la etiqueta. Es
          deliberado: así el orden de tabulación queda campo → mostrar → acción, en vez de saltar
          al enlace antes de poder escribir. La regla vive en este módulo, junto al marcado que
          nombra — cuando estaba en el CSS de la pantalla apuntaba a clases de otro ámbito, no
          coincidía con nada, y el campo se estrujaba sin que nada fallara. */}
      {action && <div className={styles.fieldAction}>{action}</div>}
      {error && (
        <span className={styles.fieldError} id={errorId} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={[styles.input, className].filter(Boolean).join(' ')} {...rest} />;
}

// `ComponentProps<'select'>` y no sólo los atributos: incluye `ref`, que en React 19 es una prop
// más y llega al <select> con el resto. MonthField lo usa para que el formulario pueda enfocarlo.
export function Select({ className, children, ...rest }: ComponentProps<'select'>) {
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

export function ErrorNote({
  children,
  onRetry,
  retryLabel = 'Reintentar',
}: {
  children: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <p className={styles.errorNote} role="alert">
      {children}
      {onRetry && (
        <>
          {' '}
          <button type="button" className={styles.retry} onClick={onRetry}>
            {retryLabel}
          </button>
        </>
      )}
    </p>
  );
}

export function LoadFailure({
  error,
  missingText,
  backHref,
  backLabel,
}: {
  error: unknown;
  missingText: string;
  backHref: string;
  backLabel: string;
}) {
  const missing = error instanceof ApiError && error.status === 404;

  return (
    <>
      <ErrorNote>
        {missing
          ? missingText
          : 'No se pudo cargar. Puede ser un problema momentáneo del servidor.'}
      </ErrorNote>
      <p className={styles.backNote}>
        <Link href={backHref}>{backLabel}</Link>
      </p>
    </>
  );
}

/**
 * Datos que esta persona puede leer pero no cambiar. No son campos deshabilitados: un campo gris
 * invita a probar clics para descubrir por qué no se edita; un dato a secas no promete nada.
 */
export function ReadOnlyFacts({
  facts,
  note,
}: {
  facts: { label: string; value: ReactNode }[];
  /** Por qué no se puede editar, cuando conviene decirlo. */
  note?: ReactNode;
}) {
  return (
    <div className={styles.readOnly}>
      <dl className={styles.facts}>
        {facts.map(({ label, value }) => (
          <div key={label} className={styles.fact}>
            <dt>{label}</dt>
            <dd>{value === null || value === undefined || value === '' ? '—' : value}</dd>
          </div>
        ))}
      </dl>
      {note && <p className={styles.readOnlyNote}>{note}</p>}
    </div>
  );
}

export function InlineConfirm({
  trigger,
  consequence,
  confirmLabel,
  onConfirm,
  pending = false,
}: {
  trigger: (open: () => void) => ReactNode;
  consequence: string;
  confirmLabel: string;
  onConfirm: () => void;
  pending?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) panel.current?.focus();
  }, [open]);

  if (!open) return <>{trigger(() => setOpen(true))}</>;

  return (
    <div
      className={styles.confirm}
      role="group"
      aria-label="Confirmar"
      ref={panel}
      tabIndex={-1}
    >
      <p className={styles.confirmText}>{consequence}</p>
      <div className={styles.confirmActions}>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
        <Button variant="primary" loading={pending} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
}

export function RowActions({ children }: { children: ReactNode }) {
  return (
    <div className={styles.rowActions}>
      <div className={styles.rowActionsInner}>{children}</div>
    </div>
  );
}

export function RowAction({
  href,
  onClick,
  primary = false,
  children,
}: {
  href?: string;
  onClick?: () => void;
  primary?: boolean;
  children: ReactNode;
}) {
  const className = [styles.rowAction, primary && styles.rowActionPrimary].filter(Boolean).join(' ');

  if (href) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={className}>
      {children}
    </button>
  );
}

/**
 * Live region container for auto-save status. Rendered always in DOM with role="status"
 * and aria-live="polite", keeping the live region mounted when state === 'idle'.
 */
export function SaveIndicator({ state }: { state: SaveState }) {
  return (
    <span
      className={[
        styles.saveState,
        state === 'failed' && styles.saveFailed,
      ]
        .filter(Boolean)
        .join(' ')}
      role="status"
      aria-live="polite"
    >
      {state === 'saving' && (
        <>
          <Loader2 size={14} aria-hidden className={styles.spin} />
          Guardando…
        </>
      )}
      {state === 'saved' && (
        <>
          <Check size={14} aria-hidden />
          Guardado
        </>
      )}
      {state === 'failed' && (
        <>
          <AlertTriangle size={14} aria-hidden />
          No se guardó. Revisá tu conexión.
        </>
      )}
    </span>
  );
}

const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

export function MonthField({
  label,
  hint,
  error,
  value,
  onChange,
  disabled = false,
  minYear = 1970,
  ref,
}: {
  label: string;
  hint?: string;
  error?: string;
  value: string | null;
  onChange: (value: string) => void;
  disabled?: boolean;
  minYear?: number;
  /**
   * Va al select del mes. Con un `Controller` de react-hook-form, pasar aquí `field.ref` es lo
   * que permite enfocar el campo con error al enviar: sin él el foco se quedaba en el body y, en
   * el teléfono, el mensaje quedaba arriba, fuera de la pantalla.
   */
  ref?: React.Ref<HTMLSelectElement>;
}) {
  const [year, month] = (value ?? '-').split('-');
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: thisYear - minYear + 1 }, (_, i) => thisYear - i);

  return (
    <Field label={label} hint={hint} error={error}>
      {(fieldProps) => (
        <div className={styles.monthPair}>
          <Select
            {...fieldProps}
            ref={ref}
            value={month ?? ''}
            disabled={disabled}
            aria-label={`${label}: mes`}
            onChange={(e) => onChange(`${year || String(thisYear)}-${e.target.value}`)}
          >
            <option value="">Mes</option>
            {MONTHS.map((name, i) => (
              <option key={name} value={String(i + 1).padStart(2, '0')}>
                {name}
              </option>
            ))}
          </Select>
          <Select
            value={year ?? ''}
            disabled={disabled}
            aria-label={`${label}: año`}
            aria-describedby={fieldProps['aria-describedby']}
            aria-invalid={fieldProps['aria-invalid']}
            onChange={(e) => onChange(`${e.target.value}-${month || '01'}`)}
          >
            <option value="">Año</option>
            {years.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </Select>
        </div>
      )}
    </Field>
  );
}

export function QueryState<T>({
  query,
  skeleton,
  empty,
  errorText,
  isEmpty = (data: T) => Array.isArray(data) && data.length === 0,
  children,
}: {
  query: UseQueryResult<T>;
  skeleton?: ReactNode;
  empty?: ReactNode;
  errorText: string;
  isEmpty?: (data: T) => boolean;
  children: (data: T) => ReactNode;
}) {
  if (query.isPending) return <>{skeleton ?? <TableSkeleton />}</>;

  if (query.isError) {
    return <ErrorNote onRetry={() => query.refetch()}>{errorText}</ErrorNote>;
  }

  if (empty && isEmpty(query.data as T)) return <>{empty}</>;

  return <>{children(query.data as T)}</>;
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

/**
 * Selección única con tabulación itinerante: el grupo entero es UNA parada de tabulación y las
 * flechas mueven la selección. Baja la hoja de competencias de 145 paradas a 29.
 */
export function ScaleInput<T extends string | number>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  compact = false,
}: {
  label: string;
  options: { value: T; label: string; hint?: string }[];
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const activeIndex = Math.max(
    options.findIndex((o) => o.value === value),
    0,
  );

  function onKeyDown(event: React.KeyboardEvent, index: number) {
    if (disabled) return;
    const last = options.length - 1;
    let next: number | null = null;

    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = index === last ? 0 : index + 1;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = index === 0 ? last : index - 1;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = last;

    const typed = options.findIndex((o) => String(o.value) === event.key || o.label === event.key);
    if (typed !== -1) next = typed;

    if (next === null) return;
    event.preventDefault();
    onChange(options[next].value);
    (event.currentTarget.parentElement?.children[next] as HTMLElement)?.focus();
  }

  return (
    <div role="radiogroup" aria-label={label} className={styles.scale}>
      {options.map((option, index) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={option.hint ?? `${option.label}`}
            disabled={disabled}
            tabIndex={index === activeIndex ? 0 : -1}
            className={[
              styles.scaleButton,
              active && styles.scaleActive,
              compact && styles.scaleCompact,
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={() => !disabled && onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function PasswordInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false);

  return (
    <div className={styles.passwordBox}>
      <input
        {...props}
        type={shown ? 'text' : 'password'}
        className={[styles.input, styles.passwordInput, className].filter(Boolean).join(' ')}
      />
      <button
        type="button"
        className={styles.reveal}
        aria-label={shown ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        onClick={() => setShown((value) => !value)}
      >
        {shown ? 'Ocultar' : 'Mostrar'}
      </button>
    </div>
  );
}
