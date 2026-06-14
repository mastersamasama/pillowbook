// Force the native fetch path for all providers (the JSONP path only runs when
// Platform.OS === 'web', which would require a DOM polyfill).
import { Platform } from 'react-native';

import { googleCoverByIsbn, lookupBooks, resultToBookFields } from '../bookProviders';

const originalOS = Platform.OS;
beforeAll(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (Platform as any).OS = 'ios';
});
afterAll(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (Platform as any).OS = originalOS;
});

// Provide a fetch mock per test. The default jest-expo Platform.OS is 'ios', so the JSONP
// branch in google-feeds is skipped and fetch is used for every provider.
const FETCH_KEY = '__fetch_mock__';

type FetchMock = (input: string) => { ok: boolean; status?: number; json: () => Promise<unknown> } | Promise<{ ok: boolean; status?: number; json: () => Promise<unknown> }>;

function setFetch(handler: FetchMock) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (globalThis as any).fetch = jest.fn((input: string) => Promise.resolve(handler(input)));
}

afterEach(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delete (globalThis as any)[FETCH_KEY];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delete (globalThis as any).fetch;
});

describe('googleCoverByIsbn', () => {
  it('builds the standard Google content URL', () => {
    expect(googleCoverByIsbn('9780321765723')).toBe(
      'https://books.google.com/books/content?vid=ISBN9780321765723&printsec=frontcover&img=1&zoom=1',
    );
  });
});

describe('resultToBookFields', () => {
  it('maps every supported provider field to its BookInput counterpart', () => {
    const fields = resultToBookFields({
      title: 'T',
      authors: ['a'],
      publisher: 'P',
      publishedDate: '2020',
      description: 'desc',
      pageCount: 100,
      categories: ['Fantasy', 'Action'],
      language: 'en',
      isbn: '9781234567890',
      thumbnail: 'https://x/y.png',
      source: 'Google Books',
    });
    expect(fields).toMatchObject({
      title: 'T',
      isbn: '9781234567890',
      publisher: 'P',
      datePublished: '2020',
      description: 'desc',
      pages: 100,
      genre: 'Fantasy',
      language: 'en',
      coverUrl: 'https://x/y.png',
    });
  });

  it('leaves undefined for unset fields', () => {
    const fields = resultToBookFields({ title: 'T', authors: [], source: 'OpenLibrary' });
    expect(fields.genre).toBeUndefined();
    expect(fields.coverUrl).toBeUndefined();
  });
});

describe('lookupBooks — short-circuits', () => {
  it('returns empty + source="none" for blank input', async () => {
    const res = await lookupBooks('   ');
    expect(res).toEqual({ results: [], source: 'none' });
  });
});

