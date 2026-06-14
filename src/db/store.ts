import { newId, uuid } from '@/lib/id';
import { normalizeIsbn } from '@/lib/isbn';
import { materializeCover } from './covers';
import { loadDb, persistDb, persistSettings } from './persistence';
import {
  type Author,
  type Book,
  type Bookshelf,
  type CardFields,
  type CardPreset,
  type Database,
  type GroupMode,
  type LanguagePref,
  type Series,
  type SortMode,
  type ThemePref,
  parseAuthor,
} from './types';

const DB_VERSION = 1;

/** Card-density preset macros. Picking a preset overwrites `cardFields` with its set;
 *  rendering only ever reads `cardFields`, so presets stay a pure settings-page concept. */
export const CARD_PRESETS: Record<Exclude<CardPreset, 'custom'>, CardFields> = {
  detailed: { cover: true, authors: true, series: true, meta: true, rating: true, read: true, shelves: true },
  standard: { cover: true, authors: true, series: true, meta: false, rating: true, read: true, shelves: false },
  minimal: { cover: true, authors: false, series: false, meta: false, rating: false, read: false, shelves: false },
};

/** Match any OpenLibrary "no cover" placeholder — covers.openlibrary.org/b/{id|isbn|olid}/-1-{S,M,L}.jpg. */
function isOpenLibraryNoCover(url: string): boolean {
  return /covers\.openlibrary\.org\/b\/(id|isbn|olid)\/-?1-/.test(url);
}

let state: Database = emptyDb();
let ready = false;
let loadPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emptyDb(): Database {
  return {
    version: DB_VERSION,
    books: [],
    authors: [],
    series: [],
    bookshelves: [],
    settings: {
      // Default ON: in the scan-a-stack flow "detected = added" matches user expectation;
      // people who want to review each book flip it off in the Lookup screen. Existing
      // persisted settings are never overwritten by this default. (Decision 2026-06-11.)
      quickAdd: true,
      language: 'system',
      themePref: 'system',
      defaultSort: 'title',
      defaultGroup: 'author_series',
      cardPreset: 'detailed',
      cardFields: { ...CARD_PRESETS.detailed },
      collapsedAuthors: [],
      collapsedSeries: [],
      lockedShelfIds: [],
    },
  };
}

function now(): string {
  return new Date().toISOString();
}

function emit() {
  for (const l of listeners) l();
}

async function persist() {
  try {
    await persistDb(state);
  } catch (e) {
    console.warn('[store] persist failed', e);
  }
}

async function persistJustSettings(settings: Database['settings']) {
  try {
    await persistSettings(settings);
  } catch (e) {
    console.warn('[store] persistSettings failed', e);
  }
}

/** Replace state immutably + persist + notify.
 *  Perf: if only the `settings` slice changed (all data slices are reference-equal to the
 *  previous state), route through `persistSettings` — a single row write on native vs the
 *  ~840-statement DELETE/INSERT cycle persistDb does at 377-book scale. */
function commit(next: Database) {
  const prev = state;
  state = next;
  emit();
  const settingsOnly =
    prev.books === next.books &&
    prev.authors === next.authors &&
    prev.series === next.series &&
    prev.bookshelves === next.bookshelves &&
    prev.version === next.version;
  if (settingsOnly) void persistJustSettings(next.settings);
  else void persist();
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSnapshot(): Database {
  return state;
}

export function isReady(): boolean {
  return ready;
}

export function init(): Promise<void> {
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const loaded = await loadDb();
      if (loaded) {
        const base = emptyDb();
        state = { ...base, ...loaded, settings: { ...base.settings, ...loaded.settings } };
        // Repair broken OpenLibrary "no cover" URLs (id/isbn/olid '-1' placeholders) → Google
        // cover-by-ISBN. OL serves '-1' placeholders across multiple URL shapes; match any of them.
        state.books = state.books.map((b) =>
          b.coverUrl && isOpenLibraryNoCover(b.coverUrl)
            ? {
                ...b,
                coverUrl: b.isbn
                  ? `https://books.google.com/books/content?vid=ISBN${b.isbn}&printsec=frontcover&img=1&zoom=1`
                  : undefined,
              }
            : b,
        );
      } else {
        state = seed();
        await persist();
      }
    } catch (e) {
      console.warn('[store] load failed, starting empty', e);
      state = emptyDb();
    } finally {
      ready = true;
      emit();
    }
  })();
  return loadPromise;
}

