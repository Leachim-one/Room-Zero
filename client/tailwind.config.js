const warmNeutral = {
  50: '#FAF9F6',
  100: '#F7F5F0',
  200: '#E4DFD5',
  300: '#D2CBC0',
  400: '#A39C91',
  500: '#666058',
  600: '#4E4942',
  700: '#38342F',
  800: '#2E2B27',
  900: '#1A1917',
  950: '#121110',
};

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Warm Studio Neutrals replacing cold navy slate tones globally
        slate: warmNeutral,
        room: warmNeutral,
        // Semantic Design Tokens
        canvas: 'var(--bg-canvas)',
        surface: 'var(--bg-surface)',
        elevated: 'var(--bg-elevated)',
        inset: 'var(--bg-inset)',
        ink: 'var(--text-primary)',
        'ink-secondary': 'var(--text-secondary)',
        'ink-muted': 'var(--text-muted)',
        brand: 'var(--accent)',
        'brand-hover': 'var(--accent-hover)',
        'brand-ink': 'var(--accent-ink)',
        'brand-tint': 'var(--accent-tint)',
        line: 'var(--border-subtle)',
        'line-strong': 'var(--border-strong)',
        // Design Tokens: The Mentor (Muted Studio Indigo/Blue Accent)
        mentor: {
          50: '#f0f9ff',
          100: '#e0f2fe',
          200: '#bae6fd',
          300: '#7dd3fc',
          400: '#38bdf8',
          500: '#0284c7',
          600: '#0369a1',
          700: '#075985',
          800: '#0c4a6e',
          900: '#082f49',
          950: '#031c2d',
        },
        // Design Tokens: The Drill Instructor (Restrained Terracotta/Crimson)
        drill: {
          50: '#fef2f2',
          100: '#fee2e2',
          200: '#fecaca',
          300: '#fca5a5',
          400: '#f87171',
          500: '#ef4444',
          600: '#dc2626',
          700: '#b91c1c',
          800: '#991b1b',
          900: '#7f1d1d',
          950: '#450a0a',
        },
        // State Tokens
        state: {
          success: '#10b981',
          warning: '#f59e0b',
          danger: '#ef4444',
          info: '#0284c7',
        },
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans Variable"', '"Plus Jakarta Sans"', '"Inter Fallback"', 'system-ui', '-apple-system', 'sans-serif'],
        sans: ['"Inter Variable"', 'Inter', '"Inter Fallback"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono Variable"', '"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        subtle: 'var(--shadow-sm)',
        card: 'var(--shadow-sm)',
        elevation: 'var(--shadow-md)',
      },
      animation: {
        'fade-in': 'fadeIn 0.25s ease-out forwards',
        'pulse-fast': 'pulse 1s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        shimmer: 'shimmer 2s infinite linear',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
    },
  },
  plugins: [],
}
