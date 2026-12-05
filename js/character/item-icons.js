// Íconos de objetos para la grilla de inventario de la ficha.
//
// Orden de búsqueda:
//   1. `icon` propio del objeto (ruta o URL).
//   2. FILES[slug]: imagen propia en images/items/ para un objeto del Mercado (por slug).
//   3. Arma o armadura del catálogo (por id) → images/items/game-icons/<id>.svg
//   4. Nombre del objeto (pociones, libros, anillos, antorchas…) → game-icons por palabra clave.
//   5. Tipo del objeto → game-icons genérico; si nada aplica, un SVG en línea.
//
// Para agregar un ícono propio: guardá la imagen en images/items/ y sumá 'slug': 'archivo.png' a FILES.
// Los íconos de images/items/game-icons/ son de game-icons.net (CC BY 3.0, ver LICENSE.txt allí).
(function () {
  const BASE = '../images/items/';
  const GI = BASE + 'game-icons/';

  /** slug del Mercado → archivo dentro de images/items/ */
  const FILES = {
    // 'daga': 'daga.png',
  };

  /** Ids de armas y armaduras del catálogo con ícono propio en game-icons/ */
  const BY_ID = new Set([
    'garrote', 'daga', 'granClava', 'hachaDeMano', 'jabalina', 'martilloLigero', 'maza', 'baston', 'hoz', 'lanza', 'ballestaLigera', 'dardo',
    'arcoCorto', 'honda', 'hachaDeBatalla', 'mangual', 'hachaADosManos', 'espadon', 'alabarda', 'espadaLarga', 'martilloDeGuerra', 'lucero',
    'estoque', 'cimitarra', 'espadaCorta', 'tridente', 'picoDeGuerra', 'latigo', 'ballestaDeMano', 'ballestaPesada', 'arcoLargo',
    'cueroTachonado', 'acolchada', 'cuero', 'pieles', 'camisote', 'escamas', 'coraza', 'semiplacas', 'anillas', 'mallas', 'bandas', 'placas', 'escudo'
  ]);

  /** Palabra clave en el nombre → ícono (el primero que coincide gana) */
  const BY_NAME = [
    [/libro de conjuros|grimorio/, 'libro-conjuros'], [/pocion de curacion|curacion/, 'pocion-curacion'], [/veneno/, 'veneno'],
    [/agua bendita/, 'agua-bendita'], [/pocion|elixir/, 'pocion'], [/odre|cantimplora/, 'odre'], [/frasco|vial|aceite|tinta/, 'frasco'],
    [/pergamino|carta/, 'pergamino'], [/mapa/, 'mapa'], [/libro|tomo|diario/, 'libro'], [/anillo/, 'anillo'], [/collar|amuleto|colgante/, 'collar'],
    [/gema|diamante|rubi|esmeralda|joya/, 'gema'], [/moneda|bolsa|monedero|po\b/, 'monedas'], [/cofre|caja/, 'cofre'],
    [/paquete|mochila|morral/, 'mochila'], [/antorcha/, 'antorcha'], [/racion|comida/, 'raciones'], [/carcaj/, 'carcaj'],
    [/flecha|virote|municion/, 'flechas'], [/flauta|gaita/, 'flauta'], [/tambor/, 'tambor'], [/instrumento|laud|lira|violin/, 'instrumento'],
    [/simbolo sagrado|relicario|emblema/, 'simbolo-sagrado'], [/varita/, 'varita'], [/orbe|cristal|foco/, 'orbe'], [/baston arcano|cayado/, 'baston-arcano'],
    [/dados|naipes|baraja/, 'dados'], [/casco|yelmo/, 'casco'], [/capa|manto/, 'capa'], [/bota/, 'botas'], [/guante|guantelete/, 'guantes']
  ];

  /** Tipo → ícono genérico */
  const BY_KIND = { arma: 'espadaLarga', armadura: 'coraza', escudo: 'escudo', pocion: 'pocion', libro: 'libro', baratija: 'anillo', objeto: 'objeto' };

  // Íconos en línea de último recurso (usan currentColor)
  const svg = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  const DEFAULTS = {
    arma: svg('<path d="M20 4 9.5 14.5"/><path d="M20 4h-4l-9 9"/><path d="M20 4v4l-9 9"/><path d="m6 13 5 5"/><path d="m8.5 15.5-4 4"/><path d="m3.5 18.5 2 2"/>'),
    armadura: svg('<path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z"/><path d="M12 7v10"/>'),
    escudo: svg('<path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z"/>'),
    pocion: svg('<path d="M10 3h4"/><path d="M10 3v5L5.5 15.5A3.5 3.5 0 0 0 8.6 21h6.8a3.5 3.5 0 0 0 3.1-5.5L14 8V3"/><path d="M7 15h10"/>'),
    baratija: svg('<circle cx="12" cy="14" r="5"/><path d="M12 9V4"/><path d="M9.5 4h5"/>'),
    montura: svg('<path d="M4 18c2-6 5-9 9-9h3l3-3v5c0 3-2 5-5 5H9"/><path d="M8 18v3"/><path d="M15 16v5"/>'),
    libro: svg('<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>'),
    objeto: svg('<path d="M6 8h12l-1 12H7z"/><path d="M9 8a3 3 0 0 1 6 0"/>')
  };

  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  /** Tipo de ícono por defecto según el tipo del objeto o su nombre. */
  function kindOf(item) {
    const type = norm(item.type), name = norm(item.name);
    if (/escudo/.test(name)) return 'escudo';
    if (/pocion|elixir|frasco|vial/.test(name)) return 'pocion';
    if (/libro|pergamino|tomo/.test(name)) return 'libro';
    return DEFAULTS[type] ? type : 'objeto';
  }

  const img = (src) => `<img src="${String(src).replace(/"/g, '&quot;')}" alt="" loading="lazy" decoding="async">`;

  /** HTML del ícono de un objeto ({ slug?, icon?, type?, name, weapon?, armorInfo? }). */
  function iconFor(item) {
    if (item.icon) return img(item.icon);
    if (item.slug && FILES[item.slug]) return img(BASE + FILES[item.slug]);
    const id = item.armorInfo?.id || item.weapon?.id || (item.kind === 'escudo' || item.shield ? 'escudo' : null);
    if (id && BY_ID.has(id)) return img(`${GI}${id}.svg`);
    const name = norm(item.name);
    const hit = BY_NAME.find(([re]) => re.test(name));
    if (hit) return img(`${GI}${hit[1]}.svg`);
    const kind = kindOf(item);
    return BY_KIND[kind] ? img(`${GI}${BY_KIND[kind]}.svg`) : DEFAULTS[kind];
  }

  window.CriptaItemIcons = { FILES, DEFAULTS, iconFor, kindOf };
})();
