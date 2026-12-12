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
  theme: {
    extend: {
      colors: {
        'electric-blue': {
          50: '#f0f8ff',
          100: '#e0f1ff',
          200: '#c4e6ff',
          300: '#99d7ff',
          400: '#66bfff',
          500: '#3fa3ff',
          600: '#2185ff',
          700: '#156fff',
          800: '#1859cf',
          900: '#1a4aa6',
          950: '#132e69',
        },
      },
    },
  },
  plugins: [],
};
