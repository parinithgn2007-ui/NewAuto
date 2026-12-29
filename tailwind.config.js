/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#eef3f8',
          100: '#d5e1ee',
          200: '#acc3dc',
          300: '#7da0c4',
          400: '#4e7aa8',
          500: '#2d5784',
          600: '#1d4065',
          700: '#143250',
          800: '#0f2b46',
          900: '#0a1d30',
        },
        autoamber: {
          50: '#fffbeb',
          100: '#fef3c7',
          200: '#fde68a',
          300: '#fcd34d',
          400: '#fbbf24',
          500: '#f59e0b',
          600: '#d97706',
          700: '#b45309',
        },
      },
      fontFamily: {
        sans: ['"Inter"', '"Noto Sans Kannada"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px 0 rgba(15, 43, 70, 0.04), 0 1px 3px 0 rgba(15, 43, 70, 0.06)',
        'card-hover': '0 4px 12px -2px rgba(15, 43, 70, 0.08), 0 2px 4px -2px rgba(15, 43, 70, 0.05)',
      },
    },
  },
  plugins: [],
};
