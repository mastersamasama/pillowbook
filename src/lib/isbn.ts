// ISBN helpers shared by dedupe (store.findBookByIsbn) and scan validation (Scanner.native).

/** Strip separators/whitespace and uppercase the trailing X, for stable comparison. */
export function normalizeIsbn(s: string | undefined | null): string {
  return (s ?? '').replace(/[^0-9Xx]/g, '').toUpperCase();
}

/** A 13-digit book EAN (ISBN-13 starts with the 978/979 Bookland prefixes). */
export function isIsbn13(code: string): boolean {
  return /^97[89][0-9]{10}$/.test(normalizeIsbn(code));
}
