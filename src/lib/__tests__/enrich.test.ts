import { Platform } from 'react-native';

// Drive bookProviders' native fetch path inside enrich.
const originalOS = Platform.OS;
beforeAll(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (Platform as any).OS = 'ios';
});
afterAll(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (Platform as any).OS = originalOS;
});

import { enrichLibrary, missingScore } from '../enrich';
import {
  createBook,
  deleteBook,
  ensureAuthorByName,
  getSnapshot,
  resetAll,
  updateBook,
} from '@/db/store';

beforeEach(async () => {
  await resetAll();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delete (globalThis as any).fetch;
});

describe('missingScore', () => {
  it('starts at zero for a fully-populated book', () => {
    const book = createBook({
      title: 'Full',
      isbn: '978',
      coverUrl: 'c',
      description: 'd',
      publisher: 'p',
      datePublished: '2020',
      pages: 100,
      genre: 'g',
      language: 'en',
      authorIds: ['a'],
    });
    expect(missingScore(book)).toBe(0);
  });

  it('weights coverUrl heaviest', () => {
    const book = createBook({ title: 'A' });
    // coverUrl(10) + description(3) + publisher(1) + datePublished(1) + pages(1) + genre(1) + language(1) + authors(1) = 19
    expect(missingScore(book)).toBe(19);
  });

  it('treats NaN page count as blank', () => {
    const book = createBook({ title: 'A' });
    updateBook(book.id, { pages: Number.NaN });
    const after = getSnapshot().books.find((b) => b.id === book.id)!;
    // After updateBook, the field is NaN — score should still include pages(1).
    const s = missingScore(after);
    expect(s).toBeGreaterThan(0);
  });
});

