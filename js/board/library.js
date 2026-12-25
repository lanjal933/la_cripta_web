// Barra inferior por categorías: imágenes propias y predeterminadas, estados y notas.
(function () {
  const { esc, icon, form, toast } = window.BoardUI;
  const $ = (id) => document.getElementById(id);
  const MAX = 95000;
  const cache = new Map(); // id → dataURL ('' mientras llega)

  // ── Pack de arte (images/vtt): su índice dice qué hay; no se escriben rutas a mano ──
  const pack = { data: null, ref: (path) => `site:images/vtt/${path}` };
  let packing = null;
  pack.load = () => (packing ||= fetch('../images/vtt/manifest.json').then((r) => r.json()).then((m) => (pack.data = m)).catch(() => { packing = null; toast('No pude cargar el pack de arte.'); return { mapas: [], objetos: [], monstruos: [], tokensCenitales: [], edificios: [], suelos: [], calles: [] }; }));
  window.BoardPack = pack;

  const entry = (path, name, extra) => ({ id: pack.ref(path), name, builtin: true, ...extra });
  const cap = (t) => t[0].toUpperCase() + t.slice(1);
  /** Carpetas que ya vienen, por sección. */
  const FOLDERS = {
    rooms: [{ id: 'd:scenes', name: 'Escenas precreadas', list: (m) => m.mapas.map((x) => entry(x.imagen, x.nombre, { scene: x.datos })) }],
    map: [{ id: 'd:maps', name: 'Mapas del pack', list: (m) => m.mapas.map((x) => entry(x.imagen, x.nombre, { scene: x.datos, asMap: true })) }],
    terrain: [{ id: 'd:floors', name: 'Suelos y calles', list: (m) => [...m.suelos, ...m.calles].map((x) => entry(x.archivo, x.nombre, { cells: [x.casillas, x.casillas] })) }],
    prop: [{ id: 'd:props', name: 'Props de mesa', list: (m) => m.objetos.map((x) => entry(x.archivo, x.nombre, { cells: [x.w, x.h] })) }],
    token: [{ id: 'd:tokens', name: 'Tokens', list: () => BUILTIN.token },
      { id: 'd:vtt', name: 'Tokens VTT', list: (m) => m.tokensCenitales.map((x) => entry(x.archivo, `${cap(x.raza)} ${x.clase}`, { size: x.casillas })) },
      { id: 'd:npcs', name: 'PNJ VTT', list: (m) => (m.npcs || []).map((x) => entry(x.cenital, x.nombre, { size: x.casillas })) },
      { id: 'd:monsters', name: 'Monstruos VTT', list: (m) => m.monstruos.map((x) => entry(x.archivo, x.nombre, { size: x.casillas })) }]
  };

  const builtinFolders = (c) => {
    const base = FOLDERS[c] || [];
    if (!pack.data || (c !== 'map' && c !== 'rooms')) return base;
    const extra = [...new Set(pack.data.mapas.map((x) => x.categoria).filter(Boolean))];
    return [...base, ...extra.map((name) => ({ id: `d:${c}:${name}`, name, list: () => base[0].list({ mapas: pack.data.mapas.filter((x) => x.categoria === name) }) }))];
  };

  const CATS = [
    { id: 'rooms', name: 'Salas', icon: 'layers', dm: true },
    { id: 'map', name: 'Mapas', icon: 'map', dm: true },
    { id: 'terrain', name: 'Terreno', icon: 'zone', dm: true },
    { id: 'prop', name: 'Objetos', icon: 'tree', dm: true },
    { id: 'mount', name: 'Monturas', icon: 'horse' },
    { id: 'token', name: 'Personajes', icon: 'sword' },
    { id: 'status', name: 'Estados', icon: 'ring' },
    { id: 'note', name: 'Notas', icon: 'note', dm: true },
    { id: 'icons', name: 'Iconos (game-icons.net)', icon: 'shapes' }
  ];
  // Los nombres de los iconos están en inglés: se traduce lo que más se busca
  const WORDS = { espada: 'sword', daga: 'dagger', hacha: 'axe', arco: 'bow', flecha: 'arrow', lanza: 'spear', maza: 'mace', escudo: 'shield', armadura: 'armor', casco: 'helmet', bota: 'boot', guante: 'gauntlet', anillo: 'ring', amuleto: 'amulet', corona: 'crown', capa: 'cape', pocion: 'potion', libro: 'book', pergamino: 'scroll', varita: 'wand', baston: 'staff', gema: 'gem', moneda: 'coin', oro: 'gold', llave: 'key', cofre: 'chest', puerta: 'door', trampa: 'trap', fuego: 'fire', agua: 'water', hielo: 'ice', rayo: 'lightning', veneno: 'poison', calavera: 'skull', hueso: 'bone', dragon: 'dragon', lobo: 'wolf', arana: 'spider', caballo: 'horse', oso: 'bear', ave: 'bird', pez: 'fish', arbol: 'tree', flor: 'flower', hongo: 'mushroom', piedra: 'stone', montana: 'mountain', casa: 'house', castillo: 'castle', torre: 'tower', barco: 'ship', carro: 'cart', mesa: 'table', silla: 'chair', cama: 'bed', vela: 'candle', antorcha: 'torch', fogata: 'campfire', comida: 'meat', pan: 'bread', cerveza: 'beer', cuerda: 'rope', martillo: 'hammer', pico: 'pick', corazon: 'heart', ojo: 'eye', mano: 'hand', sol: 'sun', luna: 'moon', estrella: 'star', fantasma: 'ghost', demonio: 'devil', angel: 'angel', mago: 'wizard', rey: 'king' };
  const PAGE = 60;
  let icons = null, shown = PAGE;
  const svg = (folder, name) => ({ id: `site:images/${folder}/${name}.svg`, name: name[0].toUpperCase() + name.slice(1), builtin: true });
  const art = (name) => ({ id: `site:images/biblio/${name}.webp`, name: name.replace(/-/g, ' '), builtin: true });
  const ART = ['enano-artillero', 'barbara-goliat', 'monje-tortuga', 'fauno-bardo', 'exploradora-halcon', 'brujo-pacto', 'gnoma-artificiera', 'cleriga-anciana', 'tiefling-duelista', 'draconido-escarcha', 'ogro', 'dragon-rojo', 'dragon-hielo', 'goblin', 'hombre-lobo', 'troll', 'grifo', 'hidra', 'minotauro', 'esqueleto', 'zombi', 'liche', 'fantasma', 'golem', 'arana-gigante', 'slime', 'mimico', 'elemental-fuego', 'kraken', 'demonio-alado'];
  const BUILTIN = {
    token: [...ART.map(art), ...['guerrero', 'mago', 'clerigo', 'picaro', 'barbaro', 'bardo', 'druida', 'explorador', 'elfo', 'enano', 'mediano', 'draconido'].map((n) => svg('heritage', n)),
      ...['goblin', 'orco', 'kobold', 'momia', 'sombra', 'gigante', 'arana', 'calavera'].map((n) => svg('retratos', n))],
    mount: [svg('heritage', 'caballo'), svg('heritage', 'ave'), svg('heritage', 'felino'), svg('retratos', 'perro')]
  };
  const STATES = [['Envenenado', '#63d69a'], ['Aturdido', '#ffd35c'], ['Asustado', '#c084fc'], ['Cegado', '#9aa0b5'], ['Derribado', '#ff9f43'], ['Apresado', '#b9804a'],
    ['Incapacitado', '#ff5d73'], ['Invisible', '#9fdcf5'], ['Paralizado', '#7c6cf0'], ['Inconsciente', '#6b6b80'], ['Concentración', '#58b8e8'], ['Bendecido', '#fff1a8']];
  const SOURCES = [['all', 'Todo'], ['mine', 'Mías'], ['builtin', 'Predeterminado']];

  let api = null, list = null, folder = '', cat = null, source = 'all', query = '', searching = false, replacing = null;

  const refOf = (item) => (item.builtin ? item.id : `asset:${item.id}`);
  const srcOf = (item) => (item.builtin ? item.id.replace(/^site:/, '../') : item.data);

  /** dataURL (o enlace) de una subida; si todavía no está, la pide y avisa con `redraw`. */
  function data(id, redraw) {
    if (cache.has(id)) return cache.get(id);
    cache.set(id, '');
    apiClient.get(`${api.url}/images/${encodeURIComponent(id)}`).then((row) => { cache.set(id, row.data); redraw(); }).catch(() => {});
    return '';
  }

  /** Achica en el navegador sin recortar: el encuadre se elige después sobre la ficha. */
  async function shrink(file) {
    if (!/^image\/(png|jpe?g|webp|gif|bmp)$/i.test(file.type)) throw new Error('Ese archivo no es una imagen.');
    const bmp = await createImageBitmap(file);
    let side = 640, quality = 0.88;
    for (let i = 0; i < 14; i++) {
      const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(bmp.width * k)); cv.height = Math.max(1, Math.round(bmp.height * k));
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      const out = cv.toDataURL('image/webp', quality); // si el navegador no hace WebP devuelve PNG
      if (out.length <= MAX) return out;
      if (quality > 0.6) quality -= 0.1; else side = Math.round(side * 0.8);
    }
    throw new Error('No pude achicar esa imagen. Probá con otra.');
  }

  async function save(body) {
    const row = await apiClient.post(`${api.url}/images`, body);
    cache.set(row.id, row.data);
    if (list) list.unshift(row);
    return row;
  }
  const upload = async (file, kind) => save({ name: (file.name || 'Imagen').replace(/\.[a-z0-9]+$/i, ''), kind, data: await shrink(file) });

  const loadSize = (url) => new Promise((ok, bad) => {
    const el = new Image();
    el.referrerPolicy = 'no-referrer';
    el.onload = () => ok({ w: el.naturalWidth, h: el.naturalHeight });
    el.onerror = () => bad(new Error('No se pudo abrir esa imagen.'));
    el.src = url;
  });

  /** Pone un elemento en el tablero según su categoría. */
  async function place(item, kind, at) {
    const ref = refOf(item);
    const g = api.grid().size;
    if (item.scene && !replacing) return item.asMap ? placeMap(item, at) : loadScene(item);
    // Las piezas del pack ya dicen cuántas casillas ocupan
    if (item.cells && !replacing) {
      const [w, h] = item.cells;
      const where_ = api.snap(at || api.center(), 1);
      return api.send({ t: 'token.add', x: where_[0], y: where_[1], img: ref, name: item.name, prop: true, layer: kind === 'terrain' ? 'map' : 'attach', w: w * g, h: h * g });
    }
    const target = replacing && !['map', 'note', 'status'].includes(kind);
    if (target) { const done = replacing; close(); return done(ref); }
    const where = at || api.center();
    if (kind === 'map') {
      const size = await loadSize(item.data);
      // Si el piso ya tiene mapa, el nuevo se suma al costado (o donde lo sueltes)
      const floor = window.BoardRooms.floor();
      if (floor.map) {
        const x = at ? where[0] : Math.max(floor.map.x + floor.map.w, ...(floor.maps || []).map((m) => m.x + m.w)) + g;
        const res = await api.send({ t: 'sheet.add', x, y: at ? where[1] : floor.map.y });
        return res?.sheet && api.send({ t: 'sheet.update', id: res.sheet, url: item.data, ...size });
      }
      return api.send({ t: 'floor.update', map: { url: item.data, x: 0, y: 0, ...size } });
    }
    if (kind === 'status') {
      const t = api.selectedToken();
      const [x, y] = t ? [t.x, t.y] : where;
      return api.send({ t: 'token.add', x, y, img: ref, name: item.name, prop: true, layer: 'status', parent: t?.id, size: 1 });
    }
    if (kind === 'icons') return api.send({ t: 'token.add', x: api.snap(where, 1)[0], y: api.snap(where, 1)[1], img: ref, name: item.name, prop: true, layer: 'attach', size: 1 });
    if (kind === 'prop' || kind === 'terrain') {
      const size = await loadSize(srcOf(item));
      const cells = kind === 'terrain' ? 6 : 2;
      const k = (api.grid().size * cells) / Math.max(size.w, size.h);
      return api.send({ t: 'token.add', x: where[0], y: where[1], img: ref, name: item.name, prop: true, layer: kind === 'terrain' ? 'map' : 'attach', w: Math.round(size.w * k), h: Math.round(size.h * k) });
    }
    const [x, y] = api.snap(where, 1);
    return api.send({ t: 'token.add', x, y, img: ref, name: item.name, size: item.size || (kind === 'mount' ? 2 : 1) });
  }

  /** Lo que el servidor necesita de un mapa del pack (medidas en casillas). */
  async function mapData(item) {
    const [data, m] = await Promise.all([fetch(`../images/vtt/${item.scene}`).then((r) => r.json()), pack.load()]);
    return {
      name: data.nombre, dark: data.oscuridad >= 0.5, image: item.id, cols: data.cols, rows: data.filas,
      walls: data.paredes, doors: data.puertas, windows: data.ventanas, lights: data.luces,
      solids: (data.objetos || []).filter((o) => o.mov || o.vista).map((o) => [o.x, o.y, o.w, o.h, !!o.vista]),
      roofs: (data.techos || []).map((t) => ({ x: t.x, y: t.y, w: t.w, h: t.h, margin: 0.4, img: m.edificios.find((e) => e.id === t.edificio) ? pack.ref(m.edificios.find((e) => e.id === t.edificio).techo) : '' }))
    };
  }
  const ready = (d) => toast(`${d.name}: lista, con sus paredes.${d.dark ? ' Es oscura: prendé la niebla para usar sus luces.' : ''}`);
  /** Escena precreada: en una sala nueva. */
  async function loadScene(item) {
    const d = await mapData(item);
    const res = await api.send({ t: 'scene.preset', ...d });
    if (res?.scene) { window.BoardRooms.open(res.scene); ready(d); }
  }
  /** Mapa del pack: en la sala actual, al lado de lo que ya haya. */
  async function placeMap(item, at) {
    const d = await mapData(item);
    const [x, y] = at ? api.snap(at, 1) : [];
    if (await api.send({ t: 'map.place', ...d, x, y })) ready(d);
  }

  const folders = () => api.view().folders || [];
  async function newFolder() {
    const v = await form({ title: 'Nueva carpeta', ok: 'Crear', fields: [{ name: 'name', label: 'Nombre', value: '' }] });
    if (v?.name) await api.send({ t: 'folder.add', cat, name: v.name });
    render();
  }
  async function keep(item) {
    const mine = folders().filter((f) => f.cat === cat);
    if (!mine.length) { toast('Primero creá una carpeta en esta sección.'); return newFolder(); }
    const v = await form({ title: `Guardar «${item.name}»`, ok: 'Guardar', fields: [{ name: 'id', label: 'Carpeta', type: 'select', value: mine[0].id, options: mine.map((f) => [f.id, f.name]) }] });
    if (v?.id) { await api.send({ t: 'folder.put', id: v.id, ref: refOf(item), name: item.name }); render(); }
  }

  function toggleState(name, color) {
    const t = api.selectedToken();
    if (!t || !api.canControl(t) || t.prop) return toast('Primero elegí una ficha.');
    const has = (t.status || []).some((x) => x.name === name);
    api.send({ t: 'token.update', id: t.id, status: has ? t.status.filter((x) => x.name !== name) : [...(t.status || []), { name, color }] });
  }

  async function newEntry() {
    if (cat === 'note') {
      const out = await form({ title: 'Nueva nota', fields: [{ name: 'text', label: 'Texto', type: 'textarea', value: '' }], ok: 'Poner nota' });
      if (out?.text) { const [x, y] = api.center(); api.send({ t: 'token.add', x, y, prop: true, layer: 'note', text: out.text, name: 'Nota' }); }
    } else if (cat === 'map') {
      const out = await form({ title: 'Guardar un mapa', help: 'Pegá el enlace https de la imagen: así no pierde calidad.', fields: [{ name: 'name', label: 'Nombre', type: 'text', value: '' }, { name: 'url', label: 'Enlace de la imagen', type: 'text', value: '' }], ok: 'Guardar' });
      if (!out?.url) return;
      try { await loadSize(out.url); await save({ name: out.name || 'Mapa', kind: 'map', data: out.url }); render(); } catch (e) { toast(e.message); }
    }
  }

  async function addFiles(files, at) {
    const dm = api.dm();
    const kind = cat && !['map', 'note', 'icons'].includes(cat) ? cat : 'token';
    for (const file of [...files].slice(0, 5)) {
      try {
        const row = await upload(file, dm || ['token', 'mount', 'status'].includes(kind) ? kind : 'token');
        if (at !== undefined) await place(row, row.kind, at);
      } catch (e) { toast(e.message); }
    }
    render();
  }

  const plain = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const iconItem = (key) => ({ id: `site:images/rpg/${key}.webp`, name: key.split('/')[1].replace(/-/g, ' '), builtin: true });
  function iconHits() {
    const q = plain(query.trim());
    const terms = q ? [q, WORDS[q], WORDS[q.replace(/s$/, '')]].filter(Boolean).map((t) => t.replace(/ /g, '-')) : [];
    return (icons || []).filter((k) => !terms.length || terms.some((t) => k.split('/')[1].includes(t)));
  }
  async function loadIcons() {
    if (icons) return;
    try { icons = await (await fetch('../images/rpg/index.json')).json(); } catch { icons = []; toast('No pude cargar los iconos.'); }
    render();
  }

  function items() {
    if (folder.startsWith('d:')) {
      const f = builtinFolders(cat).find((x) => x.id === folder);
      if (!f || !pack.data) return [];
      return f.list(pack.data).filter((x) => x.name.toLowerCase().includes(query.toLowerCase()));
    }
    if (folder) {
      const f = folders().find((x) => x.id === folder);
      return (f?.items || []).map((i) => (i.ref.startsWith('site:') ? { id: i.ref, name: i.name, builtin: true, kept: true } : { id: i.ref.slice(6), name: i.name, data: (list || []).find((x) => x.id === i.ref.slice(6))?.data || data(i.ref.slice(6), render), kept: true }));
    }
    if (cat === 'icons') return iconHits().slice(0, shown).map(iconItem);
    const mine = (list || []).filter((x) => x.kind === cat);
    const all = source === 'mine' ? mine : source === 'builtin' ? BUILTIN[cat] || [] : [...mine, ...(BUILTIN[cat] || [])];
    return all.filter((x) => x.name.toLowerCase().includes(query.toLowerCase()));
  }

  const thumb = (x) => `<figure draggable="true" data-img="${x.id}"><button type="button" data-lib="use" title="${esc(x.name)}"><img src="${esc(srcOf(x))}" alt="${esc(x.name)}" loading="lazy" decoding="async"></button>${x.builtin || x.kept ? '' : `<button type="button" class="thumbs__del" data-lib="del" aria-label="Borrar ${esc(x.name)}">✕</button>`}${api.dm() && !replacing ? (x.kept ? `<button type="button" class="dock__keep" data-lib="take" title="Sacar de la carpeta" aria-label="Sacar ${esc(x.name)} de la carpeta">×</button>` : `<button type="button" class="dock__keep" data-lib="keep" title="Guardar en una carpeta" aria-label="Guardar ${esc(x.name)} en una carpeta">${icon('plus')}</button>`) : ''}</figure>`;
  const tile = (id, name) => `<button type="button" class="dock__folder" data-lib="open" data-id="${id}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h6l2 2h10v11H3z"/></svg><span>${esc(name)}</span></button>`;

  function folderTiles() {
    const own = api.dm() ? folders().filter((f) => f.cat === cat) : [];
    return builtinFolders(cat).filter((f) => api.dm() || f.id !== 'd:scenes').map((f) => tile(f.id, f.name)).join('') + own.map((f) => tile(f.id, f.name)).join('')
      + (api.dm() && (cat === 'map' || cat === 'rooms') ? `<button type="button" class="dock__add" data-lib="mapmove">✥<span>Mover mapas</span></button>` : '')
      + (api.dm() && cat !== 'note' && cat !== 'status' && cat !== 'icons' ? `<button type="button" class="dock__add" data-lib="folder">${icon('plus')}<span>Carpeta</span></button>` : '');
  }

  function strip() {
    if (folder) {
      const def = builtinFolders(cat).find((f) => f.id === folder), own = folders().find((f) => f.id === folder);
      if (folder.startsWith('d:') && !pack.data) pack.load().then(render);
      const inside = items().map(thumb).join('');
      return `<button type="button" class="dock__add" data-lib="back">${icon('back')}<span>${esc(def?.name || own?.name || 'Volver')}</span></button>${inside || `<p>${folder.startsWith('d:') && !pack.data ? 'Cargando…' : 'Carpeta vacía. Guardá cosas con el + de cada imagen o arrastralas acá.'}</p>`}${own ? `<button type="button" class="dock__add" data-lib="dropfolder">×<span>Borrar carpeta</span></button>` : ''}`;
    }
    if (cat === 'rooms') return `${window.BoardRooms.html()}<span class="sep"></span>${folderTiles()}`;
    if (cat === 'note') return `<button type="button" class="dock__add" data-lib="new">${icon('plus')}<span>Nueva nota</span></button>`;
    const match = (name) => name.toLowerCase().includes(query.toLowerCase());
    const t = api.selectedToken();
    const states = cat === 'status' && source !== 'mine' ? STATES.filter(([n]) => match(n)).map(([n, c]) => `<button type="button" class="dock__state" data-lib="state" data-name="${n}" data-color="${c}" aria-pressed="${!!t?.status?.some((x) => x.name === n)}" style="--c:${c}" title="${n}"><i></i><span>${n}</span></button>`).join('') : '';
    const thumbs = items().map(thumb).join('');
    if (cat === 'icons') {
      if (!icons) return '<p>Cargando…</p>';
      const total = iconHits().length;
      return (thumbs || '<p>Ningún icono con ese nombre. Probá en inglés.</p>') + (total > shown ? `<button type="button" class="dock__add" data-lib="next">${icon('plus')}<span>Ver más (${total - shown})</span></button>` : '');
    }
    const add = cat === 'map' ? `<button type="button" class="dock__add" data-lib="new">${icon('plus')}<span>Enlace</span></button>`
      : `<label class="dock__add">${icon('plus')}<span>Subir</span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden></label>`;
    return add + folderTiles() + states + thumbs + (list === null ? '<p>Cargando…</p>' : !thumbs && !states && !FOLDERS[cat] ? '<p>No hay nada acá todavía.</p>' : '');
  }

  function render() {
    const box = $('library');
    if (!api.view() || box.contains(document.activeElement?.matches('.dock__search') ? document.activeElement : null)) return;
    box.hidden = false;
    const cats = CATS.filter((c) => api.dm() || !c.dm);
    const bar = `<div class="dock__bar"><button type="button" class="btn" data-lib="source">✦ ${SOURCES.find((s) => s[0] === source)[1]}</button>
      <button type="button" class="tool" data-lib="search" title="Buscar" aria-label="Buscar">${icon('search')}</button>
      ${searching ? `<input type="search" class="dock__search" placeholder="Buscar…" aria-label="Buscar" value="${esc(query)}">` : ''}
      <span class="sep"></span>${cats.map((c) => `<button type="button" class="tool" data-lib="cat" data-id="${c.id}" aria-pressed="${cat === c.id}" title="${c.name}" aria-label="${c.name}">${icon(c.icon)}</button>`).join('')}</div>`;
    const scrolled = box.querySelector('.dock__strip')?.scrollLeft || 0;
    box.innerHTML = `${cat ? `<div class="dock__strip" aria-label="${CATS.find((c) => c.id === cat).name}">${strip()}</div>` : ''}${bar}`;
    if (cat) box.querySelector('.dock__strip').scrollLeft = scrolled;
    const file = box.querySelector('input[type="file"]');
    if (file) file.onchange = (e) => addFiles(e.target.files);
    const search = box.querySelector('.dock__search');
    if (search) search.oninput = () => { query = search.value; shown = PAGE; const el = box.querySelector('.dock__strip'); if (el) { el.innerHTML = strip(); const f = el.querySelector('input[type="file"]'); if (f) f.onchange = (e) => addFiles(e.target.files); } };
  }

  async function show(id) {
    cat = id;
    folder = '';
    if (id === 'map' || id === 'rooms') pack.load().then(render); // trae las carpetas por categoría
    shown = PAGE;
    if (id === 'icons') { searching = true; render(); return loadIcons(); }
    render();
    if (list) return;
    try {
      list = await apiClient.get(`${api.url}/images`);
      list.forEach((x) => cache.set(x.id, x.data));
    } catch (e) { list = []; toast(e.message); }
    render();
  }
  function close() { cat = null; replacing = null; render(); }
  /** El próximo toque en una imagen se la entrega a `done` (ficha, cofre, portal o cartel). */
  function choose(done) { show('token'); replacing = done; toast('Tocá una imagen (o subila primero).'); }

  function init(context) {
    api = context;
    const box = $('library');
    box.addEventListener('click', async (e) => {
      const el = e.target.closest('[data-lib]');
      if (!el) return;
      const act = el.dataset.lib;
      const item = items().find((x) => x.id === el.closest('[data-img]')?.dataset.img);
      if (act === 'cat') { if (cat === el.dataset.id) close(); else show(el.dataset.id); }
      else if (act === 'source') { source = SOURCES[(SOURCES.findIndex((s) => s[0] === source) + 1) % SOURCES.length][0]; render(); }
      else if (act === 'search') { document.activeElement?.blur(); searching = !searching; query = ''; if (searching && !cat) show('token'); else render(); box.querySelector('.dock__search')?.focus(); }
      else if (act === 'new') newEntry();
      else if (act === 'next') { shown += PAGE; render(); }
      else if (act === 'open') { folder = el.dataset.id; shown = PAGE; render(); }
      else if (act === 'back') { folder = ''; render(); }
      else if (act === 'folder') newFolder();
      else if (act === 'mapmove') { close(); window.BoardRooms.moveMaps(); }
      else if (act === 'keep' && item) keep(item);
      else if (act === 'take' && item) { await api.send({ t: 'folder.take', id: folder, ref: refOf(item) }); render(); }
      else if (act === 'dropfolder') { if (confirm('¿Borrar la carpeta? Las imágenes no se borran.')) { await api.send({ t: 'folder.remove', id: folder }); folder = ''; render(); } }
      else if (act === 'state') toggleState(el.dataset.name, el.dataset.color);
      else if (act === 'use' && item) { try { await place(item, cat); } catch (err) { toast(err.message); } }
      else if (act === 'del' && item) {
        try { await apiClient.delete(`${api.url}/images/${encodeURIComponent(item.id)}`); list = list.filter((x) => x !== item); render(); } catch (err) { toast(err.message); }
      }
    });
    box.addEventListener('dragstart', (e) => {
      const id = e.target.closest('[data-img]')?.dataset.img;
      if (id) e.dataTransfer.setData('text/board-image', id);
    });
    // Arrastrar una imagen a una carpeta propia la guarda ahí
    box.addEventListener('dragover', (e) => { if (e.target.closest('.dock__folder, .dock__strip')) e.preventDefault(); });
    box.addEventListener('drop', async (e) => {
      const to = e.target.closest('.dock__folder')?.dataset.id || (folder && !folder.startsWith('d:') ? folder : '');
      const item = items().find((x) => x.id === e.dataTransfer.getData('text/board-image'));
      if (!to || to.startsWith('d:') || !item || !api.dm()) return;
      e.preventDefault();
      await api.send({ t: 'folder.put', id: to, ref: refOf(item), name: item.name });
      toast('Guardado en la carpeta.');
      render();
    });
    api.canvas.addEventListener('dragover', (e) => e.preventDefault());
    api.canvas.addEventListener('drop', (e) => {
      e.preventDefault();
      if (!api.view()) return;
      const at = api.worldAt(e.clientX, e.clientY);
      const item = items().find((x) => x.id === e.dataTransfer.getData('text/board-image'));
      if (item) place(item, cat, at).catch((err) => toast(err.message));
      else if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files, at);
    });
    document.addEventListener('paste', (e) => {
      if (!api.view() || $('modal').open || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
      const files = [...(e.clipboardData?.files || [])];
      if (files.length) addFiles(files, api.center());
    });
  }

  window.BoardAssets = { data };
  window.BoardLibrary = { init, render, close, choose, upload };
})();
