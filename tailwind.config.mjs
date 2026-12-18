/* eslint-disable @typescript-eslint/no-require-imports */
import plugin from 'tailwindcss/plugin'
import { cssVariables } from './src/cssVariables.js'

const { breakpoints, container } = cssVariables

/** @type {import('tailwindcss').Config} */
const config = {
  content: [
    './pages/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './app/**/*.{ts,tsx}',
    './src/**/*.{ts,tsx}',
  ],
  darkMode: ['selector', '[data-theme="dark"]'],
  plugins: [
    require('tailwindcss-animate'),
    require('@tailwindcss/typography'),
    require('@tailwindcss/container-queries'),
    // Printing, on a page wide enough for the multi-column forecast layouts. Browsers lay print
    // out against the paper box (a US Letter page with our 0.5in margins is ~720px), so this
    // matches on a phone and a desktop alike: the printed forecast should not depend on the screen
    // it was printed from. Plugin variants sort before the screens, so `:root` adds the specificity
    // to override `md:`/`lg:`. Not a `raw` screen: any object screen makes Tailwind drop every
    // `max-*`/`min-*` variant.
    plugin(({ addVariant }) =>
      addVariant('printWide', '@media print and (min-width: 700px) { :root & }'),
    ),
  ],
  prefix: '',
  theme: {
    screens: {
      sm: `${breakpoints.sm}px`,
      md: `${breakpoints.md}px`,
      lg: `${breakpoints.lg}px`,
      xl: `${breakpoints.xl}px`,
      '2xl': `${breakpoints['2xl']}px`,
      '3xl': `${breakpoints['3xl']}px`,
    },
    container: {
      center: true,
      padding: {
        '2xl': '2rem',
        DEFAULT: '1rem',
        lg: '2rem',
        md: '2rem',
        sm: '1rem',
        xl: '2rem',
      },
      screens: {
        sm: `${container.sm / 16}rem`,
        md: `${container.md / 16}rem`,
        lg: `${container.lg / 16}rem`,
        xl: `${container.xl / 16}rem`,
        '2xl': `${container['2xl'] / 16}rem`,
      },
    },
    extend: {
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      colors: {
        background: 'var(--background)',
        foreground: 'var(--foreground)',
        card: {
          DEFAULT: 'var(--card)',
          foreground: 'var(--card-foreground)',
        },
        popover: {
          DEFAULT: 'var(--popover)',
          foreground: 'var(--popover-foreground)',
        },
        primary: {
          DEFAULT: 'var(--primary)',
          foreground: 'var(--primary-foreground)',
          hover: 'var(--primary-hover)',
        },
        secondary: {
          DEFAULT: 'var(--secondary)',
          foreground: 'var(--secondary-foreground)',
          hover: 'var(--secondary-hover)',
        },
        muted: {
          DEFAULT: 'var(--muted)',
          foreground: 'var(--muted-foreground)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          foreground: 'var(--accent-foreground)',
        },
        destructive: {
          DEFAULT: 'var(--destructive)',
          foreground: 'var(--destructive-foreground)',
          hover: 'var(--destructive-hover)',
        },
        nav: {
          underline: 'var(--nav-underline)',
        },
        border: 'var(--border)',
        input: 'var(--input)',
        ring: 'var(--ring)',
        header: {
          DEFAULT: 'var(--header)',
          foreground: 'var(--header-foreground)',
          'foreground-highlight': 'var(--header-foreground-highlight)',
        },
        footer: {
          DEFAULT: 'var(--footer)',
          foreground: 'var(--footer-foreground)',
          'foreground-highlight': 'var(--footer-foreground-highlight)',
        },
        callout: {
          DEFAULT: 'var(--callout)',
          foreground: 'var(--callout-foreground)',
          hover: 'var(--callout-hover)',
        },
        brand: {
          DEFAULT: 'var(--brand-500)',
          50: 'var(--brand-50)',
          100: 'var(--brand-100)',
          200: 'var(--brand-200)',
          300: 'var(--brand-300)',
          400: 'var(--brand-400)',
          500: 'var(--brand-500)',
          600: 'var(--brand-600)',
          700: 'var(--brand-700)',
          800: 'var(--brand-800)',
          900: 'var(--brand-900)',
          950: 'var(--brand-950)',
          foreground: {
            DEFAULT: 'var(--brand-foreground-500)',
            50: 'var(--brand-foreground-50)',
            100: 'var(--brand-foreground-100)',
            200: 'var(--brand-foreground-200)',
            300: 'var(--brand-foreground-300)',
            400: 'var(--brand-foreground-400)',
            500: 'var(--brand-foreground-500)',
            600: 'var(--brand-foreground-600)',
            700: 'var(--brand-foreground-700)',
            800: 'var(--brand-foreground-800)',
            900: 'var(--brand-foreground-900)',
            950: 'var(--brand-foreground-950)',
          },
        },
        success: 'var(--success)',
        warning: 'var(--warning)',
        error: 'var(--error)',
      },
      fontFamily: {
        sans: ['var(--font-lato)'],
        'a3-body': ['var(--font-libre-franklin)', 'sans-serif'],
      },
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' },
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' },
        },
      },
      typography: () => ({
        DEFAULT: {
          css: [
            {
              '--tw-prose-body': 'var(--text)',
              '--tw-prose-bold': 'var(--text)',
              '--tw-prose-headings': 'var(--text)',
              '--tw-prose-links': 'var(--link)',
              h1: {
                fontWeight: 'normal',
                marginBottom: '0.25em',
              },
              p: {
                marginTop: '1em',
                marginBottom: '1em',
                lineHeight: 1.4,
              },
              hr: {
                marginTop: '0.6em',
                marginBottom: '0.6em',
              },
              strong: {
                fontWeight: 800,
              },
            },
          ],
        },
        base: {
          css: [
            {
              h2: {
                fontSize: '1.5rem',
                fontWeight: 600,
              },
              h3: {
                fontSize: '1.25rem',
                fontWeight: 600,
              },
              h4: {
                fontSize: '1.15rem',
                fontWeight: 600,
              },
            },
          ],
        },
        md: {
          css: [
            {
              h2: {
                fontSize: '1.8rem',
                fontWeight: 600,
              },
              h3: {
                fontSize: '1.5rem',
                fontWeight: 600,
              },
              h4: {
                fontSize: '1.25rem',
                fontWeight: 600,
              },
            },
          ],
        },
      }),
    },
  },
}

export default config
