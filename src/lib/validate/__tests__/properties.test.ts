// Property-style checks for the validator: idempotence, normalization, D-003 fallback
// order, and zero side-effects. Hand-rolled cases (no fast-check dependency).

import { safeParse } from 'valibot';

import { isbn13Schema, lookupQuerySchema } from '../schemas';

describe('validator properties', () => {
  it('safeParse is idempotent for isbn13Schema over a sample of inputs', () => {
    const samples = [
      '9780131103627',
      '978-0-13-110362-7',
      '  9780131103627 ',
      '9780131103626', // invalid checksum-shape but still 978-prefixed 13 digits — still pass per isIsbn13
      'garbage',
      '',
      '   ',
      '12345',
      '9780131103627extra',
      'a',
      null,
      undefined,
      42,
      {},
    ];
    for (const s of samples) {
      const r1 = safeParse(isbn13Schema, s);
      const r2 = safeParse(isbn13Schema, s);
      expect(r2).toEqual(r1);
    }
  });

  it('safeParse is idempotent for lookupQuerySchema', () => {
    const samples = ['9780131103627', 'Dune', 'a', '', '  hello  ', 'fr-FR', '013110362X'];
    for (const s of samples) {
      const r1 = safeParse(lookupQuerySchema, s);
      const r2 = safeParse(lookupQuerySchema, s);
      expect(r2).toEqual(r1);
    }
  });

  it('normalizes equivalent ISBN-13 representations to the same output', () => {
    const variants = [
      '9780131103627',
      '978-0-13-110362-7',
      ' 9780131103627 ',
      '978 0 13 110362 7',
      '978-0131103627',
    ];
    const outputs = variants.map((v) => {
      const r = safeParse(isbn13Schema, v);
      return r.success ? r.output : null;
    });
    expect(outputs).toEqual(new Array(variants.length).fill('9780131103627'));
  });

  it('D-003 — lookupQuerySchema bad input surfaces the fallback message, not isbn13’s', () => {
    const cases = ['a', '', '   ', '_', ' \t '];
    for (const c of cases) {
      const r = safeParse(lookupQuerySchema, c);
      expect(r.success).toBe(false);
      if (!r.success) expect(r.issues[0].message).toBe('validation.lookupQuery.tooShort');
    }
  });

  it('safeParse never calls fetch (validator is pure)', () => {
    const originalFetch = globalThis.fetch;
    const spy = jest.fn(() => Promise.reject(new Error('should not be called')));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).fetch = spy;
    try {
      for (let i = 0; i < 100; i++) {
        safeParse(isbn13Schema, `random-${i}`);
        safeParse(lookupQuerySchema, `random-${i}`);
      }
      expect(spy).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
