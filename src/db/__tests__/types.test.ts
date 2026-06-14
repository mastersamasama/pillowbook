import { authorName, parseAuthor } from '../types';

describe('authorName', () => {
  it('joins given + family with a space', () => {
    expect(authorName({ id: 'x', family: 'Tolkien', given: 'J.R.R.' })).toBe('J.R.R. Tolkien');
  });

  it('returns family alone when given is blank', () => {
    expect(authorName({ id: 'x', family: 'Sappho', given: '' })).toBe('Sappho');
  });

  it('returns given alone when family is blank', () => {
    expect(authorName({ id: 'x', family: '', given: 'Mononymous' })).toBe('Mononymous');
  });

  it('handles whitespace-only fields', () => {
    expect(authorName({ id: 'x', family: '   ', given: '   ' })).toBe('');
  });
});

describe('parseAuthor', () => {
  it('splits on whitespace, putting last word into family', () => {
    expect(parseAuthor('J. R. R. Tolkien')).toEqual({ given: 'J. R. R.', family: 'Tolkien' });
  });

  it('handles single-word input as family-only', () => {
    expect(parseAuthor('Sappho')).toEqual({ given: '', family: 'Sappho' });
  });

  it('returns empty/empty for blank input', () => {
    expect(parseAuthor('   ')).toEqual({ given: '', family: '' });
  });

  it('handles trailing whitespace', () => {
    expect(parseAuthor('Plato  ')).toEqual({ given: '', family: 'Plato' });
  });
});