// ---------- Authors ----------

export function ensureAuthorByName(name: string): Author {
  const { given, family } = parseAuthor(name);
  const existing = state.authors.find(
    (a) => a.family.toLowerCase() === family.toLowerCase() && a.given.toLowerCase() === given.toLowerCase(),
  );
  if (existing) return existing;
  const author: Author = { id: newId('a_'), family, given };
  commit({ ...state, authors: [...state.authors, author] });
  return author;
}

// ---------- Series ----------

export function ensureSeriesByName(name: string): Series {
  const trimmed = name.trim();
  const existing = state.series.find((s) => s.name.toLowerCase() === trimmed.toLowerCase());
  if (existing) return existing;
  const series: Series = { id: newId('s_'), name: trimmed };
  commit({ ...state, series: [...state.series, series] });
  return series;
}

// ---------- Bookshelves ----------

export function addBookshelf(name: string): Bookshelf {
  const shelf: Bookshelf = { id: newId('bs_'), name: name.trim() };
  commit({ ...state, bookshelves: [...state.bookshelves, shelf] });
  return shelf;
}

export function updateBookshelf(id: string, name: string) {
  commit({
    ...state,
    bookshelves: state.bookshelves.map((b) => (b.id === id ? { ...b, name: name.trim() } : b)),
  });
}

/** Move a shelf from `from` to `to`, persisting the new order in the bookshelves array. */
export function reorderBookshelves(from: number, to: number) {
  const arr = [...state.bookshelves];
  if (from < 0 || from >= arr.length) return;
  const clampedTo = Math.max(0, Math.min(arr.length - 1, to));
  if (from === clampedTo) return;
  const [moved] = arr.splice(from, 1);
  arr.splice(clampedTo, 0, moved);
  commit({ ...state, bookshelves: arr });
}

export function deleteBookshelf(id: string) {
  commit({
    ...state,
    bookshelves: state.bookshelves.filter((b) => b.id !== id),
    books: state.books.map((b) => ({ ...b, bookshelfIds: b.bookshelfIds.filter((x) => x !== id) })),
  });
}

// ---------- Settings ----------

export function setQuickAdd(value: boolean) {
  commit({ ...state, settings: { ...state.settings, quickAdd: value } });
}

export function setLanguage(value: LanguagePref) {
  commit({ ...state, settings: { ...state.settings, language: value } });
}

export function setDefaultSort(value: SortMode) {
  commit({ ...state, settings: { ...state.settings, defaultSort: value } });
}

export function setDefaultGroup(value: GroupMode) {
  commit({ ...state, settings: { ...state.settings, defaultGroup: value } });
}

/** Apply a card preset; non-custom presets overwrite the per-field flags with their macro. */
export function setCardPreset(value: CardPreset) {
  const fields = value === 'custom' ? state.settings.cardFields : { ...CARD_PRESETS[value] };
  commit({ ...state, settings: { ...state.settings, cardPreset: value, cardFields: fields } });
}

/** Flip one card field; any manual edit moves the preset to 'custom'. */
export function toggleCardField(field: keyof CardFields) {
  commit({
    ...state,
    settings: {
      ...state.settings,
      cardPreset: 'custom',
      cardFields: { ...state.settings.cardFields, [field]: !state.settings.cardFields[field] },
    },
  });
}

export function setThemePref(value: ThemePref) {
  commit({ ...state, settings: { ...state.settings, themePref: value } });
}

export function setLockedShelves(ids: string[]) {
  commit({ ...state, settings: { ...state.settings, lockedShelfIds: ids } });
}

export function toggleLockedShelf(id: string) {
  const set = new Set(state.settings.lockedShelfIds);
  if (set.has(id)) set.delete(id);
  else set.add(id);
  commit({ ...state, settings: { ...state.settings, lockedShelfIds: [...set] } });
}

/** Toggle "is the given author group collapsed?" — the collapsed set stores the exceptions to default-expanded.
 *  Expanding an author also force-expands its series (clears `seriesIds` from collapsedSeries), so opening an
 *  author reveals everything underneath in one tap instead of leaving previously-collapsed series folded. */
