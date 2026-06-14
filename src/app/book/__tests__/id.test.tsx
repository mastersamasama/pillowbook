jest.mock('expo-router', () => ({
  useLocalSearchParams: jest.fn(),
}));

let receivedBook: { id?: string } | undefined;
jest.mock('@/components/BookScreen', () => ({
  BookScreen: (props: { book?: { id?: string } }) => {
    receivedBook = props.book;
    return null;
  },
}));

import * as Router from 'expo-router';
import { render, screen } from '@testing-library/react-native';

import BookDetailScreen from '../[id]';
import { createBook, resetAll } from '@/db/store';

beforeEach(async () => {
  await resetAll();
  receivedBook = undefined;
});

describe('BookDetailScreen', () => {
  it('renders not-found message when id does not match', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Router.useLocalSearchParams as jest.Mock).mockReturnValue({ id: 'nope' });
    render(<BookDetailScreen />);
    expect(screen.getByText('book.notFound')).toBeTruthy();
    expect(receivedBook).toBeUndefined();
  });

  it('renders BookScreen with the matching book', () => {
    const b = createBook({ title: 'A' });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Router.useLocalSearchParams as jest.Mock).mockReturnValue({ id: b.id });
    render(<BookDetailScreen />);
    expect(receivedBook?.id).toBe(b.id);
  });
});
