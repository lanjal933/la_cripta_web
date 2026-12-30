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

  // Rasgos que da cada plan (resumen de pages/mas-informacion.html). Se muestran en la pestaña Rasgos mientras está vigente.
  const PERKS = {
    mision: { rank: 1, init: 3, order: 2, spells: 1 },
    ejercito: { rank: 2, init: 4, order: 2, spells: 2 },
    region: { rank: 3, init: 5, order: 1, spells: 3 }
  };
  const traits = (title) => {
    const t = get(title);
    if (!t) return [];
    const p = PERKS[t.id];
    const list = [
      ['Asociado al Panteón', `Llevás la **insignia del Panteón** (sin sintonización, visible o invisible). Tenés **${t.pp} Puntos del Panteón (PP)** y los recuperás con un descanso largo.`],
      [t.name, `Tu velocidad aumenta **${t.speed} pies** (ya sumados en la ficha).`],
      ['Orden de Misión', `Como acción, gastás **${p.order} PP** para lanzar *Orden Imperiosa* a nivel 2, sin espacios ni componentes materiales, con tu CD de conjuros.`],
      ['Vigilante', `Al tirar iniciativa, usás tu reacción y **2 PP** para sumar **+${p.init}** en ese combate.`],
      ['Comandos del Panteón', `Gastás **1 PP**: **Salto de Fe** (sin daño por una caída), **Diana Mortífera** (ventaja en un ataque) o **Abjuración de Poder** (un conjuro de nivel 1 sin gastar espacio).${p.rank > 1 ? ' También **Tronador de Ataques**: con tu reacción, vos o un aliado a 5 pies repiten una salvación.' : ''}`],
      ['Conjuros adicionales del Panteón', `Elegís **${p.spells} conjuro${p.spells > 1 ? 's' : ''} de nivel 1** de una lista permitida y lanzás ${p.spells > 1 ? 'cada uno' : 'lo'} una vez por descanso largo sin gastar espacios, con Inteligencia, Sabiduría o Carisma.`]
    ];
    if (p.rank === 2) list.push(
      ['Grito de Auxilio', 'Con la mitad de tus puntos de golpe o menos, con una acción y **4 PP** invocás un humanoide de **VD 1/2 o menor** hasta 1 minuto. Una vez por descanso largo.'],
      ['Criatura Espectral', 'Elegís una montura especial del Mercado: tenés su versión espectral, que invocás con una acción adicional.']);
    if (p.rank === 3) list.push(
      ['Grito de Auxilio Superior', 'Con la mitad de tus puntos de golpe o menos, con una acción y **5 PP** invocás un campeón humanoide de **VD 2 o menor** hasta 1 minuto. Una vez por descanso largo.'],
      ['Criatura Espectral Superior', 'Elegís una montura especial del Mercado: tenés su versión espectral, que invocás con una acción adicional.'],
      ['Baluarte del Panteón', 'Cuando vos o un aliado a 10 pies reciben daño, usás tu reacción y **2 PP** para reducirlo en **1d8 + tu bonificador de competencia**.']);
    return list.map(([name, text]) => ({ name, text, icon: 'rasgo' })); // ícono de sello
  };

  const api = { TITLES, NONE, get, of, insignia, chip, traits };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CriptaPantheon = api;
})(typeof window !== 'undefined' ? window : globalThis);