export function toggleAuthorCollapsed(id: string, seriesIds: readonly string[] = []) {
  const set = new Set(state.settings.collapsedAuthors);
  const expanding = set.has(id);
  if (expanding) set.delete(id);
  else set.add(id);
  let collapsedSeries = state.settings.collapsedSeries;
  if (expanding && seriesIds.length > 0) {
    const sSet = new Set(collapsedSeries);
    for (const sid of seriesIds) sSet.delete(sid);
    collapsedSeries = [...sSet];
  }
  commit({ ...state, settings: { ...state.settings, collapsedAuthors: [...set], collapsedSeries } });
}

export function toggleSeriesCollapsed(id: string) {
  const set = new Set(state.settings.collapsedSeries);
  if (set.has(id)) set.delete(id);
  else set.add(id);
  commit({ ...state, settings: { ...state.settings, collapsedSeries: [...set] } });
}

/** Expand all groups in one shot (used by the Library unfold toggle). */
export function expandAllGroups() {
  commit({ ...state, settings: { ...state.settings, collapsedAuthors: [], collapsedSeries: [] } });
}

/** Collapse every group/sub-group in one shot. The caller passes the id sets because group ids
 *  depend on the active grouping mode (author ids vs `group:<title>` synthetics) — the store
 *  doesn't re-derive section structure. */
export function collapseAllGroups(authorIds: readonly string[], seriesIds: readonly string[]) {
  commit({
    ...state,
    settings: {
      ...state.settings,
      collapsedAuthors: [...new Set(authorIds)],
      collapsedSeries: [...new Set(seriesIds)],
    },
  });
}

/** Replace the whole database (used by backup import). */
export function replaceAll(db: Database) {
  const base = emptyDb();
  commit({ ...base, ...db, settings: { ...base.settings, ...db.settings } });
}

// ---------- Books ----------

export type BookInput = Partial<Omit<Book, 'id' | 'uuid' | 'dateAdded' | 'lastUpdate'>> & {
  title: string;
};

export function createBook(input: BookInput): Book {
  const book: Book = {
    id: newId('b_'),
    uuid: uuid(),
    title: input.title.trim(),
    isbn: input.isbn,
    publisher: input.publisher,
    datePublished: input.datePublished,
    rating: input.rating ?? 0,
    read: input.read ?? false,
    readStart: input.readStart,
    readEnd: input.readEnd,
    pages: input.pages,
    notes: input.notes,
    listPrice: input.listPrice,
    location: input.location,
    format: input.format,
    genre: input.genre,
    language: input.language,
    description: input.description,
    signed: input.signed ?? false,
    loanedTo: input.loanedTo,
    coverUrl: input.coverUrl,
    authorIds: input.authorIds ?? [],
    series: input.series ?? [],
    bookshelfIds: input.bookshelfIds ?? [],
    dateAdded: now(),
    lastUpdate: now(),
  };
  commit({ ...state, books: [book, ...state.books] });
  scheduleCoverMaterialize(book.id, book.coverUrl);
  return book;
}

export function updateBook(id: string, patch: Partial<Book>) {
  commit({
    ...state,
    books: state.books.map((b) => (b.id === id ? { ...b, ...patch, lastUpdate: now() } : b)),
  });
  if (patch.coverUrl) scheduleCoverMaterialize(id, patch.coverUrl);
}

/** On native, move an uploaded base64 cover to a file and store the path (no-op on web). */
function scheduleCoverMaterialize(bookId: string, coverUrl?: string) {
  if (!coverUrl || !coverUrl.startsWith('data:')) return;
  materializeCover(bookId, coverUrl)
    .then((fileUri) => {
      if (!fileUri || fileUri === coverUrl) return;
      // Drop the materialized path if the user changed coverUrl during the async materialize.
      // Otherwise the stale fileUri (derived from the OLD data: URI) would overwrite the user's
      // newer cover choice.
      const current = state.books.find((b) => b.id === bookId);
      if (current?.coverUrl !== coverUrl) return;
      updateBook(bookId, { coverUrl: fileUri });
    })
    .catch((e) => console.warn('[store] cover materialize failed', e));
}

export function deleteBook(id: string) {
  commit({ ...state, books: state.books.filter((b) => b.id !== id) });
}

