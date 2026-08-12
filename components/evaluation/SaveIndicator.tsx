'use client';

import { AlertTriangle, Check, Loader2 } from 'lucide-react';
import type { SaveState } from '@/lib/useAutosave';
import styles from './Evaluation.module.css';

/**
 * Whether what she typed reached the server. Nothing else in the interface tells her, because
 * there is no save button to press — so this has to be unambiguous, especially when it fails.
 */
export function SaveIndicator({ state }: { state: SaveState }) {
  if (state === 'idle') return null;

  if (state === 'saving') {
    return (
      <span className={styles.saveState} role="status">
        <Loader2 size={14} aria-hidden className={styles.spin} />
        Guardando…
      </span>
    );
  }

  if (state === 'saved') {
    return (
      <span className={styles.saveState} role="status">
        <Check size={14} aria-hidden />
        Guardado
      </span>
    );
  }

  return (
    <span className={`${styles.saveState} ${styles.saveFailed}`} role="alert">
      <AlertTriangle size={14} aria-hidden />
      No se guardó. Revise su conexión.
    </span>
  );
}
