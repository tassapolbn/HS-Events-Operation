/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#f0f5fa',
          100: '#dce8f3',
          200: '#bdd2e6',
          300: '#92b3d3',
          400: '#5f8dbb',
          500: '#3d6fa3',
          600: '#2d5885',
          700: '#24476c',
          800: '#1a3c5e',
          900: '#16304a',
          950: '#0e1f31'
        },
        gold: {
          50: '#fdf9eb',
          100: '#faf0c8',
          200: '#f5df8d',
          300: '#f0c94f',
          400: '#f0b323',
          500: '#dc9a15',
          600: '#bd760f',
          700: '#975410',
          800: '#7d4315',
          900: '#6a3717',
          950: '#3e1c09'
        }
      },
      fontFamily: {
        sans: ['Inter', 'Sarabun', 'system-ui', 'sans-serif'],
        thai: ['Sarabun', 'Inter', 'system-ui', 'sans-serif']
      },
      boxShadow: {
        // Navy-tinted instead of grey, so cards sit on the page rather than float in smoke
        card: '0 1px 2px rgba(16,48,74,.05), 0 10px 24px -18px rgba(16,48,74,.35)',
        lift: '0 2px 4px rgba(16,48,74,.06), 0 18px 34px -18px rgba(16,48,74,.45)'
      },
      transitionTimingFunction: {
        // Real springs written as curves; browsers without linear() use the default ease
        snap: 'linear(0, 0.067, 0.212, 0.383, 0.546, 0.687, 0.797, 0.881, 0.939, 0.978, 1.001, 1.013, 1.018, 1.019, 1.017, 1.014, 1.011, 1.008, 1.005, 1.003, 1.002, 1.001, 1)',
        settle: 'linear(0, 0.046, 0.148, 0.272, 0.398, 0.515, 0.617, 0.704, 0.774, 0.83, 0.874, 0.908, 0.934, 0.953, 0.967, 0.978, 0.985, 0.99, 0.994, 0.996, 0.998, 0.999, 1)',
        pop: 'linear(0, 0.159, 0.482, 0.812, 1.047, 1.168, 1.187, 1.146, 1.081, 1.022, 0.983, 0.966, 0.966, 0.975, 0.988, 0.998, 1.004, 1.007, 1.006, 1.004, 1.002, 1, 1)'
      },
      keyframes: {
        /* A strip of paper: thrown up, then falling and turning (see Celebration) */
        confetti: {
          '0%': { transform: 'translate3d(0, 0, 0)', opacity: '0', animationTimingFunction: 'cubic-bezier(0.12, 0.7, 0.3, 1)' },
          '5%': { opacity: '1' },
          '40%': { transform: 'translate3d(calc(var(--x) * 0.7), var(--y), 0) rotate3d(var(--ax), var(--ay), 0.5, calc(var(--r) * 0.45))', opacity: '1', animationTimingFunction: 'cubic-bezier(0.4, 0, 0.75, 0.6)' },
          '85%': { opacity: '1' },
          '100%': { transform: 'translate3d(var(--x), 24vh, 0) rotate3d(var(--ax), var(--ay), 0.5, var(--r))', opacity: '0' }
        },
        'shake': {"20%":{"transform":"translateX(-7px)"},"40%":{"transform":"translateX(6px)"},"60%":{"transform":"translateX(-4px)"},"80%":{"transform":"translateX(3px)"}},
        'page-in': {"from":{"opacity":"0","transform":"translateY(10px)"}},
        'dialog-in': {"from":{"opacity":"0","transform":"translateY(10px) scale(.97)"},"to":{"opacity":"1","transform":"none"}},
        'menu-in': {"from":{"opacity":"0","transform":"scale(.95)"}},
        'sheet-in': {"from":{"transform":"translateY(100%)"},"to":{"transform":"translateY(0)"}},
        'toast-in': {"from":{"opacity":"0","transform":"translateY(16px) scale(.96)"},"to":{"opacity":"1","transform":"none"}},
        'toast-out': {"to":{"opacity":"0","transform":"translateX(24px)"}},
        'timer': {"from":{"transform":"scaleX(1)"},"to":{"transform":"scaleX(0)"}},
        'check-draw': {"from":{"strokeDashoffset":"24"},"to":{"strokeDashoffset":"0"}},
        'shimmer': {"to":{"transform":"translateX(100%)"}},
        'bar-grow': {"from":{"transform":"translateX(-100%)"}},
        'ring-grow': {"from":{"strokeDasharray":"0 100"}},
        'ribbon-draw': {"from":{"strokeDashoffset":"100"}},
        'month-next': {"from":{"opacity":"0","transform":"translateX(28px)"},"to":{"opacity":"1","transform":"translateX(0)"}},
        'month-prev': {"from":{"opacity":"0","transform":"translateX(-28px)"},"to":{"opacity":"1","transform":"translateX(0)"}},
        'pulse-gold': {"from":{"boxShadow":"0 0 0 0 rgba(240,179,35,.6)"},"to":{"boxShadow":"0 0 0 9px rgba(240,179,35,0)"}},
        'bell': {"0%":{"transform":"rotate(0deg)"},"16.666666666666668%":{"transform":"rotate(14deg)"},"33.333333333333336%":{"transform":"rotate(-12deg)"},"50%":{"transform":"rotate(9deg)"},"66.66666666666667%":{"transform":"rotate(-6deg)"},"83.33333333333333%":{"transform":"rotate(3deg)"},"100%":{"transform":"rotate(0deg)"}},
        'badge-pop': {"0%":{"transform":"scale(.5)"},"60%":{"transform":"scale(1.18)"},"100%":{"transform":"scale(1)"}},
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(12px)' },
          to: { opacity: '1', transform: 'translateY(0)' }
        },
        'scale-in': {
          from: { opacity: '0', transform: 'scale(0.96)' },
          to: { opacity: '1', transform: 'scale(1)' }
        },
        /* Display board motion: enough to feel alive on a wall screen,
           never enough to pull the eye away from the work itself. */
        'rise-in': {
          from: { opacity: '0', transform: 'translateY(14px) scale(0.985)' },
          to: { opacity: '1', transform: 'none' }
        },
        'tick-pop': {
          '0%': { transform: 'scale(0.55)' },
          '60%': { transform: 'scale(1.18)' },
          '100%': { transform: 'scale(1)' }
        },
        'live-ring': {
          '0%': { boxShadow: '0 0 0 0 rgba(16,185,129,0.55)' },
          '70%': { boxShadow: '0 0 0 9px rgba(16,185,129,0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(16,185,129,0)' }
        },
        sheen: {
          '0%': { transform: 'translateX(-130%)' },
          '55%,100%': { transform: 'translateX(240%)' }
        },
        /* A new day on the board: its date tile turns over like a desk
           calendar page, a light sweeps across, and the banner glows once. */
        'day-flip': {
          '0%': { transform: 'perspective(600px) rotateX(-100deg)', opacity: '0' },
          '55%': { transform: 'perspective(600px) rotateX(14deg)', opacity: '1' },
          '80%': { transform: 'perspective(600px) rotateX(-5deg)' },
          '100%': { transform: 'perspective(600px) rotateX(0deg)' }
        },
        'day-sweep': {
          '0%': { transform: 'translateX(-120%) skewX(-14deg)', opacity: '0' },
          '15%': { opacity: '1' },
          '100%': { transform: 'translateX(380%) skewX(-14deg)', opacity: '0' }
        },
        'day-glow': {
          '0%': { transform: 'scale(0.975)', boxShadow: '0 0 0 0 var(--day-glow)' },
          '40%': { transform: 'scale(1.012)' },
          '100%': { transform: 'scale(1)', boxShadow: '0 0 0 18px rgba(255,255,255,0)' }
        },
        /* A job just ticked: green runs across the row, then settles into the done tint */
        'done-sweep': {
          '0%': { transform: 'scaleX(0)', opacity: '1' },
          '55%': { transform: 'scaleX(1)', opacity: '1' },
          '100%': { transform: 'scaleX(1)', opacity: '0' }
        },
        /* The strike-through is drawn from left to right */
        'strike-draw': {
          from: { backgroundSize: '0% 2px' },
          to: { backgroundSize: '100% 2px' }
        },
        /* A done counter that just went up */
        'count-bump': {
          '0%': { transform: 'scale(1)' },
          '45%': { transform: 'scale(1.18)' },
          '100%': { transform: 'scale(1)' }
        },
        /* "All done" lands on the department panel, then fades away */
        'stamp-pop': {
          '0%': { transform: 'scale(1.4)', opacity: '0' },
          '18%': { transform: 'scale(1)', opacity: '1' },
          '80%': { transform: 'scale(1)', opacity: '1' },
          '100%': { transform: 'scale(1)', opacity: '0' }
        },
        /* A job the Events team has just added or changed glows gold for a moment */
        'change-glow': {
          '0%': { boxShadow: 'inset 0 0 0 3px rgba(240,179,35,0.95)', backgroundColor: 'rgba(250,240,200,0.9)' },
          '70%': { boxShadow: 'inset 0 0 0 3px rgba(240,179,35,0.6)' },
          '100%': { boxShadow: 'inset 0 0 0 0 rgba(240,179,35,0)', backgroundColor: 'rgba(250,240,200,0)' }
        }
      },
      animation: {
        confetti: 'confetti 2s both',
        'shake': "shake 360ms ease-in-out",
        'page-in': "page-in 320ms cubic-bezier(0.22, 1, 0.36, 1) backwards",
        'dialog-in': "dialog-in 240ms cubic-bezier(0.22, 1, 0.36, 1)",
        'menu-in': "menu-in 140ms cubic-bezier(0.22, 1, 0.36, 1)",
        'sheet-in': "sheet-in 340ms cubic-bezier(0.22, 1, 0.36, 1)",
        'toast-in': "toast-in 280ms cubic-bezier(0.22, 1, 0.36, 1)",
        'toast-out': "toast-out 170ms ease-in both",
        'timer': "timer 1s linear both",
        'check-draw': "check-draw 320ms cubic-bezier(0.22, 1, 0.36, 1) 80ms both",
        'shimmer': "shimmer 1.5s cubic-bezier(0.22, 1, 0.36, 1) infinite",
        'bar-grow': "bar-grow 800ms cubic-bezier(0.22, 1, 0.36, 1) backwards",
        'ring-grow': "ring-grow 900ms cubic-bezier(0.22, 1, 0.36, 1) backwards",
        'ribbon-draw': "ribbon-draw 1.5s cubic-bezier(0.22, 1, 0.36, 1) backwards",
        'month-next': "month-next 280ms cubic-bezier(0.22, 1, 0.36, 1)",
        'month-prev': "month-prev 280ms cubic-bezier(0.22, 1, 0.36, 1)",
        'pulse-gold': "pulse-gold 2.2s cubic-bezier(0.22, 1, 0.36, 1) infinite",
        'bell': "bell 700ms cubic-bezier(0.22, 1, 0.36, 1)",
        'badge-pop': "badge-pop 320ms cubic-bezier(0.22, 1, 0.36, 1)",
        'fade-in': 'fade-in 0.2s ease-out',
        'slide-up': 'slide-up 0.25s ease-out',
        'scale-in': 'scale-in 0.15s ease-out',
        'rise-in': 'rise-in 0.42s cubic-bezier(0.22, 1, 0.36, 1) both',
        'tick-pop': 'tick-pop 0.28s ease-out',
        'live-ring': 'live-ring 2.4s ease-out infinite',
        sheen: 'sheen 3.2s ease-in-out infinite',
        'day-flip': 'day-flip 0.75s cubic-bezier(0.2, 0.8, 0.2, 1)',
        'day-sweep': 'day-sweep 0.9s ease-out 0.1s both',
        'day-glow': 'day-glow 0.75s ease-out',
        'done-sweep': 'done-sweep 0.8s ease-out both',
        'strike-draw': 'strike-draw 0.4s ease-out 0.15s both',
        'count-bump': 'count-bump 0.3s ease-out',
        'stamp-pop': 'stamp-pop 1.6s ease-out both',
        'change-glow': 'change-glow 3s ease-out both'
      }
    }
  },
  plugins: []
};
