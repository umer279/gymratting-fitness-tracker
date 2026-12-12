/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './index.tsx',
    './App.tsx',
    './constants.ts',
    './components/**/*.{ts,tsx}',
    './context/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  // Apply hover styles only on devices that really hover. On touch screens a
  // :hover style makes iOS swallow the first tap ("double tap" bug).
  future: {
    hoverOnlyWhenSupported: true,
  },
  theme: {
    extend: {
      colors: {
        bg: '#0a0b0d',
        surface: '#131518',
        raised: '#1b1e23',
        line: '#2a2e35',
        ink: '#f3f4f6',
        muted: '#949ba6',
        faint: '#636a75',
        accent: {
          DEFAULT: '#d4ff3a',
          strong: '#e3ff7a',
          ink: '#0a0b0d',
        },
        warmup: '#ffb547',
        cardio: '#4fd1ff',
        danger: '#ff5d5d',
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'],
        display: ['"Barlow Condensed"', '"Inter Variable"', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        '2xl': '1.25rem',
      },
      keyframes: {
        'sheet-in': { from: { transform: 'translateY(100%)' }, to: { transform: 'translateY(0)' } },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'toast-in': { from: { opacity: '0', transform: 'translate(-50%, -8px)' }, to: { opacity: '1', transform: 'translate(-50%, 0)' } },
      },
      animation: {
        'sheet-in': 'sheet-in 220ms cubic-bezier(0.2, 0.9, 0.3, 1)',
        'fade-in': 'fade-in 160ms ease-out',
        'toast-in': 'toast-in 200ms ease-out',
      },
    },
  },
  plugins: [],
};
