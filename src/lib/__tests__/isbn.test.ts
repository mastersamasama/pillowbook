import { isIsbn13, normalizeIsbn } from '../isbn';

describe('normalizeIsbn', () => {
  it('strips separators and whitespace', () => {
    expect(normalizeIsbn('978-986-473-040-7')).toBe('9789864730407');
    expect(normalizeIsbn(' 978 986 473 040 7 ')).toBe('9789864730407');
  });

  it('uppercases trailing X', () => {
    expect(normalizeIsbn('048665088x')).toBe('048665088X');
  });

  it('handles null and undefined gracefully', () => {
    expect(normalizeIsbn(undefined)).toBe('');
    expect(normalizeIsbn(null)).toBe('');
    expect(normalizeIsbn('')).toBe('');
  });
});

describe('isIsbn13', () => {
  it('accepts 978/979 prefixes', () => {
    expect(isIsbn13('9780321765723')).toBe(true);
    expect(isIsbn13('9791234567890')).toBe(true);
  });

  it('accepts ISBN-13 with separators', () => {
    expect(isIsbn13('978-0321-76572-3')).toBe(true);
  });

  it('rejects ISBN-10', () => {
    expect(isIsbn13('048665088X')).toBe(false);
  });

  it('rejects EAN-5 (price code), UPC, non-book EAN-13', () => {
    expect(isIsbn13('12345')).toBe(false);
    expect(isIsbn13('012345678905')).toBe(false);
    expect(isIsbn13('1234567890123')).toBe(false);
  });

  it('rejects empty / nonsense', () => {
    expect(isIsbn13('')).toBe(false);
    expect(isIsbn13('abc')).toBe(false);
  });
});
