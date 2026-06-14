import {
  type Author,
  type Book,
  type Bookshelf,
  type Database,
  type Series,
} from '@/db/types';

import {
  GROUP_LABELS,
  buildSections,
  filterBooks,
  matchesQuery,
  normalizeForSearch,
  sortBooks,
} from '../grouping';

function mkAuthor(id: string, family: string, given = ''): Author {
  return { id, family, given };
}
function mkSeries(id: string, name: string): Series {
  return { id, name };
}
function mkShelf(id: string, name: string): Bookshelf {
  return { id, name };
}
function mkBook(over: Partial<Book> & { id: string; title: string }): Book {
  return {
    uuid: 'u-' + over.id,
    isbn: undefined,
    publisher: undefined,
    datePublished: undefined,
    rating: 0,
    read: false,
    pages: undefined,
    notes: undefined,
    location: undefined,
    format: undefined,
    genre: undefined,
    language: undefined,
    description: undefined,
    signed: false,
    loanedTo: undefined,
    coverUrl: undefined,
    authorIds: [],
    series: [],
    bookshelfIds: [],
    dateAdded: '2024-01-01T00:00:00.000Z',
    lastUpdate: '2024-01-01T00:00:00.000Z',
    ...over,
  };
}
function mkDb(over: Partial<Database> = {}): Database {
  return {
    version: 1,
    books: [],
    authors: [],
    series: [],
    bookshelves: [],
    settings: {
      quickAdd: false,
      language: 'system',
      themePref: 'system',
      defaultSort: 'title',
      defaultGroup: 'none',
      cardPreset: 'detailed',
      cardFields: { cover: true, authors: true, series: true, meta: true, rating: true, read: true, shelves: true },
      collapsedAuthors: [],
      collapsedSeries: [],
      lockedShelfIds: [],
    },
    ...over,
  };
}

describe('GROUP_LABELS', () => {
  it('covers every GroupMode key', () => {
    expect(Object.keys(GROUP_LABELS).sort()).toEqual(
      ['author', 'author_series', 'author_year', 'genre', 'none', 'read', 'series', 'shelf'].sort(),
    );
  });
});

