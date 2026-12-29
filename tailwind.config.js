/** @type {import('tailwindcss').Config} */
const color = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        background: color('background'),
        surface: color('surface'),
        tint: color('tint'),
        rule: color('rule'),
        outline: color('outline'),
        text: color('text'),
        muted: color('muted'),
        accent: color('accent'),
        'on-accent': color('on-accent'),
        danger: color('danger'),
      },
      spacing: {
        1: '4px', 2: '8px', 3: '12px', 4: '16px', 5: '20px',
        6: '24px', 8: '32px', 10: '40px', 12: '48px', 14: '56px', 16: '64px',
      },
      fontSize: {
        display: ['30px', '38px'],
        heading: ['26px', '34px'],
        row: ['20px', '26px'],
        body: ['17px', '24px'],
        meta: ['14px', '20px'],
      },
      borderRadius: { cover: '20px', control: '14px' },
    },
  },
  plugins: [],
};
