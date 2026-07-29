/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./renderer/index.html', './renderer/src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        beacon: {
          bg: '#070b12',
          surface: '#0d1520',
          panel: '#111c2a',
          border: '#1e2d42',
          muted: '#6b7c93',
          text: '#e8eef7',
          accent: '#00d4aa',
          accentDim: '#00a884',
          warn: '#f5a623',
          danger: '#ff4d6a',
          info: '#3b82f6',
          safe: '#22c55e'
        }
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'Consolas', 'monospace'],
        display: ['"Space Grotesk"', 'Segoe UI', 'sans-serif']
      },
      boxShadow: {
        glow: '0 0 24px rgba(0, 212, 170, 0.15)',
        'glow-danger': '0 0 24px rgba(255, 77, 106, 0.2)',
        'glow-warn': '0 0 24px rgba(245, 166, 35, 0.2)',
        glass: '0 8px 32px rgba(0, 0, 0, 0.35)'
      },
      backgroundImage: {
        'grid-fade':
          'radial-gradient(ellipse at top, rgba(0,212,170,0.08), transparent 50%), linear-gradient(to bottom, #070b12, #0a1018)',
        'panel-glass':
          'linear-gradient(135deg, rgba(17,28,42,0.9), rgba(13,21,32,0.75))'
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'scan': 'scan 4s ease-in-out infinite'
      },
      keyframes: {
        scan: {
          '0%, 100%': { opacity: '0.4', transform: 'translateY(0)' },
          '50%': { opacity: '1', transform: 'translateY(4px)' }
        }
      }
    }
  },
  plugins: []
}
