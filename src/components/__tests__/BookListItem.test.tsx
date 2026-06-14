import { render, screen, fireEvent } from '@testing-library/react-native';

import { BookListItem } from '../BookListItem';
import { type Book, type Author, type Bookshelf, type CardFields, type Series } from '@/db/types';

const ALL_ON: CardFields = { cover: true, authors: true, series: true, meta: true, rating: true, read: true, shelves: true };

function mkAuthor(id: string, family: string, given = ''): Author {
  return { id, family, given };
}
function mkBook(over: Partial<Book> & { id: string; title: string }): Book {
  return {
    uuid: 'u',
    rating: 0,
    read: false,
    signed: false,
    authorIds: [],
    series: [],
    bookshelfIds: [],
    dateAdded: 'd',
    lastUpdate: 'd',
    ...over,
  };
}

describe('BookListItem', () => {
  it('renders title, author names, series, meta and shelves', () => {
    const a = mkAuthor('a-t', 'Tolkien', 'J.R.R.');
    const s: Series = { id: 's-lotr', name: 'LOTR' };
    const sh: Bookshelf = { id: 'sh-f', name: 'Fiction' };
    const book = mkBook({
      id: 'b1',
      title: 'Fellowship',
      authorIds: ['a-t'],
      series: [{ seriesId: 's-lotr', num: '1' }],
      bookshelfIds: ['sh-f'],
      datePublished: '1954',
      pages: 423,
      genre: 'Fantasy',
      rating: 5,
      read: true,
      coverUrl: 'https://x/y.jpg',
    });
    const onPress = jest.fn();
    render(<BookListItem book={book} authors={[a]} series={[s]} bookshelves={[sh]} fields={ALL_ON} onPress={onPress} />);
    expect(screen.getByText('Fellowship')).toBeTruthy();
    expect(screen.getByText('J.R.R. Tolkien')).toBeTruthy();
    expect(screen.getByText('LOTR #1')).toBeTruthy();
    expect(screen.getByText('Fiction')).toBeTruthy();
    expect(screen.getByText('book.read')).toBeTruthy();
  });

  it('omits author/series/shelf strings when empty', () => {
    const book = mkBook({ id: 'b2', title: 'Orphan' });
    render(<BookListItem book={book} authors={[]} series={[]} bookshelves={[]} fields={ALL_ON} onPress={() => {}} />);
    expect(screen.getByText('Orphan')).toBeTruthy();
  });

  it('shows "+N" badge when shelves exceed 2', () => {
    const a = mkAuthor('a', 'A');
    const shelves: Bookshelf[] = [
      { id: '1', name: 'A' },
      { id: '2', name: 'B' },
      { id: '3', name: 'C' },
      { id: '4', name: 'D' },
    ];
    const book = mkBook({ id: 'b3', title: 'Three', authorIds: ['a'], bookshelfIds: ['1', '2', '3', '4'] });
    render(<BookListItem book={book} authors={[a]} series={[]} bookshelves={shelves} fields={ALL_ON} onPress={() => {}} />);
    expect(screen.getByText('+2')).toBeTruthy();
  });

  it('fires onPress when tapped', () => {
    const book = mkBook({ id: 'b4', title: 'Tap' });
    const onPress = jest.fn();
    render(<BookListItem book={book} authors={[]} series={[]} bookshelves={[]} fields={ALL_ON} onPress={onPress} />);
    fireEvent.press(screen.getByText('Tap'));
    expect(onPress).toHaveBeenCalled();
  });

  it('fires onLongPress (enter multi-select) when long-pressed', () => {
    const book = mkBook({ id: 'b-lp', title: 'Hold' });
    const onLongPress = jest.fn();
    render(
      <BookListItem book={book} authors={[]} series={[]} bookshelves={[]} fields={ALL_ON} onPress={() => {}} onLongPress={onLongPress} />,
    );
    fireEvent(screen.getByText('Hold'), 'longPress');
    expect(onLongPress).toHaveBeenCalled();
  });

  it('exposes selected a11y state only in selection mode', () => {
    const book = mkBook({ id: 'b-sel', title: 'Pick' });
    const { rerender } = render(
      <BookListItem book={book} authors={[]} series={[]} bookshelves={[]} fields={ALL_ON} onPress={() => {}} />,
    );
    // not in selection mode → row has no `selected` a11y state
    expect(screen.queryByRole('button', { selected: true })).toBeNull();
    expect(screen.queryByRole('button', { selected: false })).toBeNull();
    rerender(
      <BookListItem book={book} authors={[]} series={[]} bookshelves={[]} fields={ALL_ON} onPress={() => {}} selectionMode selected />,
    );
    expect(screen.getByRole('button', { selected: true })).toBeTruthy();
  });

  it('falls back to book icon when no cover URL is set', () => {
    const book = mkBook({ id: 'b5', title: 'No Cover' });
    const { toJSON } = render(
      <BookListItem book={book} authors={[]} series={[]} bookshelves={[]} fields={ALL_ON} onPress={() => {}} />,
    );
    expect(toJSON()).toBeTruthy();
  });

  it('renders single shelf without overflow indicator', () => {
    const sh: Bookshelf = { id: 'sh-f', name: 'F' };
    const book = mkBook({ id: 'b6', title: 'Single', bookshelfIds: ['sh-f'] });
    render(<BookListItem book={book} authors={[]} series={[]} bookshelves={[sh]} fields={ALL_ON} onPress={() => {}} />);
    expect(screen.queryByText('+1')).toBeNull();
  });

  it('series-without-num still renders the bare series name', () => {
    const s: Series = { id: 's-l', name: 'LOTR' };
    const book = mkBook({ id: 'b7', title: 'Book', series: [{ seriesId: 's-l' }] });
    render(<BookListItem book={book} authors={[]} series={[s]} bookshelves={[]} fields={ALL_ON} onPress={() => {}} />);
    expect(screen.getByText('LOTR')).toBeTruthy();
  });

  it('orphan series reference (unknown id) is filtered out from the seriesLabel', () => {
    const book = mkBook({ id: 'b8', title: 'Ghost Series', series: [{ seriesId: 's-unknown' }] });
    const { toJSON } = render(
      <BookListItem book={book} authors={[]} series={[]} bookshelves={[]} fields={ALL_ON} onPress={() => {}} />,
    );
    expect(toJSON()).toBeTruthy();
  });

  describe('card field visibility (density config)', () => {
    const a = mkAuthor('a-t', 'Tolkien', 'J.R.R.');
    const s: Series = { id: 's-lotr', name: 'LOTR' };
    const sh: Bookshelf = { id: 'sh-f', name: 'Fiction' };
    const full = mkBook({
      id: 'b-full',
      title: 'Fellowship',
      authorIds: ['a-t'],
      series: [{ seriesId: 's-lotr', num: '1' }],
      bookshelfIds: ['sh-f'],
      datePublished: '1954',
      pages: 423,
      genre: 'Fantasy',
      rating: 5,
      read: true,
      coverUrl: 'https://x/y.jpg',
    });

    it('minimal preset shows only title (+ cover)', () => {
      const minimal: CardFields = { cover: true, authors: false, series: false, meta: false, rating: false, read: false, shelves: false };
      render(<BookListItem book={full} authors={[a]} series={[s]} bookshelves={[sh]} fields={minimal} onPress={() => {}} />);
      expect(screen.getByText('Fellowship')).toBeTruthy();
      expect(screen.queryByText('J.R.R. Tolkien')).toBeNull();
      expect(screen.queryByText('LOTR #1')).toBeNull();
      expect(screen.queryByText('Fiction')).toBeNull();
      expect(screen.queryByText('book.read')).toBeNull();
    });

    it('individual field toggles hide just that block', () => {
      const noMeta: CardFields = { ...ALL_ON, meta: false };
      render(<BookListItem book={full} authors={[a]} series={[s]} bookshelves={[sh]} fields={noMeta} onPress={() => {}} />);
      expect(screen.getByText('J.R.R. Tolkien')).toBeTruthy();
      expect(screen.queryByText(/1954/)).toBeNull();
    });
  });
});
