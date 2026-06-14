// Domain model ported from the original Book Catalogue (see BOOK-CATALOGUE-RESEARCH.md §3).
// Kept storage-agnostic so the AsyncStorage repo today can be swapped for SQLite/Drizzle later.

export type ID = string;

export interface Author {
  id: ID;
  family: string;
  given: string;
}

export interface Series {
  id: ID;
  name: string;
}

export interface Bookshelf {
  id: ID;
  name: string;
}

/** A book's membership in a series, with an optional position (text — supports "vol. 5", "1.5"...). */
export interface BookSeriesRef {
  seriesId: ID;
  num?: string;
}

export interface Book {
  id: ID;
  uuid: string;
  title: string;
  isbn?: string;
  publisher?: string;
  datePublished?: string;
  rating: number; // 0..5
  read: boolean;
  readStart?: string;
  readEnd?: string;
  pages?: number;
  notes?: string;
  listPrice?: string;
  location?: string;
  format?: string;
  genre?: string;
  language?: string;
  description?: string;
  signed: boolean;
  loanedTo?: string;
  coverUrl?: string;
  authorIds: ID[];
  series: BookSeriesRef[];
  bookshelfIds: ID[];
  dateAdded: string;
  lastUpdate: string;
}

/** Keep in sync with `LanguagePref` in src/i18n/index.ts (duplicated so the domain model
 *  stays import-free; a drift fails tsc at the settings screen call sites). */
export type LanguagePref =
  | 'system'
  | 'en'
  | 'zh-Hans'
  | 'zh-Hant'
  | 'es'
  | 'fr'
  | 'ru'
  | 'hi'
  | 'th'
  | 'ko'
  | 'ja';
export type ThemePref = 'system' | 'light' | 'dark';

export type SortMode = 'title' | 'added' | 'rating' | 'published';
/**
 * Library grouping modes. `author_series` is hierarchical: author → series → books;
 * series-less books appear under the author header. `genre` / `author_year` were ported
 * from the legacy Android Book-Catalogue's BooklistStyles.
 */
export type GroupMode =
  | 'none'
  | 'author'
  | 'series'
  | 'shelf'
  | 'read'
  | 'author_series'
  | 'genre'
  | 'author_year';

/** Book-card density preset; 'custom' means the user edits `cardFields` directly. */
export type CardPreset = 'detailed' | 'standard' | 'minimal' | 'custom';

/** Per-field visibility flags for the Library book card. Title is always shown. */
export interface CardFields {
  cover: boolean;
  authors: boolean;
  series: boolean;
  /** The dot-separated year · pages · genre line. */
  meta: boolean;
  rating: boolean;
  read: boolean;
  shelves: boolean;
}

export interface Settings {
  /** When on, looked-up books are added instantly; when off (default), the editor opens pre-filled first. */
  quickAdd: boolean;
  /** UI language; 'system' follows the device locale. */
  language: LanguagePref;
  /** UI theme; 'system' follows the device color scheme. Light / dark override it. */
  themePref: ThemePref;
  /** Default sort for the Library list. The header filter sheet overrides it for the session. */
  defaultSort: SortMode;
  /** Default grouping for the Library list. */
  defaultGroup: GroupMode;
  /** Book-card density preset shown in the Library list. */
  cardPreset: CardPreset;
  /** Effective per-field card visibility — always the single source of truth for rendering;
   *  presets are just macros that overwrite this set. */
  cardFields: CardFields;
  /**
   * Persisted expand/collapse exceptions. Default is "all groups expanded"; entries here
   * are the IDs the user has explicitly collapsed. Storing the exceptions (not the expansions)
   * keeps the list short and avoids growing the settings blob unboundedly as the library grows.
   */
  collapsedAuthors: string[];
  collapsedSeries: string[];
  /**
   * Persistent set of shelves every new book defaults to. Books are many-to-many with shelves,
   * so this is an array — a user can pin "Fiction" + "Sci-Fi" simultaneously. Empty array = no
   * defaults. The Library's session shelf filter (single, transient) takes precedence over this
   * when set during the add flow.
   */
  lockedShelfIds: string[];
}

export interface Database {
  version: number;
  books: Book[];
  authors: Author[];
  series: Series[];
  bookshelves: Bookshelf[];
  settings: Settings;
}

export function authorName(a: Author): string {
  const given = a.given.trim();
  const family = a.family.trim();
  if (given && family) return `${given} ${family}`;
  return family || given;
}

/** Parse a free-text author into {given, family} ("J. K. Rowling" -> given "J. K.", family "Rowling"). */
export function parseAuthor(input: string): { given: string; family: string } {
  const t = input.trim();
  if (!t) return { given: '', family: '' };
  const parts = t.split(/\s+/);
  if (parts.length === 1) return { given: '', family: parts[0] };
  return { given: parts.slice(0, -1).join(' '), family: parts[parts.length - 1] };
}
