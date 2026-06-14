import { Palette, withAlpha } from '@/constants/theme';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const tokens = require('@/constants/colors') as {
  scales: Record<string, Record<string, string>>;
  palette: Record<string, string>;
};

describe('color tokens — single source of truth', () => {
  it('Palette re-exports the same object tailwind.config.js requires', () => {
    expect(Palette).toBe(tokens.palette);
  });

  it('tailwind scales and Palette agree on the anchor tokens', () => {
    expect(tokens.scales.brand.DEFAULT).toBe(Palette.brand);
    expect(tokens.scales.gold.DEFAULT).toBe(Palette.gold);
    expect(tokens.scales.paper.DEFAULT).toBe(Palette.paper);
    expect(tokens.scales.paper.dark).toBe(Palette.paperDark);
    expect(tokens.scales.surface.DEFAULT).toBe(Palette.surface);
    expect(tokens.scales.ink.DEFAULT).toBe(Palette.ink);
    expect(tokens.scales.ink.dark).toBe(Palette.inkDark);
    expect(tokens.scales.ink.soft).toBe(Palette.inkSoft);
  });

  it('every palette entry is a well-formed #RRGGBB hex', () => {
    for (const [name, value] of Object.entries(tokens.palette)) {
      expect(value).toMatch(/^#[0-9A-F]{6}$/i);
      expect(name).toBeTruthy();
    }
  });
});

describe('withAlpha', () => {
  it('converts #RRGGBB + alpha to rgba()', () => {
    expect(withAlpha('#2E5E4E', 0.12)).toBe('rgba(46,94,78,0.12)');
    expect(withAlpha('#FFFFFF', 0.7)).toBe('rgba(255,255,255,0.7)');
    expect(withAlpha('#000000', 0)).toBe('rgba(0,0,0,0)');
  });

  it('throws on malformed input instead of silently producing garbage', () => {
    expect(() => withAlpha('2E5E4E', 0.5)).toThrow();
    expect(() => withAlpha('#FFF', 0.5)).toThrow();
    expect(() => withAlpha('rgba(0,0,0,1)', 0.5)).toThrow();
  });
});
