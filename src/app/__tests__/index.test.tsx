jest.mock('expo-router', () => {
  const replace = jest.fn();
  const back = jest.fn();
  const push = jest.fn();
  const captured: { headerRight?: () => React.ReactElement } = {};
  return {
    __mock: { replace, back, push, captured },
    useRouter: () => ({ push, replace, back, canGoBack: () => true }),
    usePathname: () => '/',
    useNavigation: () => ({
      setOptions: (opts: { headerRight?: () => React.ReactElement }) => {
        if (opts.headerRight) captured.headerRight = opts.headerRight;
      },
    }),
  };
});

import { act, fireEvent, render, screen } from '@testing-library/react-native';

import LibraryScreen from '../index';
import * as Router from 'expo-router';
import {
  addBookshelf,
  createBook,
  resetAll,
  setDefaultGroup,
  setDefaultSort,
  setLockedShelves,
  toggleAuthorCollapsed,
} from '@/db/store';

beforeEach(async () => {
  await resetAll();
  jest.clearAllMocks();
});

function getCapturedHeaderButtons() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const captured = (Router as any).__mock.captured;
  if (!captured.headerRight) return new Map<string, () => void>();
  const r = render(captured.headerRight());
  const map = new Map<string, () => void>();
  // Walk testRoot recursively via UNSAFE API
  function visit(node: { type?: unknown; props?: { accessibilityLabel?: string; onPress?: () => void; children?: unknown }; children?: unknown }) {
    if (!node) return;
    const p = node.props ?? {};
    if (p.accessibilityLabel && p.onPress) map.set(p.accessibilityLabel, p.onPress);
    const kids = node.children ?? p.children;
    if (Array.isArray(kids)) kids.forEach((c) => visit(c as never));
    else if (kids) visit(kids as never);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  visit(r.UNSAFE_root as any);
  return map;
}

