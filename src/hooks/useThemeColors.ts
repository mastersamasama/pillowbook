// Per-scheme color selection in one place. Every screen/layout that needs "the right color
// for the current theme" reads this instead of re-deriving `dark ? hexA : hexB` locally —
// previously the header bg/tint ternaries were copy-pasted across _layout.tsx and
// settings/_layout.tsx with raw hex literals.
//
// Uses nativewind's useColorScheme (NOT react-native's) so the value follows the user's
// in-app theme override, not just the OS scheme. See
// pat-nativewind-usecolorscheme-for-runtime-theme-override.

import { useColorScheme } from 'nativewind';

import { Palette } from '@/constants/theme';

export interface ThemeColors {
  dark: boolean;
  /** Page background (paper). Also what react-navigation contentStyle should use. */
  paper: string;
  /** Card background. */
  surface: string;
  /** Primary text/icon ink. */
  ink: string;
  /** Muted/placeholder gray that stays legible in either scheme. */
  neutral: string;
  /** react-navigation header background — same as paper by design (seamless header). */
  headerBg: string;
  /** react-navigation header tint (title + back arrow). */
  headerTint: string;
}

export function useThemeColors(): ThemeColors {
  const dark = useColorScheme().colorScheme === 'dark';
  return {
    dark,
    paper: dark ? Palette.paperDark : Palette.paper,
    surface: dark ? Palette.surfaceDark : Palette.surface,
    ink: dark ? Palette.inkDark : Palette.ink,
    neutral: dark ? Palette.neutralDark : Palette.neutral,
    headerBg: dark ? Palette.paperDark : Palette.paper,
    headerTint: dark ? Palette.inkDark : Palette.ink,
  };
}
