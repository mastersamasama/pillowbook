// Comprehensive reducer tests against the real store module. Each test isolates state by
// requiring a fresh copy of the module (jest.resetModules) so writes don't leak between cases.

import AsyncStorage from '@react-native-async-storage/async-storage';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function freshStore(): typeof import('../store') & { __reset: () => void } {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (AsyncStorage as any).__reset?.();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('../store') as typeof import('../store') & { __reset?: () => void };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return mod as any;
}

describe('store — initial state + lifecycle', () => {
  it('starts empty and not ready before init()', () => {
    const s = freshStore();
    const snap = s.getSnapshot();
    expect(snap.version).toBe(1);
    expect(snap.books).toEqual([]);
    expect(snap.settings.quickAdd).toBe(true); // default ON since 2026-06-11 — "scan = add"
    expect(s.isReady()).toBe(false);
  });

  it('init() seeds when storage is empty and flips ready=true', async () => {
    const s = freshStore();
    await s.init();
    expect(s.isReady()).toBe(true);
    // Seed produces 3 books + 3 authors + 2 series + 2 shelves
    const snap = s.getSnapshot();
    expect(snap.books.length).toBe(3);
    expect(snap.authors.length).toBe(3);
    expect(snap.series.length).toBe(2);
    expect(snap.bookshelves.length).toBe(2);
  });

  it('init() returns the same promise when called repeatedly', async () => {
    const s = freshStore();
    const p1 = s.init();
    const p2 = s.init();
    expect(p1).toBe(p2);
    await p1;
  });

  it('init() loads previously persisted db and applies cover-URL repair', async () => {
    // Seed AsyncStorage with a payload whose book has the broken openlibrary cover.
    const persisted = {
      version: 1,
      books: [
        {
          id: 'b1',
          uuid: 'u1',
          title: 'Old Book',
          isbn: '9780123456789',
          coverUrl: 'https://covers.openlibrary.org/b/id/-1-M.jpg',
          rating: 0,
          read: false,
          signed: false,
          authorIds: [],
          series: [],
          bookshelfIds: [],
          dateAdded: '2024-01-01',
          lastUpdate: '2024-01-01',
        },
        {
          id: 'b2',
          uuid: 'u2',
          title: 'No ISBN',
          coverUrl: 'https://covers.openlibrary.org/b/id/-1-M.jpg',
          rating: 0,
          read: false,
          signed: false,
          authorIds: [],
          series: [],
          bookshelfIds: [],
          dateAdded: '2024-01-01',
          lastUpdate: '2024-01-01',
        },
        {
          id: 'b3',
          uuid: 'u3',
          title: 'OL ISBN-path broken cover',
          isbn: '9780123456790',
          // OL also serves "no cover" placeholders on the /b/isbn/ path; the broader matcher must catch it.
          coverUrl: 'https://covers.openlibrary.org/b/isbn/-1-M.jpg',
          rating: 0,
          read: false,
          signed: false,
          authorIds: [],
          series: [],
          bookshelfIds: [],
          dateAdded: '2024-01-01',
          lastUpdate: '2024-01-01',
        },
        {
          id: 'b4',
          uuid: 'u4',
          title: 'Good OL cover stays untouched',
          isbn: '9780123456791',
          coverUrl: 'https://covers.openlibrary.org/b/id/12345-M.jpg',
          rating: 0,
          read: false,
          signed: false,
          authorIds: [],
          series: [],
          bookshelfIds: [],
          dateAdded: '2024-01-01',
          lastUpdate: '2024-01-01',
        },
      ],
      authors: [],
      series: [],
      bookshelves: [],
      settings: {
        quickAdd: true,
        language: 'en',
        themePref: 'dark',
        defaultSort: 'rating',
        defaultGroup: 'shelf',
        collapsedAuthors: ['a1'],
        collapsedSeries: [],
        lockedShelfIds: ['x'],
      },
    };
    jest.doMock('../persistence', () => ({
      loadDb: jest.fn(() => Promise.resolve(persisted)),
      persistDb: jest.fn(() => Promise.resolve()),
      persistSettings: jest.fn(() => Promise.resolve()),
    }));
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const s = require('../store') as typeof import('../store');
    await s.init();
    jest.dontMock('../persistence');

    const snap = s.getSnapshot();
    expect(snap.settings.quickAdd).toBe(true);
    expect(snap.settings.themePref).toBe('dark');
    // Repaired: when ISBN present, redirect to Google
    expect(snap.books[0].coverUrl).toContain('books.google.com');
    // When no ISBN, coverUrl becomes undefined
    expect(snap.books[1].coverUrl).toBeUndefined();
    // OL isbn-path broken placeholder also repaired
    expect(snap.books[2].coverUrl).toContain('books.google.com');
    // Good OL covers stay intact
    expect(snap.books[3].coverUrl).toBe('https://covers.openlibrary.org/b/id/12345-M.jpg');
  });

  it('init() swallows load failure and falls back to empty', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    // Force loadDb to throw
    jest.doMock('@react-native-async-storage/async-storage', () => ({
      getItem: jest.fn(() => Promise.reject(new Error('disk gone'))),
      setItem: jest.fn(() => Promise.resolve()),
      removeItem: jest.fn(),
      clear: jest.fn(),
    }));
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const s = require('../store') as typeof import('../store');
    await s.init();
    expect(s.isReady()).toBe(true);
    expect(s.getSnapshot().books).toEqual([]);
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
    jest.dontMock('@react-native-async-storage/async-storage');
  });

  it('subscribe notifies on commit and unsubscribes cleanly', async () => {
    const s = freshStore();
    const listener = jest.fn();
    const unsub = s.subscribe(listener);
    s.addBookshelf('Test');
    expect(listener).toHaveBeenCalled();
    unsub();
    listener.mockClear();
    s.addBookshelf('Test 2');
    expect(listener).not.toHaveBeenCalled();
  });

  it('settings-only mutations take the persistSettings fast path (no full persistDb rewrite)', async () => {
    const persistDb = jest.fn(() => Promise.resolve());
    const persistSettings = jest.fn(() => Promise.resolve());
    jest.doMock('../persistence', () => ({
      loadDb: jest.fn(() => Promise.resolve(null)),
      persistDb,
      persistSettings,
    }));
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const s = require('../store') as typeof import('../store');
    await s.init();
    persistDb.mockClear();
    persistSettings.mockClear();

    // Touch every settings mutator: they should all go through persistSettings.
    s.setQuickAdd(true);
    s.setLockedShelves(['bs_A']);
    s.toggleLockedShelf('bs_B');
    s.setThemePref('dark');
    s.setDefaultSort('rating');
    s.setDefaultGroup('shelf');
    s.setLanguage('en');
    s.toggleAuthorCollapsed('a1');
    s.toggleSeriesCollapsed('s1');
    s.expandAllGroups();

    // Drain microtasks so any deferred persist calls fire.
    await new Promise((r) => setTimeout(r, 0));
    expect(persistSettings).toHaveBeenCalled();
    expect(persistDb).not.toHaveBeenCalled();

    // But a data-shape change (adding a shelf) still triggers a full persist.
    s.addBookshelf('New');
    await new Promise((r) => setTimeout(r, 0));
    expect(persistDb).toHaveBeenCalled();
    jest.dontMock('../persistence');
  });

  it('persist failure is swallowed with a console.warn', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.doMock('@react-native-async-storage/async-storage', () => ({
      getItem: jest.fn(() => Promise.resolve(null)),
      setItem: jest.fn(() => Promise.reject(new Error('disk full'))),
      removeItem: jest.fn(),
      clear: jest.fn(),
    }));
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const s = require('../store') as typeof import('../store');
    s.addBookshelf('Persist Boom');
    // Wait a microtask so the persist promise resolves
    await new Promise((r) => setTimeout(r, 0));
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
    jest.dontMock('@react-native-async-storage/async-storage');
  });
});