describe('sortBooks', () => {
  const a = mkBook({ id: 'a', title: 'Banana', rating: 3, dateAdded: '2024-03-01T00:00:00Z' });
  const b = mkBook({ id: 'b', title: 'apple', rating: 5, dateAdded: '2024-01-01T00:00:00Z' });
  const c = mkBook({ id: 'c', title: 'cherry', rating: 5, dateAdded: '2024-02-01T00:00:00Z' });

  it('sorts by title', () => {
    expect(sortBooks([a, b, c], 'title').map((x) => x.id)).toEqual(['b', 'a', 'c']);
  });

  it('sorts by rating desc, breaking ties with title', () => {
    expect(sortBooks([a, b, c], 'rating').map((x) => x.id)).toEqual(['b', 'c', 'a']);
  });

  it('sorts by date added descending', () => {
    expect(sortBooks([a, b, c], 'added').map((x) => x.id)).toEqual(['a', 'c', 'b']);
  });

  it('breaks equal dateAdded ties by title (bulk imports share one timestamp)', () => {
    const x = mkBook({ id: 'x', title: 'Zebra', dateAdded: '2024-05-01T00:00:00Z' });
    const y = mkBook({ id: 'y', title: 'Aardvark', dateAdded: '2024-05-01T00:00:00Z' });
    expect(sortBooks([x, y], 'added').map((b2) => b2.id)).toEqual(['y', 'x']);
  });

  it('does not mutate input', () => {
    const arr = [a, b, c];
    sortBooks(arr, 'title');
    expect(arr.map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });

  it('sorts by datePublished descending; missing dates sink to the end', () => {
    const oldBook = mkBook({ id: 'p-old', title: 'Old', datePublished: '1954' });
    const newBook = mkBook({ id: 'p-new', title: 'New', datePublished: '1995-09-27' });
    const undated = mkBook({ id: 'p-none', title: 'Undated' });
    expect(sortBooks([undated, oldBook, newBook], 'published').map((x) => x.id)).toEqual([
      'p-new',
      'p-old',
      'p-none',
    ]);
  });

  it('published ties (and all-missing) fall back to title order', () => {
    const x = mkBook({ id: 'px', title: 'Zebra', datePublished: '1990' });
    const y = mkBook({ id: 'py', title: 'Aardvark', datePublished: '1990' });
    const m = mkBook({ id: 'pm', title: 'Beta' });
    const n = mkBook({ id: 'pn', title: 'Alpha' });
    expect(sortBooks([x, y], 'published').map((b2) => b2.id)).toEqual(['py', 'px']);
    expect(sortBooks([m, n], 'published').map((b2) => b2.id)).toEqual(['pn', 'pm']);
  });
});

describe('filterBooks', () => {
  const tolkien = mkAuthor('a-tolkien', 'Tolkien', 'J.R.R.');
  const adams = mkAuthor('a-adams', 'Adams', 'Douglas');
  const db = mkDb({ authors: [tolkien, adams] });
  const books: Book[] = [
    mkBook({ id: 'b1', title: 'The Hobbit', isbn: '9780261103344', genre: 'Fantasy', authorIds: ['a-tolkien'] }),
    mkBook({ id: 'b2', title: 'The Hitchhiker', genre: 'Sci-Fi', authorIds: ['a-adams'] }),
    mkBook({ id: 'b3', title: 'Notes on Code', authorIds: [] }),
  ];

  it('returns full list for empty / whitespace query', () => {
    expect(filterBooks(books, '', db)).toHaveLength(3);
    expect(filterBooks(books, '   ', db)).toHaveLength(3);
  });

  it('matches title case-insensitively', () => {
    expect(filterBooks(books, 'hobbit', db).map((b) => b.id)).toEqual(['b1']);
  });

  it('matches ISBN substring', () => {
    expect(filterBooks(books, '103344', db).map((b) => b.id)).toEqual(['b1']);
  });

  it('matches genre substring', () => {
    expect(filterBooks(books, 'sci-fi', db).map((b) => b.id)).toEqual(['b2']);
  });

  it('matches author name', () => {
    expect(filterBooks(books, 'adams', db).map((b) => b.id)).toEqual(['b2']);
  });

  it('returns empty when nothing matches', () => {
    expect(filterBooks(books, 'zzz', db)).toEqual([]);
  });

  it('matches multi-token queries across fields (author + title fragment)', () => {
    expect(filterBooks(books, 'adams hitchhiker', db).map((b) => b.id)).toEqual(['b2']);
    expect(filterBooks(books, 'hobbit tolkien', db).map((b) => b.id)).toEqual(['b1']);
  });

  it('requires ALL tokens to match (token-AND, not OR)', () => {
    expect(filterBooks(books, 'adams hobbit', db)).toEqual([]);
  });

  it('matches series name', () => {
    const galaxy = mkSeries('s-g', "Hitchhiker's Guide");
    const dbWithSeries = mkDb({ authors: [adams], series: [galaxy] });
    const b = mkBook({ id: 'b4', title: 'Restaurant', series: [{ seriesId: 's-g', num: '2' }] });
    expect(filterBooks([b], 'guide', dbWithSeries).map((x) => x.id)).toEqual(['b4']);
  });

  it('is diacritic-insensitive (Garcia finds García)', () => {
    const garcia = mkAuthor('a-g', 'García Márquez', 'Gabriel');
    const dbAcc = mkDb({ authors: [garcia] });
    const b = mkBook({ id: 'b5', title: 'Cien años de soledad', authorIds: ['a-g'] });
    expect(filterBooks([b], 'garcia', dbAcc).map((x) => x.id)).toEqual(['b5']);
    expect(filterBooks([b], 'anos soledad', dbAcc).map((x) => x.id)).toEqual(['b5']);
  });
});

describe('normalizeForSearch / matchesQuery', () => {
  it('lowercases and strips combining diacritics', () => {
    expect(normalizeForSearch('García')).toBe('garcia');
    expect(normalizeForSearch('Ünïcödé')).toBe('unicode');
  });

  it('passes CJK through unchanged', () => {
    expect(normalizeForSearch('三體')).toBe('三體');
  });

  it('token-AND semantics with empty query matching everything', () => {
    expect(matchesQuery('The Hitchhiker Douglas Adams', 'adams hitch')).toBe(true);
    expect(matchesQuery('The Hitchhiker Douglas Adams', 'adams tolkien')).toBe(false);
    expect(matchesQuery('anything', '')).toBe(true);
    expect(matchesQuery('anything', '   ')).toBe(true);
  });
});

describe('buildSections', () => {
  const tolkien = mkAuthor('a-t', 'Tolkien', 'J.R.R.');
  const leguin = mkAuthor('a-l', 'Le Guin', 'Ursula');
  const lotr = mkSeries('s-lotr', 'The Lord of the Rings');
  const ea = mkSeries('s-ea', 'Earthsea');
  const fiction = mkShelf('sh-f', 'Fiction');

  const db = mkDb({
    authors: [tolkien, leguin],
    series: [lotr, ea],
    bookshelves: [fiction],
  });

  const fellowship = mkBook({
    id: 'b-fellowship',
    title: 'The Fellowship of the Ring',
    authorIds: ['a-t'],
    series: [{ seriesId: 's-lotr', num: '1' }],
    bookshelfIds: ['sh-f'],
    read: true,
    genre: 'Fantasy',
    datePublished: '1954',
  });
  const twoTowers = mkBook({
    id: 'b-two',
    title: 'The Two Towers',
    authorIds: ['a-t'],
    series: [{ seriesId: 's-lotr', num: '2' }],
    read: false,
  });
  const wizardOfEarthsea = mkBook({
    id: 'b-woe',
    title: 'A Wizard of Earthsea',
    authorIds: ['a-l'],
    series: [{ seriesId: 's-ea', num: '1' }],
    read: true,
    genre: 'Fantasy',
    datePublished: '1968-09',
  });
  const standalone = mkBook({
    id: 'b-s',
    title: 'The Dispossessed',
    authorIds: ['a-l'],
    genre: 'Sci-Fi',
    datePublished: 'whatever',
  });
  const orphan = mkBook({ id: 'b-orphan', title: 'Anonymous Tome' }); // no author, no shelf, etc.

  const books = [fellowship, twoTowers, wizardOfEarthsea, standalone, orphan];

  it('mode=none with no books returns no sections (lets ListEmptyComponent render)', () => {
    expect(buildSections([], 'none', db)).toEqual([]);
  });

  it('mode=none returns one flat section', () => {
    const sec = buildSections(books, 'none', db);
    expect(sec).toHaveLength(1);
    expect(sec[0].title).toBe('');
    expect(sec[0].data).toHaveLength(5);
    expect(sec[0].data.every((r) => r.kind === 'book')).toBe(true);
  });

  it('mode=read groups by Read/Unread', () => {
    const sec = buildSections(books, 'read', db);
    const titles = sec.map((s) => s.title).sort();
    expect(titles).toEqual(['Read', 'Unread']);
  });

  it('mode=author handles missing author, multi-author, and unknown id', () => {
    const ghost = mkBook({ id: 'b-ghost', title: 'Ghost', authorIds: ['a-missing'] });
    const sec = buildSections([fellowship, orphan, ghost], 'author', db);
    const titles = sec.map((s) => s.title);
    expect(titles).toContain('(no author)');
    expect(titles).toContain('(unknown)');
    expect(titles).toContain('J.R.R. Tolkien');
  });

  it('mode=series groups; (no series) bucket for standalones', () => {
    const sec = buildSections(books, 'series', db);
    expect(sec.map((s) => s.title).sort()).toEqual([
      '(no series)',
      'Earthsea',
      'The Lord of the Rings',
    ].sort());
  });

  it('mode=series with unknown seriesId yields "(unknown)" bucket', () => {
    const ghost = mkBook({
      id: 'b-ghost',
      title: 'Ghost Series',
      series: [{ seriesId: 's-missing' }],
    });
    const sec = buildSections([ghost], 'series', db);
    expect(sec.map((s) => s.title)).toContain('(unknown)');
  });

  it('mode=shelf handles unknown id and (no shelf)', () => {
    const ghost = mkBook({ id: 'b-ghost', title: 'Ghost Shelf', bookshelfIds: ['sh-missing'] });
    const sec = buildSections([fellowship, orphan, ghost], 'shelf', db);
    expect(sec.map((s) => s.title)).toEqual(['(no shelf)', '(unknown)', 'Fiction'].sort());
  });

  it('mode=genre buckets blanks as (no genre)', () => {
    const sec = buildSections(books, 'genre', db);
    expect(sec.map((s) => s.title).sort()).toEqual(['(no genre)', 'Fantasy', 'Sci-Fi'].sort());
  });

  it('mode=author_year combines author and year, defaulting to "—" for missing/unparseable', () => {
    const sec = buildSections([fellowship, wizardOfEarthsea, standalone, orphan], 'author_year', db);
    const titles = sec.map((s) => s.title);
    expect(titles).toContain('J.R.R. Tolkien · 1954');
    expect(titles).toContain('Ursula Le Guin · 1968');
    expect(titles).toContain('Ursula Le Guin · —');
    expect(titles).toContain('(no author) · —');
  });

  it('mode=author_year with missing author entry yields "(unknown)"', () => {
    const ghost = mkBook({ id: 'b-ghost', title: 'Ghost', authorIds: ['a-missing'], datePublished: '2000' });
    const sec = buildSections([ghost], 'author_year', db);
    expect(sec.map((s) => s.title)).toEqual(['(unknown) · 2000']);
  });

  it('collapsed author yields data:[] but keeps totalCount', () => {
    const sec = buildSections(books, 'shelf', db, { collapsedAuthors: new Set(['sh-f']) });
    const fictionSec = sec.find((s) => s.title === 'Fiction')!;
    expect(fictionSec.collapsed).toBe(true);
    expect(fictionSec.data).toEqual([]);
    expect(fictionSec.totalCount).toBe(1);
  });

  describe('mode=author_series', () => {
    it('builds hierarchical sections with series subheaders + standalone tail', () => {
      const sec = buildSections([fellowship, twoTowers, standalone, wizardOfEarthsea], 'author_series', db);
      const titles = sec.map((s) => s.title);
      expect(titles).toEqual(['J.R.R. Tolkien', 'Ursula Le Guin']);

      const leGuin = sec.find((s) => s.title === 'Ursula Le Guin')!;
      expect(leGuin.totalCount).toBe(2);
      // First a series subheader (Earthsea), then series book, then standalone
      expect(leGuin.data[0]).toMatchObject({ kind: 'subheader', title: 'Earthsea', count: 1 });
      expect(leGuin.data[1]).toMatchObject({ kind: 'book', book: { id: 'b-woe' } });
      expect(leGuin.data[2]).toMatchObject({ kind: 'book', book: { id: 'b-s' } });

      const tolkienSec = sec.find((s) => s.title === 'J.R.R. Tolkien')!;
      expect(tolkienSec.data[0]).toMatchObject({ kind: 'subheader', title: 'The Lord of the Rings', count: 2 });
      expect(tolkienSec.data).toHaveLength(3);
    });

    it('orders books inside a series by numeric series num, not insertion order', () => {
      // Push out of order (2 before 1) and with a double-digit num — catches both the
      // "insertion order" and the "string compare puts 10 before 2" failure modes.
      const returnOfKing = mkBook({
        id: 'b-rotk',
        title: 'The Return of the King',
        authorIds: ['a-t'],
        series: [{ seriesId: 's-lotr', num: '10' }],
      });
      const sec = buildSections([returnOfKing, twoTowers, fellowship], 'author_series', db);
      const tolkienSec = sec.find((s) => s.title === 'J.R.R. Tolkien')!;
      const ids = tolkienSec.data.filter((r) => r.kind === 'book').map((r) => (r as { book: Book }).book.id);
      expect(ids).toEqual(['b-fellowship', 'b-two', 'b-rotk']); // 1, 2, 10
    });

    it('puts un-numbered series entries after numbered ones, title-sorted', () => {
      const noNumZ = mkBook({ id: 'b-z', title: 'Zeta Tales', authorIds: ['a-t'], series: [{ seriesId: 's-lotr' }] });
      const noNumA = mkBook({ id: 'b-a', title: 'Alpha Tales', authorIds: ['a-t'], series: [{ seriesId: 's-lotr' }] });
      const sec = buildSections([noNumZ, twoTowers, noNumA], 'author_series', db);
      const ids = sec[0].data.filter((r) => r.kind === 'book').map((r) => (r as { book: Book }).book.id);
      expect(ids).toEqual(['b-two', 'b-a', 'b-z']);
    });

    it('sorts an author\'s standalone (series-less) books by title', () => {
      const z = mkBook({ id: 'b-zz', title: 'Zebra', authorIds: ['a-l'] });
      const a = mkBook({ id: 'b-aa', title: 'Aardvark', authorIds: ['a-l'] });
      const sec = buildSections([z, a], 'author_series', db);
      const ids = sec[0].data.map((r) => (r as { book: Book }).book.id);
      expect(ids).toEqual(['b-aa', 'b-zz']);
    });

    it('hides series books when that series is collapsed; subheader stays', () => {
      const sec = buildSections([fellowship, twoTowers], 'author_series', db, {
        collapsedSeries: new Set(['s-lotr']),
      });
      const tolkienSec = sec.find((s) => s.title === 'J.R.R. Tolkien')!;
      expect(tolkienSec.data).toHaveLength(1);
      expect(tolkienSec.data[0]).toMatchObject({ kind: 'subheader', collapsed: true });
    });

    it('returns data:[] when entire author is collapsed, but still exposes seriesIds', () => {
      const sec = buildSections([fellowship, twoTowers], 'author_series', db, {
        collapsedAuthors: new Set(['a-t']),
      });
      expect(sec[0].collapsed).toBe(true);
      expect(sec[0].data).toEqual([]);
      expect(sec[0].totalCount).toBe(2);
      // seriesIds is present even when collapsed so "expand author" can force-expand its series.
      expect(sec[0].seriesIds).toEqual(['s-lotr']);
    });

    it('exposes seriesIds on an expanded author section', () => {
      const sec = buildSections([fellowship, twoTowers], 'author_series', db);
      const tolkienSec = sec.find((s) => s.title === 'J.R.R. Tolkien')!;
      expect(tolkienSec.seriesIds).toEqual(['s-lotr']);
    });

    it('places "(no author)" relative to real authors via the "~" sort sentinel', () => {
      // The aid="(no author)" bucket is mapped to "~" before localeCompare. In Node's default
      // locale, "~" sorts before ASCII letters → the empty-author bucket lands first.
      const sec = buildSections([fellowship, orphan], 'author_series', db);
      expect(sec.map((s) => s.title)).toEqual(['(no author)', 'J.R.R. Tolkien']);
    });

    it('falls back to raw id when author missing in db', () => {
      const ghost = mkBook({ id: 'b-ghost', title: 'Ghost', authorIds: ['a-missing'] });
      const sec = buildSections([ghost], 'author_series', db);
      expect(sec[0].title).toBe('a-missing');
    });

    it('falls back to "(unknown)" for missing seriesId', () => {
      const ghost = mkBook({
        id: 'b-ghost',
        title: 'Ghost',
        authorIds: ['a-t'],
        series: [{ seriesId: 's-missing' }],
      });
      const sec = buildSections([ghost], 'author_series', db);
      const sub = sec[0].data.find((r) => r.kind === 'subheader');
      expect(sub).toMatchObject({ title: '(unknown)' });
    });

    it('multi-missing-series sort: both seriesIds absent → "~" fallback hit in localeCompare', () => {
      // Two ghost series IDs trigger both branches of the seriesMap.get fallback.
      const ghost1 = mkBook({ id: 'g1', title: 'G1', authorIds: ['a-t'], series: [{ seriesId: 'sX' }] });
      const ghost2 = mkBook({ id: 'g2', title: 'G2', authorIds: ['a-t'], series: [{ seriesId: 'sY' }] });
      const sec = buildSections([ghost1, ghost2], 'author_series', db);
      const subs = sec[0].data.filter((r) => r.kind === 'subheader');
      expect(subs.length).toBe(2);
    });

    it('falls into "(other)" bucket for an unknown GroupMode instead of silently dropping books', () => {
      const b1 = mkBook({ id: 'b1', title: 'B1' });
      const b2 = mkBook({ id: 'b2', title: 'B2' });
      // Cast a string the type system doesn't allow — this simulates a future-added GroupMode
      // value that buildSections wasn't updated for. The default branch must catch all books.
      const unknown = 'publisher' as unknown as Parameters<typeof buildSections>[1];
      const sec = buildSections([b1, b2], unknown, db);
      expect(sec.length).toBe(1);
      expect(sec[0].title).toBe('(other)');
      expect(sec[0].data.length).toBe(2);
    });
  });
});
