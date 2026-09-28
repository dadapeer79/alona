/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        black: '#080808',
        dark: '#111111',
        mid: '#1a1a1a',
        neon: {
          DEFAULT: '#c8ff00',
          bright: '#ddff33',
          dim: '#8fb800',
        },
        // keep 'gold' alias pointing to neon for compatibility
        gold: {
          DEFAULT: '#c8ff00',
          light: '#ddff33',
          dark: '#8fb800',
        },
      },
      fontFamily: {
        heading: ['Bebas Neue', 'Impact', 'sans-serif'],
        body: ['Inter', 'sans-serif'],
        mono: ['Space Mono', 'monospace'],
        // backward-compat aliases
        accent: ['Space Mono', 'monospace'],
      },
      animation: {
        'float': 'float 6s ease-in-out infinite',
        'neon-pulse': 'neonPulse 2s ease-in-out infinite',
        'slide-up': 'slideUp 0.8s ease forwards',
        'fade-in': 'fadeIn 1s ease forwards',
        'spin-slow': 'spin 8s linear infinite',
        'marquee': 'marquee 20s linear infinite',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-20px)' },
        },
        neonPulse: {
          '0%, 100%': { boxShadow: '0 0 5px rgba(200,255,0,0.3)' },
          '50%': { boxShadow: '0 0 30px rgba(200,255,0,0.8), 0 0 60px rgba(200,255,0,0.3)' },
        },
        slideUp: {
          from: { opacity: '0', transform: 'translateY(30px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        fadeIn: {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        marquee: {
          '0%': { transform: 'translateX(0%)' },
          '100%': { transform: 'translateX(-50%)' },
        },
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-neon': 'linear-gradient(135deg, #c8ff00 0%, #ddff33 50%, #c8ff00 100%)',
        // compatibility alias
        'gradient-gold': 'linear-gradient(135deg, #c8ff00 0%, #ddff33 50%, #c8ff00 100%)',
      },
      letterSpacing: {
        'ultra': '0.4em',
        'super': '0.6em',
      },
    },
  },
  plugins: [],
};
