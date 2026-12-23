// Colores que siguen el tema (claro/oscuro) mediante las variables de la página, con respaldo oscuro
const v = (name, rgb) => `rgb(var(--c-${name}, ${rgb}) / <alpha-value>)`;
const bg = v('bg', '18 14 24'), panel = v('panel', '30 24 41'), link = v('link', '192 171 255');
const font = ['"Atkinson Hyperlegible Next"', 'Georgia', 'serif'];
module.exports = {
  content: ['./index.html', './pages/**/*.html', './js/**/*.js'],
  theme: { extend: {
    colors: {
      'bg-deep': bg, 'bg-violet': bg, 'bg-panel': panel, 'bg-card': panel, 'bg-hover': v('hover', '39 31 52'),
      'violet-primary': '#7e5bef', 'violet-soft': link, 'violet-bright': link, 'violet-deep': '#6d4bd8', 'violet-glow': '#7e5bef',
      'arcane-blue': '#8fa7d8', 'silver-soft': v('ink-2', '189 178 204'), 'silver-muted': v('ink-3', '151 140 168'),
      'white-warm': v('ink', '236 228 211'), 'lavender-subtle': '#E8E0FF'
    },
    fontFamily: { title: font, body: font }
  } },
  plugins: [require('@tailwindcss/typography')]
};
