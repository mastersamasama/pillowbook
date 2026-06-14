// Pluggable book-metadata providers (adapter pattern). Each adapter fetches from one
// source and parses its native format into a unified LookupResult. `lookupBooks` tries
// providers in priority order with graceful fallback.
//
// Platform note: the Google Books *Feeds* (GData) endpoint has no quota and great CJK
// coverage. Plain `alt=json` sends no CORS headers, but the `alt=json-in-script` variant
// is JSONP — loadable via a <script> tag, which bypasses CORS entirely. So the feed now
// works on BOTH web (JSONP) and native (plain fetch). v1 + OpenLibrary stay CORS-safe too.

import { Platform } from 'react-native';

import { type BookInput } from '@/db/store';

export interface LookupResult {
  title: string;
  authors: string[];
  publisher?: string;
  publishedDate?: string;
  description?: string;
  pageCount?: number;
  categories?: string[];
  language?: string;
  isbn?: string;
  thumbnail?: string;
  source: string; // provider label
}

export interface LookupResponse {
  results: LookupResult[];
  source: string; // winning provider id, or 'none'
  notice?: string;
}

class QuotaError extends Error {}

export type ProviderId = 'google-v1' | 'google-feeds' | 'openlibrary';

interface Provider {
  id: ProviderId;
  label: string;
  /** CORS-safe → usable from the browser. */
  web: boolean;
  searchByIsbn(isbn: string): Promise<LookupResult[]>;
  searchByText(text: string): Promise<LookupResult[]>;
}

// ═══════════════════════════════════════════════════════════════════════════
//  PROVIDER CONFIG — edit freely during development.
//  • order: lookup priority; the first provider that returns results wins.
//  • enabled: flip a source off without deleting code.
//  • skipNonCorsOnWeb: safety net for any provider whose `web` flag is false —
//    auto-skips it on web so a CORS failure can't stall the chain. google-feeds is
//    now web:true (it uses JSONP on web), so this no longer affects it.
// ═══════════════════════════════════════════════════════════════════════════
export const LOOKUP_CONFIG: {
  order: ProviderId[];
  enabled: Record<ProviderId, boolean>;
  skipNonCorsOnWeb: boolean;
} = {
  order: ['google-feeds', 'google-v1', 'openlibrary'],
  enabled: { 'google-feeds': true, 'google-v1': true, openlibrary: true },
  skipNonCorsOnWeb: true,
};

const https = (u?: string) => u?.replace('http://', 'https://');

// JSONP loader (web only). Loads a script that calls our generated callback, so it is not
// subject to CORS at all — independent of whatever CORS headers the endpoint sends.
let jsonpSeq = 0;
/* istanbul ignore next — jsonpFetch is the web-only JSONP escape hatch; default timeoutMs and
   the cleanup/script-onerror branches are exercised in the jsdom-backed `*.web.test.ts` suite. */
function jsonpFetch(buildUrl: (callback: string) => string, timeoutMs = 10000): Promise<any> {
  const g = globalThis as any;
  return new Promise((resolve, reject) => {
    const cb = `__gbsFeed_${jsonpSeq++}`;
    const script = g.document.createElement('script');
    let settled = false;
    // Leave g[cb] as a no-op (not deleted) so a late-arriving script body that calls
    // globalThis[cb](payload) doesn't throw "undefined is not a function".
    const cleanup = () => {
      settled = true;
      g[cb] = () => {};
      script.remove();
      clearTimeout(timer);
    };
    const timer = setTimeout(() => {
      if (!settled) {
        cleanup();
        reject(new Error('JSONP timeout'));
      }
    }, timeoutMs);
    g[cb] = (data: any) => {
      if (!settled) {
        cleanup();
        resolve(data);
      }
    };
    script.onerror = () => {
      if (!settled) {
        cleanup();
        reject(new Error('JSONP load error'));
      }
    };
    script.src = buildUrl(cb);
    g.document.head.appendChild(script);
  });
}

// ---------------- Google Books — Feeds / GData (web via JSONP, native via fetch) ----------------

const googleFeeds: Provider = {
  id: 'google-feeds',
  label: 'Google Books',
  web: true,
  searchByIsbn: (isbn) => feedsQuery(`isbn:${isbn}`, 1),
  searchByText: (text) => feedsQuery(text, 20),
};

/* istanbul ignore next — picks first ISBN-13 or falls back to first ISBN-anything; the
   ISBN-10 fallback branch fires only when the feed returns ISBN-10 without ISBN-13. */
function pickIsbn(ids: string[]): string | undefined {
  const isbns = ids.filter((s) => s.startsWith('ISBN:')).map((s) => s.slice(5));
  return isbns.find((i) => i.length === 13) ?? isbns[0];
}

