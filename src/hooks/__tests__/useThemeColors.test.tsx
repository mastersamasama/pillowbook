import { renderHook } from '@testing-library/react-native';

import { Palette } from '@/constants/theme';
import { useThemeColors } from '@/hooks/useThemeColors';

// jest.setup.js mocks nativewind's useColorScheme to 'light'; flip it per-test.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nw = require('nativewind');

describe('useThemeColors', () => {
  const origUseColorScheme = nw.useColorScheme;
  afterEach(() => {
    nw.useColorScheme = origUseColorScheme;
  });

  it('light scheme → paper/ink light tokens', () => {
    const { result } = renderHook(() => useThemeColors());
    expect(result.current.dark).toBe(false);
    expect(result.current.paper).toBe(Palette.paper);
    expect(result.current.ink).toBe(Palette.ink);
    expect(result.current.headerBg).toBe(Palette.paper);
    expect(result.current.headerTint).toBe(Palette.ink);
  });

  it('dark scheme → dark tokens', () => {
    nw.useColorScheme = () => ({ colorScheme: 'dark', setColorScheme: jest.fn() });
    const { result } = renderHook(() => useThemeColors());
    expect(result.current.dark).toBe(true);
    expect(result.current.paper).toBe(Palette.paperDark);
    expect(result.current.ink).toBe(Palette.inkDark);
    expect(result.current.headerBg).toBe(Palette.paperDark);
    expect(result.current.headerTint).toBe(Palette.inkDark);
    expect(result.current.surface).toBe(Palette.surfaceDark);
    expect(result.current.neutral).toBe(Palette.neutralDark);
  });
});
