/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/client/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          emerald: '#047857',
          forest: '#064E3B',
          mint: '#ECFDF5',
          surface: '#F7F9F6',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          'Noto Sans',
          'Noto Sans Devanagari',
          'Noto Sans Kannada',
          'Noto Sans Tamil',
          'Noto Sans Telugu',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(6, 78, 59, 0.06), 0 1px 2px -1px rgba(6, 78, 59, 0.04)',
        elevated: '0 10px 25px -5px rgba(6, 78, 59, 0.1), 0 4px 10px -4px rgba(6, 78, 59, 0.06)',
      },
    },
  },
  plugins: [],
};
