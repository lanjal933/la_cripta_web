// Títulos del Panteón en la web. Los ids y nombres coinciden con server/lib/pantheon.js.
(function (root) {
  const TITLES = {
    mision: { id: 'mision', name: 'Líder de Misión', pp: 3, speed: 5 },
    ejercito: { id: 'ejercito', name: 'Líder de Ejército', pp: 5, speed: 5 },
    region: { id: 'region', name: 'Líder de Región', pp: 7, speed: 10 }
  };
  const NONE = 'Sin título del Panteón';
  const get = (id) => (Object.prototype.hasOwnProperty.call(TITLES, id) ? TITLES[id] : null);

  // Insignia del Panteón: medalla con la llave al centro (el color lo pone css/pantheon.css)
  const insignia = (id) => `<svg class="pantheon-seal" data-title="${get(id) ? id : ''}" viewBox="0 0 48 48" aria-hidden="true">
    <path class="pantheon-seal__metal" d="M24 2 43 13v22L24 46 5 35V13z"/>
    <path class="pantheon-seal__core" d="M24 7 38.5 15.5v17L24 41 9.500 32.500v-17z"/>
    <path class="pantheon-seal__key" d="M24 13a6 6 0 0 1 2 11.700V27h4v3h-4v2h3v3h-5l-2-2v-8.300A6 6 0 0 1 24 13zm0 3.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z" fill-rule="evenodd"/>
  </svg>`;

  // Plan vigente del personaje (dura un mes)
  const of = (c) => (c?.pantheonUntil && new Date(c.pantheonUntil) > new Date() ? get(c.pantheonTitle) : null);

  // Etiqueta compacta para listas y tarjetas
  const chip = (c) => {
    const t = of(c);
    return t
      ? `<span class="pantheon-chip" data-title="${t.id}">${insignia(t.id)}${t.name}</span>`
      : `<span class="pantheon-chip pantheon-chip--none">${NONE}</span>`;
  };

  const api = { TITLES, NONE, get, of, insignia, chip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CriptaPantheon = api;
})(typeof window !== 'undefined' ? window : globalThis);
