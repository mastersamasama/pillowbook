// Full-library backup as a single JSON file. Because cover images for locally-uploaded
// books are stored inline (base64 data URIs) in the database, they are included in the
// backup automatically — no separate asset handling needed.
//
// Import is format-detecting: a `{` opener → JSON backup (REPLACE), a legacy 28-col CSV
// header → additive import from the original Android Book-Catalogue export.
//
// Every native path is wrapped in try/catch and routes failures through `logError` + a
// user-facing Toast. The original symptom that led to this guard was an unhandled
// `await import('expo-sharing')` failing at runtime (module not in the dep graph),
// becoming an unhandled-rejection, and being escalated to a fatal by Hermes.

import * as DocumentPicker from 'expo-document-picker';
import { Platform } from 'react-native';

import { getSnapshot, replaceAll } from '@/db/store';
import { type Database } from '@/db/types';

import { isLegacyCsv, mergeLegacyCsv } from './legacyCsv';
import { logError } from './log';
import { showToast } from './toast';

function filename(): string {
  return `book-catalogue-backup-${new Date().toISOString().slice(0, 10)}.json`;
}

export interface ExportResult {
  ok: boolean;
  shared?: boolean;
  path?: string;
  error?: string;
}

export async function exportBackup(): Promise<ExportResult> {
  try {
    const json = JSON.stringify(getSnapshot(), null, 2);
    const name = filename();

    /* istanbul ignore else — native branch uses dynamic imports that jest can't instrument
       without `--experimental-vm-modules`. Covered by real-device E2E. */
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
      return { ok: true, shared: true };
    }

    /* istanbul ignore next */
    const FileSystem = await import('expo-file-system/legacy');
    /* istanbul ignore next */
    const path = `${FileSystem.cacheDirectory}${name}`;
    /* istanbul ignore next */
    await FileSystem.writeAsStringAsync(path, json);

    // expo-sharing is optional — if the module fails to load (e.g. not bundled) we still
    // wrote the file and surface its path via Toast. This is what prevented the original
    // unhandled-rejection crash.
    /* istanbul ignore next */
    let shared = false;
    /* istanbul ignore next */
    try {
      const Sharing = await import('expo-sharing');
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(path, { mimeType: 'application/json', dialogTitle: name });
        shared = true;
      }
    } catch (e) {
      logError('exportBackup.share', e, { path });
      showToast({ message: `Backup written: ${path}` });
    }
    /* istanbul ignore next */
    return { ok: true, shared, path };
  } catch (e) {
    logError('exportBackup', e);
    showToast({ message: 'Export failed — see crash log' });
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export interface ImportResult {
  ok: boolean;
  error?: string;
  books?: number;
  /** Set when the imported file was the legacy Android Book-Catalogue 28-col CSV. */
  format?: 'json' | 'csv';
  /** Populated for CSV imports — counts of new entities (books/authors/series/shelves). */
  added?: { books: number; authors: number; series: number; bookshelves: number };
}

export async function importBackup(): Promise<ImportResult> {
  try {
    // Accept anything — DocumentPicker on Android/iOS is permissive and the legacy export
    // file from older Book-Catalogue uses `text/csv` while the new backup uses
    // `application/json`. `*/*` covers both without dialog filtering quirks.
    const res = await DocumentPicker.getDocumentAsync({
      type: ['application/json', 'text/csv', 'text/comma-separated-values', '*/*'],
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets?.length) return { ok: false };

    const asset = res.assets[0];
    const uri = asset.uri;
    let text: string;
    /* istanbul ignore else */
    if (Platform.OS === 'web') {
      text = await (await fetch(uri)).text();
    } else {
      /* istanbul ignore next */
      const FileSystem = await import('expo-file-system/legacy');
      /* istanbul ignore next */
      text = await FileSystem.readAsStringAsync(uri);
    }

    // Sniff format: legacy CSV header wins, then JSON, then refuse.
    if (isLegacyCsv(text)) {
      try {
        const merge = mergeLegacyCsv(text, getSnapshot());
        replaceAll(merge.next);
        return { ok: true, books: merge.added.books, added: merge.added, format: 'csv' };
      } catch (e) {
        logError('importBackup.csv', e);
        return { ok: false, error: 'Could not parse CSV file', format: 'csv' };
      }
    }

    try {
      const db = JSON.parse(text) as Database;
      if (!db || !Array.isArray(db.books)) return { ok: false, error: 'Invalid backup file', format: 'json' };
      // Coerce missing/null sibling arrays so downstream code (buildSections, useDatabase, etc.)
      // never crashes on .map / .find against null. An explicit `authors: null` in the JSON would
      // otherwise override emptyDb's [] default through the spread in replaceAll.
      const safe: Database = {
        ...db,
        authors: Array.isArray(db.authors) ? db.authors : [],
        series: Array.isArray(db.series) ? db.series : [],
        bookshelves: Array.isArray(db.bookshelves) ? db.bookshelves : [],
      };
      replaceAll(safe);
      return { ok: true, books: safe.books.length, format: 'json' };
    } catch (e) {
      logError('importBackup.json', e);
      return { ok: false, error: 'Could not parse backup file', format: 'json' };
    }
  } catch (e) {
    logError('importBackup', e);
    showToast({ message: 'Import failed — see crash log' });
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
