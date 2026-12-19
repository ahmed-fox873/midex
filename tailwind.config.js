/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: { 950: '#04170f', 900: '#06231b', 800: '#0a2f24', 700: '#0d3d2e' },
        teal: { 500: '#0f766e', 400: '#14b8a6', 300: '#2dd4bf' },
        leaf: { 400: '#34d399', 300: '#6ee7b7' },
        solar: { 400: '#fbbf24', 300: '#fcd34d' },
        paper: '#f4f7f5',
      },
      fontFamily: {
        ar: ['Cairo', 'Tajawal', 'system-ui', 'sans-serif'],
        en: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: { glow: '0 0 40px -10px rgba(52,211,153,.45)' },
    },
  },
  plugins: [],
}
