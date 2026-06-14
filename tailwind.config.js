/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  // 'class' so NativeWind's `useColorScheme().setColorScheme(...)` can override the
  // device scheme at runtime (Settings → Theme: System / Light / Dark).
  darkMode: 'class',
  theme: {
    extend: {
      // Single source of truth — same module the app's Palette reads from.
      colors: require('./src/constants/colors').scales,
      fontFamily: {
        // Distinctive serif for book titles / headings (editorial feel).
        display: ['Georgia', 'Iowan Old Style', 'Palatino', 'Times New Roman', 'serif'],
        serif: ['Georgia', 'Iowan Old Style', 'Palatino', 'Times New Roman', 'serif'],
      },
    },
  },
  plugins: [],
};
