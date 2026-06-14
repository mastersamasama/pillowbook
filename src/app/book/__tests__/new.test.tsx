// app/book/new.tsx — small route wrapper that parses prefill JSON from the data param.
// We mock BookScreen so we can assert what prefill prop it receives.

jest.mock('expo-router', () => ({
  useLocalSearchParams: jest.fn(),
}));

let lastPrefill: unknown = undefined;
jest.mock('@/components/BookScreen', () => ({
  BookScreen: (props: { prefill?: unknown }) => {
    lastPrefill = props.prefill;
    return null;
  },
}));

import * as Router from 'expo-router';
import { render } from '@testing-library/react-native';

import NewBookScreen from '../new';

beforeEach(() => {
  lastPrefill = undefined;
});

describe('NewBookScreen', () => {
  it('passes undefined prefill when no data param', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Router.useLocalSearchParams as jest.Mock).mockReturnValue({});
    render(<NewBookScreen />);
    expect(lastPrefill).toBeUndefined();
  });

  it('parses valid JSON data into a Prefill', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Router.useLocalSearchParams as jest.Mock).mockReturnValue({
      data: JSON.stringify({ title: 'X', bookshelfIds: ['s1'] }),
    });
    render(<NewBookScreen />);
    expect(lastPrefill).toEqual({ title: 'X', bookshelfIds: ['s1'] });
  });

  it('falls back to undefined when data is not valid JSON', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Router.useLocalSearchParams as jest.Mock).mockReturnValue({ data: 'not-json' });
    render(<NewBookScreen />);
    expect(lastPrefill).toBeUndefined();
  });
});
