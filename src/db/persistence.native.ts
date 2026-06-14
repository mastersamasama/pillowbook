// Native persistence backend: expo-sqlite (async API), normalized tables.
// Fits the existing in-memory + sync-commit model: load all rows into the Database object
// on startup; on each commit, transactionally rewrite rows. Web uses persistence.ts
// (AsyncStorage) instead.
//
// Why async: the synchronous `db.runSync` / `db.withTransactionSync` family in expo-sqlite
// SDK 56 is a *blocking* JSI bridge call — the JS thread sits idle inside C++ until the SQL
// finishes. At ~840 statements for a full library rewrite that's a ~1 s frozen UI right
// after `void persistDb(state)`. The async variants (`runAsync`, `withTransactionAsync`)
// schedule the SQL on a native worker thread and return a Promise — the JS thread keeps
// processing taps, layout, animations etc. throughout the write. The contract callers see
// (a Promise<void>) is unchanged.

import * as SQLite from 'expo-sqlite';

import {
  type Author,
  type Book,
  type Bookshelf,
  type Database,
  type Series,
  type Settings,
} from './types';

const db = SQLite.openDatabaseSync('bookcatalogue.db');

// Schema bootstrap stays sync — it runs exactly once at module-load and the cost is microscopic.
db.execSync(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS authors (id TEXT PRIMARY KEY, family TEXT, given TEXT);
CREATE TABLE IF NOT EXISTS series (id TEXT PRIMARY KEY, name TEXT);
CREATE TABLE IF NOT EXISTS bookshelves (id TEXT PRIMARY KEY, name TEXT);
CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY, uuid TEXT, title TEXT, isbn TEXT, publisher TEXT, datePublished TEXT,
  rating INTEGER, read INTEGER, readStart TEXT, readEnd TEXT, pages INTEGER, notes TEXT,
  listPrice TEXT, location TEXT, format TEXT, genre TEXT, language TEXT, description TEXT,
  signed INTEGER, loanedTo TEXT, coverUrl TEXT, dateAdded TEXT, lastUpdate TEXT
);
CREATE TABLE IF NOT EXISTS book_authors (bookId TEXT, authorId TEXT, pos INTEGER);
CREATE TABLE IF NOT EXISTS book_series (bookId TEXT, seriesId TEXT, num TEXT, pos INTEGER);
CREATE TABLE IF NOT EXISTS book_bookshelves (bookId TEXT, bookshelfId TEXT);
CREATE INDEX IF NOT EXISTS idx_ba_book ON book_authors(bookId);
CREATE INDEX IF NOT EXISTS idx_bs_book ON book_series(bookId);
CREATE INDEX IF NOT EXISTS idx_bsh_book ON book_bookshelves(bookId);
`);

const opt = (v: unknown) => (v === undefined || v === null ? null : (v as string | number));

export async function loadDb(): Promise<Database | null> {
  // Load is still sync — it runs exactly once at app boot, before the first paint, so a
  // small block here is fine and saves the complexity of an async readiness gate.
  const count = db.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM meta');
  const bookCount = db.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM books');
  if ((count?.n ?? 0) === 0 && (bookCount?.n ?? 0) === 0) return null; // first run → caller seeds

  const authors = db.getAllSync<Author>('SELECT id, family, given FROM authors');
  const series = db.getAllSync<Series>('SELECT id, name FROM series');
  const bookshelves = db.getAllSync<Bookshelf>('SELECT id, name FROM bookshelves');

  const baRows = db.getAllSync<{ bookId: string; authorId: string; pos: number }>(
    'SELECT bookId, authorId, pos FROM book_authors ORDER BY pos',
  );
  const bsRows = db.getAllSync<{ bookId: string; seriesId: string; num: string | null; pos: number }>(
    'SELECT bookId, seriesId, num, pos FROM book_series ORDER BY pos',
  );
  const bshRows = db.getAllSync<{ bookId: string; bookshelfId: string }>(
    'SELECT bookId, bookshelfId FROM book_bookshelves',
  );

  const authorsByBook = new Map<string, string[]>();
  for (const r of baRows) authorsByBook.set(r.bookId, [...(authorsByBook.get(r.bookId) ?? []), r.authorId]);
  const seriesByBook = new Map<string, { seriesId: string; num?: string }[]>();
  for (const r of bsRows)
    seriesByBook.set(r.bookId, [...(seriesByBook.get(r.bookId) ?? []), { seriesId: r.seriesId, num: r.num ?? undefined }]);
  const shelvesByBook = new Map<string, string[]>();
  for (const r of bshRows) shelvesByBook.set(r.bookId, [...(shelvesByBook.get(r.bookId) ?? []), r.bookshelfId]);

  const rows = db.getAllSync<any>('SELECT * FROM books');
  const books: Book[] = rows.map((r: any) => ({
    id: r.id,
    uuid: r.uuid,
    title: r.title,
    isbn: r.isbn ?? undefined,
    publisher: r.publisher ?? undefined,
    datePublished: r.datePublished ?? undefined,
    rating: r.rating ?? 0,
    read: !!r.read,
    readStart: r.readStart ?? undefined,
    readEnd: r.readEnd ?? undefined,
    pages: r.pages ?? undefined,
    notes: r.notes ?? undefined,
    listPrice: r.listPrice ?? undefined,
    location: r.location ?? undefined,
    format: r.format ?? undefined,
    genre: r.genre ?? undefined,
    language: r.language ?? undefined,
    description: r.description ?? undefined,
    signed: !!r.signed,
    loanedTo: r.loanedTo ?? undefined,
    coverUrl: r.coverUrl ?? undefined,
    authorIds: authorsByBook.get(r.id) ?? [],
    series: seriesByBook.get(r.id) ?? [],
    bookshelfIds: shelvesByBook.get(r.id) ?? [],
    dateAdded: r.dateAdded,
    lastUpdate: r.lastUpdate,
  }));

  const settingsRow = db.getFirstSync<{ value: string }>("SELECT value FROM meta WHERE key = 'settings'");
  const defaults: Settings = {
    quickAdd: true, // keep in sync with store.ts emptyDb — "scan = add" by default
    language: 'system',
    themePref: 'system',
    defaultSort: 'title',
    defaultGroup: 'author_series',
    cardPreset: 'detailed',
    cardFields: { cover: true, authors: true, series: true, meta: true, rating: true, read: true, shelves: true },
    collapsedAuthors: [],
    collapsedSeries: [],
    lockedShelfIds: [],
  };
  let settings: Settings = defaults;
  if (settingsRow) {
    const loaded = JSON.parse(settingsRow.value) as Partial<Settings> & { lockedShelfId?: string | null };
    // Forward-migrate the old singular `lockedShelfId` into the array form.
    if ('lockedShelfId' in loaded) {
      loaded.lockedShelfIds = loaded.lockedShelfId ? [loaded.lockedShelfId] : [];
      delete loaded.lockedShelfId;
    }
    settings = { ...defaults, ...loaded };
  }

  return { version: 1, books, authors, series, bookshelves, settings };
}

/** Fast-path persistence for settings-only changes (theme, lockedShelfIds, quickAdd, …).
 *  Tapping a shelf row in the multi-mode picker only mutates Settings.lockedShelfIds — full
 *  persistDb would re-insert every book / author / shelf / join row (~840 statements at the
 *  377-book scale). This single INSERT OR REPLACE writes one row and returns in <5 ms.
 *  See pit-sqlite-full-db-rewrite-on-settings-change. */
export async function persistSettings(settings: Database['settings']): Promise<void> {
  await db.runAsync(
    "INSERT OR REPLACE INTO meta (key, value) VALUES ('settings', ?)",
    JSON.stringify(settings),
  );
}

export async function persistDb(database: Database): Promise<void> {
  // Async transaction → background thread. The JS thread stays free for taps, layout, and
  // Reanimated worklets while the SQL runs.
  await db.withTransactionAsync(async () => {
    await db.execAsync(
      'DELETE FROM books; DELETE FROM authors; DELETE FROM series; DELETE FROM bookshelves; DELETE FROM book_authors; DELETE FROM book_series; DELETE FROM book_bookshelves; DELETE FROM meta;',
    );

    for (const a of database.authors)
      await db.runAsync('INSERT INTO authors (id, family, given) VALUES (?, ?, ?)', a.id, a.family, a.given);
    for (const s of database.series)
      await db.runAsync('INSERT INTO series (id, name) VALUES (?, ?)', s.id, s.name);
    for (const s of database.bookshelves)
      await db.runAsync('INSERT INTO bookshelves (id, name) VALUES (?, ?)', s.id, s.name);

    for (const b of database.books) {
      await db.runAsync(
        `INSERT INTO books (id, uuid, title, isbn, publisher, datePublished, rating, read, readStart, readEnd, pages, notes, listPrice, location, format, genre, language, description, signed, loanedTo, coverUrl, dateAdded, lastUpdate)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        b.id, b.uuid, b.title, opt(b.isbn), opt(b.publisher), opt(b.datePublished), b.rating, b.read ? 1 : 0,
        opt(b.readStart), opt(b.readEnd), opt(b.pages), opt(b.notes), opt(b.listPrice), opt(b.location),
        opt(b.format), opt(b.genre), opt(b.language), opt(b.description), b.signed ? 1 : 0, opt(b.loanedTo),
        opt(b.coverUrl), b.dateAdded, b.lastUpdate,
      );
      for (let i = 0; i < b.authorIds.length; i++) {
        await db.runAsync('INSERT INTO book_authors (bookId, authorId, pos) VALUES (?, ?, ?)', b.id, b.authorIds[i], i);
      }
      for (let i = 0; i < b.series.length; i++) {
        const r = b.series[i];
        await db.runAsync('INSERT INTO book_series (bookId, seriesId, num, pos) VALUES (?, ?, ?, ?)', b.id, r.seriesId, opt(r.num), i);
      }
      for (const sid of b.bookshelfIds) {
        await db.runAsync('INSERT INTO book_bookshelves (bookId, bookshelfId) VALUES (?, ?)', b.id, sid);
      }
    }

    await db.runAsync("INSERT INTO meta (key, value) VALUES ('version', ?)", String(database.version));
    await db.runAsync("INSERT INTO meta (key, value) VALUES ('settings', ?)", JSON.stringify(database.settings));
  });
}
