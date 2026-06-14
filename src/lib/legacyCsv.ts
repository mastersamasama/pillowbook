// Legacy Book-Catalogue Android Java app CSV importer. The legacy file is a 28-column
// CSV; we recognise it by its header. The mapper is additive: existing authors / series /
// bookshelves are reused by case-insensitive name match, and books whose `book_uuid`
// already exists in the current library are skipped (idempotent re-import).

import {
  type Author,
  type Book,
  type Bookshelf,
  type BookSeriesRef,
  type Database,
  type Series,
  parseAuthor,
} from '@/db/types';
import { newId, uuid } from '@/lib/id';

import { parseCsv } from './csv';

const LEGACY_HEADER_HINT = /^"?_id"?\s*,\s*"?author_details"?\s*,\s*"?title"?/i;

export function isLegacyCsv(text: string): boolean {
  const head = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const firstLine = head.split(/\r?\n/, 1)[0] ?? '';
  return LEGACY_HEADER_HINT.test(firstLine);
}

export interface LegacyImportResult {
  next: Database;
  added: { books: number; authors: number; series: number; bookshelves: number };
}

function pick(row: string[], i: number): string {
  if (i < 0 || i >= row.length) return '';
  return (row[i] ?? '').trim();
}

// "Family, Given" → "Given Family". Single token → keep as-is.
function legacyAuthorToName(raw: string): string {
  const parts = raw.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];
  return `${parts.slice(1).join(' ')} ${parts[0]}`.trim();
}

export function mergeLegacyCsv(csvText: string, current: Database): LegacyImportResult {
  const rows = parseCsv(csvText);
  const zero = { books: 0, authors: 0, series: 0, bookshelves: 0 };
  if (rows.length < 2) return { next: current, added: zero };

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (name: string) => header.indexOf(name);
  const C = {
    author: idx('author_details'),
    title: idx('title'),
    isbn: idx('isbn'),
    publisher: idx('publisher'),
    datePub: idx('date_published'),
    rating: idx('rating'),
    shelf: idx('bookshelf'),
    read: idx('read'),
    series: idx('series_details'),
    pages: idx('pages'),
    notes: idx('notes'),
    listPrice: idx('list_price'),
    location: idx('location'),
    readStart: idx('read_start'),
    readEnd: idx('read_end'),
    format: idx('format'),
    signed: idx('signed'),
    loaned: idx('loaned_to'),
    desc: idx('description'),
    genre: idx('genre'),
    lang: idx('language'),
    added: idx('date_added'),
    updated: idx('last_update_date'),
    uuid: idx('book_uuid'),
  };

  if (C.title < 0) return { next: current, added: zero };

  const authors: Author[] = [...current.authors];
  const series: Series[] = [...current.series];
  const shelves: Bookshelf[] = [...current.bookshelves];
  const authorsBefore = authors.length;
  const seriesBefore = series.length;
  const shelvesBefore = shelves.length;
  const existingUuids = new Set(current.books.map((b) => b.uuid));
  const newBooks: Book[] = [];

  const findOrAddAuthor = (display: string): Author => {
    const { given, family } = parseAuthor(display);
    const g = given.toLowerCase();
    const f = family.toLowerCase();
    const hit = authors.find((a) => a.family.toLowerCase() === f && a.given.toLowerCase() === g);
    if (hit) return hit;
    const created: Author = { id: newId('a_'), family, given };
    authors.push(created);
    return created;
  };

  const findOrAddSeries = (name: string): Series => {
    const trimmed = name.trim();
    const hit = series.find((s) => s.name.toLowerCase() === trimmed.toLowerCase());
    if (hit) return hit;
    const created: Series = { id: newId('s_'), name: trimmed };
    series.push(created);
    return created;
  };

  const findOrAddShelf = (name: string): Bookshelf => {
    const trimmed = name.trim();
    const hit = shelves.find((s) => s.name.toLowerCase() === trimmed.toLowerCase());
    if (hit) return hit;
    const created: Bookshelf = { id: newId('bs_'), name: trimmed };
    shelves.push(created);
    return created;
  };

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const title = pick(row, C.title);
    if (!title) continue;

    // author_details: pipe-separated forms, each "Family, Given". Take the first form.
    const authorIds: string[] = [];
    const rawAuthors = pick(row, C.author);
    if (rawAuthors) {
      const primary = rawAuthors.split('|')[0]?.trim();
      const name = primary ? legacyAuthorToName(primary) : '';
      if (name) authorIds.push(findOrAddAuthor(name).id);
    }

    // series_details: "Name (num)|num" — take name from first form, num from parens or part[1].
    const seriesRefs: BookSeriesRef[] = [];
    const rawSeries = pick(row, C.series);
    if (rawSeries) {
      const parts = rawSeries.split('|').map((p) => p.trim()).filter(Boolean);
      const first = parts[0];
      if (first) {
        const m = /^(.+?)\s*\((.+?)\)\s*$/.exec(first);
        const name = m ? m[1].trim() : first;
        let num: string | undefined = m ? m[2].trim() : undefined;
        if (!num && parts[1]) num = parts[1].trim();
        if (name) seriesRefs.push({ seriesId: findOrAddSeries(name).id, num });
      }
    }

    // bookshelf: comma-separated names (legacy export emits a trailing comma → empty tail).
    const bookshelfIds: string[] = [];
    const rawShelf = pick(row, C.shelf);
    if (rawShelf) {
      const names = rawShelf.split(',').map((s) => s.trim()).filter(Boolean);
      for (const n of names) bookshelfIds.push(findOrAddShelf(n).id);
    }

    const ratingNum = Number(pick(row, C.rating));
    const rating = Number.isFinite(ratingNum) ? Math.max(0, Math.min(5, ratingNum)) : 0;

    const pagesNum = Number(pick(row, C.pages));
    const pages = Number.isFinite(pagesNum) && pagesNum > 0 ? pagesNum : undefined;

    const readRaw = pick(row, C.read);
    const signedRaw = pick(row, C.signed);

    const dateAdded = pick(row, C.added) || new Date().toISOString();
    const lastUpdate = pick(row, C.updated) || dateAdded;

    const rawUuid = pick(row, C.uuid);
    const bookUuid = rawUuid || uuid();
    if (existingUuids.has(bookUuid)) continue;

    const opt = (i: number) => pick(row, i) || undefined;

    newBooks.push({
      id: newId('b_'),
      uuid: bookUuid,
      title,
      isbn: opt(C.isbn),
      publisher: opt(C.publisher),
      datePublished: opt(C.datePub),
      rating,
      read: readRaw === '1' || readRaw.toLowerCase() === 'true',
      readStart: opt(C.readStart),
      readEnd: opt(C.readEnd),
      pages,
      notes: opt(C.notes),
      listPrice: opt(C.listPrice),
      location: opt(C.location),
      format: opt(C.format),
      genre: opt(C.genre),
      language: opt(C.lang),
      description: opt(C.desc),
      signed: signedRaw === '1' || signedRaw.toLowerCase() === 'true',
      loanedTo: opt(C.loaned),
      coverUrl: undefined,
      authorIds,
      series: seriesRefs,
      bookshelfIds,
      dateAdded,
      lastUpdate,
    });
    existingUuids.add(bookUuid);
  }

  return {
    next: {
      ...current,
      authors,
      series,
      bookshelves: shelves,
      books: [...newBooks, ...current.books],
    },
    added: {
      books: newBooks.length,
      authors: authors.length - authorsBefore,
      series: series.length - seriesBefore,
      bookshelves: shelves.length - shelvesBefore,
    },
  };
}
