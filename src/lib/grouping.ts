import {
  type Author,
  type Book,
  type Bookshelf,
  type Database,
  type GroupMode,
  type Series,
  type SortMode,
  authorName,
} from '@/db/types';

export type { GroupMode, SortMode };

/**
 * A row in the rendered Library list. `book` is the normal case; `subheader` is used
 * by the hierarchical `author_series` mode to render an inline (in section.data) series
 * sub-header that the user can tap to expand/collapse.
 */
export type Row =
  | { kind: 'book'; book: Book }
  | { kind: 'subheader'; id: string; title: string; count: number; collapsed: boolean };

export interface Section {
  /** Display title — empty string means "no header chrome", used for the flat 'none' mode. */
  title: string;
  /** Optional id used as the section's stable identity (for tap-to-collapse on the section header). */
  id?: string;
  /** Whether the section header is currently collapsed; when true, `data` is empty. */
  collapsed?: boolean;
  /** Aggregate book count regardless of collapse (used in the header badge). */
  totalCount?: number;
  /** For `author_series` sections: the series ids nested under this author, present whether or
   *  not the author is collapsed. Lets "expand author" also force-expand its series. */
  seriesIds?: string[];
  data: Row[];
}

export const GROUP_LABELS: Record<GroupMode, string> = {
  none: 'All',
  author: 'Author',
  series: 'Series',
  shelf: 'Shelf',
  read: 'Read',
  author_series: 'Author → Series',
  genre: 'Genre',
  author_year: 'Author / Year',
};

function byTitle(a: Book, b: Book) {
  return a.title.localeCompare(b.title);
}

export function sortBooks(books: Book[], mode: SortMode): Book[] {
  const copy = [...books];
  switch (mode) {
    case 'title':
      return copy.sort(byTitle);
    case 'rating':
      return copy.sort((a, b) => b.rating - a.rating || byTitle(a, b));
    case 'added':
      // Tie-break equal timestamps by title so the order is deterministic (bulk imports
      // commonly stamp many books with the same dateAdded).
      return copy.sort((a, b) =>
        a.dateAdded < b.dateAdded ? 1 : a.dateAdded > b.dateAdded ? -1 : byTitle(a, b),
      );
    case 'published':
      // datePublished is year-first free text ("1954", "1995-09-27"), so plain string
      // comparison orders correctly; newest first, books without a date sink to the end.
      return copy.sort((a, b) => {
        const pa = a.datePublished ?? '';
        const pb = b.datePublished ?? '';
        if (!pa && !pb) return byTitle(a, b);
        if (!pa) return 1;
        if (!pb) return -1;
        return pa < pb ? 1 : pa > pb ? -1 : byTitle(a, b);
      });
  }
}

/** Search normalization: lowercase + NFD-strip combining diacritics so "Garcia" matches
 *  "García". CJK and other non-Latin scripts pass through unchanged. */
