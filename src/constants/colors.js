// Single source of truth for every color token in the app.
//
// CommonJS on purpose: tailwind.config.js (Node `require`) and the TS app code (via
// `@/constants/theme`'s re-export) both read from THIS file, so a token can never drift
// between className-land (`bg-brand`) and JS-land (`Palette.brand`) again. Previously the
// same hex lived in three places (tailwind config, Palette, inline literals) and was kept
// in sync by hand.
//
// "Antiquarian library" palette — warm paper, forest ink, antique gold.

/** Tailwind-shaped color scales. Consumed verbatim by tailwind.config.js. */
const scales = {
  brand: {
    DEFAULT: '#2E5E4E',
    50: '#EAF1EE',
    100: '#CFE2DA',
    400: '#3C7A64',
    500: '#2E5E4E',
    600: '#244B3F',
    700: '#1A3A30',
  },
  gold: {
    DEFAULT: '#C0872F',
    100: '#F4E6CC',
    600: '#A06E1E',
  },
  paper: {
    DEFAULT: '#F5F0E6', // light page
    dark: '#15120D', // candle-lit study
  },
  surface: {
    DEFAULT: '#FFFDF8', // card on light
    dark: '#1F1A14', // card on dark
  },
  ink: {
    DEFAULT: '#211C15',
    soft: '#5B5346',
    dark: '#ECE5D6',
  },
};

/** Flat JS-side tokens (icons, ActivityIndicator, static styles, inline rgba needs). */
const palette = {
  brand: scales.brand.DEFAULT,
  brandDark: scales.brand[400],
  gold: scales.gold.DEFAULT,
  goldDeep: scales.gold[600],
  paper: scales.paper.DEFAULT,
  paperDark: scales.paper.dark,
  surface: scales.surface.DEFAULT,
  surfaceDark: scales.surface.dark,
  ink: scales.ink.DEFAULT,
  inkDark: scales.ink.dark,
  inkSoft: scales.ink.soft,
  // Muted grays for placeholders / secondary chrome (tailwind neutral-400/500 family).
  neutral: '#9CA3AF',
  neutralDark: '#6B7280',
  // Static-styled Chip needs the full inactive set (see Chip.tsx battle-scar comment).
  neutral100: '#F5F5F5',
  neutral200: '#E5E5E5',
  neutral300: '#D4D4D4',
  neutral600: '#525252',
  neutral700: '#404040',
  neutral800: '#262626',
  danger: '#DC2626',
  dangerSoft: '#FCA5A5',
  // Muted brick red for error-detail text on paper (crash screen) — calmer than `danger`.
  dangerMuted: '#9B5050',
  // Bright success green — must read against a live camera feed, not the paper bg.
  success: '#4ADE80',
  white: '#FFFFFF',
  black: '#000000',
};

/**
 * Hex (#RRGGBB) → rgba() string with the given alpha. Replaces the hand-written
 * `rgba(46,94,78,0.08)`-style literals that silently detached from the brand token.
 * @param {string} hex - '#RRGGBB'
 * @param {number} alpha - 0..1
 * @returns {string} 'rgba(r,g,b,a)'
 */
function withAlpha(hex, alpha) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`withAlpha expects #RRGGBB, got: ${hex}`);
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 0xff;
  const g = (n >> 8) & 0xff;
  const b = n & 0xff;
  return `rgba(${r},${g},${b},${alpha})`;
}

module.exports = { scales, palette, withAlpha };
