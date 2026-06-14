import * as Crypto from 'expo-crypto';

export function uuid(): string {
  try {
    return Crypto.randomUUID();
  } catch {
    // Fallback (e.g. older runtimes)
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }
}

/** Short, sortable-ish local id for entities. */
export function newId(prefix = ''): string {
  return prefix + uuid();
}
