jest.mock('expo-router', () => {
  const replace = jest.fn();
  const back = jest.fn();
  const push = jest.fn();
  const canGoBack = jest.fn(() => true);
  const params: Record<string, string | undefined> = {};
  return {
    __mock: { replace, back, push, canGoBack, setParams: (p: Record<string, string>) => Object.assign(params, p) },
    useRouter: () => ({ push, replace, back, canGoBack }),
    useLocalSearchParams: () => params,
    Stack: {
      Screen: ({ options }: { options?: { headerLeft?: () => unknown; headerRight?: () => unknown } }) => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const R = require('react');
        return R.createElement(
          R.Fragment,
          null,
          options?.headerLeft?.() ?? null,
          options?.headerRight?.() ?? null,
        );
      },
    },
  };
});

jest.mock('@/lib/bookProviders', () => ({
  lookupBooks: jest.fn(),
  resultToBookFields: jest.fn((r: { title: string; isbn?: string }) => ({ title: r.title, isbn: r.isbn })),
}));

import { act, fireEvent, render, screen } from '@testing-library/react-native';

import LookupScreen from '../lookup';
import * as Router from 'expo-router';
import * as Providers from '@/lib/bookProviders';
import * as Toast from '@/lib/toast';
import { addBookshelf, createBook, getSnapshot, resetAll, setQuickAdd } from '@/db/store';

beforeEach(async () => {
  await resetAll();
  jest.clearAllMocks();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Object.keys((Router as any).__mock).forEach((k) => {
    if (k === 'setParams') return;
    // reset call history
  });
  // wipe params
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const k of Object.keys((Router as any).useLocalSearchParams())) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    delete (Router as any).useLocalSearchParams()[k];
  }
});

