import { type Database } from '@/db/types';

import { isLegacyCsv, mergeLegacyCsv } from '../legacyCsv';

function emptyDb(): Database {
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
      defaultGroup: 'author_series',
      cardPreset: 'detailed',
      cardFields: { cover: true, authors: true, series: true, meta: true, rating: true, read: true, shelves: true },
      collapsedAuthors: [],
      collapsedSeries: [],
      lockedShelfIds: [],
    },
  };
}

const HEADER =
  '"_id","author_details","title","isbn","publisher","date_published","rating","bookshelf_id","bookshelf","read","series_details","pages","notes","list_price","anthology","location","read_start","read_end","format","signed","loaned_to","anthology_titles","description","genre","language","date_added","last_update_date","book_uuid",';

const SAMPLE_ROW =
  '"1","Tolkien, J. R. R.|","The Hobbit","9780261103573","HarperCollins","1937-09-21","5","1,","Fiction,Fantasy,","1","The Hobbit (1)|01","310","","","0","","","","Paperback","0","","","A burglar.","Fantasy","en","2020-01-01 00:00:00","2020-01-02 00:00:00","uuid-hobbit-1",';

const ROW_NO_AUTHOR =
  '"2","","Untitled Notebook","","","","0","","","0","","","","","0","","","","","0","","","","","","2020-02-01","2020-02-01","uuid-2",';

const ROW_MULTILINE_DESC =
  '"3","Adams, Douglas|","Hitchhiker","9780345391803","Del Rey","1979","4","2,","Sci-Fi,","0","Hitchhiker\'s Guide (1)|1","224","","","0","","","","Paperback","0","","","Funny<br />\nmulti-line","Comedy","en","2021","2021","uuid-hh-1",';

describe('isLegacyCsv', () => {
  it('recognises the legacy 28-col header', () => {
    expect(isLegacyCsv(HEADER + '\n')).toBe(true);
  });

  it('rejects JSON', () => {
    expect(isLegacyCsv('{ "books": [] }')).toBe(false);
  });

  it('rejects unrelated CSV', () => {
    expect(isLegacyCsv('"name","email"\n"a","b"\n')).toBe(false);
  });

  it('tolerates a leading BOM', () => {
    expect(isLegacyCsv('﻿' + HEADER + '\n')).toBe(true);
  });
});

describe('mergeLegacyCsv', () => {
  it('returns the current db unchanged for an empty body', () => {
    const cur = emptyDb();
    const res = mergeLegacyCsv(HEADER + '\n', cur);
    expect(res.added).toEqual({ books: 0, authors: 0, series: 0, bookshelves: 0 });
    expect(res.next).toBe(cur);
  });

  it('imports one row, creating an author, a series, and two shelves', () => {
    const cur = emptyDb();
    const res = mergeLegacyCsv(HEADER + '\n' + SAMPLE_ROW + '\n', cur);
    expect(res.added.books).toBe(1);
    expect(res.added.authors).toBe(1);
    expect(res.added.series).toBe(1);
    expect(res.added.bookshelves).toBe(2);
    const book = res.next.books[0];
    expect(book.title).toBe('The Hobbit');
    expect(book.isbn).toBe('9780261103573');
    expect(book.rating).toBe(5);
    expect(book.read).toBe(true);
    expect(book.pages).toBe(310);
    expect(book.authorIds).toHaveLength(1);
    expect(book.series).toEqual([{ seriesId: res.next.series[0].id, num: '1' }]);
    expect(book.bookshelfIds).toHaveLength(2);
    expect(res.next.bookshelves.map((b) => b.name).sort()).toEqual(['Fantasy', 'Fiction']);
    const author = res.next.authors[0];
    expect(author.family).toBe('Tolkien');
    expect(author.given).toBe('J. R. R.');
  });

  it('reuses an existing author by case-insensitive name match', () => {
    const cur = emptyDb();
    cur.authors.push({ id: 'pre-a', family: 'Tolkien', given: 'J. R. R.' });
    const res = mergeLegacyCsv(HEADER + '\n' + SAMPLE_ROW + '\n', cur);
    expect(res.added.authors).toBe(0);
    expect(res.next.books[0].authorIds).toEqual(['pre-a']);
  });

  it('reuses an existing shelf by name match', () => {
    const cur = emptyDb();
    cur.bookshelves.push({ id: 'pre-bs', name: 'Fiction' });
    const res = mergeLegacyCsv(HEADER + '\n' + SAMPLE_ROW + '\n', cur);
    expect(res.added.bookshelves).toBe(1);
    expect(res.next.books[0].bookshelfIds).toContain('pre-bs');
  });

  it('skips rows with empty title', () => {
    const blankTitle =
      '"4","","","9780000000000","","","0","","","0","","","","","0","","","","","0","","","","","","","","uuid-blank",';
    const res = mergeLegacyCsv(HEADER + '\n' + blankTitle + '\n', emptyDb());
    expect(res.added.books).toBe(0);
  });

  it('handles missing author/series/shelf cleanly', () => {
    const res = mergeLegacyCsv(HEADER + '\n' + ROW_NO_AUTHOR + '\n', emptyDb());
    expect(res.added.books).toBe(1);
    expect(res.next.books[0].authorIds).toEqual([]);
    expect(res.next.books[0].series).toEqual([]);
    expect(res.next.books[0].bookshelfIds).toEqual([]);
  });

  it('preserves embedded newlines in description via quoted-field parsing', () => {
    const res = mergeLegacyCsv(HEADER + '\n' + ROW_MULTILINE_DESC + '\n', emptyDb());
    expect(res.next.books[0].description).toContain('multi-line');
  });

  it('skips a row whose book_uuid already exists (idempotent re-import)', () => {
    const cur = emptyDb();
    cur.books.push({
      id: 'b-pre',
      uuid: 'uuid-hobbit-1',
      title: 'Old Hobbit',
      rating: 0,
      read: false,
      signed: false,
      authorIds: [],
      series: [],
      bookshelfIds: [],
      dateAdded: 'x',
      lastUpdate: 'x',
    });
    const res = mergeLegacyCsv(HEADER + '\n' + SAMPLE_ROW + '\n', cur);
    expect(res.added.books).toBe(0);
    expect(res.next.books).toHaveLength(1);
    expect(res.next.books[0].title).toBe('Old Hobbit');
  });

  it('returns current db when header is missing the `title` column', () => {
    const bogusHeader = '"_id","author_details","isbn",';
    const cur = emptyDb();
    const res = mergeLegacyCsv(bogusHeader + '\n"1","x","y",\n', cur);
    expect(res.next).toBe(cur);
  });

  it('clamps an out-of-range rating', () => {
    const overRating = SAMPLE_ROW.replace('"5"', '"99"');
    const res = mergeLegacyCsv(HEADER + '\n' + overRating + '\n', emptyDb());
    expect(res.next.books[0].rating).toBe(5);
  });

  it('parses series_details with a separately-encoded num when name has no parens', () => {
    const noParens =
      '"5","Asimov, Isaac|","Foundation","9780553293357","","1951","4","1,","Sci-Fi,","0","Foundation|3","255","","","0","","","","","0","","","","","","","","uuid-f1",';
    const res = mergeLegacyCsv(HEADER + '\n' + noParens + '\n', emptyDb());
    expect(res.next.books[0].series).toEqual([{ seriesId: res.next.series[0].id, num: '3' }]);
  });
});