/** Batch delete (multi-select). One commit = one persist, vs N writes looping deleteBook. */
export function deleteBooks(ids: string[]) {
  if (ids.length === 0) return;
  const idSet = new Set(ids);
  commit({ ...state, books: state.books.filter((b) => !idSet.has(b.id)) });
}

/** Batch "move to shelf" (multi-select): replace each given book's shelf membership with exactly
 *  `shelfIds`. by design: REPLACE semantics — the books are removed from any shelf not in `shelfIds`
 *  (the user picked "move", not "add"). Stale/duplicate shelf ids are dropped so the stored set is
 *  always clean. One commit = one persist for N books. */
export function moveBooksToShelves(bookIds: string[], shelfIds: string[]) {
  if (bookIds.length === 0) return;
  const idSet = new Set(bookIds);
  const validShelves = new Set(state.bookshelves.map((s) => s.id));
  const next = [...new Set(shelfIds)].filter((id) => validShelves.has(id));
  commit({
    ...state,
    books: state.books.map((b) => (idSet.has(b.id) ? { ...b, bookshelfIds: next } : b)),
  });
}

export function getBook(id: string): Book | undefined {
  return state.books.find((b) => b.id === id);
}

/** Find an existing book by ISBN (normalized), used to skip duplicate adds. */
export function findBookByIsbn(isbn: string | undefined): Book | undefined {
  const norm = normalizeIsbn(isbn);
  if (!norm) return undefined;
  return state.books.find((b) => normalizeIsbn(b.isbn) === norm);
}

// ---------- Dev helpers ----------

export async function resetAll() {
  state = emptyDb();
  await persist();
  emit();
}

// ---------- Seed (first-run sample data) ----------

function seed(): Database {
  const db = emptyDb();
  const mk = (family: string, given: string): Author => {
    const a = { id: newId('a_'), family, given };
    db.authors.push(a);
    return a;
  };
  const tolkien = mk('Tolkien', 'J. R. R.');
  const leguin = mk('Le Guin', 'Ursula K.');
  const adams = mk('Adams', 'Douglas');

  const lotr: Series = { id: newId('s_'), name: 'The Lord of the Rings' };
  const hitch: Series = { id: newId('s_'), name: "Hitchhiker's Guide" };
  db.series.push(lotr, hitch);

  const fiction: Bookshelf = { id: newId('bs_'), name: 'Fiction' };
  const scifi: Bookshelf = { id: newId('bs_'), name: 'Sci-Fi & Fantasy' };
  db.bookshelves.push(fiction, scifi);

  const t = new Date().toISOString();
  const book = (b: Partial<Book> & { title: string }): Book => ({
    id: newId('b_'),
    uuid: uuid(),
    rating: 0,
    read: false,
    signed: false,
    authorIds: [],
    series: [],
    bookshelfIds: [],
    dateAdded: t,
    lastUpdate: t,
    ...b,
  });

  db.books.push(
    book({
      title: 'The Fellowship of the Ring',
      isbn: '9780261103573',
      publisher: 'HarperCollins',
      datePublished: '1954',
      rating: 5,
      read: true,
      pages: 423,
      genre: 'Fantasy',
      authorIds: [tolkien.id],
      series: [{ seriesId: lotr.id, num: '1' }],
      bookshelfIds: [fiction.id, scifi.id],
      coverUrl: 'https://covers.openlibrary.org/b/isbn/9780261103573-M.jpg',
    }),
    book({
      title: 'The Left Hand of Darkness',
      isbn: '9780441478125',
      publisher: 'Ace Books',
      datePublished: '1969',
      rating: 4,
      read: true,
      pages: 304,
      genre: 'Science Fiction',
      authorIds: [leguin.id],
      bookshelfIds: [scifi.id],
      coverUrl: 'https://covers.openlibrary.org/b/isbn/9780441478125-M.jpg',
    }),
    book({
      title: "The Hitchhiker's Guide to the Galaxy",
      isbn: '9780345391803',
      publisher: 'Del Rey',
      datePublished: '1979',
      rating: 5,
      read: false,
      pages: 224,
      genre: 'Science Fiction',
      authorIds: [adams.id],
      series: [{ seriesId: hitch.id, num: '1' }],
      bookshelfIds: [scifi.id],
      coverUrl: 'https://covers.openlibrary.org/b/isbn/9780345391803-M.jpg',
    }),
  );

  return db;
}
