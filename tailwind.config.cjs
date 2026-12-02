/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/renderer/**/*.html', './src/renderer/**/*.ts', './src/features/**/ui/**/*.ts', './src/shared/ui/**/*.ts'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'sans-serif'] }
    }
  },
  plugins: []
};
