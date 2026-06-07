/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        surface: {
          0: '#0a0b0e',
          1: '#0f1117',
          2: '#151822',
          3: '#1c2030',
          4: '#232840',
        },
        accent: {
          cyan: '#00d4ff',
          green: '#00ff88',
          red: '#ff3860',
          orange: '#ff8c42',
          purple: '#a855f7',
          yellow: '#ffd700',
        },
        border: {
          dim: '#1e2535',
          base: '#2a3045',
          bright: '#3a4560',
        },
        text: {
          primary: '#e2e8f0',
          secondary: '#8892a4',
          dim: '#4a5568',
        },
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'blink': 'blink 1s step-end infinite',
        'slide-up': 'slideUp 0.3s ease-out',
        'fade-in': 'fadeIn 0.2s ease-out',
      },
      keyframes: {
        blink: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0' },
        },
        slideUp: {
          '0%': { transform: 'translateY(8px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
      },
    },
  },
  plugins: [],
};