describe('lookupBooks — ISBN path via Google Feeds', () => {
  it('returns mapped results when feeds wins', async () => {
    setFetch((url) => {
      if (url.startsWith('https://books.google.com/books/feeds/volumes')) {
        return {
          ok: true,
          json: () =>
            Promise.resolve({
              feed: {
                entry: [
                  {
                    title: { $t: 'Test Title' },
                    'dc$creator': [{ $t: 'A1' }, { $t: 'A2' }],
                    'dc$publisher': [{ $t: 'Pub' }],
                    'dc$date': [{ $t: '2020' }],
                    'dc$description': [{ $t: 'desc' }],
                    'dc$format': [{ $t: '423 pages' }],
                    'dc$subject': [{ $t: 'Fantasy' }, { $t: 'Action' }],
                    'dc$language': [{ $t: 'en' }],
                    'dc$identifier': [{ $t: 'ISBN:9780123456789' }, { $t: 'OTHER:zzz' }],
                    link: [{ rel: 'http://schemas.google.com/books/2008/thumbnail', href: 'http://covers/x.jpg' }],
                  },
                  { title: undefined }, // mapper drops this
                ],
              },
            }),
        };
      }
      return { ok: false, status: 500, json: () => Promise.resolve({}) };
    });

    const res = await lookupBooks('9780123456789');
    expect(res.source).toBe('google-feeds');
    expect(res.results).toHaveLength(1);
    expect(res.results[0]).toMatchObject({
      title: 'Test Title',
      authors: ['A1', 'A2'],
      isbn: '9780123456789',
      pageCount: 423,
      thumbnail: 'https://covers/x.jpg',
      categories: ['Fantasy'],
    });
  });

  it('throws Google Feeds HTTP error → falls back to v1', async () => {
    setFetch((url) => {
      if (url.startsWith('https://books.google.com/books/feeds/volumes')) {
        return { ok: false, status: 500, json: () => Promise.resolve({}) };
      }
      if (url.startsWith('https://www.googleapis.com/books/v1/volumes')) {
        return {
          ok: true,
          json: () =>
            Promise.resolve({
              items: [
                {
                  volumeInfo: {
                    title: 'From v1',
                    subtitle: 'A Subtitle',
                    authors: ['x'],
                    publisher: 'Px',
                    publishedDate: '1999',
                    description: 'd',
                    pageCount: 1,
                    categories: ['c'],
                    language: 'en',
                    industryIdentifiers: [
                      { type: 'ISBN_13', identifier: '9780111111111' },
                    ],
                    imageLinks: { thumbnail: 'http://i/i.jpg' },
                  },
                },
                { volumeInfo: {} },
              ],
            }),
        };
      }
      return { ok: false, status: 500, json: () => Promise.resolve({}) };
    });

    const res = await lookupBooks('9780321765723');
    expect(res.source).toBe('google-v1');
    expect(res.results[0].title).toBe('From v1: A Subtitle');
    expect(res.results[0].isbn).toBe('9780111111111');
  });

  it('falls back to ISBN_10 when ISBN_13 is missing', async () => {
    setFetch((url) => {
      if (url.startsWith('https://books.google.com/books/feeds/volumes')) {
        return { ok: false, status: 500, json: () => Promise.resolve({}) };
      }
      if (url.startsWith('https://www.googleapis.com/books/v1/volumes')) {
        return {
          ok: true,
          json: () =>
            Promise.resolve({
              items: [
                {
                  volumeInfo: {
                    title: 'X',
                    industryIdentifiers: [{ type: 'ISBN_10', identifier: '0123456789' }],
                  },
                },
              ],
            }),
        };
      }
      return { ok: false, status: 500, json: () => Promise.resolve({}) };
    });
    const res = await lookupBooks('1234567890');
    expect(res.results[0].isbn).toBe('0123456789');
  });

  it('treats Google v1 429 as QuotaError and falls through to OpenLibrary, attaches notice', async () => {
    setFetch((url) => {
      if (url.startsWith('https://books.google.com/books/feeds/volumes')) {
        return { ok: false, status: 500, json: () => Promise.resolve({}) };
      }
      if (url.startsWith('https://www.googleapis.com/books/v1/volumes')) {
        return { ok: false, status: 429, json: () => Promise.resolve({}) };
      }
      if (url.startsWith('https://openlibrary.org/api/books')) {
        return {
          ok: true,
          json: () =>
            Promise.resolve({
              'ISBN:9780321765723': {
                title: 'OL Title',
                subtitle: 'sub',
                authors: [{ name: 'auth' }],
                publishers: [{ name: 'Pub' }],
                publish_date: '2020',
                number_of_pages: 50,
                subjects: [{ name: 'subj' }],
                cover: { medium: 'http://c/m.jpg' },
              },
            }),
        };
      }
      return { ok: false, status: 500, json: () => Promise.resolve({}) };
    });

    const res = await lookupBooks('978-0-321-76572-3');
    expect(res.source).toBe('openlibrary');
    expect(res.results[0].title).toBe('OL Title: sub');
    expect(res.notice).toContain('quota');
  });

  it('returns empty source=none when every provider yields nothing', async () => {
    setFetch(() => ({
      ok: true,
      json: () => Promise.resolve({}), // no entries / items / records
    }));
    const res = await lookupBooks('9780000000000');
    expect(res).toMatchObject({ results: [], source: 'none' });
  });

  it('forwards quota notice even when nothing found at the tail', async () => {
    setFetch((url) => {
      if (url.startsWith('https://books.google.com/books/feeds/volumes')) {
        return { ok: false, status: 500, json: () => Promise.resolve({}) };
      }
      if (url.startsWith('https://www.googleapis.com/books/v1/volumes')) {
        return { ok: false, status: 429, json: () => Promise.resolve({}) };
      }
      // OpenLibrary returns no data
      return { ok: true, json: () => Promise.resolve({}) };
    });
    const res = await lookupBooks('9780000000000');
    expect(res.source).toBe('none');
    expect(res.notice).toContain('quota');
  });
});

