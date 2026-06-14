/**
 * @jest-environment jsdom
 */
jest.mock('@/lib/log', () => ({
  __esModule: true,
  exportLog: jest.fn().mockResolvedValue(true),
  logError: jest.fn(),
}));

import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { RootErrorBoundary } from '../RootErrorBoundary';
import * as Log from '@/lib/log';

function Bomb({ throwNow }: { throwNow: boolean }): React.ReactElement {
  if (throwNow) throw new Error('boom in render');
  return <Text>OK</Text>;
}

beforeEach(() => {
  jest.clearAllMocks();
  // Suppress noisy console.error from React's caught-by-boundary message during these tests.
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('RootErrorBoundary', () => {
  it('renders children when no error', () => {
    render(
      <RootErrorBoundary>
        <Bomb throwNow={false} />
      </RootErrorBoundary>,
    );
    expect(screen.getByText('OK')).toBeTruthy();
  });

  it('renders fallback UI when child throws and logs the error', () => {
    render(
      <RootErrorBoundary>
        <Bomb throwNow={true} />
      </RootErrorBoundary>,
    );
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(screen.getByText('boom in render')).toBeTruthy();
    expect(Log.logError).toHaveBeenCalledWith('react-boundary', expect.any(Error), expect.any(Object));
  });

  it('Export crash log button calls exportLog', () => {
    render(
      <RootErrorBoundary>
        <Bomb throwNow={true} />
      </RootErrorBoundary>,
    );
    fireEvent.press(screen.getByText('Export crash log'));
    expect(Log.exportLog).toHaveBeenCalled();
  });

  it('Try again resets state — children render once they stop throwing', () => {
    // Use a small stateful wrapper so we can flip the prop after retry.
    function Wrap(): React.ReactElement {
      const [armed, setArmed] = (require('react') as typeof import('react')).useState(true);
      return (
        <>
          <RootErrorBoundary>
            <Bomb throwNow={armed} />
          </RootErrorBoundary>
          <Text onPress={() => setArmed(false)}>disarm</Text>
        </>
      );
    }
    render(<Wrap />);
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    fireEvent.press(screen.getByText('disarm'));
    fireEvent.press(screen.getByText('Try again'));
    expect(screen.getByText('OK')).toBeTruthy();
  });
});
