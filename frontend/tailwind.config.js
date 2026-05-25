/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        valkey: {
          50: '#fff1f2',
          100: '#ffe4e6',
          400: '#fb7185',
          500: '#ff4a5a', // Vibrant Valkey brand primary red-orange
          600: '#e11d48',
          700: '#be123c',
        },
        dark: {
          50: '#f8fafc',
          900: '#0f172a',
          950: '#0b0f19', // Premium, deep midnight slate background
        }
      },
      fontFamily: {
        sans: ['Outfit', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glass: '0 8px 32px 0 rgba(0, 0, 0, 0.37)',
      }
    },
  },
  plugins: [],
}
