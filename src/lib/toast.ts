// Lightweight global toast — same module-store + useSyncExternalStore pattern as db/store.ts,
// so no extra state library. One toast at a time; a new one replaces the current.

import { useSyncExternalStore } from 'react';

export interface ToastState {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  duration: number;
}

let current: ToastState | null = null;
let seq = 0;
let hideTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): ToastState | null {
  return current;
}

export function showToast(opts: {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  duration?: number;
}): void {
  if (hideTimer) clearTimeout(hideTimer);
  current = {
    id: ++seq,
    message: opts.message,
    actionLabel: opts.actionLabel,
    onAction: opts.onAction,
    duration: opts.duration ?? 3200,
  };
  emit();
  hideTimer = setTimeout(hideToast, current.duration);
}

export function hideToast(): void {
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
  if (current) {
    current = null;
    emit();
  }
}

export function useToast(): ToastState | null {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** @internal — exposed for tests only. Do not call from app code. */
export const __toastTestUtils = { getSnapshot, subscribe };
