// Íconos de objetos para la grilla de inventario de la ficha.
//
// Para agregar un ícono:
//   1. Guardá la imagen en images/items/ (PNG o WebP cuadrado, idealmente 64×64 o 128×128).
//   2. Sumá una línea a FILES: 'slug-del-objeto': 'archivo.png'.
// El slug es el de la tabla Item del backend (el mismo que devuelve /api/characters/:ref/inventory,
// p. ej. "daga" o "espada-larga"). Un objeto también puede traer su propio `icon` (ruta o URL),
// que tiene prioridad sobre este mapa.
// Mientras un objeto no tenga ícono se dibuja el ícono por defecto de su tipo.
(function () {
  const BASE = '../images/items/';

  /** slug → archivo dentro de images/items/ */
  const FILES = {
    // 'daga': 'daga.png',
    // 'espada-larga': 'espada-larga.png',
  };

  // Íconos por defecto (SVG en línea, usan currentColor)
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

  /** HTML del ícono de un objeto ({ slug?, icon?, type?, name }). */
  function iconFor(item) {
    const src = item.icon || (item.slug && FILES[item.slug] ? BASE + FILES[item.slug] : null);
    if (src) return `<img src="${String(src).replace(/"/g, '&quot;')}" alt="" loading="lazy" decoding="async">`;
    return DEFAULTS[kindOf(item)];
  }

  window.CriptaItemIcons = { FILES, DEFAULTS, iconFor, kindOf };
})();
