/**
 * @jest-environment jsdom
 */
import { renderHook, act } from '@testing-library/react-native';

import {
  authorsOf,
  useBook,
  useBooks,
  useBookshelves,
  useCollapsedAuthors,
  useCollapsedSeries,
  useDatabase,
  useDefaultGroup,
  useDefaultSort,
  useLanguagePref,
  useLockedShelves,
  useQuickAdd,
  useSeries,
  useThemePref,
  useAuthors,
} from '../hooks';
import {
  createBook,
  resetAll,
  setDefaultGroup,
  setDefaultSort,
  setLanguage,
  setLockedShelves,
  setQuickAdd,
  setThemePref,
  toggleAuthorCollapsed,
  toggleSeriesCollapsed,
} from '../store';
import { type Book } from '../types';

beforeEach(async () => {
  await resetAll();
});

describe('useDatabase + family', () => {
  it('returns the current snapshot and re-renders on commit', () => {
    const { result } = renderHook(() => useDatabase());
    expect(result.current.books).toEqual([]);
    act(() => {
      createBook({ title: 'X' });
    });
    expect(result.current.books).toHaveLength(1);
  });

  it('useBooks returns the books slice', () => {
    const { result } = renderHook(() => useBooks());
    act(() => {
      createBook({ title: 'A' });
    });
    expect(result.current.map((b: Book) => b.title)).toEqual(['A']);
  });

  it('useBook returns matching book or undefined', () => {
    let id = '';
    act(() => {
      id = createBook({ title: 'A' }).id;
    });
    const { result } = renderHook(() => useBook(id));
    expect(result.current?.title).toBe('A');
    const { result: empty } = renderHook(() => useBook(undefined));
    expect(empty.current).toBeUndefined();
  });

  it('useAuthors and useSeries return their slices', () => {
    const a = renderHook(() => useAuthors());
    const s = renderHook(() => useSeries());
    expect(a.result.current).toEqual([]);
    expect(s.result.current).toEqual([]);
  });

  it('useBookshelves returns the bookshelves slice', () => {
    const { result } = renderHook(() => useBookshelves());
    expect(result.current).toEqual([]);
  });

  it('useQuickAdd / setting hooks reflect store state changes', () => {
    const qa = renderHook(() => useQuickAdd());
    const lang = renderHook(() => useLanguagePref());
    const sort = renderHook(() => useDefaultSort());
    const group = renderHook(() => useDefaultGroup());
    const theme = renderHook(() => useThemePref());
    const locked = renderHook(() => useLockedShelves());
    expect(qa.result.current).toBe(true); // default ON since 2026-06-11
    act(() => {
      setQuickAdd(false);
      setLanguage('en');
      setDefaultSort('rating');
      setDefaultGroup('shelf');
      setThemePref('dark');
      setLockedShelves(['x']);
    });
    expect(qa.result.current).toBe(false);
    expect(lang.result.current).toBe('en');
    expect(sort.result.current).toBe('rating');
    expect(group.result.current).toBe('shelf');
    expect(theme.result.current).toBe('dark');
    expect(locked.result.current).toEqual(['x']);
  });

  it('useCollapsedAuthors / useCollapsedSeries reflect toggle changes', () => {
    const a = renderHook(() => useCollapsedAuthors());
    const s = renderHook(() => useCollapsedSeries());
    expect(a.result.current).toEqual([]);
    expect(s.result.current).toEqual([]);
    act(() => {
      toggleAuthorCollapsed('a');
      toggleSeriesCollapsed('s');
    });
    expect(a.result.current).toEqual(['a']);
    expect(s.result.current).toEqual(['s']);
  });
});

describe('authorsOf (pure)', () => {
  it('returns matched authors, dropping unknowns and keeping order', () => {
    expect(
      authorsOf(
        {
          id: 'b',
          uuid: 'u',
          title: 't',
          rating: 0,
          read: false,
          signed: false,
          authorIds: ['a', 'missing', 'b'],
          series: [],
          bookshelfIds: [],
          dateAdded: 'd',
          lastUpdate: 'd',
        },
        [
          { id: 'a', family: 'A', given: '' },
          { id: 'b', family: 'B', given: '' },
        ],
      ),
    ).toEqual([
      { id: 'a', family: 'A', given: '' },
      { id: 'b', family: 'B', given: '' },
    ]);
  });
});