describe('store — authors', () => {
  it('ensureAuthorByName creates and reuses by case-insensitive match', () => {
    const s = freshStore();
    const a1 = s.ensureAuthorByName('J. R. R. Tolkien');
    const a2 = s.ensureAuthorByName('j. r. r. tolkien');
    expect(a1.id).toBe(a2.id);
    expect(s.getSnapshot().authors.length).toBe(1);
  });

  it('handles empty + single-part names', () => {
    const s = freshStore();
    const a = s.ensureAuthorByName('Sappho');
    expect(a.family).toBe('Sappho');
    expect(a.given).toBe('');
  });
});

describe('store — series', () => {
  it('ensureSeriesByName creates once and trims', () => {
    const s = freshStore();
    const s1 = s.ensureSeriesByName('  Foundation  ');
    const s2 = s.ensureSeriesByName('foundation');
    expect(s1.id).toBe(s2.id);
    expect(s1.name).toBe('Foundation');
  });
});

describe('store — bookshelves CRUD + reorder', () => {
  it('addBookshelf appends; updateBookshelf renames; deleteBookshelf removes + scrubs books', () => {
    const s = freshStore();
    const a = s.addBookshelf('A');
    const b = s.addBookshelf('B');
    s.updateBookshelf(a.id, '  Aprime  ');
    expect(s.getSnapshot().bookshelves.find((x) => x.id === a.id)?.name).toBe('Aprime');

    // Create a book linked to both shelves so we can verify the scrub.
    const book = s.createBook({ title: 'Hello', bookshelfIds: [a.id, b.id] });
    s.deleteBookshelf(a.id);
    const snap = s.getSnapshot();
    expect(snap.bookshelves.map((x) => x.id)).toEqual([b.id]);
    expect(snap.books.find((x) => x.id === book.id)?.bookshelfIds).toEqual([b.id]);
  });

  it('moveBooksToShelves replaces shelves on the given books only, dropping other memberships', () => {
    const s = freshStore();
    const a = s.addBookshelf('A');
    const b = s.addBookshelf('B');
    const c = s.addBookshelf('C');
    const b1 = s.createBook({ title: 'One', bookshelfIds: [a.id] });
    const b2 = s.createBook({ title: 'Two', bookshelfIds: [a.id, b.id] });
    const untouched = s.createBook({ title: 'Three', bookshelfIds: [a.id] });

    s.moveBooksToShelves([b1.id, b2.id], [c.id]);
    const snap = s.getSnapshot();
    // Replace, not append: both selected books now sit on exactly [C], off A and B.
    expect(snap.books.find((x) => x.id === b1.id)?.bookshelfIds).toEqual([c.id]);
    expect(snap.books.find((x) => x.id === b2.id)?.bookshelfIds).toEqual([c.id]);
    // A book outside the selection keeps its membership.
    expect(snap.books.find((x) => x.id === untouched.id)?.bookshelfIds).toEqual([a.id]);
  });

  it('moveBooksToShelves dedupes shelf ids and drops ids that do not exist', () => {
    const s = freshStore();
    const a = s.addBookshelf('A');
    const b = s.addBookshelf('B');
    const book = s.createBook({ title: 'X', bookshelfIds: [] });
    s.moveBooksToShelves([book.id], [a.id, a.id, b.id, 'bs_ghost']);
    expect(s.getSnapshot().books.find((x) => x.id === book.id)?.bookshelfIds).toEqual([a.id, b.id]);
  });

  it('moveBooksToShelves is a no-op when bookIds is empty', () => {
    const s = freshStore();
    const a = s.addBookshelf('A');
    const book = s.createBook({ title: 'X', bookshelfIds: [a.id] });
    s.moveBooksToShelves([], [a.id]);
    expect(s.getSnapshot().books.find((x) => x.id === book.id)?.bookshelfIds).toEqual([a.id]);
  });

  it('reorderBookshelves moves an item within bounds; ignores OOB from-index; clamps to-index', () => {
    const s = freshStore();
    const a = s.addBookshelf('A');
    const b = s.addBookshelf('B');
    const c = s.addBookshelf('C');
    s.reorderBookshelves(0, 2);
    expect(s.getSnapshot().bookshelves.map((x) => x.id)).toEqual([b.id, c.id, a.id]);

    s.reorderBookshelves(-1, 0); // OOB from
    expect(s.getSnapshot().bookshelves.map((x) => x.id)).toEqual([b.id, c.id, a.id]);
    s.reorderBookshelves(99, 0); // OOB from
    expect(s.getSnapshot().bookshelves.map((x) => x.id)).toEqual([b.id, c.id, a.id]);

    s.reorderBookshelves(0, 0); // no-op
    expect(s.getSnapshot().bookshelves.map((x) => x.id)).toEqual([b.id, c.id, a.id]);

    s.reorderBookshelves(0, 99); // clamps to end
    expect(s.getSnapshot().bookshelves.map((x) => x.id)).toEqual([c.id, a.id, b.id]);
  });
});