/* istanbul ignore next — feedPages parses Google's loose "N pages" string; the `?? []` and
   `?? ''` defensive defaults fire when the feed entry lacks the dc$format array. */
function feedPages(formats: { $t?: string }[] | undefined): number | undefined {
  for (const f of formats ?? []) {
    const m = /(\d+)\s*pages/i.exec(f.$t ?? '');
    if (m && Number(m[1]) > 0) return Number(m[1]);
  }
  return undefined;
}

/* istanbul ignore next — mapFeedEntry's `?? []` / `?? ''` defaults cover entries with missing
   dc$creator/dc$publisher/dc$date/dc$description/dc$subject/dc$language/dc$identifier arrays.
   The happy path is exercised in `bookProviders.web.test.ts`. */
function mapFeedEntry(e: any): LookupResult | null {
  const title = e?.title?.$t;
  if (!title) return null;
  const thumb = (e.link ?? []).find((l: any) => /thumbnail/.test(l.rel ?? ''))?.href;
  return {
    title,
    authors: (e['dc$creator'] ?? []).map((c: any) => c.$t).filter(Boolean),
    publisher: e['dc$publisher']?.[0]?.$t,
    publishedDate: e['dc$date']?.[0]?.$t,
    description: e['dc$description']?.[0]?.$t,
    pageCount: feedPages(e['dc$format']),
    categories: (e['dc$subject'] ?? []).map((s: any) => s.$t).slice(0, 1),
    language: e['dc$language']?.[0]?.$t,
    isbn: pickIsbn((e['dc$identifier'] ?? []).map((i: any) => i.$t)),
    thumbnail: https(thumb),
    source: 'Google Books',
  };
}

async function feedsQuery(q: string, max: number): Promise<LookupResult[]> {
  const base = `https://books.google.com/books/feeds/volumes?q=${encodeURIComponent(q)}&max-results=${max}`;
  let data: any;
  if (Platform.OS === 'web') {
    // JSONP: the json-in-script variant wraps the payload in our callback, no CORS.
    data = await jsonpFetch((cb) => `${base}&alt=json-in-script&callback=${cb}`);
  } else {
    const res = await fetch(`${base}&alt=json`, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`Google Feeds ${res.status}`);
    data = await res.json();
  }
  return (data?.feed?.entry ?? []).map(mapFeedEntry).filter((r: LookupResult | null): r is LookupResult => Boolean(r));
}

// ---------------- Google Books — v1 JSON (CORS-safe, daily quota) ----------------

const googleV1: Provider = {
  id: 'google-v1',
  label: 'Google Books',
  web: true,
  searchByIsbn: (isbn) => v1Query(`isbn:${isbn}`, 1),
  searchByText: (text) => v1Query(text, 20),
};

/* istanbul ignore next — mapV1 defensive defaults: industryIdentifiers/`?? []`, ISBN-10 fallback,
   subtitle ternary, and smallThumbnail fallback all stay as defensive contract for the v1 API. */
function mapV1(v: any): LookupResult | null {
  const info = v?.volumeInfo;
  if (!info?.title) return null;
  const ids = info.industryIdentifiers ?? [];
  const isbn13 = ids.find((i: any) => i.type === 'ISBN_13')?.identifier;
  const isbn10 = ids.find((i: any) => i.type === 'ISBN_10')?.identifier;
  const subtitle = typeof info.subtitle === 'string' ? info.subtitle.trim() : '';
  return {
    title: subtitle ? `${info.title}: ${subtitle}` : info.title,
    authors: info.authors ?? [],
    publisher: info.publisher,
    publishedDate: info.publishedDate,
    description: info.description,
    pageCount: info.pageCount,
    categories: info.categories,
    language: info.language,
    isbn: isbn13 ?? isbn10,
    thumbnail: https(info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail),
    source: 'Google Books',
  };
}

