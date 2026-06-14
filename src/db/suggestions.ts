// Store-derived suggestion pools for TypeaheadField call sites. Each pool is ranked by
// frequency (how many books carry the value) so the most-used author/genre/format floats
// to the top, then deduped and trimmed.
//
// Pure derivation — no store writes. Hook variant memoizes against the relevant db slice so
// the pools rebuild only when books/authors/series actually change, not on every settings tap.

import { useMemo } from 'react';

import { useDatabase } from './hooks';
import { type Database, authorName } from './types';

/** Count-ranked unique values from a list of (possibly empty) strings. */
function rankByFrequency(values: (string | undefined)[]): string[] {
  const counts = new Map<string, number>();
  for (const raw of values) {
    const v = raw?.trim();
    if (!v) continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([v]) => v);
}

export interface SuggestionPools {
  /** Author display names, most-used first. */
  authors: string[];
  /** Series names, most-used first. */
  series: string[];
  genres: string[];
  formats: string[];
  languages: string[];
  locations: string[];
  loanedTo: string[];
  publishers: string[];
  /** Book titles — for the Library search overlay. */
  titles: string[];
}

export function buildSuggestionPools(db: Database): SuggestionPools {
  const authorUse = new Map<string, number>();
  for (const b of db.books) for (const id of b.authorIds) authorUse.set(id, (authorUse.get(id) ?? 0) + 1);
  const authors = [...db.authors]
    .sort((a, b) => (authorUse.get(b.id) ?? 0) - (authorUse.get(a.id) ?? 0))
    .map((a) => authorName(a));

  const seriesUse = new Map<string, number>();
  for (const b of db.books) for (const r of b.series) seriesUse.set(r.seriesId, (seriesUse.get(r.seriesId) ?? 0) + 1);
  const series = [...db.series]
    .sort((a, b) => (seriesUse.get(b.id) ?? 0) - (seriesUse.get(a.id) ?? 0))
    .map((s) => s.name);

  return {
    authors,
    series,
    genres: rankByFrequency(db.books.map((b) => b.genre)),
    formats: rankByFrequency(db.books.map((b) => b.format)),
    languages: rankByFrequency(db.books.map((b) => b.language)),
    locations: rankByFrequency(db.books.map((b) => b.location)),
    loanedTo: rankByFrequency(db.books.map((b) => b.loanedTo)),
    publishers: rankByFrequency(db.books.map((b) => b.publisher)),
    titles: db.books.map((b) => b.title),
  };
}

/** Relation-scoped pools for the book editor: series/publisher/genre ranked by how often
 *  they appear on books by the GIVEN authors, with the global pool appended after (deduped)
 *  as a fallback. With no matching author the global ranking is returned unchanged. */
export interface ScopedPools {
  series: string[];
  publishers: string[];
  genres: string[];
}

export function scopedPools(db: Database, authorNames: readonly string[], base: SuggestionPools): ScopedPools {
  const wanted = new Set(authorNames.map((n) => n.trim().toLowerCase()).filter(Boolean));
  const authorIds = new Set(
    db.authors.filter((a) => wanted.has(authorName(a).toLowerCase())).map((a) => a.id),
  );
  const mine = authorIds.size === 0 ? [] : db.books.filter((b) => b.authorIds.some((id) => authorIds.has(id)));
  if (mine.length === 0) return { series: base.series, publishers: base.publishers, genres: base.genres };

  const seriesById = new Map(db.series.map((s) => [s.id, s.name]));
  const scopedFirst = (scoped: string[], global: string[]) => {
    const seen = new Set(scoped.map((s) => s.toLowerCase()));
    return [...scoped, ...global.filter((g) => !seen.has(g.toLowerCase()))];
  };
  return {
    series: scopedFirst(rankByFrequency(mine.flatMap((b) => b.series.map((r) => seriesById.get(r.seriesId)))), base.series),
    publishers: scopedFirst(rankByFrequency(mine.map((b) => b.publisher)), base.publishers),
    genres: scopedFirst(rankByFrequency(mine.map((b) => b.genre)), base.genres),
  };
}

/** Memoized pools — rebuilds only when the data slices change identity. */
export function useSuggestionPools(): SuggestionPools {
  const db = useDatabase();
  return useMemo(
    () => buildSuggestionPools(db),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.books, db.authors, db.series],
  );
}