describe('store — settings setters', () => {
  it('all scalar setters mutate just their field', () => {
    const s = freshStore();
    s.setQuickAdd(true);
    s.setLanguage('en');
    s.setDefaultSort('rating');
    s.setDefaultGroup('shelf');
    s.setThemePref('dark');
    s.setLockedShelves(['x']);
    const settings = s.getSnapshot().settings;
    expect(settings).toMatchObject({
      quickAdd: true,
      language: 'en',
      defaultSort: 'rating',
      defaultGroup: 'shelf',
      themePref: 'dark',
      lockedShelfIds: ['x'],
    });
  });

  it('toggleLockedShelf adds/removes idempotently', () => {
    const s = freshStore();
    s.toggleLockedShelf('a');
    s.toggleLockedShelf('b');
    expect(new Set(s.getSnapshot().settings.lockedShelfIds)).toEqual(new Set(['a', 'b']));
    s.toggleLockedShelf('a');
    expect(s.getSnapshot().settings.lockedShelfIds).toEqual(['b']);
  });

  it('toggleAuthorCollapsed and toggleSeriesCollapsed flip flags', () => {
    const s = freshStore();
    s.toggleAuthorCollapsed('a');
    expect(s.getSnapshot().settings.collapsedAuthors).toEqual(['a']);
    s.toggleAuthorCollapsed('a');
    expect(s.getSnapshot().settings.collapsedAuthors).toEqual([]);
    s.toggleSeriesCollapsed('x');
    expect(s.getSnapshot().settings.collapsedSeries).toEqual(['x']);
    s.toggleSeriesCollapsed('x');
    expect(s.getSnapshot().settings.collapsedSeries).toEqual([]);
  });

  it('expanding an author force-expands its series (clears them from collapsedSeries)', () => {
    const s = freshStore();
    // Collapse two series, then collapse the author over them.
    s.toggleSeriesCollapsed('s1');
    s.toggleSeriesCollapsed('s2');
    s.toggleAuthorCollapsed('a', ['s1', 's2']);
    expect(s.getSnapshot().settings.collapsedAuthors).toEqual(['a']);
    expect(new Set(s.getSnapshot().settings.collapsedSeries)).toEqual(new Set(['s1', 's2']));
    // Re-expand the author → its series are unfolded too; an unrelated series stays collapsed.
    s.toggleSeriesCollapsed('other');
    s.toggleAuthorCollapsed('a', ['s1', 's2']);
    expect(s.getSnapshot().settings.collapsedAuthors).toEqual([]);
    expect(s.getSnapshot().settings.collapsedSeries).toEqual(['other']);
  });

  it('collapsing an author leaves collapsedSeries untouched', () => {
    const s = freshStore();
    s.toggleSeriesCollapsed('s1');
    s.toggleAuthorCollapsed('a', ['s1']); // collapsing (not yet in set) must not clear s1
    expect(s.getSnapshot().settings.collapsedSeries).toEqual(['s1']);
  });

  it('expandAllGroups clears both collapsed sets', () => {
    const s = freshStore();
    s.toggleAuthorCollapsed('a');
    s.toggleSeriesCollapsed('s');
    s.expandAllGroups();
    expect(s.getSnapshot().settings.collapsedAuthors).toEqual([]);
    expect(s.getSnapshot().settings.collapsedSeries).toEqual([]);
  });

  it('collapseAllGroups replaces both collapsed sets, deduplicated', () => {
    const s = freshStore();
    s.toggleAuthorCollapsed('stale');
    s.collapseAllGroups(['a1', 'a2', 'a1'], ['s1']);
    expect(new Set(s.getSnapshot().settings.collapsedAuthors)).toEqual(new Set(['a1', 'a2']));
    expect(s.getSnapshot().settings.collapsedSeries).toEqual(['s1']);
    s.expandAllGroups();
    expect(s.getSnapshot().settings.collapsedAuthors).toEqual([]);
  });

  it('replaceAll overlays settings on top of the empty defaults', () => {
    const s = freshStore();
    s.replaceAll({
      version: 1,
      books: [{
        id: 'b1', uuid: 'u', title: 'X', rating: 0, read: false, signed: false,
        authorIds: [], series: [], bookshelfIds: [],
        dateAdded: 'd', lastUpdate: 'd',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      }] as any,
      authors: [],
      series: [],
      bookshelves: [],
      settings: {
        quickAdd: true,
        language: 'system',
        themePref: 'system',
        defaultSort: 'title',
        defaultGroup: 'author_series',
        cardPreset: 'detailed',
        cardFields: { cover: true, authors: true, series: true, meta: true, rating: true, read: true, shelves: true },
        collapsedAuthors: [],
        collapsedSeries: [],
        lockedShelfIds: [],
      },
    });
    expect(s.getSnapshot().books.length).toBe(1);
    expect(s.getSnapshot().settings.quickAdd).toBe(true);
  });
});

