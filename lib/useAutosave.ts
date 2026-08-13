'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type SaveState = 'idle' | 'saving' | 'saved' | 'failed';

/**
 * Saves a while after the user stops typing, with retries, maxWait cap, beforeunload/pagehide handlers,
 * and optional local storage mirror.
 */
export function useAutosave<T>(
  save: (value: T) => Promise<unknown>,
  options: number | { delay?: number; maxWait?: number; storageKey?: string } = 1200,
) {
  const delay = typeof options === 'number' ? options : (options.delay ?? 1200);
  const maxWait = typeof options === 'number' ? 5000 : (options.maxWait ?? 5000);
  const storageKey = typeof options === 'object' ? options.storageKey : undefined;

  const [state, setState] = useState<SaveState>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<T | null>(null);
  const firstScheduled = useRef<number | null>(null);
  const attempts = useRef(0);
  const saveRef = useRef(save);

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const flush = useCallback(async () => {
    if (pending.current === null) return;
    const value = pending.current;
    setState('saving');

    try {
      await saveRef.current(value);
      if (pending.current === value) pending.current = null;
      attempts.current = 0;
      firstScheduled.current = null;
      if (storageKey && typeof window !== 'undefined') {
        localStorage.removeItem(storageKey);
      }
      setState('saved');
    } catch {
      attempts.current += 1;
      if (attempts.current <= 3) {
        timer.current = setTimeout(flush, 500 * Math.pow(2, attempts.current));
        return;
      }
      setState('failed');
    }
  }, [storageKey]);

  const schedule = useCallback(
    (value: T) => {
      pending.current = value;
      setState('saving');
      if (storageKey && typeof window !== 'undefined') {
        localStorage.setItem(storageKey, JSON.stringify(value));
      }
      if (firstScheduled.current === null) firstScheduled.current = Date.now();

      if (timer.current) clearTimeout(timer.current);
      const waited = Date.now() - firstScheduled.current;
      timer.current = setTimeout(flush, Math.min(delay, Math.max(0, maxWait - waited)));
    },
    [delay, maxWait, flush, storageKey],
  );

  useEffect(() => {
    const onLeave = () => {
      if (pending.current !== null) void flush();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', onLeave);
      window.addEventListener('pagehide', onLeave);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('beforeunload', onLeave);
        window.removeEventListener('pagehide', onLeave);
      }
      if (timer.current) clearTimeout(timer.current);
      void flush();
    };
  }, [flush]);

  return { state, schedule, flush };
}
