// In-app ring-buffer logger. Errors caught at L1/L2/L3 land here so the user can
// export them from Settings → "Export crash log" when something goes wrong.
// Persists to AsyncStorage so a crash mid-session doesn't lose the log.
//
// Why a ring buffer? Unbounded growth on a long-lived offline app is a footgun
// (and serialising 5MB of log on every push is slow). 200 entries × ~1KB each is
// plenty for forensics and stays under 250KB.
//
// Threading model: append is fully synchronous (in-memory). Persistence flush is
// debounced. Hydration from AsyncStorage runs lazily on first getLog / exportLog
// and only adopts persisted entries if the live buffer is still empty — that way
// a fast-firing logError mid-session is never overwritten by a late-arriving load.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { showToast } from './toast';

const STORAGE_KEY = 'book-catalogue.errlog.v1';
const MAX_ENTRIES = 200;

export type LogLevel = 'error' | 'warn' | 'info';

export interface LogEntry {
  ts: string;
  level: LogLevel;
  source: string;
  message: string;
  stack?: string;
  context?: Record<string, unknown>;
}

let buffer: LogEntry[] = [];
let loaded = false;
let loadPromise: Promise<void> | null = null;
let pendingFlush: ReturnType<typeof setTimeout> | null = null;

function ensureLoaded(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as LogEntry[];
        // Only adopt persisted entries if no logError has appended this session — otherwise
        // we'd overwrite live entries. After clearLog, `loaded` is already true so we never
        // reach this branch.
        if (Array.isArray(parsed) && buffer.length === 0 && !loaded) {
          buffer = parsed;
        }
      }
    } catch {
      // Corrupt buffer → empty buffer. No further action.
    }
    loaded = true;
  })();
  return loadPromise;
}

function scheduleFlush(): void {
  if (pendingFlush) return;
  pendingFlush = setTimeout(() => {
    pendingFlush = null;
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(buffer)).catch(() => {
      // Swallow — there's no useful recovery; another flush will retry.
    });
  }, 250);
}

function nowIso(): string {
  return new Date().toISOString();
}

function normaliseError(err: unknown): { message: string; stack?: string } {
  if (err instanceof Error) return { message: err.message, stack: err.stack };
  if (typeof err === 'string') return { message: err };
  try {
    return { message: JSON.stringify(err) };
  } catch {
    return { message: String(err) };
  }
}

function append(entry: LogEntry): void {
  buffer.push(entry);
  if (buffer.length > MAX_ENTRIES) buffer.splice(0, buffer.length - MAX_ENTRIES);
  scheduleFlush();
}

/** Record an error. Safe to call from anywhere — fire-and-forget, synchronous append. */
export function logError(source: string, err: unknown, context?: Record<string, unknown>): void {
  const { message, stack } = normaliseError(err);
  // Mirror to console so devs see it during development; release builds keep the
  // buffer for export. console.error survives Hermes minification.
  console.error(`[${source}]`, message, context ?? '');
  append({ ts: nowIso(), level: 'error', source, message, stack, context });
  // Trigger background hydration so a follow-up getLog picks up prior sessions.
  void ensureLoaded();
}

export function logWarn(source: string, message: string, context?: Record<string, unknown>): void {
  console.warn(`[${source}]`, message, context ?? '');
  append({ ts: nowIso(), level: 'warn', source, message, context });
  void ensureLoaded();
}

export function logInfo(source: string, message: string, context?: Record<string, unknown>): void {
  append({ ts: nowIso(), level: 'info', source, message, context });
  void ensureLoaded();
}

/** Read the current snapshot. Awaits hydration on first call. */
export async function getLog(): Promise<LogEntry[]> {
  await ensureLoaded();
  return [...buffer];
}

export async function clearLog(): Promise<void> {
  buffer = [];
  loaded = true;
  loadPromise = Promise.resolve();
  if (pendingFlush) {
    clearTimeout(pendingFlush);
    pendingFlush = null;
  }
  await AsyncStorage.removeItem(STORAGE_KEY);
}

/** Export the log as a JSON file via the same share path as the DB backup. Returns whether
 *  a share sheet was offered. On web, triggers a browser download. */
export async function exportLog(): Promise<boolean> {
  await ensureLoaded();
  const payload = {
    exportedAt: nowIso(),
    platform: Platform.OS,
    entries: buffer,
  };
  const json = JSON.stringify(payload, null, 2);
  const name = `book-catalogue-log-${nowIso().slice(0, 10)}.json`;

  if (Platform.OS === 'web') {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return true;
  }

  /* istanbul ignore next — native path uses dynamic imports, covered by E2E. */
  try {
    const FileSystem = await import('expo-file-system/legacy');
    const path = `${FileSystem.cacheDirectory}${name}`;
    await FileSystem.writeAsStringAsync(path, json);
    try {
      const Sharing = await import('expo-sharing');
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(path, { mimeType: 'application/json', dialogTitle: name });
        return true;
      }
    } catch {
      // expo-sharing missing — fall through to Toast-only path.
    }
    showToast({ message: `Log written: ${path}` });
    return false;
  } catch (e) {
    logError('exportLog', e);
    return false;
  }
}

/** @internal — testing reset. */
export function __resetLogForTests(): void {
  buffer = [];
  loaded = false;
  loadPromise = null;
  if (pendingFlush) {
    clearTimeout(pendingFlush);
    pendingFlush = null;
  }
}
