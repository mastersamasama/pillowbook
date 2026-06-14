// L3 — process-wide error catchers. Installed once at app boot from _layout.tsx.
//
// Catches what L1 (call-site try/catch) and L2 (React ErrorBoundary) miss:
//   - Unhandled promise rejections (the bug class that crashed export).
//   - Synchronous errors raised outside React's render/effect tree.
//
// Crucially we CHAIN the previous global handler. Stripping it would silently kill
// React Native's red box overlay in dev and any other module's previously-installed
// handler. The chain runs ours first (log + Toast), then defers to the original.

import { Platform } from 'react-native';
import { useTranslation } from 'react-i18next';

import { logError } from './log';
import { showToast } from './toast';

let installed = false;

type RnGlobalHandler = (error: unknown, isFatal?: boolean) => void;

// React Native's runtime exposes ErrorUtils on the global object. It's an internal API
// but stable across SDKs — react-native-error-boundary and Sentry's RN SDK both use it.
interface RnErrorUtils {
  setGlobalHandler(handler: RnGlobalHandler): void;
  getGlobalHandler(): RnGlobalHandler | undefined;
}

interface GlobalWithErrorUtils {
  ErrorUtils?: RnErrorUtils;
}

function withToast(message: string): void {
  try {
    showToast({ message });
  } catch {
    // Toast itself errored — nothing else to do.
  }
}

export function installGlobalHandlers(toastMessage = 'Unexpected error — log saved'): void {
  if (installed) return;
  installed = true;

  // --- Native + jsdom: ErrorUtils chain --------------------------------------------------
  const g = globalThis as unknown as GlobalWithErrorUtils;
  const ErrorUtils = g.ErrorUtils;
  if (ErrorUtils?.setGlobalHandler) {
    const previous = ErrorUtils.getGlobalHandler?.();
    ErrorUtils.setGlobalHandler((error, isFatal) => {
      logError('global', error, { isFatal: Boolean(isFatal) });
      withToast(toastMessage);
      // Chain — preserves red-box in dev, Sentry hooks, etc.
      try {
        previous?.(error, isFatal);
      } catch {
        // Previous handler itself threw; we've already logged ours.
      }
    });
  }

  // --- Web / SSR: addEventListener('unhandledrejection') ---------------------------------
  if (typeof globalThis !== 'undefined' && typeof (globalThis as { addEventListener?: unknown }).addEventListener === 'function') {
    (globalThis as unknown as EventTarget).addEventListener('unhandledrejection', (e: Event) => {
      const reason = (e as PromiseRejectionEvent).reason;
      logError('unhandledrejection', reason, { platform: Platform.OS });
      withToast(toastMessage);
    });
    (globalThis as unknown as EventTarget).addEventListener('error', (e: Event) => {
      const err = (e as ErrorEvent).error ?? (e as ErrorEvent).message;
      logError('window.onerror', err, { platform: Platform.OS });
      withToast(toastMessage);
    });
  }
}

/** Hook variant that wires i18n into the toast message. Call once near the top of root layout. */
export function useInstallGlobalHandlers(): void {
  const { t } = useTranslation();
  // Re-installing is a no-op after the first call; safe to invoke on every render.
  installGlobalHandlers(t('errors.unexpected'));
}

/** @internal — reset for tests. */
export function __resetGlobalHandlersForTests(): void {
  installed = false;
}
