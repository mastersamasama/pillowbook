// `authorsOf` is the one pure helper in hooks.ts that doesn't depend on React.
import { authorsOf } from '../hooks';
import { type Author, type Book } from '../types';

function mkAuthor(id: string, family: string): Author {
  return { id, family, given: '' };
}
function mkBook(id: string, authorIds: string[]): Book {
  return {
    id,
    uuid: 'u',
    title: 't',
    rating: 0,
    read: false,
    signed: false,
    authorIds,
    series: [],
    bookshelfIds: [],
    dateAdded: 'd',
    lastUpdate: 'd',
  };
}

describe('authorsOf', () => {
  const a = mkAuthor('a', 'A');
  const b = mkAuthor('b', 'B');

  it('returns matching authors in order', () => {
    const book = mkBook('x', ['a', 'b']);
    expect(authorsOf(book, [a, b])).toEqual([a, b]);
  });

  it('skips ids missing from the master list', () => {
    const book = mkBook('x', ['a', 'missing', 'b']);
    expect(authorsOf(book, [a, b])).toEqual([a, b]);
  });

  it('returns empty when the book has no authors', () => {
    expect(authorsOf(mkBook('x', []), [a])).toEqual([]);
  });
});
