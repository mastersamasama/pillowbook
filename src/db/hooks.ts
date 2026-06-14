import { useSyncExternalStore } from 'react';

import { getSnapshot, subscribe } from './store';
import { type Author, type Book, type Bookshelf, type Series } from './types';

export function useDatabase() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function useBooks(): Book[] {
  return useDatabase().books;
}

export function useBook(id: string | undefined): Book | undefined {
  const books = useBooks();
  return id ? books.find((b) => b.id === id) : undefined;
}

export function useAuthors(): Author[] {
  return useDatabase().authors;
}

export function useSeries(): Series[] {
  return useDatabase().series;
}

export function useBookshelves(): Bookshelf[] {
  return useDatabase().bookshelves;
}

export function useQuickAdd(): boolean {
  return useDatabase().settings.quickAdd;
}

export function useLanguagePref() {
  return useDatabase().settings.language;
}

export function useDefaultSort() {
  return useDatabase().settings.defaultSort;
}

export function useDefaultGroup() {
  return useDatabase().settings.defaultGroup;
}

export function useThemePref() {
  return useDatabase().settings.themePref;
}

export function useCardPreset() {
  return useDatabase().settings.cardPreset;
}

export function useCardFields() {
  return useDatabase().settings.cardFields;
}

export function useLockedShelves(): string[] {
  return useDatabase().settings.lockedShelfIds;
}

export function useCollapsedAuthors(): string[] {
  return useDatabase().settings.collapsedAuthors;
}

export function useCollapsedSeries(): string[] {
  return useDatabase().settings.collapsedSeries;
}

export function authorsOf(book: Book, all: Author[]): Author[] {
  return book.authorIds
    .map((id) => all.find((a) => a.id === id))
    .filter((a): a is Author => Boolean(a));
}
