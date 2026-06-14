// App-wide design tokens. Color truth lives in `Palette` (JS reads: icons, ActivityIndicator,
// inline rgba) and tailwind.config.js (className tokens) — unifying the two is tracked as the
// theme-system-unification spec.

import '@/global.css';

import { Platform } from 'react-native';

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;

/**
 * JS-side color tokens. lucide icons take a `color` prop (not a className), static-styled
 * components need literal values, and ActivityIndicator/placeholderTextColor are JS props —
 * they all read from here. The values live in `src/constants/colors.js`, the SAME module
 * `tailwind.config.js` requires, so className tokens and JS tokens can never drift.
 * `withAlpha(Palette.brand, 0.12)` replaces hand-written rgba literals.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const tokens = require('./colors') as {
  palette: Record<
    | 'brand' | 'brandDark' | 'gold' | 'goldDeep' | 'paper' | 'paperDark' | 'surface'
    | 'surfaceDark' | 'ink' | 'inkDark' | 'inkSoft' | 'neutral' | 'neutralDark'
    | 'neutral100' | 'neutral200' | 'neutral300' | 'neutral600' | 'neutral700' | 'neutral800'
    | 'danger' | 'dangerSoft' | 'dangerMuted' | 'success' | 'white' | 'black',
    string
  >;
  withAlpha: (hex: string, alpha: number) => string;
};

export const Palette = tokens.palette;
export const withAlpha = tokens.withAlpha;

/** Muted/placeholder gray that stays legible in either scheme. */
export function neutralFor(dark: boolean): string {
  return dark ? Palette.neutralDark : Palette.neutral;
}

/** Primary text/icon ink for the given scheme. */
export function inkFor(dark: boolean): string {
  return dark ? Palette.inkDark : Palette.ink;
}