describe('lookupBooks — text path via OpenLibrary search', () => {
  it('returns mapped docs when only OpenLibrary answers', async () => {
    setFetch((url) => {
      // Both Google paths return empty
      if (url.startsWith('https://books.google.com/books/feeds/volumes')) {
        return { ok: true, json: () => Promise.resolve({ feed: { entry: [] } }) };
      }
      if (url.startsWith('https://www.googleapis.com/books/v1/volumes')) {
        return { ok: true, json: () => Promise.resolve({ items: [] }) };
      }
      // OpenLibrary search
      if (url.startsWith('https://openlibrary.org/search.json')) {
        return {
          ok: true,
          json: () =>
            Promise.resolve({
              docs: [
                {
                  title: 'Dune',
                  author_name: ['Frank Herbert'],
                  publisher: ['Pub'],
                  first_publish_year: 1965,
                  number_of_pages_median: 412,
                  subject: ['Sci-Fi'],
                  language: ['eng'],
                  isbn: ['9780441172719'],
                  cover_i: 1234,
                },
                { title: undefined }, // dropped
                { title: 'NoCover', cover_i: 0 }, // no thumbnail
              ],
            }),
        };
      }
      return { ok: false, status: 500, json: () => Promise.resolve({}) };
    });
    const res = await lookupBooks('Dune');
    expect(res.source).toBe('openlibrary');
    expect(res.results[0].title).toBe('Dune');
    expect(res.results[0].thumbnail).toContain('1234-M.jpg');
    // Cover fallback applied to NoCover via googleCoverByIsbn? No — no ISBN, so thumb stays undefined.
    const noCover = res.results.find((r) => r.title === 'NoCover');
    expect(noCover?.thumbnail).toBeUndefined();
  });

  it('returns [] when OpenLibrary HTTP non-ok and others empty', async () => {
    setFetch((url) => {
      if (url.startsWith('https://openlibrary.org/api/books')) {
        return { ok: false, status: 500, json: () => Promise.resolve({}) };
      }
      if (url.startsWith('https://openlibrary.org/search.json')) {
        return { ok: false, status: 500, json: () => Promise.resolve({}) };
      }
      return { ok: true, json: () => Promise.resolve({}) };
    });
    const res = await lookupBooks('nothingxxx');
    expect(res.source).toBe('none');
  });

  it('OpenLibrary returns [] when ISBN record is missing', async () => {
    setFetch((url) => {
      if (url.startsWith('https://books.google.com/books/feeds/volumes')) {
        return { ok: false, status: 500, json: () => Promise.resolve({}) };
      }
      if (url.startsWith('https://www.googleapis.com/books/v1/volumes')) {
        return { ok: false, status: 500, json: () => Promise.resolve({}) };
      }
      if (url.startsWith('https://openlibrary.org/api/books')) {
        return { ok: true, json: () => Promise.resolve({}) }; // empty payload
      }
      return { ok: false, status: 500, json: () => Promise.resolve({}) };
    });
    const res = await lookupBooks('9780321765723');
    expect(res.results).toEqual([]);
  });

  it('cover fallback fills in google content URL when thumbnail missing but ISBN present', async () => {
    setFetch((url) => {
      if (url.startsWith('https://books.google.com/books/feeds/volumes')) {
        return {
          ok: true,
          json: () =>
            Promise.resolve({
              feed: {
                entry: [
                  {
                    title: { $t: 'Has ISBN no cover' },
                    'dc$identifier': [{ $t: 'ISBN:9780111222333' }],
                  },
                ],
              },
            }),
        };
      }
      return { ok: false, status: 500, json: () => Promise.resolve({}) };
    });
    const res = await lookupBooks('9780111222333');
    expect(res.results[0].thumbnail).toContain('books.google.com/books/content');
  });
});
