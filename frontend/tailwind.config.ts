import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-be-vietnam)', 'Inter', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: {
        // Official SoICT - HUST Crimson Red palette mapped onto primary brand scale
        hust: {
          50: '#fdf2f4',
          100: '#fce7ea',
          200: '#f9d0d7',
          300: '#f4a8b5',
          400: '#ec758b',
          500: '#df4563',
          600: '#c02135',
          700: '#a11b2c',
          800: '#871828',
          900: '#741725',
          950: '#410810',
        },
        indigo: {
          50: '#fdf2f4',
          100: '#fce7ea',
          200: '#f9d0d7',
          300: '#f4a8b5',
          400: '#ec758b',
          500: '#df4563',
          600: '#c02135',
          700: '#a11b2c',
          800: '#871828',
          900: '#741725',
          950: '#410810',
        },
      },
    },
  },
  plugins: [],
};

export default config;
