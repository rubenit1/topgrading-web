'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type SaveState = 'idle' | 'saving' | 'saved' | 'failed';

/**
 * Saves a while after the recruiter stops typing.
 *
 * She records this during the interview, with the candidate in front of her. A screen full of
 * "guardar" buttons means one of them eventually does not get pressed, and the notes of a
 * conversation that will not happen again are gone. Every endpoint behind this is an idempotent
 * upsert, so repeating a save is a no-op rather than a duplicate.
 */
export function useAutosave<T>(save: (value: T) => Promise<unknown>, delay = 1200) {
  const [state, setState] = useState<SaveState>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<T | null>(null);
  const saveRef = useRef(save);

  // Kept in a ref so a re-render never leaves a scheduled save calling last render's closure.
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const flush = useCallback(async () => {
    if (pending.current === null) return;

    const value = pending.current;
    pending.current = null;
    setState('saving');

    try {
      await saveRef.current(value);
      setState('saved');
    } catch {
      // The value stays in the field, so nothing is lost on screen; the indicator says it did
      // not reach the server, which is what she needs to know before closing the tab.
      setState('failed');
    }
  }, []);

  const schedule = useCallback(
    (value: T) => {
      pending.current = value;
      setState('saving');

      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, delay);
    },
    [delay, flush],
  );

  // A save in flight must survive leaving the page: without this, the last thing typed before
  // navigating away is the thing that gets lost.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      void flush();
    },
    [flush],
  );

  return { state, schedule, flush };
}