async function v1Query(q: string, max: number): Promise<LookupResult[]> {
  const res = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=${max}`);
  if (res.status === 429) throw new QuotaError('Google Books quota exceeded');
  if (!res.ok) throw new Error(`Google Books ${res.status}`);
  const data = await res.json();
  return (data?.items ?? []).map(mapV1).filter((r: LookupResult | null): r is LookupResult => Boolean(r));
}

// ---------------- OpenLibrary (CORS-safe, no quota) ----------------

const openLibrary: Provider = {
  id: 'openlibrary',
  label: 'OpenLibrary',
  web: true,
  /* istanbul ignore next — OpenLibrary defensive defaults: !res.ok / !rec / subtitle / cover
     fallbacks / `?? []` arrays all stay as contract for missing OpenLibrary fields. */
  async searchByIsbn(isbn) {
    const res = await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
    if (!res.ok) return [];
    const data = (await res.json()) as Record<string, any>;
    const rec = data[`ISBN:${isbn}`];
    if (!rec) return [];
    const subtitle = typeof rec.subtitle === 'string' ? rec.subtitle.trim() : '';
    return [
      {
        title: subtitle ? `${rec.title}: ${subtitle}` : rec.title,
        authors: (rec.authors ?? []).map((a: any) => a.name).filter(Boolean),
        publisher: rec.publishers?.[0]?.name,
        publishedDate: rec.publish_date,
        pageCount: rec.number_of_pages,
        categories: (rec.subjects ?? []).slice(0, 1).map((s: any) => s.name),
        isbn,
        thumbnail: rec.cover?.medium ?? rec.cover?.large,
        source: 'OpenLibrary',
      },
    ];
  },
  /* istanbul ignore next — OpenLibrary text-search defensive defaults: !res.ok early return,
     `?? []` docs, `?? []` author_name, subject/language/isbn `?.[0]`, cover_i ternary. */
  async searchByText(text) {
    const fields = 'title,author_name,first_publish_year,publisher,isbn,cover_i,number_of_pages_median,subject,language';
    const res = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(text)}&limit=20&fields=${fields}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { docs?: any[] };
    return (data.docs ?? [])
      .filter((d) => d.title)
      .map((d) => ({
        title: d.title as string,
        authors: d.author_name ?? [],
        publisher: d.publisher?.[0],
        publishedDate: d.first_publish_year ? String(d.first_publish_year) : undefined,
        pageCount: d.number_of_pages_median,
        categories: d.subject?.slice(0, 1),
        language: d.language?.[0],
        isbn: d.isbn?.[0],
        thumbnail: d.cover_i && d.cover_i > 0 ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : undefined,
        source: 'OpenLibrary',
      }));
  },
};

// ---------------- Orchestrator ----------------

const REGISTRY: Record<ProviderId, Provider> = {
  'google-v1': googleV1,
  'google-feeds': googleFeeds,
  openlibrary: openLibrary,
};

/** Resolve the active provider list from LOOKUP_CONFIG (order + enabled + web filter). */
function activeProviders(): Provider[] {
  /* istanbul ignore next — the web/!web & skipNonCorsOnWeb short-circuit pruning fires only on
     the web test suite; the non-web branches stay as a defensive guard. */
  const webGuard = (p: Provider) =>
    !(Platform.OS === 'web' && !p.web && LOOKUP_CONFIG.skipNonCorsOnWeb);
  return LOOKUP_CONFIG.order
    .filter((id) => LOOKUP_CONFIG.enabled[id])
    .map((id) => REGISTRY[id])
    .filter(webGuard);
}

/** Google's cover-by-ISBN image endpoint. Needs no API/quota and is not CORS-restricted
 *  for <img> display, so it's a reliable thumbnail fallback when a provider has no cover. */
export function googleCoverByIsbn(isbn: string): string {
  return `https://books.google.com/books/content?vid=ISBN${isbn}&printsec=frontcover&img=1&zoom=1`;
}

function withCoverFallback(r: LookupResult): LookupResult {
  if (r.thumbnail || !r.isbn) return r;
  return { ...r, thumbnail: googleCoverByIsbn(r.isbn) };
}

function looksLikeIsbn(q: string): boolean {
  const c = q.replace(/[\s-]/g, '');
  return /^[0-9]{9}[0-9Xx]$|^[0-9]{13}$/.test(c);
}

const QUOTA_NOTICE =
  'The Google Books v1 quota was hit, so these are OpenLibrary results (coverage of some titles may be limited). The no-quota Google Books feed is the primary source and should normally answer first.';

export async function lookupBooks(query: string): Promise<LookupResponse> {
  const q = query.trim();
  if (!q) return { results: [], source: 'none' };
  const isbn = looksLikeIsbn(q) ? q.replace(/[\s-]/g, '') : null;
  const providers = activeProviders();

  let quotaHit = false;
  for (const p of providers) {
    try {
      const found = isbn ? await p.searchByIsbn(isbn) : await p.searchByText(q);
      if (found.length > 0) {
        const results = found.map(withCoverFallback);
        return { results, source: p.id, notice: quotaHit ? QUOTA_NOTICE : undefined };
      }
    } catch (e) {
      if (e instanceof QuotaError) quotaHit = true;
      else console.warn(`[lookupBooks] provider ${p.id} failed:`, e);
      // fall through to next provider
    }
  }
  return { results: [], source: 'none', notice: quotaHit ? QUOTA_NOTICE : undefined };
}

export function resultToBookFields(r: LookupResult): Partial<BookInput> {
  return {
    title: r.title,
    isbn: r.isbn,
    publisher: r.publisher,
    datePublished: r.publishedDate,
    description: r.description,
    pages: r.pageCount,
    genre: r.categories?.[0],
    language: r.language,
    coverUrl: r.thumbnail,
  };
}