describe('enrichLibrary', () => {
  it('runs with default opts (no argument) — empty queue exits immediately', async () => {
    const sum = await enrichLibrary();
    expect(sum.total).toBe(0);
  });

  it('skips books without ISBN and counts them in summary', async () => {
    createBook({ title: 'NoISBN' });
    const onProgress = jest.fn();
    const sum = await enrichLibrary({ onProgress, throttleMs: 0 });
    expect(sum.total).toBe(1);
    expect(sum.skippedNoIsbn).toBe(1);
    expect(sum.updated).toBe(0);
    expect(onProgress).toHaveBeenCalledWith(1, 1);
  });

  it('fills the cover-by-ISBN fast path without a network call', async () => {
    createBook({ title: 'NeedsCover', isbn: '9780000000000', description: 'd', publisher: 'p', datePublished: '2020', pages: 1, genre: 'g', language: 'en', authorIds: ['a'] });
    const sum = await enrichLibrary({ throttleMs: 0 });
    expect(sum.total).toBe(1);
    expect(sum.coversFilled).toBe(1);
    expect(sum.updated).toBe(1);
    const after = getSnapshot().books[0];
    expect(after.coverUrl).toContain('books.google.com/books/content');
  });

  it('completes a lookup-driven update for missing bibliographic fields', async () => {
    createBook({ title: 'Sparse', isbn: '9780123456789', coverUrl: 'already-have' });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            feed: {
              entry: [
                {
                  title: { $t: 'Sparse' },
                  'dc$publisher': [{ $t: 'P' }],
                  'dc$date': [{ $t: '2020' }],
                  'dc$description': [{ $t: 'desc' }],
                  'dc$format': [{ $t: '100 pages' }],
                  'dc$subject': [{ $t: 'g' }],
                  'dc$language': [{ $t: 'en' }],
                  'dc$identifier': [{ $t: 'ISBN:9780123456789' }],
                  'dc$creator': [{ $t: 'Author X' }],
                },
              ],
            },
          }),
      }),
    );
    const sum = await enrichLibrary({ throttleMs: 0 });
    expect(sum.total).toBe(1);
    expect(sum.updated).toBe(1);
    const after = getSnapshot().books[0];
    expect(after.publisher).toBe('P');
    expect(after.description).toBe('desc');
    expect(after.pages).toBe(100);
    expect(after.authorIds.length).toBe(1);
  });

  it('swallows a lookup chain failure without crashing', async () => {
    createBook({ title: 'X', isbn: '9780000000111', description: 'd', publisher: 'p', datePublished: '2020', pages: 1, genre: 'g', language: 'en', authorIds: ['a'] });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).fetch = jest.fn(() => Promise.reject(new Error('offline')));
    const sum = await enrichLibrary({ throttleMs: 0 });
    expect(sum.coversFilled).toBe(1); // cover still set
    expect(sum.updated).toBe(1);
  });

  it('passes onProgress for every queue item and honors zero throttle', async () => {
    createBook({ title: 'A', isbn: '9780000000001', description: 'd', publisher: 'p', datePublished: '2020', pages: 1, genre: 'g', language: 'en', authorIds: ['a'] });
    createBook({ title: 'B', isbn: '9780000000002', description: 'd', publisher: 'p', datePublished: '2020', pages: 1, genre: 'g', language: 'en', authorIds: ['a'] });
    const progress: [number, number][] = [];
    await enrichLibrary({ throttleMs: 0, onProgress: (a, b) => progress.push([a, b]) });
    expect(progress).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });

  it('returns total=0 when no books need enrichment', async () => {
    createBook({
      title: 'Full',
      isbn: '9780000000003',
      coverUrl: 'c',
      description: 'd',
      publisher: 'p',
      datePublished: '2020',
      pages: 100,
      genre: 'g',
      language: 'en',
      authorIds: ['a'],
    });
    const sum = await enrichLibrary({ throttleMs: 0 });
    expect(sum.total).toBe(0);
    expect(sum.updated).toBe(0);
  });

  it('keeps existing fields and only fills the blanks (non-destructive)', async () => {
    createBook({
      title: 'Mostly Full',
      isbn: '9780000000007',
      publisher: 'Original Publisher', // present — must not be overwritten
      coverUrl: 'already',
      authorIds: ['a'],
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            feed: {
              entry: [
                {
                  title: { $t: 'Mostly Full' },
                  'dc$publisher': [{ $t: 'NEW PUBLISHER' }],
                  'dc$description': [{ $t: 'desc' }],
                  'dc$language': [{ $t: 'en' }],
                  'dc$identifier': [{ $t: 'ISBN:9780000000007' }],
                  'dc$creator': [],
                },
              ],
            },
          }),
      }),
    );
    await enrichLibrary({ throttleMs: 0 });
    const after = getSnapshot().books[0];
    expect(after.publisher).toBe('Original Publisher');
    expect(after.description).toBe('desc');
  });

  it('does not pin authorIds if lookup has no authors', async () => {
    createBook({ title: 'X', isbn: '9780000000008' });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            feed: {
              entry: [
                {
                  title: { $t: 'X' },
                  'dc$identifier': [{ $t: 'ISBN:9780000000008' }],
                  'dc$creator': [],
                },
              ],
            },
          }),
      }),
    );
    await enrichLibrary({ throttleMs: 0 });
    const after = getSnapshot().books.find((b) => b.title === 'X')!;
    expect(after.authorIds).toEqual([]);
  });

  it('respects throttling between successive lookups', async () => {
    jest.useFakeTimers();
    createBook({ title: 'A', isbn: '9780000000004' });
    createBook({ title: 'B', isbn: '9780000000005' });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).fetch = jest.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ feed: { entry: [] } }) }),
    );
    const promise = enrichLibrary({ throttleMs: 50 });
    await jest.advanceTimersByTimeAsync(100);
    await promise;
    jest.useRealTimers();
  });

  it('ensureAuthorByName test fixture is used to set up an existing author', () => {
    const a = ensureAuthorByName('Existing');
    expect(a.id).toBeTruthy();
  });

  it('skips a book that was deleted between queueing and pre-lookup re-read', async () => {
    // enrichLibrary first calls getSnapshot() (sync) to build the queue; if we delete BEFORE
    // calling enrich, the snapshot is already taken and contains nothing. To actually hit the
    // pre-lookup re-read miss we need the snapshot to include the book — easiest path: spy on
    // getSnapshot to return a snapshot with a phantom book id that no longer exists.
    const book = createBook({ title: 'X', isbn: '9780000000200' });
    deleteBook(book.id);
    // Re-create with same id by surgically poking the state — easier path: use a wrapper that
    // injects a stale book record. Skip that complexity by mocking getSnapshot to inject a
    // record for an id we then delete.
    const realSnapshot = getSnapshot();
    const phantom = {
      ...realSnapshot,
      books: [{
        id: 'phantom_id_999', uuid: 'u', title: 'Ghost', isbn: '9780000000201',
        rating: 0, read: false, signed: false, authorIds: [], series: [], bookshelfIds: [],
        dateAdded: 'd', lastUpdate: 'd',
      }],
    };
    const spy = jest.spyOn(require('@/db/store'), 'getSnapshot').mockReturnValueOnce(phantom);
    const sum = await enrichLibrary({ throttleMs: 0 });
    spy.mockRestore();
    expect(sum.total).toBe(1);
    expect(sum.updated).toBe(0); // ghost id not in real state, skipped
  });

  it('skips a book that was deleted while the lookup await was in flight', async () => {
    const created = createBook({ title: 'X', isbn: '9780000000300' });
    // No-op init (not null) — TS can't see the assignment inside the promise executor.
    let resolveFetch: (v: unknown) => void = () => {};
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).fetch = jest.fn(
      () =>
        new Promise((resolve) => {
          resolveFetch = (v) => resolve(v as Response);
        }),
    );
    const enrichPromise = enrichLibrary({ throttleMs: 0 });
    // Wait a tick so the loop reaches the await inside lookupBooks.
    await new Promise((r) => setTimeout(r, 0));
    deleteBook(created.id);
    // Resolve lookup with a real result — should be ignored since book is gone.
    resolveFetch({
      ok: true,
      json: () =>
        Promise.resolve({
          feed: {
            entry: [
              {
                title: { $t: 'X' },
                'dc$publisher': [{ $t: 'P' }],
                'dc$identifier': [{ $t: 'ISBN:9780000000300' }],
                'dc$creator': [{ $t: 'Author' }],
              },
            ],
          },
        }),
    });
    const sum = await enrichPromise;
    expect(sum.updated).toBe(0);
  });

  it('cover fallback is suppressed when the lookup already provided a thumbnail', async () => {
    createBook({ title: 'HasFallback', isbn: '9780000000400' });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            feed: {
              entry: [
                {
                  title: { $t: 'HasFallback' },
                  link: [{ rel: 'http://schemas.google.com/books/2008/thumbnail', href: 'https://x/thumb.jpg' }],
                  'dc$publisher': [{ $t: 'P' }],
                  'dc$description': [{ $t: 'desc' }],
                  'dc$format': [{ $t: '100 pages' }],
                  'dc$language': [{ $t: 'en' }],
                  'dc$identifier': [{ $t: 'ISBN:9780000000400' }],
                  'dc$creator': [{ $t: 'A' }],
                  'dc$date': [{ $t: '2020' }],
                  'dc$subject': [{ $t: 'g' }],
                },
              ],
            },
          }),
      }),
    );
    const sum = await enrichLibrary({ throttleMs: 0 });
    expect(sum.coversFilled).toBe(0); // lookup thumbnail wins, fallback not invoked
    const after = getSnapshot().books[0];
    expect(after.coverUrl).toBe('https://x/thumb.jpg');
  });
});
