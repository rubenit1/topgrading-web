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

    // Schedule save with val 1
    act(() => {
      result.current.schedule('val 1');
    });

    // Immediately it should show saving state
    expect(result.current.state).toBe('saving');
    expect(saveMock).not.toHaveBeenCalled();

    // Fast-forward time slightly, but not past delay
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(saveMock).not.toHaveBeenCalled();

    // Schedule save with val 2 (should reset timer)
    act(() => {
      result.current.schedule('val 2');
    });

    // Advance past original 500ms limit, but not new limit
    act(() => {
      vi.advanceTimersByTime(300); // 600ms total elapsed, but only 300ms from last schedule
    });
    expect(saveMock).not.toHaveBeenCalled();

    // Advance past remaining debounce delay
    await act(async () => {
      vi.advanceTimersByTime(200);
    });

    expect(saveMock).toHaveBeenCalledWith('val 2');
    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(result.current.state).toBe('saved');
  });

  test('should set state to failed if save rejects', async () => {
    const saveMock = vi.fn().mockRejectedValue(new Error('Network error'));
    const { result } = renderHook(() => useAutosave(saveMock, 500));

    act(() => {
      result.current.schedule('val');
    });

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    expect(result.current.state).toBe('failed');
  });

  test('should flush pending save on unmount', async () => {
    const saveMock = vi.fn().mockResolvedValue(true);
    const { result, unmount } = renderHook(() => useAutosave(saveMock, 1000));

    act(() => {
      result.current.schedule('last-minute-value');
    });

    expect(saveMock).not.toHaveBeenCalled();

    // Unmount before delay
    await act(async () => {
      unmount();
    });

    // Should flush immediately during unmount cleanup
    expect(saveMock).toHaveBeenCalledWith('last-minute-value');
    expect(saveMock).toHaveBeenCalledTimes(1);
  });
});
