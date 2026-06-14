// Sortable.Grid needs a minimal render-through stub so renderItem and onDragEnd run.
jest.mock('react-native-sortables', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function Grid(props: any) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const R = require('react');
    (Grid as unknown as { __lastOnDragEnd: unknown }).__lastOnDragEnd = props.onDragEnd;
    return R.createElement(
      R.Fragment,
      null,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      props.data.map((item: any, index: number) =>
        R.createElement(R.Fragment, { key: props.keyExtractor ? props.keyExtractor(item, index) : index }, props.renderItem({ item, index })),
      ),
    );
  }
  return { __esModule: true, default: { Grid } };
});

import * as Sortable from 'react-native-sortables';
import { fireEvent, render, screen } from '@testing-library/react-native';

import ShelvesScreen from '../shelves';
import { addBookshelf, createBook, getSnapshot, resetAll } from '@/db/store';

beforeEach(async () => {
  await resetAll();
});

describe('ShelvesScreen', () => {
  it('shows empty state when no shelves exist', () => {
    render(<ShelvesScreen />);
    expect(screen.getByText('shelves.none')).toBeTruthy();
  });

  it('adds a shelf via input + button', () => {
    render(<ShelvesScreen />);
    fireEvent.changeText(screen.getByPlaceholderText('shelves.placeholder'), 'New Shelf');
    fireEvent.press(screen.getByText('shelves.add'));
    expect(getSnapshot().bookshelves.some((s) => s.name === 'New Shelf')).toBe(true);
  });

  it('Add button ignores blank/whitespace input', () => {
    render(<ShelvesScreen />);
    fireEvent.changeText(screen.getByPlaceholderText('shelves.placeholder'), '   ');
    fireEvent.press(screen.getByText('shelves.add'));
    expect(getSnapshot().bookshelves.length).toBe(0);
  });

  it('renders one row per shelf with delete affordance', () => {
    addBookshelf('Fiction');
    addBookshelf('Sci-Fi');
    render(<ShelvesScreen />);
    const deletes = screen.getAllByLabelText('common.delete');
    expect(deletes).toHaveLength(2);
  });

  it('two-step delete: first tap shows confirm copy, second tap removes', () => {
    const a = addBookshelf('A');
    render(<ShelvesScreen />);
    const del = screen.getAllByLabelText('common.delete')[0];
    fireEvent.press(del);
    expect(screen.getByText('shelves.deleteConfirm')).toBeTruthy();
    fireEvent.press(del);
    expect(getSnapshot().bookshelves.find((s) => s.id === a.id)).toBeUndefined();
  });

  it('renaming a row updates the shelf name', () => {
    const a = addBookshelf('Old');
    render(<ShelvesScreen />);
    const inputs = screen.UNSAFE_root.findAllByType(require('react-native').TextInput);
    // First TextInput is the new-shelf entry; the shelf-row inputs come after.
    const row = inputs[inputs.length - 1];
    fireEvent(row, 'endEditing', { nativeEvent: { text: 'New Name' } });
    expect(getSnapshot().bookshelves.find((s) => s.id === a.id)?.name).toBe('New Name');
  });

  it('onDragEnd reorders shelves when from/to differ', () => {
    const a = addBookshelf('A');
    const b = addBookshelf('B');
    addBookshelf('C');
    render(<ShelvesScreen />);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Sortable.default.Grid as any).__lastOnDragEnd({ fromIndex: 0, toIndex: 2 });
    const order = getSnapshot().bookshelves.map((s) => s.id);
    expect(order[order.length - 1]).toBe(a.id);
    expect(order[0]).toBe(b.id);
  });

  it('onDragEnd is a no-op when from === to', () => {
    const a = addBookshelf('A');
    addBookshelf('B');
    render(<ShelvesScreen />);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Sortable.default.Grid as any).__lastOnDragEnd({ fromIndex: 0, toIndex: 0 });
    const order = getSnapshot().bookshelves.map((s) => s.id);
    expect(order[0]).toBe(a.id);
  });

  it('per-shelf book count reflects in the row', () => {
    const a = addBookshelf('Fiction');
    createBook({ title: 'A', bookshelfIds: [a.id] });
    createBook({ title: 'B', bookshelfIds: [a.id] });
    render(<ShelvesScreen />);
    expect(screen.getByText('2')).toBeTruthy();
  });
});
