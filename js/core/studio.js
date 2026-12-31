// Estudio de la Cripta: estética de dados, marcos, fichas y retratos. Los ids son los mismos
// que valida server/lib/studio.js. Lo pago solo se ve mientras el apoyo está activo (lo decide el servidor).
(function () {
  // Niveles de las piezas: los da el plan del Panteón (igual que BY_PLAN en server/lib/studio.js)
  const PLANS = [
    { tier: 0, id: 'free', name: 'Free' },
    { tier: 1, id: 'plus', name: 'Plateado y Dorado' },
    { tier: 2, id: 'king', name: 'Esmeralda' }
  ];
  // Las tarjetas que se muestran: una por plan
  const CARDS = [
    { tier: 0, id: 'free', name: 'Free', price: 'Gratis' },
    { tier: 1, id: 'plata', name: 'Plateado', price: 'Plan del Panteón' },
    { tier: 1, id: 'dorado', name: 'Dorado', price: 'Plan del Panteón' },
    { tier: 2, id: 'esmeralda', name: 'Esmeralda', price: 'Plan del Panteón' }
  ];
  const PATREON = 'https://www.patreon.com/c/criptarol/membership';

  // Colores libres del dado: cuerpo, números y bordes (gratis)
  const COLORS = ['body', 'text', 'edge'];
  const OPTIONS = {
    sound: { title: 'Sonido de los dados', items: { madera: ['Mesa de madera', 0], material: ['Según el material', 1], tambor: ['Tambor de guerra', 1], campana: ['Campanas', 2] } },
    emblem: { title: 'Emblema en la cara del 20', items: { espada: ['Espadas', 2], calavera: ['Calavera', 2], corona: ['Corona', 2], estrella: ['Estrella', 2], luna: ['Luna', 2] } },
    aura: { title: 'Aura de tu ficha en el tablero', items: { fuego: ['Fuego', 2], sombra: ['Sombra', 2], luz: ['Luz', 2] } },
    entrance: { title: 'Entrada al empezar el combate', items: { cine: ['Entrada cinemática', 2] } },
    // `none`: cómo se llama lo que hay cuando no se elige nada
    fall: { title: 'Cómo caen los dados', none: 'Normal', items: { arriba: ['Desde arriba', 0], saltos: ['Con saltos', 1], rodando: ['Rodando desde el costado', 1], cubilete: ['Cubilete', 1], plomo: ['Peso de plomo', 1], meteoro: ['Meteoro', 2], remolino: ['Remolino', 2] } },
    finish: { title: 'Acabado', none: 'Normal', items: { mate: ['Mate', 0], cristal: ['Cristal', 1], nacar: ['Nácar', 1], neon: ['Neón', 2] } },
    skin: { title: 'Material del dado', items: { metal: ['Metal', 0], madera: ['Madera', 0], obsidiana: ['Obsidiana', 1], marmol: ['Mármol', 1], galaxia: ['Galaxia', 1], lava: ['Lava', 1], hielo: ['Hielo', 1], jade: ['Jade', 1], sangre: ['Sangre', 1], ambar: ['Ámbar', 1], dragon: ['Escamas de dragón', 2], vacio: ['Vacío', 2], prisma: ['Prisma cambiante', 2], tormenta: ['Tormenta', 2] } },
    fx: { title: 'Estela al rodar', items: { chispas: ['Chispas', 0], llamas: ['Llamas', 1], nieve: ['Nieve', 1], runas: ['Runas', 1], hojas: ['Hojas', 1], petalos: ['Pétalos', 1], burbujas: ['Burbujas', 1], cinta: ['Cinta de luz', 1], fenix: ['Fénix', 2], vortice: ['Vórtice', 2] } },
    tray: { title: 'Fondo de la bandeja', items: { fieltro: ['Fieltro', 0], 'e-taberna': ['Taberna', 0], piedra: ['Piedra', 1], lava: ['Río de lava', 1], estrellas: ['Cielo estrellado', 1], bosque: ['Luciérnagas', 1], 'e-bosque': ['Bosque encantado', 1], 'e-mazmorra': ['Mazmorra', 1], 'e-cripta': ['Cripta', 1], 'e-puerto': ['Puerto', 1], 'e-nieve': ['Paso nevado', 1], 'e-pantano': ['Pantano', 1], azar: ['Varía en cada tirada', 1], 'e-guarida': ['Guarida del dragón', 2], 'e-volcan': ['Volcán', 2], 'e-trono': ['Salón del trono', 2], 'e-biblioteca': ['Biblioteca arcana', 2], 'e-ciudad': ['Ciudad de noche', 2] } },
    mood: { title: 'Momento del escenario', items: { atardecer: ['Atardecer', 1], noche: ['Noche', 1], luna: ['Luna de sangre', 2], aurora: ['Aurora', 2] } },
    burst: { title: 'Crítico y pifia', items: { fuegos: ['Fuegos artificiales', 0], relampago: ['Relámpago', 1], almas: ['Almas', 1], monedas: ['Lluvia de monedas', 1], corazones: ['Corazones', 1], runico: ['Círculo rúnico', 1], meteoro: ['Meteoro', 2], bestia: ['El dragón irrumpe', 2] } },
    mascot: { title: 'Compañero en la bandeja', items: { slime: ['Slime', 1], fantasma: ['Fantasma', 1], goblin: ['Goblin', 1], mimico: ['Mímico', 2], 'dragon-rojo': ['Dragón rojo', 2], kraken: ['Kraken', 2] } },
    ring: { title: 'Marco del retrato', items: { dorado: ['Dorado', 0], arcano: ['Arcano', 0], fuego: ['Fuego', 1], escarcha: ['Escarcha', 1], veneno: ['Veneno', 1], sangre: ['Sangre', 1], sombra: ['Sombra', 1], arcoiris: ['Arcoíris', 2], real: ['Corona de luz', 2] } },
    card: { title: 'Borde de la ficha', items: { realeza: ['Realeza', 0], arcana: ['Arcana', 1], forja: ['Forja', 1], glaciar: ['Glaciar', 1], selva: ['Selva', 1], mitica: ['Mítica', 2] } },
    scene: { title: 'Fondo de la ficha', items: { taberna: ['Taberna', 0], bosque: ['Bosque encantado', 1], mazmorra: ['Mazmorra', 1], cripta: ['Cripta', 1], puerto: ['Puerto', 1], nieve: ['Paso nevado', 1], pantano: ['Pantano', 1], guarida: ['Guarida del dragón', 2], volcan: ['Volcán', 2], trono: ['Salón del trono', 2], biblioteca: ['Biblioteca arcana', 2], ciudad: ['Ciudad de noche', 2] } },
    title: { title: 'Título bajo tu nombre', items: { aventurero: ['Aventurero', 0], taberna: ['Azote de tabernas', 1], explorador: ['Explorador de ruinas', 1], cazador: ['Cazamonstruos', 1], llama: ['Portador de la llama', 1], dragones: ['Matadragones', 2], leyenda: ['Leyenda viva', 2], elegido: ['Elegido de la Cripta', 2] } }
  };
  // Nivel de cada retrato: los que no están acá son de nivel 1
  const AVATAR_TIER = { 'enano-artillero': 0, 'barbara-goliat': 0, 'dragon-rojo': 2, 'dragon-hielo': 2, hidra: 2, liche: 2, 'elemental-fuego': 2, kraken: 2, 'demonio-alado': 2 };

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
  const card = (style) => `${style?.card ? ` skin-card skin-card--${style.card}` : ''}${style?.scene ? ` skin-bg skin-bg--${style.scene}` : ''}`;
  const title = (style) => {
    const t = OPTIONS.title.items[style?.title];
    return t ? `<span class="skin-title skin-title--${t[1]}">${t[0]}</span>` : '';
  };

  const tierOf = (category, id) => (category === 'avatar' ? AVATAR_TIER[id] ?? 1 : category === 'animated' ? 1 : OPTIONS[category]?.items[id]?.[1] ?? 0);
  /** Lo que de verdad se le ve a alguien de ese nivel. Los colores son de todos. */
  const allowed = (cosmetics, tier) => Object.fromEntries(Object.entries(cosmetics || {}).filter(([k, v]) => COLORS.includes(k) || tierOf(k, v) <= tier));

  const api = () => apiClient; // declarado con const: no cuelga de window
  const normal = (s) => ({ ...s, tier: s.tier ?? (s.active ? 1 : 0) });
  let mine = null;
  /** { tier, active, until, cosmetics } de quien está navegando. Sin sesión o sin servidor: nada. */
  const load = () => (mine ||= api().get('/users/studio').then(normal).catch(() => ({ tier: 0, active: false, cosmetics: {} })));
  /** Lo que se le ve puesto según su nivel. */
  const worn = () => load().then((s) => ({ ...allowed(s.cosmetics, s.tier), tier: s.tier }));
  async function save(cosmetics) {
    const out = normal(await api().put('/users/studio', cosmetics));
    mine = Promise.resolve(out);
    return out;
  }

  window.CriptaStudio = { PLANS, CARDS, PATREON, OPTIONS, HEROES, BEASTS, artUrl, artRef, isArt, heroFor, portrait, ring, card, title, tierOf, allowed, load, worn, save };
})();
