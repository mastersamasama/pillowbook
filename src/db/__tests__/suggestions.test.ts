import { buildSuggestionPools, scopedPools } from '@/db/suggestions';
import { type Database } from '@/db/types';

function db(over: Partial<Database>): Database {
  return {
    version: 1,
    books: [],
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
    ...over,
  };
}

function book(id: string, over: Record<string, unknown> = {}) {
  return {
    id,
    uuid: id,
    title: `T-${id}`,
    rating: 0,
    read: false,
    signed: false,
    authorIds: [],
    series: [],
    bookshelfIds: [],
    dateAdded: 'd',
    lastUpdate: 'd',
    ...over,
  } as Database['books'][number];
}

describe('buildSuggestionPools', () => {
  it('ranks authors by usage count, not insertion order', () => {
    const d = db({
      authors: [
        { id: 'a1', family: 'Rare', given: 'R' },
        { id: 'a2', family: 'Común', given: 'C' },
      ],
      books: [
        book('b1', { authorIds: ['a2'] }),
        book('b2', { authorIds: ['a2'] }),
        book('b3', { authorIds: ['a1'] }),
      ],
    });
    const pools = buildSuggestionPools(d);
    expect(pools.authors[0]).toContain('Común');
    expect(pools.authors[1]).toContain('Rare');
  });

  it('frequency-ranks free-text fields and drops blanks', () => {
    const d = db({
      books: [
        book('b1', { genre: 'Fantasy' }),
        book('b2', { genre: 'Fantasy' }),
        book('b3', { genre: 'Sci-Fi' }),
        book('b4', { genre: '  ' }),
        book('b5', {}),
      ],
    });
    const pools = buildSuggestionPools(d);
    expect(pools.genres).toEqual(['Fantasy', 'Sci-Fi']);
  });

  it('series ranked by book count; titles pool mirrors books', () => {
    const d = db({
      series: [
        { id: 's1', name: 'Lonely' },
        { id: 's2', name: 'Popular' },
      ],
      books: [
        book('b1', { series: [{ seriesId: 's2' }] }),
        book('b2', { series: [{ seriesId: 's2' }] }),
        book('b3', { series: [{ seriesId: 's1' }] }),
      ],
    });
    const pools = buildSuggestionPools(d);
    expect(pools.series).toEqual(['Popular', 'Lonely']);
    expect(pools.titles).toEqual(['T-b1', 'T-b2', 'T-b3']);
  });
});

describe('scopedPools', () => {
  const base = (d: Parameters<typeof buildSuggestionPools>[0]) => buildSuggestionPools(d);

  const d = db({
    authors: [
      { id: 'a1', family: 'Adams', given: 'Douglas' },
      { id: 'a2', family: 'Tolkien', given: 'J.R.R.' },
    ],
    series: [
      { id: 's1', name: 'Hitchhiker' },
      { id: 's2', name: 'LotR' },
    ],
    books: [
      book('b1', { authorIds: ['a1'], series: [{ seriesId: 's1' }], publisher: 'Pan', genre: 'Sci-Fi' }),
      book('b2', { authorIds: ['a2'], series: [{ seriesId: 's2' }], publisher: 'Allen', genre: 'Fantasy' }),
      book('b3', { authorIds: ['a2'], series: [{ seriesId: 's2' }], publisher: 'Allen', genre: 'Fantasy' }),
    ],
  });

  it('ranks the given author\'s series/publisher/genre first, global fallback after (deduped)', () => {
    const scoped = scopedPools(d, ['Douglas Adams'], base(d));
    expect(scoped.series).toEqual(['Hitchhiker', 'LotR']);
    expect(scoped.publishers).toEqual(['Pan', 'Allen']);
    expect(scoped.genres).toEqual(['Sci-Fi', 'Fantasy']);
  });

  it('author name match is case-insensitive', () => {
    const scoped = scopedPools(d, ['douglas adams'], base(d));
    expect(scoped.series[0]).toBe('Hitchhiker');
  });

  it('falls back to the global ranking when no author matches', () => {
    const scoped = scopedPools(d, ['Nobody'], base(d));
    expect(scoped.series).toEqual(base(d).series);
    expect(scoped.publishers).toEqual(base(d).publishers);
  });

  it('empty author list returns the global ranking unchanged', () => {
    const scoped = scopedPools(d, [], base(d));
    expect(scoped.genres).toEqual(base(d).genres);
  });
});
