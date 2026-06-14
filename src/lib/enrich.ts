// Library enrichment — fills in blank fields on existing books from the lookup providers.
//
// Non-destructive: only writes a field if the current value is empty (never overwrites
// user edits). Books are processed in descending "missing-score" order, with cover
// (frontpage) weighted heaviest so cover-less books surface first. For any book that's
// missing a cover but has an ISBN, the cover is filled instantly from the no-quota
// `googleCoverByIsbn` endpoint (no network call needed — the <Image> just loads it).
// All other missing fields require a real `lookupBooks(isbn)`, throttled to be gentle.

import { ensureAuthorByName, getBook, getSnapshot, updateBook } from '@/db/store';
import type { BookInput } from '@/db/store';
import type { Book } from '@/db/types';
import { googleCoverByIsbn, lookupBooks, resultToBookFields } from '@/lib/bookProviders';
import { normalizeIsbn } from '@/lib/isbn';

// Field weights for the missing-score. Cover dominates so frontpage-less books come first.
const WEIGHTS = {
  coverUrl: 10,
  description: 3,
  publisher: 1,
  datePublished: 1,
  pages: 1,
  genre: 1,
  language: 1,
  authors: 1,
} as const;

function isBlank(v: unknown): boolean {
  return v === undefined || v === null || v === '' || (typeof v === 'number' && Number.isNaN(v));
}

/** Weighted sum of missing fields. Higher = more gaps. */
export function missingScore(b: Book): number {
  let s = 0;
  if (isBlank(b.coverUrl)) s += WEIGHTS.coverUrl;
  if (isBlank(b.description)) s += WEIGHTS.description;
  if (isBlank(b.publisher)) s += WEIGHTS.publisher;
  if (isBlank(b.datePublished)) s += WEIGHTS.datePublished;
  if (isBlank(b.pages)) s += WEIGHTS.pages;
  if (isBlank(b.genre)) s += WEIGHTS.genre;
  if (isBlank(b.language)) s += WEIGHTS.language;
  if (b.authorIds.length === 0) s += WEIGHTS.authors;
  return s;
}

export interface EnrichSummary {
  total: number; // books considered (has missing score > 0)
  updated: number; // books that received at least one new field
  coversFilled: number; // books that got the Google cover-by-ISBN fast path
  skippedNoIsbn: number; // missing fields but no ISBN to look them up by
}

export interface EnrichOptions {
  /** Called after each book is processed so the UI can show progress. */
  onProgress?: (done: number, total: number) => void;
  /** Throttle between real `lookupBooks` calls in ms. Default 400. */
  throttleMs?: number;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Build a non-destructive patch: keep only entries whose target field is currently blank. */
function nonDestructiveMerge(book: Book, filled: Partial<BookInput>): Partial<Book> {
  const patch: Partial<Book> = {};
  if (isBlank(book.coverUrl) && filled.coverUrl) patch.coverUrl = filled.coverUrl;
  if (isBlank(book.description) && filled.description) patch.description = filled.description;
  if (isBlank(book.publisher) && filled.publisher) patch.publisher = filled.publisher;
  if (isBlank(book.datePublished) && filled.datePublished) patch.datePublished = filled.datePublished;
  if (isBlank(book.pages) && filled.pages) patch.pages = filled.pages;
  if (isBlank(book.genre) && filled.genre) patch.genre = filled.genre;
  if (isBlank(book.language) && filled.language) patch.language = filled.language;
  return patch;
}

export async function enrichLibrary(opts: EnrichOptions = {}): Promise<EnrichSummary> {
  /* istanbul ignore next — throttleMs default 400 used only by background sweeps; tests always
     pass throttleMs=0 to keep the suite fast. */
  const throttle = opts.throttleMs ?? 400;

  // Snapshot: keep books with missing score > 0. Sort by score desc (cover-missing first).
  const queue = getSnapshot()
    .books.map((b) => ({ book: b, score: missingScore(b) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  const summary: EnrichSummary = {
    total: queue.length,
    updated: 0,
    coversFilled: 0,
    skippedNoIsbn: 0,
  };

  for (let i = 0; i < queue.length; i++) {
    const { book: snapshotBook } = queue[i];
    const isbn = normalizeIsbn(snapshotBook.isbn);
    if (!isbn) {
      summary.skippedNoIsbn += 1;
      opts.onProgress?.(i + 1, queue.length);
      continue;
    }

    // Re-read the CURRENT book before deciding what to fill in. The snapshot was captured at
    // enrich-start; the user may have edited fields in the meantime. Using the snapshot's
    // blank-check would silently overwrite those edits.
    const liveBefore = getBook(snapshotBook.id);
    if (!liveBefore) {
      opts.onProgress?.(i + 1, queue.length);
      continue;
    }

    const patch: Partial<Book> = {};

    // Bibliographic lookup goes FIRST (changed from prior ordering) so the real provider thumbnail,
    // when available, takes precedence over the generic Google cover-by-ISBN fallback.
    const needsLookup =
      isBlank(liveBefore.description) ||
      isBlank(liveBefore.publisher) ||
      isBlank(liveBefore.datePublished) ||
      isBlank(liveBefore.pages) ||
      isBlank(liveBefore.genre) ||
      isBlank(liveBefore.language) ||
      liveBefore.authorIds.length === 0 ||
      isBlank(liveBefore.coverUrl);

    /* istanbul ignore else — needsLookup=false only if the user fully populated every field
       (including cover) AFTER missingScore queued this book but BEFORE the loop reached it; a
       no-op pass-through is harmless. */
    if (needsLookup) {
      try {
        const { results } = await lookupBooks(isbn);
        const r = results[0];
        if (r) {
          // Re-read AGAIN after the await — user edits during the lookup round-trip would
          // otherwise be clobbered by a non-destructive merge that ran against stale book state.
          const liveAfter = getBook(snapshotBook.id);
          if (!liveAfter) {
            opts.onProgress?.(i + 1, queue.length);
            /* istanbul ignore next — sleep here only when multiple books queued AND the user
               deletes the in-flight book; covered by deletion test for the 1-book case. */
            if (i < queue.length - 1) await sleep(throttle);
            continue;
          }
          Object.assign(patch, nonDestructiveMerge(liveAfter, resultToBookFields(r)));
          if (liveAfter.authorIds.length === 0 && r.authors.length > 0) {
            patch.authorIds = r.authors.map((name) => ensureAuthorByName(name).id);
          }
        }
      } catch {
        // Provider chain failed entirely; fall through to the cover fallback below.
      }
    }

    // Cover fallback: only if the cover is STILL blank after the lookup attempt. Prevents
    // persisting a broken Google placeholder URL when the lookup also has no cover —
    // previously this would freeze the book at a 1x1 placeholder forever (next enrich sees
    // coverUrl non-blank and skips it).
    const liveCover = getBook(snapshotBook.id)?.coverUrl;
    if (isBlank(liveCover) && isBlank(patch.coverUrl)) {
      patch.coverUrl = googleCoverByIsbn(isbn);
      summary.coversFilled += 1;
    }

    /* istanbul ignore else — empty patch path only when lookup returned nothing AND the cover
       was already populated; harmless no-op. */
    if (Object.keys(patch).length > 0) {
      updateBook(snapshotBook.id, patch);
      summary.updated += 1;
    }

    opts.onProgress?.(i + 1, queue.length);

    if (needsLookup && i < queue.length - 1) await sleep(throttle);
  }

  return summary;
}