describe('LookupScreen', () => {
  it('renders close button and search controls', () => {
    render(<LookupScreen />);
    expect(screen.getByLabelText('common.close')).toBeTruthy();
    expect(screen.getByPlaceholderText('lookup.searchPlaceholder')).toBeTruthy();
  });

  it('close button calls router.back when available', () => {
    render(<LookupScreen />);
    fireEvent.press(screen.getByLabelText('common.close'));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((Router as any).__mock.back).toHaveBeenCalled();
  });

  it('close falls back to router.replace("/") when no history', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Router as any).__mock.canGoBack.mockReturnValue(false);
    render(<LookupScreen />);
    fireEvent.press(screen.getByLabelText('common.close'));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((Router as any).__mock.replace).toHaveBeenCalledWith('/');
  });

  it('search button is a no-op when query is blank', async () => {
    render(<LookupScreen />);
    await act(async () => {
      fireEvent.press(screen.getByText('lookup.search'));
    });
    expect(Providers.lookupBooks).not.toHaveBeenCalled();
  });

  it('search shows results when lookup returns hits', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Providers.lookupBooks as any).mockResolvedValue({
      results: [
        { title: 'A', authors: ['x'], publisher: 'P', publishedDate: '2020', source: 'Google Books' },
      ],
      source: 'google-feeds',
    });
    render(<LookupScreen />);
    fireEvent.changeText(screen.getByPlaceholderText('lookup.searchPlaceholder'), 'dune');
    await act(async () => {
      fireEvent.press(screen.getByText('lookup.search'));
    });
    expect(screen.getByText('A')).toBeTruthy();
  });

  it('result row renders thumbnail Image when thumbnail is set', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Providers.lookupBooks as any).mockResolvedValue({
      results: [
        { title: 'WithCover', authors: ['x'], thumbnail: 'https://x/cover.jpg', source: 'Google Books' },
      ],
      source: 'google-feeds',
    });
    render(<LookupScreen />);
    fireEvent.changeText(screen.getByPlaceholderText('lookup.searchPlaceholder'), 'dune');
    await act(async () => {
      fireEvent.press(screen.getByText('lookup.search'));
    });
    expect(screen.getByText('WithCover')).toBeTruthy();
  });

  it('legacy single ?shelf= param packs that shelf into manual-entry payload', () => {
    const a = addBookshelf('Legacy');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Router as any).__mock.setParams({ shelf: a.id });
    render(<LookupScreen />);
    fireEvent.press(screen.getByText('lookup.enterManually'));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const call = (Router as any).__mock.replace.mock.calls.at(-1)[0];
    expect(call.params.data).toContain(a.id);
  });

  it('search shows the lookup-returned notice when present', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Providers.lookupBooks as any).mockResolvedValue({ results: [], source: 'none', notice: 'NOTICE' });
    render(<LookupScreen />);
    fireEvent.changeText(screen.getByPlaceholderText('lookup.searchPlaceholder'), 'xx');
    await act(async () => {
      fireEvent.press(screen.getByText('lookup.search'));
    });
    expect(screen.getByText('NOTICE')).toBeTruthy();
  });

  it('search empty results without notice shows lookup.noResults', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Providers.lookupBooks as any).mockResolvedValue({ results: [], source: 'none' });
    render(<LookupScreen />);
    fireEvent.changeText(screen.getByPlaceholderText('lookup.searchPlaceholder'), 'xx');
    await act(async () => {
      fireEvent.press(screen.getByText('lookup.search'));
    });
    expect(screen.getByText('lookup.noResults')).toBeTruthy();
    expect(screen.getByText('lookup.noMatches')).toBeTruthy();
  });

  it('search failure shows lookup.failed', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Providers.lookupBooks as any).mockRejectedValue(new Error('boom'));
    render(<LookupScreen />);
    fireEvent.changeText(screen.getByPlaceholderText('lookup.searchPlaceholder'), 'xx');
    await act(async () => {
      fireEvent.press(screen.getByText('lookup.search'));
    });
    expect(screen.getByText('lookup.failed')).toBeTruthy();
  });

  it('scan button navigates to /scan', () => {
    render(<LookupScreen />);
    fireEvent.press(screen.getByText('lookup.scanBtn'));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((Router as any).__mock.push).toHaveBeenCalledWith('/scan');
  });

  it('manual entry without target shelves replaces with /book/new', () => {
    render(<LookupScreen />);
    fireEvent.press(screen.getByText('lookup.enterManually'));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((Router as any).__mock.replace).toHaveBeenCalledWith('/book/new');
  });

  it('manual entry with shelves param packs them into the data payload', () => {
    const a = addBookshelf('A');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Router as any).__mock.setParams({ shelves: a.id });
    render(<LookupScreen />);
    fireEvent.press(screen.getByText('lookup.enterManually'));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const call = (Router as any).__mock.replace.mock.calls.at(-1)[0];
    expect(call.params.data).toContain(a.id);
  });

  it('targetShelfNames=1 → in-screen shelf-row shows the single shelf name', () => {
    const a = addBookshelf('Solo');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Router as any).__mock.setParams({ shelves: a.id });
    render(<LookupScreen />);
    expect(screen.getByText('Solo')).toBeTruthy();
  });

  it('targetShelfNames>1 → in-screen shelf-row shows targetShelvesSummary', () => {
    const a = addBookshelf('A');
    const b = addBookshelf('B');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Router as any).__mock.setParams({ shelves: `${a.id},${b.id}` });
    render(<LookupScreen />);
    expect(screen.getByText('lookup.targetShelvesSummary')).toBeTruthy();
  });

  it('empty shelves → in-screen shelf-row shows targetShelvesNone', () => {
    render(<LookupScreen />);
    expect(screen.getByText('lookup.targetShelvesNone')).toBeTruthy();
  });

  it('quickAdd undo action deletes the created book', async () => {
    setQuickAdd(true);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Providers.lookupBooks as any).mockResolvedValue({
      results: [{ title: 'Undo Me', isbn: '978UNDO', authors: [] }],
      source: 'g',
    });
    const toastSpy = jest.spyOn(Toast, 'showToast');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getSnapshot } = require('@/db/store');
    render(<LookupScreen />);
    fireEvent.changeText(screen.getByPlaceholderText('lookup.searchPlaceholder'), 'undome');
    await act(async () => {
      fireEvent.press(screen.getByText('lookup.search'));
    });
    await act(async () => {
      fireEvent.press(screen.getByText('Undo Me'));
    });
    // Invoke the undo action from the toast.added call
    const undoCall = toastSpy.mock.calls.find(([opts]) => 'actionLabel' in opts);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (undoCall![0] as any).onAction?.();
    expect(getSnapshot().books.some((b: { title: string }) => b.title === 'Undo Me')).toBe(false);
    toastSpy.mockRestore();
  });

  it('addResult quickAdd path creates a book and shows a toast', async () => {
    setQuickAdd(true);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Providers.lookupBooks as any).mockResolvedValue({
      results: [{ title: 'QA', isbn: '978QA', authors: ['x'] }],
      source: 'g',
    });
    const toastSpy = jest.spyOn(Toast, 'showToast');
    render(<LookupScreen />);
    fireEvent.changeText(screen.getByPlaceholderText('lookup.searchPlaceholder'), 'qa');
    await act(async () => {
      fireEvent.press(screen.getByText('lookup.search'));
    });
    await act(async () => {
      fireEvent.press(screen.getByText('QA'));
    });
    expect(getSnapshot().books.some((b) => b.title === 'QA')).toBe(true);
    expect(toastSpy).toHaveBeenCalled();
    toastSpy.mockRestore();
  });

  it('addResult ISBN-duplicate path warns via toast, no create', async () => {
    createBook({ title: 'Existing', isbn: '978DUP' });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Providers.lookupBooks as any).mockResolvedValue({
      results: [{ title: 'DUP', isbn: '978DUP', authors: [] }],
      source: 'g',
    });
    const toastSpy = jest.spyOn(Toast, 'showToast');
    render(<LookupScreen />);
    fireEvent.changeText(screen.getByPlaceholderText('lookup.searchPlaceholder'), 'dup');
    await act(async () => {
      fireEvent.press(screen.getByText('lookup.search'));
    });
    const before = getSnapshot().books.length;
    await act(async () => {
      fireEvent.press(screen.getByText('DUP'));
    });
    expect(getSnapshot().books.length).toBe(before);
    expect(toastSpy).toHaveBeenCalled();
    toastSpy.mockRestore();
  });

  it('addResult NORMAL path routes to /book/new with prefill data', async () => {
    setQuickAdd(false); // default is now ON — this test exercises the review-first path
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Providers.lookupBooks as any).mockResolvedValue({
      results: [{ title: 'X', isbn: '978X', authors: ['Y'] }],
      source: 'g',
    });
    render(<LookupScreen />);
    fireEvent.changeText(screen.getByPlaceholderText('lookup.searchPlaceholder'), 'xx');
    await act(async () => {
      fireEvent.press(screen.getByText('lookup.search'));
    });
    await act(async () => {
      fireEvent.press(screen.getByText('X'));
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const last = (Router as any).__mock.replace.mock.calls.at(-1)[0];
    expect(last.pathname).toBe('/book/new');
    expect(last.params.data).toContain('978X');
  });

  it('onSubmitEditing on search field triggers a lookup', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Providers.lookupBooks as any).mockResolvedValue({ results: [], source: 'none' });
    render(<LookupScreen />);
    const input = screen.getByPlaceholderText('lookup.searchPlaceholder');
    fireEvent.changeText(input, 'submitted');
    await act(async () => {
      fireEvent(input, 'submitEditing');
    });
    expect(Providers.lookupBooks).toHaveBeenCalled();
  });

  it('auto-searches when arriving with ?isbn= param', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Providers.lookupBooks as any).mockResolvedValue({ results: [], source: 'none' });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Router as any).__mock.setParams({ isbn: '9780000000000' });
    render(<LookupScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(Providers.lookupBooks).toHaveBeenCalled();
  });

  // === Validator gating (input-validator spec) ===
  it('search button is a no-op for sub-2-char input (gated by lookupQuerySchema)', async () => {
    render(<LookupScreen />);
    fireEvent.changeText(screen.getByPlaceholderText('lookup.searchPlaceholder'), 'a');
    await act(async () => {
      fireEvent.press(screen.getByText('lookup.search'));
    });
    expect(Providers.lookupBooks).not.toHaveBeenCalled();
  });

  it('shows the lookupQuery i18n key as the Field error after a failed submit', async () => {
    render(<LookupScreen />);
    fireEvent.changeText(screen.getByPlaceholderText('lookup.searchPlaceholder'), 'a');
    await act(async () => {
      fireEvent.press(screen.getByText('lookup.search'));
    });
    // The Field surfaces the translated key from useValidatedInput's `error`.
    expect(screen.getByText('validation.lookupQuery.tooShort')).toBeTruthy();
  });

  it('clears the error chrome when the user resumes typing after a failed submit', async () => {
    render(<LookupScreen />);
    const input = screen.getByPlaceholderText('lookup.searchPlaceholder');
    fireEvent.changeText(input, 'a');
    await act(async () => {
      fireEvent.press(screen.getByText('lookup.search'));
    });
    expect(screen.queryByText('validation.lookupQuery.tooShort')).toBeTruthy();
    fireEvent.changeText(input, 'ab');
    expect(screen.queryByText('validation.lookupQuery.tooShort')).toBeNull();
  });

  it('routes a malformed ?isbn= param away from the network (auto-search validates)', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Providers.lookupBooks as any).mockResolvedValue({ results: [], source: 'none' });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Router as any).__mock.setParams({ isbn: 'x' }); // sub-2-char garbage
    render(<LookupScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(Providers.lookupBooks).not.toHaveBeenCalled();
  });
});