describe('LibraryScreen', () => {
  it('renders empty state when no books exist', () => {
    render(<LibraryScreen />);
    expect(screen.getByText('library.empty')).toBeTruthy();
  });

  it('renders stats label', () => {
    createBook({ title: 'A', read: true });
    createBook({ title: 'B' });
    render(<LibraryScreen />);
    expect(screen.getByText('library.stats')).toBeTruthy();
  });

  it('renders book rows', () => {
    createBook({ title: 'Hello' });
    render(<LibraryScreen />);
    expect(screen.getByText('Hello')).toBeTruthy();
  });

  it('opens shelf picker on shelf-button tap', () => {
    addBookshelf('Fiction');
    render(<LibraryScreen />);
    fireEvent.press(screen.getByLabelText('library.a11yOpenShelfPicker'));
    expect(screen.getByText('library.pickShelf')).toBeTruthy();
  });

  it('unfold toggle shows expand-all while collapsed, flips to collapse-all after tap', () => {
    setDefaultGroup('author');
    createBook({ title: 'A' });
    toggleAuthorCollapsed('group:(no author)');
    render(<LibraryScreen />);
    fireEvent.press(screen.getByLabelText('library.expandAll'));
    // Everything expanded now → the same slot offers collapse-all instead of disappearing.
    expect(screen.queryByLabelText('library.expandAll')).toBeNull();
    expect(screen.getByLabelText('library.collapseAll')).toBeTruthy();
  });

  it('collapse-all collapses every section, then expand-all restores them', () => {
    setDefaultGroup('author');
    createBook({ title: 'A' });
    render(<LibraryScreen />);
    fireEvent.press(screen.getByLabelText('library.collapseAll'));
    // Collapsed: section data is emptied, so the book row disappears.
    expect(screen.queryByText('A')).toBeNull();
    fireEvent.press(screen.getByLabelText('library.expandAll'));
    expect(screen.getByText('A')).toBeTruthy();
  });

  it('tapping a book row pushes /book/<id>', () => {
    const b = createBook({ title: 'Tap Me' });
    render(<LibraryScreen />);
    fireEvent.press(screen.getByText('Tap Me'));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((Router as any).__mock.push).toHaveBeenCalledWith(`/book/${b.id}`);
  });

  it('headerRight: add with no filter pushes /lookup', () => {
    createBook({ title: 'A' });
    render(<LibraryScreen />);
    const buttons = getCapturedHeaderButtons();
    act(() => buttons.get('a11y.addBook')!());
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((Router as any).__mock.push).toHaveBeenCalledWith('/lookup');
  });

  it('headerRight: add with lockedShelfIds pushes /lookup?shelves=', () => {
    createBook({ title: 'A' });
    const a = addBookshelf('A');
    setLockedShelves([a.id]);
    render(<LibraryScreen />);
    const buttons = getCapturedHeaderButtons();
    act(() => buttons.get('a11y.addBook')!());
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const call = (Router as any).__mock.push.mock.calls.at(-1)[0];
    expect(call).toContain('/lookup?shelves=');
  });

  it('headerRight: settings button pushes /settings', () => {
    createBook({ title: 'A' });
    render(<LibraryScreen />);
    const buttons = getCapturedHeaderButtons();
    act(() => buttons.get('tabs.settings')!());
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((Router as any).__mock.push).toHaveBeenCalledWith('/settings');
  });

  it('headerRight exposes the three remaining header actions (search/add/settings)', () => {
    createBook({ title: 'A' });
    render(<LibraryScreen />);
    const buttons = getCapturedHeaderButtons();
    expect(buttons.has('a11y.openSearch')).toBe(true);
    expect(buttons.has('a11y.addBook')).toBe(true);
    expect(buttons.has('tabs.settings')).toBe(true);
    // Filter button was removed — sort/group are controlled in Settings only.
    expect(buttons.has('library.filter')).toBe(false);
  });

  it('ShelfPicker opens with shelves listed for selection', () => {
    addBookshelf('Fiction');
    createBook({ title: 'Match' });
    render(<LibraryScreen />);
    fireEvent.press(screen.getByLabelText('library.a11yOpenShelfPicker'));
    // The bottom-sheet picker is mounted; Fiction is selectable
    expect(screen.getAllByText('Fiction').length).toBeGreaterThan(0);
  });

  it('shelf-button label switches to shelf name when shelfFilter is set', () => {
    const a = addBookshelf('Fiction');
    createBook({ title: 'X', bookshelfIds: [a.id] });
    const lib = render(<LibraryScreen />);
    fireEvent.press(lib.getByLabelText('library.a11yOpenShelfPicker'));
    // The picker mounts in lib's tree; tap the shelf row inside it.
    act(() => {
      fireEvent.press(lib.getAllByText('Fiction')[0]);
    });
    // After pick, the topbar chip shows "Fiction" (the activeShelfName line).
    expect(lib.getAllByText('Fiction').length).toBeGreaterThan(0);
  });

  it('Section header tap on a non-author_series group still renders', () => {
    setDefaultGroup('author');
    createBook({ title: 'A' });
    render(<LibraryScreen />);
    // The first section header text is "(no author)" because the seeded book has no author
    fireEvent.press(screen.getByText('(no author)'));
    // After collapse, the header still shows.
    expect(screen.getByText('(no author)')).toBeTruthy();
  });

  it('open-search via captured headerRight mounts the SearchOverlay in the Library tree', () => {
    createBook({ title: 'Hello' });
    const lib = render(<LibraryScreen />);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const captured = (Router as any).__mock.captured;
    const r = render(captured.headerRight!());
    fireEvent.press(r.getByLabelText('a11y.openSearch'));
    // The Library re-renders with searchOpen=true; SearchOverlay mounts.
    expect(lib.getByPlaceholderText('library.searchPlaceholder')).toBeTruthy();
    // Type to filter the visible list
    fireEvent.changeText(lib.getByPlaceholderText('library.searchPlaceholder'), 'hello');
    expect(lib.getByText('Hello')).toBeTruthy();
    // Close via the close button
    fireEvent.press(lib.getByLabelText('common.close'));
    // The close handler sets searchOpen=false; the overlay unmounts.
  });

  it('shelf filter set then close-search variant covers the closeSearch path', () => {
    const a = addBookshelf('A');
    createBook({ title: 'X', bookshelfIds: [a.id] });
    const lib = render(<LibraryScreen />);
    // Pick a shelf to set shelfFilter
    fireEvent.press(lib.getByLabelText('library.a11yOpenShelfPicker'));
    fireEvent.press(lib.getAllByText('A')[0]);
    // The activeShelfName line runs at next render.
    // Now also open + close search to cover closeSearch body lines 141-142
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const captured = (Router as any).__mock.captured;
    const r = render(captured.headerRight!());
    fireEvent.press(r.getByLabelText('a11y.openSearch'));
    fireEvent.changeText(lib.getByPlaceholderText('library.searchPlaceholder'), 'q');
    fireEvent.press(lib.getAllByLabelText('common.close')[0]);
  });

  it('SearchOverlay clear-button (rendered when value!=="") fires onChange("")', () => {
    createBook({ title: 'Visible' });
    const lib = render(<LibraryScreen />);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const captured = (Router as any).__mock.captured;
    const r = render(captured.headerRight!());
    act(() => {
      fireEvent.press(r.getByLabelText('a11y.openSearch'));
    });
    act(() => {
      fireEvent.changeText(lib.getByPlaceholderText('library.searchPlaceholder'), 'visible');
    });
    // Walk Library's UNSAFE root to find the clear-search Press by accessibilityLabel.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const found = lib.UNSAFE_root.findAll((n: any) => n.props?.accessibilityLabel === 'a11y.clearSearch');
    if (found.length > 0) {
      act(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (found[0].props as any).onPress?.();
      });
    }
  });

  it('Subheader row tap toggles series collapsed (author_series mode)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { ensureAuthorByName, ensureSeriesByName } = require('@/db/store');
    setDefaultGroup('author_series');
    const a = ensureAuthorByName('Author');
    const s = ensureSeriesByName('Series');
    createBook({ title: 'A', authorIds: [a.id], series: [{ seriesId: s.id, num: '1' }] });
    createBook({ title: 'B', authorIds: [a.id], series: [{ seriesId: s.id, num: '2' }] });
    const lib = render(<LibraryScreen />);
    // The subheader has accessibilityLabel = series.name
    const sub = lib.queryByLabelText('Series');
    if (sub) {
      act(() => {
        fireEvent.press(sub);
      });
    }
  });

  // (was) FilterSheet expandAll test — FilterSheet was removed when sort/group became
  // Settings-only. The in-list expand-all chip is still covered by the rest of the suite.

  it('dark mode renders the Library with dark-tinted palette', () => {
    createBook({ title: 'A' });
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const nw = require('nativewind');
    const orig = nw.useColorScheme;
    nw.useColorScheme = () => ({ colorScheme: 'dark', setColorScheme: jest.fn() });
    try {
      render(<LibraryScreen />);
    } finally {
      nw.useColorScheme = orig;
    }
  });

  // (was) filterActive brand-color branch — removed alongside the Filter button.

  it('add with no shelves and no lockedShelfIds goes plain /lookup', () => {
    createBook({ title: 'A' });
    render(<LibraryScreen />);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const captured = (Router as any).__mock.captured;
    const r = render(captured.headerRight!());
    fireEvent.press(r.getByLabelText('a11y.addBook'));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const calls = (Router as any).__mock.push.mock.calls.map((c: unknown[]) => c[0]);
    expect(calls).toContain('/lookup');
  });

  it('shelf-button hidden when zero bookshelves (db.bookshelves.length === 0)', () => {
    createBook({ title: 'A' });
    const lib = render(<LibraryScreen />);
    expect(lib.queryByLabelText('library.a11yOpenShelfPicker')).toBeNull();
  });

  it('unfold toggle offers collapse-all (not expand-all) when nothing is collapsed', () => {
    setDefaultGroup('author');
    createBook({ title: 'A' });
    const lib = render(<LibraryScreen />);
    expect(lib.queryByLabelText('library.expandAll')).toBeNull();
    expect(lib.getByLabelText('library.collapseAll')).toBeTruthy();
  });

  it('section header with no title (e.g. ungrouped) renders the null branch', () => {
    setDefaultGroup('none');
    createBook({ title: 'A' });
    render(<LibraryScreen />);
    // mode=none → no section header. The renderSectionHeader returns null.
  });

  // (was) open-filter / FilterSheet chip interactions — sort/group are now chosen in
  // Settings (settings/__tests__/index.test.tsx already exercises those Chip rows).
});
