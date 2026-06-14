// Default (web) persistence backend: AsyncStorage, whole-DB JSON.
// Native uses persistence.native.ts (expo-sqlite). Metro picks the platform variant.

import AsyncStorage from '@react-native-async-storage/async-storage';

import { type Database } from './types';

const KEY = 'book-catalogue.db.v1';

export async function loadDb(): Promise<Database | null> {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? (JSON.parse(raw) as Database) : null;
}

export async function persistDb(db: Database): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(db));
}

/** Fast-path settings-only persist. On web this still writes a single AsyncStorage key, but it
 *  reads-modifies-writes so the books slice stays whatever was last written. The native
 *  variant (persistence.native.ts) is the real perf win — it skips the full DELETE / re-INSERT
 *  cycle and goes straight to a one-row meta update. */
export async function persistSettings(settings: Database['settings']): Promise<void> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) {
    // No DB blob yet — caller will fall through to a full persist on the first real mutation.
    return;
  }
  try {
    const db = JSON.parse(raw) as Database;
    db.settings = settings;
    await AsyncStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    // Corrupt blob — leave it; the next full persist will overwrite.
  }
}
