import { rangeBetween } from '../selection';

const ids = ['a', 'b', 'c', 'd', 'e'];

describe('rangeBetween', () => {
  it('returns the inclusive span regardless of argument order', () => {
    expect(rangeBetween(ids, 'b', 'd')).toEqual(['b', 'c', 'd']);
    expect(rangeBetween(ids, 'd', 'b')).toEqual(['b', 'c', 'd']);
  });

  it('a single-point range (same anchor and target) returns just that id', () => {
    expect(rangeBetween(ids, 'c', 'c')).toEqual(['c']);
  });

  it('spans the whole list from first to last', () => {
    expect(rangeBetween(ids, 'a', 'e')).toEqual(ids);
  });

  it('returns empty when either endpoint is not in the list', () => {
    expect(rangeBetween(ids, 'a', 'z')).toEqual([]);
    expect(rangeBetween(ids, 'z', 'a')).toEqual([]);
    expect(rangeBetween([], 'a', 'b')).toEqual([]);
  });
});
