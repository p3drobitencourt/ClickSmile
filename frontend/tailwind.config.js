// Permite opacidade nas cores do tema (ex.: bg-cs-primary/20), que são variáveis CSS.
const cor = (nome) => `color-mix(in srgb, var(${nome}) calc(<alpha-value> * 100%), transparent)`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/**/*.{html,ts,css,scss}',
    './index.html'
  ],
  theme: {
    extend: {
      colors: {
        cs: {
          bg: cor('--cs-bg'),
          'bg-elevated': cor('--cs-bg-elevated'),
          surface: cor('--cs-surface'),
          panel: cor('--cs-panel'),
          border: cor('--cs-border'),
          text: cor('--cs-text'),
          muted: cor('--cs-text-muted'),
          primary: {
            DEFAULT: cor('--cs-primary'),
            hover: cor('--cs-primary-hover'),
            active: cor('--cs-primary-active')
          },
          success: cor('--cs-success'),
          warning: cor('--cs-warning'),
          danger: cor('--cs-danger'),
          info: cor('--cs-info')
        }
      },
      borderRadius: {
        'xl': '1rem'
      }
    }
  },
  plugins: []
}
