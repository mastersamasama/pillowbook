// Input validation schemas — Valibot-backed. All `message` args are i18n keys (D-006);
// the hook layer translates via `t()`. See .kiro/specs/input-validator/design.md.

import { check, minLength, pipe, string, transform, union } from 'valibot';

import { isIsbn13, normalizeIsbn } from '@/lib/isbn';

/**
 * 13-digit EAN. Accepts dashes / whitespace in input; output is the pure 13-digit string.
 * The Bookland prefix check (978/979) lives in `isIsbn13` so we never duplicate logic.
 */
export const isbn13Schema = pipe(
  string('validation.isbn.invalid'),
  transform((s: string) => normalizeIsbn(s)),
  check((v: string) => isIsbn13(v), 'validation.isbn.invalid'),
);

/**
 * 10-digit ISBN (legacy). Output: normalized 10-digit string with trailing X uppercased
 * (uppercasing is handled by `normalizeIsbn`).
 */
export const isbn10Schema = pipe(
  string('validation.isbn.invalid'),
  transform((s: string) => normalizeIsbn(s)),
  check((v: string) => /^\d{9}[\dX]$/.test(v), 'validation.isbn.invalid'),
);

/**
 * Either ISBN-13 or ISBN-10. Use when the caller is happy with either format.
 */
export const isbnAnySchema = union([isbn13Schema, isbn10Schema], 'validation.isbn.invalid');

/**
 * Free-text search query. Trims whitespace, then requires at least `minLength` characters
 * (default 2). Output: trimmed string.
 */
export const searchQuerySchema = pipe(
  string('validation.string.required'),
  transform((v) => v.trim()),
  minLength(2, 'validation.lookupQuery.tooShort'),
);

/**
 * Lookup-screen entry point: ISBN-13 OR ISBN-10 OR free text ≥ 2 chars.
 *
 * Order matters (D-003) — Valibot's `union` returns the FALLBACK message when all members
 * fail. We keep `searchQuerySchema` LAST and pair the union with the user-friendly
 * `validation.lookupQuery.tooShort` so bad input ("a", "  ") surfaces "Enter an ISBN or
 * at least 2 characters" rather than the misleading "must be 13 digits".
 */
export const lookupQuerySchema = union(
  [isbn13Schema, isbn10Schema, searchQuerySchema],
  'validation.lookupQuery.tooShort',
);

/**
 * http/https URL. Output: the input string verbatim (no normalization — caller decides
 * whether to use the original or a re-stringified `URL().href`).
 */
export const urlSchema = pipe(
  string('validation.url.invalid'),
  check((v: string) => {
    try {
      const u = new URL(v);
      return u.protocol === 'http:' || u.protocol === 'https:';
    } catch {
      return false;
    }
  }, 'validation.url.invalid'),
);
