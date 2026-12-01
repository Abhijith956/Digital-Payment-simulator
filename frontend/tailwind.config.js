/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          800: '#162447',
          900: '#0f172a',
          950: '#090f1e',
        },
      },
    },
  },
  plugins: [],
};

