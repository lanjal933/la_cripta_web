// Barra inferior por categorías: imágenes propias y predeterminadas, estados y notas.
(function () {
  const { esc, icon, form, toast, menu } = window.BoardUI;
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

  // Selección múltiple de la barra: ids de las imágenes marcadas
  let multi = false;
  const picked = new Set();
  const stopMulti = () => { multi = false; picked.clear(); };
  let api = null, list = null, folder = '', cat = null, source = 'all', query = '', searching = false, replacing = null;
  const bottom = document.querySelector('.bottom');

  const refOf = (item) => (item.builtin ? item.id : `asset:${item.id}`);
  const srcOf = (item) => (item.builtin ? item.id.replace(/^site:/, '../') : item.data || '');

  // Las imágenes se piden juntas (hasta 40 por pedido) y, si el pedido falla, se reintenta solo.
  const wanted = new Map(); // id → quiénes avisar cuando llegue
  let queued = 0, tries = 0;
  function fetchWanted() {
    queued = 0;
    const ids = [...wanted.keys()].filter((id) => !cache.get(id)).slice(0, 40);
    if (!ids.length) return;
    const waiting = new Map(ids.map((id) => [id, wanted.get(id)]));
    ids.forEach((id) => wanted.delete(id));
    apiClient.get(`${api.url}/images?ids=${ids.map(encodeURIComponent).join(',')}`).then((rows) => {
      tries = 0;
      rows.forEach((row) => cache.set(row.id, row.data));
      new Set([...waiting.values()].flatMap((s) => [...s])).forEach((done) => done());
      if (wanted.size) soon(0);
    }).catch(() => {
      for (const [id, set] of waiting) wanted.set(id, new Set([...set, ...(wanted.get(id) || [])]));
      soon(Math.min(20000, 2000 * 2 ** tries++));
    });
  }
  const soon = (ms) => { if (!queued) queued = setTimeout(fetchWanted, ms); };

  /** dataURL (o enlace) de una subida; si todavía no está, la pide y avisa con `redraw`. */
  function data(id, redraw) {
    if (cache.get(id)) return cache.get(id);
    if (!cache.has(id) || wanted.has(id)) {
      cache.set(id, '');
      if (!wanted.has(id)) wanted.set(id, new Set());
      wanted.get(id).add(redraw);
      soon(30);
    }
    return '';
  }

  /** La imagen de una subida, esperando si todavía no llegó. */
  const ensure = (item) => (item.builtin || item.data ? Promise.resolve(item) : new Promise((done, fail) => {
    const give = () => { clearTimeout(limit); done({ ...item, data: cache.get(item.id) }); };
    const limit = setTimeout(() => fail(new Error('Esa imagen todavía no cargó. Probá de nuevo en unos segundos.')), 15000);
    const ready = data(item.id, give);
    if (ready) give();
  }));
  let repaint = 0;
  const later = () => { if (!repaint) repaint = setTimeout(() => { repaint = 0; render(); }, 60); };

  /** Achica en el navegador sin recortar: el encuadre se elige después sobre la ficha. */
  async function shrink(file, max = 640) {
    if (!/^image\/(png|jpe?g|webp|gif|bmp)$/i.test(file.type)) throw new Error('Ese archivo no es una imagen.');
    const bmp = await createImageBitmap(file);
    let side = max, quality = 0.88;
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

  /** El servidor limita los pedidos por minuto: en una tanda grande se espera y se sigue. */
  async function patient(run) {
    for (let i = 0; ; i++) {
      try { return await run(); } catch (e) {
        if (e.status !== 429 || i >= 6) throw e;
        toast('Son muchas: espero unos segundos y sigo…');
        await new Promise((r) => setTimeout(r, 12000));
      }
    }
  }
  async function save(body) {
    const row = await patient(() => apiClient.post(`${api.url}/images`, body));
    cache.set(row.id, row.data);
    if (list) list.unshift(row);
    return row;
  }
  const nameOf = (text) => decodeURIComponent(String(text || 'Imagen').split(/[?#]/)[0].split('/').pop() || 'Imagen').replace(/\.[a-z0-9]+$/i, '').replace(/[_+]+/g, ' ').slice(0, 60) || 'Imagen';
  const upload = async (file, kind, max) => save({ name: (file.name || 'Imagen').replace(/\.[a-z0-9]+$/i, ''), kind, data: await shrink(file, max) });

  /** Imagen arrastrada desde otra página: se copia si la web de origen lo permite; si no, queda el enlace (solo DM). */
  async function fromUrl(url, kind, max) {
    try {
      const res = await fetch(url, { referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      return await save({ name: url.startsWith('data:') ? 'Imagen' : nameOf(url), kind, data: await shrink(blob, max) });
    } catch (e) {
      if (!api.dm() || !/^https:\/\//i.test(url) || url.length > 600) throw new Error('Esa página no deja copiar la imagen. Guardala en tu PC y arrastrá el archivo.');
      await loadSize(url);
      return save({ name: nameOf(url), kind, data: url });
    }
  }

  /** Lo que se soltó desde afuera: archivos, o la dirección de la imagen de otra pestaña. */
  function incoming(dt) {
    const files = [...(dt.files || [])].filter((f) => /^image\//.test(f.type));
    if (files.length) return files;
    const html = dt.getData('text/html');
    const src = html && new DOMParser().parseFromString(html, 'text/html').querySelector('img')?.src;
    if (src && /^(https?:|data:image)/i.test(src)) return [src];
    return (dt.getData('text/uri-list') || dt.getData('text/plain') || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => /^(https?:\/\/|data:image)/i.test(l));
  }
  const external = (dt) => !dt.types.includes('text/board-image') && ['Files', 'text/uri-list', 'text/html'].some((t) => dt.types.includes(t));

  const loadSize = (url) => new Promise((ok, bad) => {
    const el = new Image();
    el.referrerPolicy = 'no-referrer';
    el.onload = () => ok({ w: el.naturalWidth, h: el.naturalHeight });
    el.onerror = () => bad(new Error('No se pudo abrir esa imagen.'));
    el.src = url;
  });

  /** Pone un elemento en el tablero según su categoría. */
  async function place(item, kind, at) {
    if (!item.scene) item = await ensure(item);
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

  const KINDS = ['token', 'mount', 'status', 'prop', 'terrain'];
  async function addFiles(files, at, to = {}) {
    const dm = api.dm();
    const wanted = to.kind || (KINDS.includes(cat) ? cat : 'token');
    const kind = dm || ['token', 'mount', 'status'].includes(wanted) ? wanted : 'token';
    const into = to.folder ?? (at === undefined && folder && !folder.startsWith('d:') ? folder : '');
    const all = [...files], batch = all.slice(0, dm ? 200 : 5);
    const saved = [];
    let failed = '';
    for (const [i, file] of batch.entries()) {
      if (batch.length > 1) toast(`Subiendo ${i + 1} de ${batch.length}…`);
      try {
        const max = batch.length > 5 ? 384 : 640;
        const row = typeof file === 'string' ? await fromUrl(file, kind, max) : await upload(file, kind, max);
        saved.push(row);
        // En el mapa van una al lado de la otra, y no más de diez
        if (at !== undefined && i < 10) await place(row, row.kind, [at[0] + (i % 5) * api.grid().size, at[1] + Math.floor(i / 5) * api.grid().size]);
      } catch (e) { failed = e.message; if (/máximo/.test(e.message)) break; }
    }
    if (into && saved.length) await putInFolder(into, saved.map((r) => ({ id: r.id, name: r.name })));
    if (failed) toast(failed);
    else if (saved.length > 1 || (saved.length && at === undefined)) toast(`${saved.length === 1 ? 'Imagen guardada' : `${saved.length} imágenes guardadas`}${all.length > batch.length ? ` (máximo ${batch.length} por vez)` : ''}.`);
    render();
  }

  /** El servidor acepta hasta 40 operaciones por pedido. */
  async function putInFolder(id, things) {
    for (let i = 0; i < things.length; i += 40) {
      const res = await api.send(...things.slice(i, i + 40).map((x) => ({ t: 'folder.put', id, ref: refOf(x), name: x.name })));
      if (!res) return false;
    }
    return true;
  }

  /** Pregunta la carpeta (o crea una) y guarda ahí varias cosas. */
  async function fileAway(things, section = cat) {
    if (!things.length) return toast('No hay nada elegido.');
    const mine = folders().filter((f) => f.cat === section);
    const v = await form({ title: `Guardar ${things.length === 1 ? `«${things[0].name}»` : `${things.length} imágenes`} en una carpeta`, ok: 'Guardar', fields: [
      { name: 'id', label: 'Carpeta', type: 'select', value: mine[0]?.id || '', options: [...mine.map((f) => [f.id, f.name]), ['', 'Carpeta nueva…']] },
      { name: 'name', label: 'Nombre, si es nueva', value: '' }
    ] });
    if (!v) return false;
    const id = v.id || (await api.send({ t: 'folder.add', cat: section, name: v.name || 'Carpeta' }))?.folder;
    if (!id || !(await putInFolder(id, things))) return false;
    toast('Guardado en la carpeta.');
    stopMulti(); render();
    return true;
  }

  async function removeImages(things) {
    const own = things.filter((x) => !x.builtin && !x.kept);
    if (!own.length) return toast('Solo se pueden borrar imágenes que subiste (las que vienen incluidas no).');
    if (own.length > 1 && !confirm(`¿Borrar ${own.length} imágenes? No se puede deshacer.`)) return;
    for (const [i, item] of own.entries()) {
      if (own.length > 1) toast(`Borrando ${i + 1} de ${own.length}…`);
      try { await patient(() => apiClient.delete(`${api.url}/images/${encodeURIComponent(item.id)}`)); list = list.filter((x) => x.id !== item.id); picked.delete(item.id); }
      catch (e) { toast(e.message); break; }
    }
    render();
  }

  async function takeOut(things) {
    for (let i = 0; i < things.length; i += 40) await api.send(...things.slice(i, i + 40).map((x) => ({ t: 'folder.take', id: folder, ref: refOf(x) })));
    stopMulti(); render();
  }

  const chosen = () => items().filter((x) => picked.has(x.id));
  function multiBar() {
    const own = folder && !folder.startsWith('d:');
    return `<div class="dock__multi"><b>${picked.size} elegida${picked.size === 1 ? '' : 's'}</b><button type="button" class="btn" data-lib="m-all">Todas</button><button type="button" class="btn" data-lib="m-folder">Guardar en carpeta</button>${own ? '<button type="button" class="btn" data-lib="m-take">Sacar de esta</button>' : '<button type="button" class="btn btn--danger" data-lib="m-del">Eliminar</button>'}<button type="button" class="btn" data-lib="m-done">Listo</button></div>`;
  }
  function toggle(id) { if (!picked.delete(id)) picked.add(id); render(); }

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
      return (f?.items || []).map((i) => (i.ref.startsWith('site:') ? { id: i.ref, name: i.name, builtin: true, kept: true } : { id: i.ref.slice(6), name: i.name, data: data(i.ref.slice(6), later), kept: true }));
    }
    if (cat === 'icons') return iconHits().slice(0, shown).map(iconItem);
    const mine = (list || []).filter((x) => x.kind === cat).map((x) => ({ ...x, data: data(x.id, later) }));
    const all = source === 'mine' ? mine : source === 'builtin' ? BUILTIN[cat] || [] : [...mine, ...(BUILTIN[cat] || [])];
    return all.filter((x) => x.name.toLowerCase().includes(query.toLowerCase()));
  }

  const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const thumb = (x) => `<figure draggable="true" data-img="${esc(x.id)}" class="${picked.has(x.id) ? 'is-picked' : ''}"><button type="button" data-lib="use" title="${esc(x.name)}"><img src="${esc(srcOf(x) || BLANK)}" alt="${esc(x.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"></button>${x.builtin || x.kept ? '' : `<button type="button" class="thumbs__del" data-lib="del" aria-label="Borrar ${esc(x.name)}">✕</button>`}${api.dm() && !replacing ? (x.kept ? `<button type="button" class="dock__keep" data-lib="take" title="Sacar de la carpeta" aria-label="Sacar ${esc(x.name)} de la carpeta">×</button>` : `<button type="button" class="dock__keep" data-lib="keep" title="Guardar en una carpeta" aria-label="Guardar ${esc(x.name)} en una carpeta">${icon('plus')}</button>`) : ''}</figure>`;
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
    box.innerHTML = `${multi && cat ? multiBar() : ''}${cat ? `<div class="dock__strip" aria-label="${CATS.find((c) => c.id === cat).name}">${strip()}</div>` : ''}${bar}`;
    // Los pisos (y las salas del jugador) van arriba de la barra, no sueltos en una esquina
    if (bottom) box.prepend(bottom);
    if (cat) box.querySelector('.dock__strip').scrollLeft = scrolled;
    const file = box.querySelector('input[type="file"]');
    if (file) file.onchange = (e) => addFiles(e.target.files);
    const search = box.querySelector('.dock__search');
    if (search) search.oninput = () => { query = search.value; shown = PAGE; const el = box.querySelector('.dock__strip'); if (el) { el.innerHTML = strip(); const f = el.querySelector('input[type="file"]'); if (f) f.onchange = (e) => addFiles(e.target.files); } };
  }

  async function show(id) {
    cat = id;
    folder = '';
    stopMulti();
    if (id === 'map' || id === 'rooms') pack.load().then(render); // trae las carpetas por categoría
    shown = PAGE;
    if (id === 'icons') { searching = true; render(); return loadIcons(); }
    render();
    if (list) return;
    await loadList();
  }
  let listing = false;
  async function loadList(attempt = 0) {
    if (list || listing) return;
    listing = true;
    try {
      list = await patient(() => apiClient.get(`${api.url}/images?meta=1`));
    } catch (e) {
      // No se da por vacía: se vuelve a intentar sola
      if (attempt === 0) toast('No pude traer tus imágenes; lo sigo intentando.');
      setTimeout(() => loadList(attempt + 1), Math.min(30000, 3000 * (attempt + 1)));
    }
    listing = false;
    render();
  }
  function close() { cat = null; replacing = null; stopMulti(); render(); }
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
      else if (act === 'open') { folder = el.dataset.id; shown = PAGE; stopMulti(); render(); }
      else if (act === 'back') { folder = ''; stopMulti(); render(); }
      else if (act === 'm-all') { const all = items(); if (all.every((x) => picked.has(x.id))) picked.clear(); else all.forEach((x) => picked.add(x.id)); render(); }
      else if (act === 'm-folder') await fileAway(chosen());
      else if (act === 'm-del') await removeImages(chosen());
      else if (act === 'm-take') await takeOut(chosen());
      else if (act === 'm-done') { stopMulti(); render(); }
      else if (act === 'use' && item && (multi || e.ctrlKey || e.metaKey || e.shiftKey) && !replacing) { multi = true; toggle(item.id); }
      else if (act === 'folder') newFolder();
      else if (act === 'mapmove') { close(); window.BoardRooms.moveMaps(); }
      else if (act === 'keep' && item) keep(item);
      else if (act === 'take' && item) { await api.send({ t: 'folder.take', id: folder, ref: refOf(item) }); render(); }
      else if (act === 'dropfolder') { if (confirm('¿Borrar la carpeta? Las imágenes no se borran.')) { await api.send({ t: 'folder.remove', id: folder }); folder = ''; render(); } }
      else if (act === 'state') toggleState(el.dataset.name, el.dataset.color);
      else if (act === 'use' && item) { try { await place(item, cat); } catch (err) { toast(err.message); } }
      else if (act === 'del' && item) await removeImages([item]);
    });
    // Clic derecho (o dejar apretado en el celular) sobre una imagen
    box.addEventListener('contextmenu', (e) => {
      const id = e.target.closest('[data-img]')?.dataset.img;
      const item = id && items().find((x) => x.id === id);
      if (!item) return;
      e.preventDefault();
      if (multi && !picked.has(id)) toggle(id);
      const many = multi && picked.size > 1;
      const things = many ? chosen() : [item];
      const own = folder && !folder.startsWith('d:');
      menu(e.clientX, e.clientY, [
        !multi && ['Seleccionar varias', () => { multi = true; picked.add(id); render(); }],
        api.dm() && [many ? `Guardar ${things.length} en carpeta` : 'Guardar en carpeta', () => fileAway(things)],
        api.dm() && own && ['Sacar de la carpeta', () => takeOut(things)],
        things.some((x) => !x.builtin && !x.kept) && [many ? 'Eliminar elegidas' : 'Eliminar', () => removeImages(things), true]
      ]);
    });
    box.addEventListener('dragstart', (e) => {
      const id = e.target.closest('[data-img]')?.dataset.img;
      if (id) e.dataTransfer.setData('text/board-image', id);
    });
    // Arrastrar una imagen a una carpeta propia la guarda ahí
    // Sobre qué se suelta: una carpeta propia, un tipo de la barra o la tira abierta
    const target = (el) => el.closest('.dock__folder, [data-lib="cat"], .dock__strip, .dock__bar');
    const light = (el) => { box.querySelectorAll('.is-over').forEach((x) => x.classList.remove('is-over')); el?.classList.add('is-over'); };
    box.addEventListener('dragover', (e) => { const el = target(e.target); if (!el) return; e.preventDefault(); light(el); });
    box.addEventListener('dragleave', (e) => { if (!box.contains(e.relatedTarget)) light(null); });
    box.addEventListener('dragend', () => light(null));
    box.addEventListener('drop', async (e) => {
      light(null);
      const el = target(e.target);
      if (!el) return;
      e.preventDefault();
      const tile_ = el.closest('.dock__folder')?.dataset.id;
      const type = el.dataset.lib === 'cat' ? el.dataset.id : '';
      const open = !type && folder && !folder.startsWith('d:') ? folder : '';
      const to = tile_ && !tile_.startsWith('d:') ? tile_ : open;
      const dragged = e.dataTransfer.getData('text/board-image');
      if (dragged) { // algo que ya está en la barra: solo se guarda en carpetas
        if (!to || !api.dm()) return;
        const things = multi && picked.has(dragged) ? chosen() : items().filter((x) => x.id === dragged);
        if (things.length && await putInFolder(to, things)) { toast('Guardado en la carpeta.'); stopMulti(); }
        return render();
      }
      const files = incoming(e.dataTransfer);
      if (!files.length) return toast('Ahí no vino ninguna imagen.');
      if (type && !KINDS.includes(type)) return toast('En ese tipo no se suben imágenes: soltalas en Personajes, Monturas, Objetos, Terreno o Estados.');
      await addFiles(files, undefined, { kind: type || undefined, folder: to });
    });
    // Que una imagen soltada fuera de lugar no saque de la partida
    document.addEventListener('dragover', (e) => { if (external(e.dataTransfer)) e.preventDefault(); });
    document.addEventListener('drop', (e) => { if (external(e.dataTransfer)) e.preventDefault(); });
    api.canvas.addEventListener('dragover', (e) => e.preventDefault());
    api.canvas.addEventListener('drop', (e) => {
      e.preventDefault();
      if (!api.view()) return;
      const at = api.worldAt(e.clientX, e.clientY);
      const dragged = e.dataTransfer.getData('text/board-image');
      const item = dragged && items().find((x) => x.id === dragged);
      if (item) return void place(item, cat, at).catch((err) => toast(err.message));
      const files = incoming(e.dataTransfer);
      if (files.length) addFiles(files, at);
    });
    document.addEventListener('paste', (e) => {
      if (!api.view() || $('modal').open || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
      const files = [...(e.clipboardData?.files || [])];
      if (files.length) addFiles(files, api.center());
    });
  }

  window.BoardAssets = { data };
  window.BoardLibrary = { init, render, close, choose, upload, fileAway };
})();
