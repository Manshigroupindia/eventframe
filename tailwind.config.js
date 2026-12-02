/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: {
          50: '#FDFBF7',
          100: '#FAF7F2',
          200: '#F3ECE1',
          300: '#EAE0D0',
          400: '#D8CBB8',
        },
        navy: {
          700: '#1D325E',
          800: '#132342',
          900: '#0F1E3D',
          950: '#091329',
        },
        crimson: {
          500: '#D1262D',
          600: '#B81D24',
          700: '#99151B',
        },
        amberwarm: {
          400: '#F7C242',
          500: '#F5B82E',
          600: '#E0A116',
        },
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        script: ['"Caveat"', 'cursive'],
      },
      boxShadow: {
        card: '0 8px 30px rgba(15, 30, 61, 0.06)',
        'card-hover': '0 14px 36px rgba(15, 30, 61, 0.11)',
        pill: '0 6px 18px rgba(184, 29, 36, 0.22)',
      },
    },
  },
  plugins: [],
};
