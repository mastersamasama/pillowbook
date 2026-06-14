import { safeParse } from 'valibot';

import {
  isbn10Schema,
  isbn13Schema,
  isbnAnySchema,
  lookupQuerySchema,
  searchQuerySchema,
  urlSchema,
} from '../schemas';

describe('isbn13Schema', () => {
  it('accepts a pure 13-digit ISBN', () => {
    const r = safeParse(isbn13Schema, '9780131103627');
    expect(r.success).toBe(true);
    if (r.success) expect(r.output).toBe('9780131103627');
  });

  it('accepts and normalizes a dashed ISBN', () => {
    const r = safeParse(isbn13Schema, '978-0-13-110362-7');
    expect(r.success).toBe(true);
    if (r.success) expect(r.output).toBe('9780131103627');
  });

  it('accepts and normalizes a whitespace-padded ISBN', () => {
    const r = safeParse(isbn13Schema, '  9780131103627  ');
    expect(r.success).toBe(true);
    if (r.success) expect(r.output).toBe('9780131103627');
  });

  it('rejects a 10-digit ISBN', () => {
    const r = safeParse(isbn13Schema, '0131103628');
    expect(r.success).toBe(false);
  });

  it('rejects garbage text', () => {
    const r = safeParse(isbn13Schema, 'garbage');
    expect(r.success).toBe(false);
  });

  it('rejects non-strings', () => {
    const r = safeParse(isbn13Schema, null);
    expect(r.success).toBe(false);
  });

  it('rejects whitespace-only input', () => {
    const r = safeParse(isbn13Schema, '   ');
    expect(r.success).toBe(false);
  });

  it('rejects ISBN-13 with wrong Bookland prefix', () => {
    // 977 is ISSN territory, not ISBN — must be rejected even though length is 13.
    const r = safeParse(isbn13Schema, '9770131103627');
    expect(r.success).toBe(false);
  });

  it('exposes i18n key in the issue message', () => {
    const r = safeParse(isbn13Schema, 'garbage');
    expect(r.success).toBe(false);
    if (!r.success) expect(r.issues[0].message).toBe('validation.isbn.invalid');
  });
});

describe('isbn10Schema', () => {
  it('accepts a pure 10-digit ISBN', () => {
    const r = safeParse(isbn10Schema, '013110362X');
    expect(r.success).toBe(true);
    if (r.success) expect(r.output).toBe('013110362X');
  });

  it('uppercases a trailing lowercase x', () => {
    const r = safeParse(isbn10Schema, '013110362x');
    expect(r.success).toBe(true);
    if (r.success) expect(r.output).toBe('013110362X');
  });

  it('accepts dashed 10-digit ISBN', () => {
    const r = safeParse(isbn10Schema, '0-13-110362-X');
    expect(r.success).toBe(true);
    if (r.success) expect(r.output).toBe('013110362X');
  });

  it('rejects a 13-digit ISBN', () => {
    const r = safeParse(isbn10Schema, '9780131103627');
    expect(r.success).toBe(false);
  });

  it('rejects non-strings', () => {
    const r = safeParse(isbn10Schema, 12345);
    expect(r.success).toBe(false);
  });
});

describe('isbnAnySchema', () => {
  it('accepts ISBN-13', () => {
    const r = safeParse(isbnAnySchema, '9780131103627');
    expect(r.success).toBe(true);
    if (r.success) expect(r.output).toBe('9780131103627');
  });

  it('accepts ISBN-10', () => {
    const r = safeParse(isbnAnySchema, '013110362X');
    expect(r.success).toBe(true);
    if (r.success) expect(r.output).toBe('013110362X');
  });

  it('rejects garbage', () => {
    const r = safeParse(isbnAnySchema, 'not-an-isbn');
    expect(r.success).toBe(false);
  });
});

describe('searchQuerySchema', () => {
  it('accepts text ≥ 2 chars', () => {
    const r = safeParse(searchQuerySchema, 'hi');
    expect(r.success).toBe(true);
    if (r.success) expect(r.output).toBe('hi');
  });

  it('trims surrounding whitespace before length check', () => {
    const r = safeParse(searchQuerySchema, '  hello  ');
    expect(r.success).toBe(true);
    if (r.success) expect(r.output).toBe('hello');
  });

  it('rejects single-char input', () => {
    const r = safeParse(searchQuerySchema, 'h');
    expect(r.success).toBe(false);
  });

  it('rejects whitespace-only input', () => {
    const r = safeParse(searchQuerySchema, '   ');
    expect(r.success).toBe(false);
  });

  it('rejects empty string', () => {
    const r = safeParse(searchQuerySchema, '');
    expect(r.success).toBe(false);
  });

  it('rejects non-strings', () => {
    const r = safeParse(searchQuerySchema, undefined);
    expect(r.success).toBe(false);
  });
});

describe('lookupQuerySchema', () => {
  it('accepts ISBN-13 and outputs the normalized digits', () => {
    const r = safeParse(lookupQuerySchema, '978-0-13-110362-7');
    expect(r.success).toBe(true);
    if (r.success) expect(r.output).toBe('9780131103627');
  });

  it('accepts ISBN-10 and outputs the normalized digits', () => {
    const r = safeParse(lookupQuerySchema, '013110362X');
    expect(r.success).toBe(true);
    if (r.success) expect(r.output).toBe('013110362X');
  });

  it('accepts free text ≥ 2 chars', () => {
    const r = safeParse(lookupQuerySchema, 'Dune');
    expect(r.success).toBe(true);
    if (r.success) expect(r.output).toBe('Dune');
  });

  it('rejects 1-char input AND surfaces the lookupQuery message (D-003)', () => {
    const r = safeParse(lookupQuerySchema, 'a');
    expect(r.success).toBe(false);
    if (!r.success) {
      // The union fallback message — NOT 'validation.isbn.invalid'. This guards D-003.
      expect(r.issues[0].message).toBe('validation.lookupQuery.tooShort');
    }
  });

  it('rejects whitespace-only input with the lookupQuery message (D-003)', () => {
    const r = safeParse(lookupQuerySchema, '   ');
    expect(r.success).toBe(false);
    if (!r.success) expect(r.issues[0].message).toBe('validation.lookupQuery.tooShort');
  });

  it('rejects empty string', () => {
    const r = safeParse(lookupQuerySchema, '');
    expect(r.success).toBe(false);
  });
});

describe('urlSchema', () => {
  it('accepts an http URL', () => {
    const r = safeParse(urlSchema, 'http://example.com');
    expect(r.success).toBe(true);
  });

  it('accepts an https URL', () => {
    const r = safeParse(urlSchema, 'https://example.com/path?q=1');
    expect(r.success).toBe(true);
  });

  it('rejects a non-http scheme', () => {
    const r = safeParse(urlSchema, 'ftp://example.com');
    expect(r.success).toBe(false);
  });

  it('rejects a malformed URL', () => {
    const r = safeParse(urlSchema, 'not-a-url');
    expect(r.success).toBe(false);
  });

  it('rejects non-strings', () => {
    const r = safeParse(urlSchema, 42);
    expect(r.success).toBe(false);
  });
});
