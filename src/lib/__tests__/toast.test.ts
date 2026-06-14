jest.unmock('@/lib/toast');

import { __toastTestUtils, hideToast, showToast, useToast } from '@/lib/toast';

const { getSnapshot, subscribe } = __toastTestUtils;

describe('toast', () => {
  beforeEach(() => {
    hideToast();
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('useToast is exported and is the hook function used by consumers', () => {
    expect(typeof useToast).toBe('function');
  });

  it('showToast publishes a state visible via getSnapshot', () => {
    expect(getSnapshot()).toBeNull();
    showToast({ message: 'Saved!' });
    const s = getSnapshot();
    expect(s?.message).toBe('Saved!');
    expect(s?.duration).toBe(3200);
    expect(s?.id).toBeGreaterThan(0);
  });

  it('subscribe notifies on showToast and on hideToast, and unsubscribes cleanly', () => {
    const listener = jest.fn();
    const unsub = subscribe(listener);
    showToast({ message: 'Hi' });
    expect(listener).toHaveBeenCalledTimes(1);
    hideToast();
    expect(listener).toHaveBeenCalledTimes(2);
    unsub();
    showToast({ message: 'Bye' });
    // After unsubscribe, the listener is no longer called.
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('replaces the current toast when a new one comes in', () => {
    showToast({ message: 'A' });
    const a = getSnapshot();
    showToast({ message: 'B' });
    const b = getSnapshot();
    expect(b?.message).toBe('B');
    expect(b?.id).not.toBe(a?.id);
  });

  it('auto-hides after the duration', () => {
    showToast({ message: 'Brief', duration: 1000 });
    expect(getSnapshot()?.message).toBe('Brief');
    jest.advanceTimersByTime(1100);
    expect(getSnapshot()).toBeNull();
  });

  it('hideToast is a no-op when nothing is showing', () => {
    expect(() => hideToast()).not.toThrow();
    expect(getSnapshot()).toBeNull();
  });

  it('uses the default duration when none is supplied', () => {
    showToast({ message: 'Default' });
    expect(getSnapshot()?.duration).toBe(3200);
  });

  it('forwards actionLabel + onAction', () => {
    const onAction = jest.fn();
    showToast({ message: 'Deleted', actionLabel: 'Undo', onAction });
    const s = getSnapshot();
    expect(s?.actionLabel).toBe('Undo');
    s?.onAction?.();
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});
