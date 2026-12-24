// Estudio de la Cripta: estética de dados, marcos, fichas y retratos. Los ids son los mismos
// que valida server/lib/studio.js. Lo pago solo se ve mientras el apoyo está activo (lo decide el servidor).
(function () {
  const PRICE = 'US$6 por mes';
  const PATREON = 'https://www.patreon.com/LaCripta';

  const OPTIONS = {
    skin: { title: 'Material del dado', items: { metal: 'Metal', obsidiana: 'Obsidiana', marmol: 'Mármol', galaxia: 'Galaxia', lava: 'Lava', hielo: 'Hielo' } },
    fx: { title: 'Estela al rodar', items: { chispas: 'Chispas', llamas: 'Llamas', nieve: 'Nieve', runas: 'Runas' } },
    tray: { title: 'Fondo de la bandeja', items: { fieltro: 'Fieltro', piedra: 'Piedra', lava: 'Río de lava', estrellas: 'Cielo estrellado', bosque: 'Bosque' } },
    burst: { title: 'Crítico y pifia', items: { fuegos: 'Fuegos artificiales', relampago: 'Relámpago', almas: 'Almas' } },
    ring: { title: 'Marco del retrato', items: { dorado: 'Dorado', arcano: 'Arcano', fuego: 'Fuego', escarcha: 'Escarcha', veneno: 'Veneno', sangre: 'Sangre' } },
    card: { title: 'Ficha del grupo', items: { realeza: 'Realeza', arcana: 'Arcana', forja: 'Forja', glaciar: 'Glaciar', selva: 'Selva' } }
  };

  const HEROES = { 'enano-artillero': 'Enano artillero', 'barbara-goliat': 'Bárbara goliat', 'monje-tortuga': 'Monje tortuga', 'fauno-bardo': 'Fauno bardo', 'exploradora-halcon': 'Exploradora y halcón', 'brujo-pacto': 'Brujo del pacto', 'gnoma-artificiera': 'Gnoma artificiera', 'cleriga-anciana': 'Clériga anciana', 'tiefling-duelista': 'Duelista tiefling', 'draconido-escarcha': 'Dracónido de escarcha' };
  const BEASTS = { ogro: 'Ogro', 'dragon-rojo': 'Dragón rojo', 'dragon-hielo': 'Dragón de hielo', goblin: 'Goblin', 'hombre-lobo': 'Hombre lobo', troll: 'Troll', grifo: 'Grifo', hidra: 'Hidra', minotauro: 'Minotauro', esqueleto: 'Esqueleto', zombi: 'Zombi', liche: 'Liche', fantasma: 'Fantasma', golem: 'Gólem', 'arana-gigante': 'Araña gigante', slime: 'Slime', mimico: 'Mímico', 'elemental-fuego': 'Elemental de fuego', kraken: 'Kraken', 'demonio-alado': 'Demonio alado' };

  const artUrl = (id) => `../images/biblio/${id}.webp`;
  const artRef = (id) => `site:images/biblio/${id}.webp`;
  const isArt = (url) => /images\/biblio\/[a-z0-9-]+\.webp$/.test(url || '');

  /** Retrato por defecto: parece al azar, pero cada personaje conserva siempre el mismo. */
  function heroFor(seed) {
    let h = 2166136261;
    for (const c of String(seed || '?')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    const ids = Object.keys(HEROES);
    return ids[(h >>> 0) % ids.length];
  }

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /** <img> del retrato: el propio si lo tiene; si no, el elegido por su dueño o uno de la biblioteca. */
  function portrait(own, seed, style) {
    const url = own || artUrl(HEROES[style?.avatar] || BEASTS[style?.avatar] ? style.avatar : heroFor(seed));
    const cls = isArt(url) ? `art${style?.animated ? ' art--anim' : ''}` : '';
    return `<img class="${cls}" src="${esc(url)}" alt="">`;
  }

  const ring = (style) => (style?.ring ? ` ring ring--${style.ring}` : '');
  const card = (style) => (style?.card ? ` skin-card skin-card--${style.card}` : '');

  const api = () => apiClient; // declarado con const: no cuelga de window
  let mine = null;
  /** { active, until, cosmetics } de quien está navegando. Sin sesión o sin servidor: nada. */
  const load = () => (mine ||= api().get('/users/studio').catch(() => ({ active: false, cosmetics: {} })));
  /** Lo que se le ve puesto: sin apoyo activo quedan solo los colores y el retrato elegido. */
  const worn = () => load().then((s) => {
    const { body, text, avatar } = s.cosmetics;
    return s.active ? s.cosmetics : { body, text, avatar };
  });
  async function save(cosmetics) {
    const out = await api().put('/users/studio', cosmetics);
    mine = Promise.resolve(out);
    return out;
  }

  window.CriptaStudio = { PRICE, PATREON, OPTIONS, HEROES, BEASTS, artUrl, artRef, isArt, heroFor, portrait, ring, card, load, worn, save };
})();
