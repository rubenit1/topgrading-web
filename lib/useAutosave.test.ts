// @vitest-environment jsdom
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAutosave } from './useAutosave';

describe('useAutosave Hook', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  test('should initialize with idle state', () => {
    const saveMock = vi.fn().mockResolvedValue(true);
    const { result } = renderHook(() => useAutosave(saveMock));

    expect(result.current.state).toBe('idle');
  });

  test('should transition states and debounce calls to save', async () => {
    const saveMock = vi.fn().mockResolvedValue(true);
    const { result } = renderHook(() => useAutosave(saveMock, 500));

    act(() => {
      result.current.schedule('val 1');
    });

    expect(result.current.state).toBe('saving');
    expect(saveMock).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(saveMock).not.toHaveBeenCalled();

    act(() => {
      result.current.schedule('val 2');
    });

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(saveMock).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(200);
    });

    expect(saveMock).toHaveBeenCalledWith('val 2');
    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(result.current.state).toBe('saved');
  });

  test('should retry failed save up to 3 times before setting state to failed', async () => {
    const saveMock = vi.fn().mockRejectedValue(new Error('Network error'));
    const { result } = renderHook(() => useAutosave(saveMock, 500));

    act(() => {
      result.current.schedule('val');
    });

    await act(async () => {
      vi.advanceTimersByTime(500); // 1st attempt fails, enqueues retry after 1000ms
    });
    expect(saveMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(1000); // 2nd attempt fails, enqueues retry after 2000ms
    });
    expect(saveMock).toHaveBeenCalledTimes(2);

    await act(async () => {
      vi.advanceTimersByTime(2000); // 3rd attempt fails, enqueues retry after 4000ms
    });
    expect(saveMock).toHaveBeenCalledTimes(3);

    await act(async () => {
      vi.advanceTimersByTime(4000); // 4th attempt fails, exceeds 3 retries
    });
    expect(saveMock).toHaveBeenCalledTimes(4);
    expect(result.current.state).toBe('failed');
  });

  test('should enforce maxWait cap when schedule is called continuously', async () => {
    const saveMock = vi.fn().mockResolvedValue(true);
    const { result } = renderHook(() =>
      useAutosave(saveMock, { delay: 500, maxWait: 1200 }),
    );

    act(() => {
      result.current.schedule('v1');
    });

    act(() => {
      vi.advanceTimersByTime(400);
      result.current.schedule('v2');
    });

    act(() => {
      vi.advanceTimersByTime(400);
      result.current.schedule('v3');
    });

    // Total elapsed = 800ms. Still within maxWait (1200ms). Save not called yet.
    expect(saveMock).not.toHaveBeenCalled();

    // Advance to maxWait (another 400ms = 1200ms total)
    await act(async () => {
      vi.advanceTimersByTime(400);
    });

    expect(saveMock).toHaveBeenCalledWith('v3');
  });

  test('should flush pending save on unmount', async () => {
    const saveMock = vi.fn().mockResolvedValue(true);
    const { result, unmount } = renderHook(() => useAutosave(saveMock, 1000));

    act(() => {
      result.current.schedule('last-minute-value');
    });

    expect(saveMock).not.toHaveBeenCalled();

    await act(async () => {
      unmount();
    });

    expect(saveMock).toHaveBeenCalledWith('last-minute-value');
    expect(saveMock).toHaveBeenCalledTimes(1);
  });

  test('scenario 1: retries exact same value after a failure', async () => {
    const saveMock = vi.fn().mockRejectedValue(new Error('500 Server Error'));
    const { result } = renderHook(() => useAutosave(saveMock, 500));

    act(() => {
      result.current.schedule('datos-importantes');
    });

    await act(async () => {
      vi.advanceTimersByTime(500); // 1st attempt
    });
    expect(saveMock).toHaveBeenNthCalledWith(1, 'datos-importantes');

    await act(async () => {
      vi.advanceTimersByTime(1000); // 2nd attempt (1st retry)
    });
    expect(saveMock).toHaveBeenNthCalledWith(2, 'datos-importantes');
  });

  test('scenario 2: four failures transition to failed state while keeping pending value for manual flush', async () => {
    const saveMock = vi.fn().mockRejectedValue(new Error('Persisted error'));
    const { result } = renderHook(() => useAutosave(saveMock, 500));

    act(() => {
      result.current.schedule('valor-en-cola');
    });

    // 1st initial + 3 retries = 4 calls
    await act(async () => { vi.advanceTimersByTime(500); });
    await act(async () => { vi.advanceTimersByTime(1000); });
    await act(async () => { vi.advanceTimersByTime(2000); });
    await act(async () => { vi.advanceTimersByTime(4000); });

    expect(saveMock).toHaveBeenCalledTimes(4);
    expect(result.current.state).toBe('failed');

    // Manual flush retry must still contain the queued value
    saveMock.mockResolvedValueOnce(true);
    await act(async () => {
      await result.current.flush();
    });
    expect(saveMock).toHaveBeenLastCalledWith('valor-en-cola');
    expect(result.current.state).toBe('saved');
  });

  test('scenario 3: continuous typing for six seconds without pause saves at least once due to maxWait cap', async () => {
    const saveMock = vi.fn().mockResolvedValue(true);
    const { result } = renderHook(() => useAutosave(saveMock, { delay: 1200, maxWait: 5000 }));

    // Type continuously every 400ms for 6000ms
    for (let elapsed = 0; elapsed < 6000; elapsed += 400) {
      act(() => {
        result.current.schedule(`typed-${elapsed}`);
        vi.advanceTimersByTime(400);
      });
    }

    // Must have saved at least once because maxWait is 5000ms < 6000ms
    expect(saveMock.mock.calls.length).toBeGreaterThanOrEqual(1);
  });
});
