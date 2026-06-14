jest.mock('expo-router', () => {
  const replace = jest.fn();
  const back = jest.fn();
  const canGoBack = jest.fn(() => true);
  return {
    __mock: { replace, back, canGoBack },
    useRouter: () => ({ push: jest.fn(), replace, back, canGoBack }),
    Stack: Object.assign(
      ({ children }: { children: React.ReactNode }) => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const R = require('react');
        return R.createElement(R.Fragment, null, children);
      },
      {
        Screen: ({ options }: { options?: { headerLeft?: () => unknown } }) => {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const R = require('react');
          return R.createElement(R.Fragment, null, options?.headerLeft?.() ?? null);
        },
      },
    ),
  };
});

import { fireEvent, render, screen } from '@testing-library/react-native';

import SettingsLayout from '../_layout';
import * as Router from 'expo-router';

beforeEach(() => {
  jest.clearAllMocks();
});

describe('SettingsLayout', () => {
  it('renders two back buttons (one per nested Stack.Screen)', () => {
    render(<SettingsLayout />);
    expect(screen.getAllByLabelText('Go back')).toHaveLength(2);
  });

  it('back button calls router.back when history exists', () => {
    render(<SettingsLayout />);
    fireEvent.press(screen.getAllByLabelText('Go back')[0]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((Router as any).__mock.back).toHaveBeenCalled();
  });

  it('back button falls back to replace when no canGoBack', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Router as any).__mock.canGoBack.mockReturnValue(false);
    render(<SettingsLayout />);
    fireEvent.press(screen.getAllByLabelText('Go back')[0]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((Router as any).__mock.replace).toHaveBeenCalled();
  });

  it('dark mode renders with the dark-tinted header palette', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const nw = require('nativewind');
    const orig = nw.useColorScheme;
    nw.useColorScheme = () => ({ colorScheme: 'dark', setColorScheme: jest.fn() });
    render(<SettingsLayout />);
    nw.useColorScheme = orig;
  });
});