describe('store — books CRUD + cover materialize hook', () => {
  it('createBook prepends, populates defaults, and returns the new book', () => {
    const s = freshStore();
    const book = s.createBook({ title: 'Title  ' });
    expect(book.title).toBe('Title');
    expect(book.rating).toBe(0);
    expect(book.read).toBe(false);
    expect(book.signed).toBe(false);
    expect(book.authorIds).toEqual([]);
    expect(book.series).toEqual([]);
    expect(book.bookshelfIds).toEqual([]);
    expect(s.getSnapshot().books[0].id).toBe(book.id);
  });

  it('createBook keeps every optional field that is supplied', () => {
    const s = freshStore();
    const book = s.createBook({
      title: 'Full',
      isbn: '9781234567890',
      publisher: 'P',
      datePublished: '2020',
      rating: 4,
      read: true,
      readStart: '2020-01-01',
      readEnd: '2020-02-01',
      pages: 300,
      notes: 'n',
      listPrice: '$10',
      location: 'loc',
      format: 'fmt',
      genre: 'g',
      language: 'en',
      description: 'd',
      signed: true,
      loanedTo: 'A',
      authorIds: ['a'],
      series: [{ seriesId: 's' }],
      bookshelfIds: ['bs'],
    });
    expect(book).toMatchObject({
      isbn: '9781234567890',
      publisher: 'P',
      pages: 300,
      genre: 'g',
      signed: true,
      authorIds: ['a'],
      bookshelfIds: ['bs'],
    });
  });

  it('updateBook patches fields and bumps lastUpdate', () => {
    const s = freshStore();
    const b = s.createBook({ title: 'Old' });
    const before = b.lastUpdate;
    s.updateBook(b.id, { title: 'New' });
    const after = s.getSnapshot().books.find((x) => x.id === b.id)!;
    expect(after.title).toBe('New');
    expect(after.lastUpdate >= before).toBe(true);
  });

  it('updateBook scheduling cover materialize via data: URI is fire-and-forget', async () => {
    const s = freshStore();
    const b = s.createBook({ title: 'No Cover' });
    s.updateBook(b.id, { coverUrl: 'data:image/png;base64,xxx' });
    // No assertion — covers.ts is a pass-through on web; the goal is to exercise the branch.
    expect(s.getSnapshot().books.find((x) => x.id === b.id)?.coverUrl).toBe(
      'data:image/png;base64,xxx',
    );
  });

  it('createBook with data: cover triggers materialize path silently', async () => {
    const s = freshStore();
    const b = s.createBook({ title: 'X', coverUrl: 'data:image/png;base64,abc' });
    expect(b.coverUrl).toBe('data:image/png;base64,abc');
  });

  it('createBook materialize failure is caught with console.warn', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.doMock('../covers', () => ({
      materializeCover: () => Promise.reject(new Error('boom')),
    }));
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const s = require('../store') as typeof import('../store');
    s.createBook({ title: 'X', coverUrl: 'data:image/png;base64,xxx' });
    await new Promise((r) => setTimeout(r, 0));
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
    jest.dontMock('../covers');
  });

  it('createBook materialize success updates coverUrl to the new file URI', async () => {
    jest.doMock('../covers', () => ({
      materializeCover: (_id: string) => Promise.resolve('file:///cover.png'),
    }));
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const s = require('../store') as typeof import('../store');
    const book = s.createBook({ title: 'X', coverUrl: 'data:image/png;base64,xxx' });
    await new Promise((r) => setTimeout(r, 0));
    expect(s.getSnapshot().books.find((x) => x.id === book.id)?.coverUrl).toBe(
      'file:///cover.png',
    );
    jest.dontMock('../covers');
  });

  it('materialize result is dropped if the user changed coverUrl during the async materialize', async () => {
    // Initialized to a no-op (not null) — TS doesn't track assignments made inside the promise
    // executor closure, so a `T | null` declaration narrows to `null` at the call site below.
    let resolveMaterialize: (v: string) => void = () => {};
    jest.doMock('../covers', () => ({
      materializeCover: () => new Promise<string>((resolve) => { resolveMaterialize = resolve; }),
    }));
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const s = require('../store') as typeof import('../store');
    const book = s.createBook({ title: 'X', coverUrl: 'data:image/png;base64,xxx' });
    // User changes cover mid-flight.
    s.updateBook(book.id, { coverUrl: 'https://newer.example/cover.jpg' });
    resolveMaterialize('file:///stale.png');
    await new Promise((r) => setTimeout(r, 0));
    const after = s.getSnapshot().books.find((x) => x.id === book.id);
    expect(after?.coverUrl).toBe('https://newer.example/cover.jpg');
    jest.dontMock('../covers');
  });

  it('deleteBook removes by id', () => {
    const s = freshStore();
    const b = s.createBook({ title: 'X' });
    s.deleteBook(b.id);
    expect(s.getSnapshot().books).toEqual([]);
  });

  it('deleteBooks removes every listed id in one commit and ignores unknown ids', () => {
    const s = freshStore();
    const a = s.createBook({ title: 'A' });
    const b = s.createBook({ title: 'B' });
    const c = s.createBook({ title: 'C' });
    s.deleteBooks([a.id, c.id, 'does-not-exist']);
    expect(s.getSnapshot().books.map((x) => x.id)).toEqual([b.id]);
  });

  it('deleteBooks with an empty list is a no-op', () => {
    const s = freshStore();
    s.createBook({ title: 'Keep' });
    s.deleteBooks([]);
    expect(s.getSnapshot().books.length).toBe(1);
  });

  it('getBook returns the matching record or undefined', () => {
    const s = freshStore();
    const b = s.createBook({ title: 'X' });
    expect(s.getBook(b.id)?.title).toBe('X');
    expect(s.getBook('nope')).toBeUndefined();
  });

  it('findBookByIsbn normalizes and skips when empty', () => {
    const s = freshStore();
    s.createBook({ title: 'X', isbn: '978-0-321-76572-3' });
    expect(s.findBookByIsbn('9780321765723')?.title).toBe('X');
    expect(s.findBookByIsbn(undefined)).toBeUndefined();
    expect(s.findBookByIsbn('not-found')).toBeUndefined();
  });
});

describe('store — dev helpers', () => {
  it('resetAll empties the database', async () => {
    const s = freshStore();
    s.createBook({ title: 'X' });
    await s.resetAll();
    expect(s.getSnapshot().books).toEqual([]);
  });

});
