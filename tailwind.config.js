/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#1E3A8A', dark: '#172E6E', light: '#E8EDF8' },
      },
      // Nothing on screen is smaller than 20px.
      fontSize: {
        xs: ['20px', '28px'],
        sm: ['20px', '28px'],
        base: ['20px', '30px'],
        lg: ['22px', '32px'],
        xl: ['24px', '34px'],
        '2xl': ['28px', '38px'],
        '3xl': ['34px', '44px'],
        '4xl': ['40px', '50px'],
      },
      minHeight: { tap: '56px' },
      minWidth: { tap: '56px' },
      fontFamily: {
        sans: ['"Noto Sans"', '"Noto Sans Oriya"', '"Noto Sans Devanagari"', 'Kalinga', 'Nirmala UI', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
