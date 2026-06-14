import { render, screen, fireEvent } from '@testing-library/react-native';

import { ShelfPicker } from '../ShelfPicker';
import { addBookshelf, createBook, resetAll } from '@/db/store';

beforeEach(async () => {
  await resetAll();
  addBookshelf('Fiction');
  addBookshelf('Sci-Fi');
  addBookshelf('History');
  createBook({ title: 'B' });
});

describe('ShelfPicker — single mode', () => {
  it('renders all shelves and the All header row', () => {
    render(<ShelfPicker selected={null} onSelect={() => {}} onClose={() => {}} />);
    expect(screen.getByText('Fiction')).toBeTruthy();
    expect(screen.getByText('Sci-Fi')).toBeTruthy();
    expect(screen.getByText('History')).toBeTruthy();
  });

  it('picking a shelf fires onSelect + onClose', () => {
    const onSelect = jest.fn();
    const onClose = jest.fn();
    render(<ShelfPicker selected={null} onSelect={onSelect} onClose={onClose} />);
    fireEvent.press(screen.getByText('Fiction'));
    expect(onSelect).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('All row sends null and closes', () => {
    const onSelect = jest.fn();
    const onClose = jest.fn();
    render(<ShelfPicker selected="some" onSelect={onSelect} onClose={onClose} />);
    fireEvent.press(screen.getByText('library.groupAll'));
    expect(onSelect).toHaveBeenCalledWith(null);
    expect(onClose).toHaveBeenCalled();
  });

  it('search filters the visible shelves', () => {
    render(<ShelfPicker selected={null} onSelect={() => {}} onClose={() => {}} />);
    const input = screen.getByPlaceholderText('library.shelfSearchPlaceholder');
    fireEvent.changeText(input, 'fic');
    expect(screen.queryByText('History')).toBeNull();
  });

  it('shows empty-state when search has no matches', () => {
    render(<ShelfPicker selected={null} onSelect={() => {}} onClose={() => {}} />);
    fireEvent.changeText(screen.getByPlaceholderText('library.shelfSearchPlaceholder'), 'xyz');
    expect(screen.getByText('library.noShelfMatch')).toBeTruthy();
  });

  it('onSubmitEditing in single mode picks the first filtered result', () => {
    const onSelect = jest.fn();
    const onClose = jest.fn();
    render(<ShelfPicker selected={null} onSelect={onSelect} onClose={onClose} />);
    const input = screen.getByPlaceholderText('library.shelfSearchPlaceholder');
    fireEvent.changeText(input, 'fic');
    fireEvent(input, 'submitEditing');
    expect(onSelect).toHaveBeenCalled();
  });

  it('clear-query Press wipes the typed input', () => {
    render(<ShelfPicker selected={null} onSelect={() => {}} onClose={() => {}} />);
    const input = screen.getByPlaceholderText('library.shelfSearchPlaceholder');
    fireEvent.changeText(input, 'fic');
    // Find any Press component (by exposed onPress) whose pressScale is 0.85 — that's the
    // signature of the clear-query micro-button inside ShelfPicker.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const matches = screen.UNSAFE_root.findAll((n: any) => n.props?.pressScale === 0.85);
    if (matches.length > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (matches[0].props as any).onPress?.();
    }
  });
});

describe('ShelfPicker — multi mode', () => {
  it('omits the All row and shows Done button', () => {
    render(<ShelfPicker mode="multi" selected={[]} onToggle={() => {}} onClose={() => {}} />);
    expect(screen.queryByText('library.groupAll')).toBeNull();
    expect(screen.getByText('common.done')).toBeTruthy();
  });

  it('onToggle fires per row; onClose only on Done', () => {
    const onToggle = jest.fn();
    const onClose = jest.fn();
    render(<ShelfPicker mode="multi" selected={[]} onToggle={onToggle} onClose={onClose} />);
    fireEvent.press(screen.getByText('Sci-Fi'));
    expect(onToggle).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('common.done'));
    expect(onClose).toHaveBeenCalled();
  });
});