export function normalizeForSearch(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Token-AND match: every whitespace-separated token of `query` must appear somewhere in
 *  `haystack`. Lets "adams guide" find Douglas Adams' Guide without requiring the query to
 *  be one contiguous substring of a single field. Empty query matches everything. */
export function matchesQuery(haystack: string, query: string): boolean {
  const hay = normalizeForSearch(haystack);
  return normalizeForSearch(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((token) => hay.includes(token));
}

export function filterBooks(books: Book[], query: string, db: Database): Book[] {
  if (!query.trim()) return books;
  const authorById = new Map(db.authors.map((a) => [a.id, authorName(a)]));
  const seriesById = new Map(db.series.map((s) => [s.id, s.name]));
  // One combined haystack per book (not per-field matching) so a multi-token query can span
  // fields — "adams guide" hits author + title together.
  return books.filter((b) => {
    const hay = [
      b.title,
      b.isbn ?? '',
      b.genre ?? '',
      ...b.authorIds.map((id) => authorById.get(id) ?? ''),
      ...b.series.map((r) => seriesById.get(r.seriesId) ?? ''),
    ].join('\n');
    return matchesQuery(hay, query);
  });
}

/** Coerce a `datePublished` string ("1954", "1995-09-27") to a year for grouping; empty → "—". */
function yearOf(s: string | undefined): string {
  if (!s) return '—';
  const m = s.match(/^\d{4}/);
  return m ? m[0] : '—';
}

/**
 * Build the list sections for the given group mode. Pass `collapsedSet` to drive expand/collapse;
 * when a group is collapsed, its `data` is emptied but `totalCount` still reflects the underlying size
 * so the header badge keeps showing the count.
 *
 * For `author_series` the result is one section per author. Within that section, books belonging
 * to a series are bundled under an inline `subheader` Row (per series), then the series' books;
 * standalone (series-less) books appear directly after the subheaders. Each subheader carries its
 * own collapsed state from `collapsedSeriesSet`.
 */
export function buildSections(
  books: Book[],
  mode: GroupMode,
  db: Database,
  opts?: { collapsedAuthors?: Set<string>; collapsedSeries?: Set<string> },
): Section[] {
  const collapsedAuthors = opts?.collapsedAuthors ?? new Set<string>();
  const collapsedSeries = opts?.collapsedSeries ?? new Set<string>();

  // Empty list → no sections, so SectionList's ListEmptyComponent actually renders. A single
  // section with empty data would suppress the "no matches" feedback and leave a blank screen.
  if (mode === 'none')
    return books.length === 0
      ? []
      : [{ title: '', data: books.map((b) => ({ kind: 'book', book: b })) }];

  if (mode === 'author_series') return buildAuthorSeriesSections(books, db, collapsedAuthors, collapsedSeries);

  // Single-axis modes — bucket by key, emit one Section per key.
  const byKey = new Map<string, { id?: string; books: Book[] }>();
  const push = (key: string, b: Book, id?: string) => {
    const entry = byKey.get(key) ?? { id, books: [] };
    entry.books.push(b);
    byKey.set(key, entry);
  };

  const authorMap = new Map<string, Author>(db.authors.map((a) => [a.id, a]));
  const seriesMap = new Map<string, Series>(db.series.map((s) => [s.id, s]));
  const shelfMap = new Map<string, Bookshelf>(db.bookshelves.map((s) => [s.id, s]));

  for (const b of books) {
    switch (mode) {
      case 'read':
        push(b.read ? 'Read' : 'Unread', b);
        break;
      case 'author':
        if (b.authorIds.length === 0) push('(no author)', b);
        else
          b.authorIds.forEach((id) =>
            push(authorMap.get(id) ? authorName(authorMap.get(id)!) : '(unknown)', b, id),
          );
        break;
      case 'series':
        if (b.series.length === 0) push('(no series)', b);
        else b.series.forEach((r) => push(seriesMap.get(r.seriesId)?.name ?? '(unknown)', b, r.seriesId));
        break;
      case 'shelf':
        if (b.bookshelfIds.length === 0) push('(no shelf)', b);
        else b.bookshelfIds.forEach((id) => push(shelfMap.get(id)?.name ?? '(unknown)', b, id));
        break;
      case 'genre':
        push(b.genre?.trim() || '(no genre)', b);
        break;
      case 'author_year': {
        const authorPart =
          b.authorIds.length === 0
            ? '(no author)'
            : authorMap.get(b.authorIds[0])
              ? authorName(authorMap.get(b.authorIds[0])!)
              : '(unknown)';
        push(`${authorPart} · ${yearOf(b.datePublished)}`, b, b.authorIds[0]);
        break;
      }
      default:
        // Future GroupMode added without a case here → bucket under '(other)' instead of dropping
        // books silently. Prevents the "filter chip exists but list is empty" regression.
        push('(other)', b);
    }
  }

  return [...byKey.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([title, entry]) => {
      const id = entry.id ?? `group:${title}`;
      const collapsed = collapsedAuthors.has(id);
      return {
        title,
        id,
        collapsed,
        totalCount: entry.books.length,
        data: collapsed ? [] : entry.books.map((b) => ({ kind: 'book' as const, book: b })),
      };
    });
}

/** Order books inside one series: numeric series-number first (1, 2, 10 — not "1", "10", "2"),
 *  un-numbered entries after numbered ones, title as the final tie-break. `num` is free text
 *  ("3", "3.5", "Vol. 3") so parseFloat is the pragmatic parse — non-numeric prefixes fall to
 *  the un-numbered bucket rather than NaN-poisoning the comparator. */
function bySeriesNumThenTitle(sid: string) {
  return (a: Book, b: Book) => {
    const na = parseFloat(a.series.find((r) => r.seriesId === sid)?.num ?? '');
    const nb = parseFloat(b.series.find((r) => r.seriesId === sid)?.num ?? '');
    const aHas = !Number.isNaN(na);
    const bHas = !Number.isNaN(nb);
    if (aHas && bHas && na !== nb) return na - nb;
    if (aHas !== bHas) return aHas ? -1 : 1;
    return byTitle(a, b);
  };
}

function buildAuthorSeriesSections(
  books: Book[],
  db: Database,
  collapsedAuthors: Set<string>,
  collapsedSeries: Set<string>,
): Section[] {
  const authorMap = new Map<string, Author>(db.authors.map((a) => [a.id, a]));
  const seriesMap = new Map<string, Series>(db.series.map((s) => [s.id, s]));

  // authorId -> { seriesId -> Book[], looseBooks: Book[] }
  const bucket = new Map<string, { byS: Map<string, Book[]>; loose: Book[] }>();
  const ensure = (aid: string) => {
    let v = bucket.get(aid);
    if (!v) {
      v = { byS: new Map(), loose: [] };
      bucket.set(aid, v);
    }
    return v;
  };

  for (const b of books) {
    const aids = b.authorIds.length > 0 ? b.authorIds : ['(no author)'];
    for (const aid of aids) {
      const buk = ensure(aid);
      if (b.series.length === 0) buk.loose.push(b);
      else {
        for (const r of b.series) {
          const arr = buk.byS.get(r.seriesId) ?? [];
          arr.push(b);
          buk.byS.set(r.seriesId, arr);
        }
      }
    }
  }

  // Sort authors by display name.
  const entries = [...bucket.entries()].sort((a, b) => {
    /* istanbul ignore next — defensive authorMap fallback: if a bucket key is an authorId that
       isn't in authorMap, fall back to the raw id string. Data integrity guards in createBook
       prevent this in practice. */
    const an = a[0] === '(no author)' ? '~' : (authorMap.get(a[0]) ? authorName(authorMap.get(a[0])!) : a[0]);
    /* istanbul ignore next */
    const bn = b[0] === '(no author)' ? '~' : (authorMap.get(b[0]) ? authorName(authorMap.get(b[0])!) : b[0]);
    return an.localeCompare(bn);
  });

  return entries.map(([aid, buk]) => {
    const title = aid === '(no author)' ? '(no author)' : authorMap.get(aid) ? authorName(authorMap.get(aid)!) : aid;
    const authorCollapsed = collapsedAuthors.has(aid);
    const totalCount = buk.loose.length + [...buk.byS.values()].reduce((s, arr) => s + arr.length, 0);

    // Sort series alphabetically; each emits a subheader + (when not collapsed) its books.
    const seriesIds = [...buk.byS.keys()].sort((a, b) =>
      (seriesMap.get(a)?.name ?? '~').localeCompare(seriesMap.get(b)?.name ?? '~'),
    );

    if (authorCollapsed) {
      return { title, id: aid, collapsed: true, totalCount, seriesIds, data: [] };
    }

    const rows: Row[] = [];
    for (const sid of seriesIds) {
      const seriesBooks = [...buk.byS.get(sid)!].sort(bySeriesNumThenTitle(sid));
      const sCollapsed = collapsedSeries.has(sid);
      rows.push({
        kind: 'subheader',
        id: sid,
        title: seriesMap.get(sid)?.name ?? '(unknown)',
        count: seriesBooks.length,
        collapsed: sCollapsed,
      });
      if (!sCollapsed) {
        for (const b of seriesBooks) rows.push({ kind: 'book', book: b });
      }
    }
    // Standalone books (no series) come after series — gentler reading order than mixed.
    for (const b of [...buk.loose].sort(byTitle)) rows.push({ kind: 'book', book: b });

    return { title, id: aid, collapsed: false, totalCount, seriesIds, data: rows };
  });
}
