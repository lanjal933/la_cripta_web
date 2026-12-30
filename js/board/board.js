// Tablero virtual de una campaña (pages/tablero.html?c=CA-XXXXXX).
// El servidor guarda el estado y decide qué puede ver y hacer cada uno; acá se dibuja y se mandan operaciones.
(function () {
  const { esc, tool, form, toast, icon, menu } = window.BoardUI;
  const G = window.BoardGeo;
  const R = window.BoardRender;
  const $ = (id) => document.getElementById(id);
  const code = (new URLSearchParams(location.search).get('c') || '').toUpperCase();
  const url = `/campaigns/${encodeURIComponent(code)}/board`;
  const canvas = $('stage');

  let view = null;          // lo último que mandó el servidor
  let clock = 0;            // diferencia de reloj con el servidor
  let viewAs = '';          // el DM mirando como un jugador
  let players = null;       // solo el DM: se guarda para poder volver de la vista de un jugador
  let sceneId = new URLSearchParams(location.search).get('sala'), floorId = null;
  let tick = 0;
  // Varias fichas elegidas a la vez (clic derecho → "Seleccionar varias"); null = no se está eligiendo
  let group = null;
  let selected = null, mode = 'move', drag = null, preview = null, measure = null, chain = [];
  let picking = null, pings = [], lasers = [], spells = [], casting = '', socket = null, hover = null, highlight = null, laserAt = 0, connected = false, frame = 0, typed = { id: '', n: 0 };
  const camera = { x: 560, y: 400, zoom: 0.8 };
  const opts = { solid: true, brush: 'reveal', wall: 'wall', draw: '#f5d76e', shape: 'free', wallShape: 'line', deco: 'silla', house: 'casa-roja', width: 4, fill: false, feet: 10, light: { feet: 20, color: '#ffc773', soft: true } };

  const dm = () => !!view?.dm && !viewAs;
  const scene = () => view?.scenes.find((s) => s.id === sceneId) || view?.scenes.find((s) => s.id === view.active) || view?.scenes[0];
  const floor = () => scene()?.floors.find((f) => f.id === floorId) || scene()?.floors[0];
  const myToken = () => scene()?.tokens.find((t) => t.mine) || null;
  const tokenById = (id) => scene()?.tokens.find((t) => t.id === id) || null;
  const canControl = (t) => !!t && !viewAs && (view.dm || t.mine);
  const isPj = (t) => !!(t.linkId || t.mine || (view.dm ? t.owners?.length : t.by));
  let showFoes = false; // el DM puede desplegar las criaturas en la lista

  // ─────────────── En vivo ───────────────
  // Lo que alguien tiene en la mano se ve moverse, con su luz y su visión, sin esperar a que lo suelte.
  const live = new Map(); // ficha → { x, y, at }
  let liveDrawings = [], liveSent = 0;
  function relight(f, l, x, y) {
    l.poly = view.dm && !viewAs ? G.visibility([x, y], f.walls, l.r) : l.poly.map(([px, py]) => [px + x - l.x, py + y - l.y]);
    l.x = x; l.y = y;
  }
  /** Corre una ficha (con lo que lleva pegado, su luz y lo que ve) en la copia local. */
  function shift(id, x, y) {
    const s = scene(), t = tokenById(id);
    if (!t || (t.x === x && t.y === y)) return;
    const dx = x - t.x, dy = y - t.y, f = s.floors.find((k) => k.id === t.floor);
    if (f) {
      for (const list of [f.tokenLights, f.lights]) for (const l of list || []) if (l.id === `t:${id}`) relight(f, l, x, y);
      // La visión que mandó el servidor se corre con la ficha hasta que llegue la nueva
      for (const e of f.sight || []) if (Math.abs(e.x - t.x) < 1 && Math.abs(e.y - t.y) < 1) relight(f, e, x, y);
    }
    const carry = (k) => { k.x += dx; k.y += dy; s.tokens.filter((c) => c.parent === k.id).forEach(carry); };
    carry(t);
  }
  /** Después de recibir el estado guardado, lo que se está moviendo sigue donde está la mano. */
  function keepLive() {
    for (const [id, v] of live) { if (Date.now() - v.at > 900) live.delete(id); else shift(id, v.x, v.y); }
    if (drag?.kind === 'token' && drag.moved) shift(drag.id, drag.x, drag.y);
    else if (drag?.kind === 'drawing' && drag.moved) slideDrawing();
    else if (drag?.kind === 'light' && drag.to) slideLight();
    else if (drag?.kind === 'items' && drag.moved) slideItems();
  }
  function slideDrawing() {
    const d = floor().drawings.find((x) => x.id === drag.id);
    if (d) d.pts = drag.pts.map(([x, y]) => [x + drag.by[0], y + drag.by[1]]);
  }
  function slideLight() {
    const f = floor(), l = f.lights.find((x) => x.id === drag.id);
    if (l && (l.x !== drag.to[0] || l.y !== drag.to[1])) relight(f, l, drag.to[0], drag.to[1]);
  }
  function emitLive(data) {
    if (!socket || viewAs || Date.now() - liveSent < 60) return;
    liveSent = Date.now();
    socket.emit('board:live', { campaign: view.campaign, scene: scene().id, floor: floor().id, ...data });
  }
  function streamToken() {
    const t = tokenById(drag.id);
    if (!t || t.hidden) return;
    // Con niebla, las criaturas del DM no se transmiten sueltas: el servidor decide quién las ve
    if (!floor().fog.on || isPj(t)) emitLive({ kind: 'token', id: t.id, x: drag.x, y: drag.y });
    // Con niebla o con luz propia se va guardando el recorrido, para que todos vean cambiar la luz
    if ((floor().fog.on || t.light) && !viewAs && !drag.blocked && drag.pending.length && Date.now() - drag.sentAt > 450) {
      drag.sentAt = Date.now();
      drag.committed = true;
      walk(t, drag.pending.splice(0), true);
      shift(drag.id, drag.x, drag.y);
    }
  }
  function onLive(p) {
    if (p.campaign !== view.campaign || p.scene !== scene().id) return;
    if (p.kind === 'token') {
      if (drag?.id === p.id) return;
      live.set(p.id, { x: p.x, y: p.y, at: Date.now() });
      shift(p.id, p.x, p.y);
    } else {
      liveDrawings = [...liveDrawings.filter((d) => d.from !== p.from), { ...p.drawing, floor: p.floor, from: p.from, at: Date.now() }];
      setTimeout(() => { liveDrawings = liveDrawings.filter((d) => Date.now() - d.at < 1100); redraw(); }, 1200);
    }
    redraw();
  }
  /** Contorno de un dibujo, para que el servidor le ponga paredes debajo. */
  function outlineOf(pts, shape) {
    const a = pts[0], b = pts[pts.length - 1];
    if (shape === 'rect') return [a, [b[0], a[1]], b, [a[0], b[1]], a];
    if (shape === 'line') return [a, b];
    if (shape === 'circle') { const r = Math.hypot(b[0] - a[0], b[1] - a[1]); return Array.from({ length: 25 }, (_, i) => [a[0] + Math.cos((i / 24) * Math.PI * 2) * r, a[1] + Math.sin((i / 24) * Math.PI * 2) * r]); }
    if (['diamond', 'triangle', 'hex', 'star'].includes(shape)) { const p = window.BoardExtras.shapePoints(shape, a, b); return [...p, p[0]]; }
    const step = Math.max(1, Math.ceil((pts.length - 1) / 48));
    return pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
  }

  // ─────────────── Servidor ───────────────

  async function load() {
    const data = await apiClient.get(viewAs ? `${url}?as=${encodeURIComponent(viewAs)}` : url);
    apply(data);
  }

  function apply(data) {
    // Un aviso viejo que llega tarde no pisa lo más nuevo (las fichas saltaban para atrás)
    if (view && data.campaign === view.campaign && data.rev < view.rev) return;
    // Si el DM cambió de sala, quien estaba mirando la anterior (otro DM) la sigue
    if (view && data.active !== view.active && sceneId === view.active) { sceneId = data.active; floorId = null; selected = null; }
    view = data;
    keepSteps();
    clock = data.serverNow - Date.now();
    if (data.dm) players = data.players;
    if (!data.scenes.some((s) => s.id === sceneId) || !data.dm) sceneId = data.dm ? (data.scenes.find((s) => s.id === data.active) || data.scenes[0]).id : data.scenes[0].id;
    if (!scene().floors.some((f) => f.id === floorId)) floorId = (myToken()?.floor) || scene().floors[0].id;
    if (selected && !tokenById(selected) && !(data.dm && findItem(selected)) && !floor().drawings.some((d) => d.id === selected)) selected = null;
    keepLive();
    document.title = `${data.campaignName} · Tablero`;
    // Con algo en la mano solo se redibuja el mapa: rehacer los paneles en cada aviso trababa el movimiento
    if (drag?.moved) { stale = true; redraw(); } else renderAll();
  }
  let stale = false;
  const flushStale = () => { if (stale) { stale = false; renderAll(); } };

  // ── Mover sin esperar ──
  // La ficha se mueve en pantalla al instante; los pasos que llegan mientras el servidor contesta van juntos en el siguiente envío.
  const steps = new Map(); // ficha → { scene, sent, next }
  function keepSteps() {
    for (const [id, q] of steps) {
      const t = tokenById(id), last = q.next[q.next.length - 1] || q.sent[q.sent.length - 1];
      if (t && last) shift(id, last[0], last[1]);
    }
  }
  function walk(t, points, isLive = false) {
    if (viewAs) return toast('Estás mirando como un jugador: volvé a tu vista para cambiar algo.');
    [t.x, t.y] = points[points.length - 1];
    redraw();
    const q = steps.get(t.id);
    if (q) { q.live = isLive; return void q.next.push(...points); }
    const fresh = { scene: sceneId || scene().id, sent: [], next: [...points], live: isLive };
    steps.set(t.id, fresh);
    flush(t.id, fresh);
  }
  async function flush(id, q) {
    let res = null;
    while (q.next.length) {
      q.sent = q.next.splice(0, 60);
      try {
        res = await apiClient.post(`${url}/ops`, { ops: [{ t: 'token.move', scene: q.scene, id, path: q.sent, live: q.live || undefined, partial: true }] });
      } catch (e) {
        steps.delete(id);
        if (drag?.id === id) drag.blocked = true;
        toast(e.message);
        return void load().catch(() => {});
      }
      // Si algo la frenó a mitad de camino, o una escalera o un teleport la llevó a otro lado, lo que quedaba ya no vale
      const now = res.view?.scenes.flatMap((s) => s.tokens).find((x) => x.id === id);
      const end = q.sent[q.sent.length - 1];
      q.sent = [];
      if (res.result?.blocked) { if (drag?.id === id) drag.blocked = true; toast('Hay una pared en el camino'); }
      if (res.result?.blocked || (now && !near([now.x, now.y], end, 2))) q.next = [];
    }
    steps.delete(id);
    if (res?.view) apply(res.view);
  }

  /** Manda operaciones; si el servidor las rechaza, muestra por qué y vuelve a lo guardado. */
  async function send(...ops) {
    if (viewAs) return toast('Estás mirando como un jugador: volvé a tu vista para cambiar algo.');
    try {
      const res = await apiClient.post(`${url}/ops`, { ops: ops.map((o) => ({ scene: sceneId, floor: floorId, ...o })) });
      if (res.view) apply(res.view);
      return res.result || {};
    } catch (e) {
      toast(e.message);
      await load().catch(() => {});
      return null;
    }
  }

  function connect() {
    const origin = String(apiClient.baseURL).replace(/\/api\/?$/, '');
    const s = document.createElement('script');
    s.src = `${origin}/socket.io/socket.io.js`;
    s.onload = () => {
      socket = window.io(origin, { auth: { token: apiClient.token }, transports: ['websocket', 'polling'] });
      socket.on('connect', () => { connected = true; load().catch(() => {}); });
      socket.on('disconnect', () => { connected = false; });
      socket.on('board:state', (data) => { if (data.campaign !== view.campaign) return; if (viewAs) load().catch(() => {}); else apply(data); });
      socket.on('table:update', (p) => p.campaign === view.campaign && load().catch(() => {}));
      socket.on('board:focus', (p) => {
        if (p.campaign !== view.campaign) return;
        if (view.dm && p.scene) sceneId = p.scene;
        focus(p);
      });
      socket.on('roll:new', (p) => window.BoardTable.onRoll(p));
      socket.on('fx', (fx) => {
        if (fx.campaign !== view.campaign) return;
        window.CriptaFX.receive(fx);
        if (fx.type === 'spell' && fx.scene === scene().id) { spells.push({ ...fx, at: Date.now() }); redraw(); }
      });
      socket.on('board:live', onLive);
      socket.on('board:ping', (p) => { if (p.campaign === view.campaign) addPing(p); });
      socket.on('board:laser', (p) => { if (p.campaign === view.campaign) addLaser(p.id, p.by, p.floor, p.pts, p); });
      socket.emit('campaign:join', view.campaign);
      effectsDock();
      socket.on('connect', () => socket.emit('campaign:join', view.campaign));
    };
    document.head.appendChild(s);
    setInterval(() => { if (!connected && document.visibilityState === 'visible' && !drag) load().catch(() => {}); }, 6000);
  }

  // ─────────────── Cámara y dibujo ───────────────

  function redraw() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!view) return;
      const X = window.BoardExtras, pref = X.prefs();
      const moving = R.draw(canvas, { quality: pref.quality, calm: !pref.motion, roofDoors: pref.roofDoors, mapSel, styles: view.styles, animate: view.dmStudio && pref.motion, scene: scene(), floor: floor(), camera, dm: dm(), selected, group, hover, highlight, lasers, spells, mode, preview: chain.length ? { line: preview?.line || chain } : preview, measure, pings, drag, redraw, liveDrawings, show: { names: window.BoardView.shows('names'), hp: window.BoardView.shows('hp'), height: window.BoardView.shows('height') } });
      window.BoardMenu.place();
      // Los marcos, el clima y las fichas animadas se redibujan a unos 15 cuadros por segundo
      if (moving && !tick && !document.hidden) tick = setTimeout(() => { tick = 0; redraw(); }, pref.quality === 'baja' ? 160 : 66);
      if (pings.length || lasers.length || spells.length) {
        spells = spells.filter((s) => Date.now() - s.at < window.CriptaFX.SPELL_MS);
        pings = pings.filter((p) => Date.now() - p.at < 1500);
        lasers = lasers.filter((l) => Date.now() - l.pts[l.pts.length - 1].at < 700);
        redraw();
      }
    });
  }
  const addPing = (p) => { pings.push({ ...p, at: Date.now() }); redraw(); };
  const COLORS = ['#ff5d73', '#ffd35c', '#63d69a', '#58b8e8', '#c084fc', '#ff9f43'];
  function addLaser(id, by, floorRef, pts, look = {}) {
    let l = lasers.find((x) => x.id === id && x.floor === floorRef);
    if (!l) { l = { id, by: by || '', floor: floorRef, color: COLORS[[...String(id)].reduce((s, ch) => s + ch.charCodeAt(0), 0) % COLORS.length], pts: [] }; lasers.push(l); }
    if (look.color) l.color = look.color;
    l.tip = look.tip || l.tip;
    const now = Date.now();
    l.pts = l.pts.filter((q) => now - q.at < 700).concat(pts.map(([x, y]) => ({ x, y, at: now })));
    redraw();
  }
  function sendLaser(force) {
    if (!drag?.pts?.length || (!force && Date.now() - laserAt < 60)) return;
    laserAt = Date.now();
    socket?.emit('board:laser', { campaign: view.campaign, scene: scene().id, floor: floor().id, by: view.myName, ...window.BoardExtras.pointer(), pts: drag.pts.splice(0).slice(-20) });
  }

  function focus({ floor: f, x, y, zoom }) {
    if (f) floorId = f;
    camera.x = x; camera.y = y;
    if (zoom) camera.zoom = zoom;
    renderAll();
  }
  function zoomAt(factor, px = canvas.clientWidth / 2, py = canvas.clientHeight / 2) {
    const before = world(px, py);
    camera.zoom = Math.min(4, Math.max(0.1, camera.zoom * factor));
    const after = world(px, py);
    camera.x += before[0] - after[0];
    camera.y += before[1] - after[1];
    redraw();
  }
  const world = (px, py) => [camera.x + (px - canvas.clientWidth / 2) / camera.zoom, camera.y + (py - canvas.clientHeight / 2) / camera.zoom];
  const at = (e) => { const r = canvas.getBoundingClientRect(); return world(e.clientX - r.left, e.clientY - r.top); };

  const snapCorner = (p, free) => { const g = scene().grid; const s = g.size / 2; return g.snap && !free ? [Math.round((p[0] - g.ox) / s) * s + g.ox, Math.round((p[1] - g.oy) / s) * s + g.oy] : p; };
  const snapToken = (p, size, free) => {
    const g = scene().grid;
    if (!g.snap || free) return p;
    const half = size >= 1 ? (Math.round(size) % 2) * g.size / 2 : g.size / 4;
    const step = size >= 1 ? g.size : g.size / 2;
    return [Math.round((p[0] - g.ox - half) / step) * step + g.ox + half, Math.round((p[1] - g.oy - half) / step) * step + g.oy + half];
  };
  /** Fichas y marcadores: al centro de una casilla o al vértice entre cuatro, lo que quede más cerca. */
  const snapSpot = (p, free) => {
    const g = scene().grid;
    if (!g.snap || free) return p;
    const lattice = (o) => [Math.round((p[0] - g.ox - o) / g.size) * g.size + g.ox + o, Math.round((p[1] - g.oy - o) / g.size) * g.size + g.oy + o];
    const mid = lattice(g.size / 2), corner = lattice(0);
    const d = (q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
    // Un vértice sobre una pared dejaría la ficha metida en el muro
    const walled = floor().walls.some((w) => !(w.kind === 'door' && w.open) && G.distToSegment(corner, w.a, w.b) < 3);
    return !walled && d(corner) < d(mid) ? corner : mid;
  };
  const cellRect = (a, b, free) => {
    const g = scene().grid;
    if (free) return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.max(5, Math.abs(b[0] - a[0])), h: Math.max(5, Math.abs(b[1] - a[1])) };
    const lo = (v, o) => Math.floor((v - o) / g.size) * g.size + o;
    const hi = (v, o) => Math.ceil((v - o) / g.size) * g.size + o;
    const x = lo(Math.min(a[0], b[0]), g.ox), y = lo(Math.min(a[1], b[1]), g.oy);
    return { x, y, w: Math.max(g.size, hi(Math.max(a[0], b[0]), g.ox) - x), h: Math.max(g.size, hi(Math.max(a[1], b[1]), g.oy) - y) };
  };

  // ─────────────── Qué hay bajo el puntero ───────────────

  const isFree = (e) => e.ctrlKey || e.metaKey;
  const near = (p, q, d) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= d;
  function hitToken(p) {
    const g = scene().grid;
    // Gana la capa de arriba; las notas y los objetos se miden como rectángulos (girados)
    const list = scene().tokens.filter((t) => t.floor === floor().id).sort((a, b) => R.layerOf(a) - R.layerOf(b)).reverse();
    const hits = list.filter((t) => {
      if (!t.prop) return near(p, [t.x, t.y], R.tokenRadius(g, t));
      const size = t.layer === 'note' ? { w: t.w || 150, h: t.h || 60 } : R.dims(g, t);
      const a = (-(t.rot || 0) * Math.PI) / 180, dx = p[0] - t.x, dy = p[1] - t.y;
      return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= size.w / 2 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= size.h / 2;
    });
    return hits.find((t) => t.id === selected && canControl(t)) || hits.find((t) => canControl(t) && !t.locked && t.layer !== 'map') || hits[0] || null;
  }
  const hitThing = (p) => floor().things.find((t) => near(p, [t.x, t.y], scene().grid.size * 0.35));
  const hitPad = (p) => floor().pads.find((t) => near(p, [t.x, t.y], scene().grid.size * 0.42));
  const hitWall = (p, kinds = ['wall', 'door', 'window']) => floor().walls.find((w) => !w.draw && kinds.includes(w.kind) && G.distToSegment(p, w.a, w.b) <= 10 / camera.zoom);
  const pick = (help, done) => { picking = done; toast(help); redraw(); };
  const hitLight = (p) => floor().lights.find((l) => near(p, [l.x, l.y], 16 / Math.min(1, camera.zoom)));
  const hitDrawing = (p) => floor().drawings.find((d) => {
    const a = d.pts[0], b = d.pts[d.pts.length - 1], reach = 10 / camera.zoom;
    if (d.text) return near(p, a, 30);
    if (d.shape === 'circle') return Math.abs(Math.hypot(p[0] - a[0], p[1] - a[1]) - Math.hypot(b[0] - a[0], b[1] - a[1])) <= reach;
    const poly = ['diamond', 'triangle', 'hex', 'star'].includes(d.shape) && window.BoardExtras.shapePoints(d.shape, a, b);
    const pts = poly ? [...poly, poly[0]] : d.shape === 'rect' ? [a, [b[0], a[1]], b, [a[0], b[1]], a] : d.pts;
    return pts.some((q, i) => i && G.distToSegment(p, pts[i - 1], q) <= reach);
  });
  const hitDoor = (p) => floor().walls.find((w) => (w.kind === 'door' || w.kind === 'window') && near(p, [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2], 14 / Math.min(1, camera.zoom)));

  // ─────────────── Herramientas ───────────────

  function setMode(next) {
    mode = next; if (group && next !== 'move') { group = null; renderGroup(); } chain = []; preview = null; measure = null; drag = null; highlight = null; selected = mode === 'move' ? selected : null;
    canvas.style.cursor = next === 'move' ? 'grab' : next === 'ping' ? 'pointer' : 'crosshair';
    renderTools();
    redraw();
  }

  // ─────────────── Varias fichas a la vez ───────────────
  const groupBar = document.createElement('div');
  groupBar.className = 'groupbar';
  groupBar.hidden = true;
  document.body.appendChild(groupBar);
  const grouped = () => scene().tokens.filter((t) => group?.has(t.id));
  const DELETE = { walls: 'wall.remove', zones: 'zone.remove', lights: 'light.remove', drawings: 'draw.remove', pads: 'pad.remove', things: 'thing.remove', roofs: 'roof.remove' };
  const groupedItems = () => Object.keys(DELETE).flatMap((cat) => (floor()[cat] || []).filter((x) => group?.has(x.id) && !(cat === 'walls' && x.draw)).map((x) => ({ t: DELETE[cat], id: x.id })));
  function renderGroup() {
    groupBar.hidden = !group;
    if (!group) return;
    const n = grouped().length, total = n + groupedItems().length;
    const what = total === n ? `ficha${n === 1 ? '' : 's'}` : `elegido${total === 1 ? '' : 's'}`;
    groupBar.innerHTML = `<b>${total} ${what}</b>${dm() && n ? '<button type="button" class="btn" data-g="folder">Guardar en carpeta</button>' : ''}<button type="button" class="btn btn--danger" data-g="del">Eliminar</button><button type="button" class="btn" data-g="done">Listo</button>`;
  }
  function endGroup() { group = null; renderGroup(); redraw(); }
  const startGroup = (id) => { window.BoardMenu.close(); selected = null; group = new Set(id ? [id] : []); renderSheet(); renderGroup(); redraw(); };
  async function removeGroup() {
    const ops = [...grouped().map((t) => ({ t: 'token.remove', id: t.id })), ...(dm() ? groupedItems() : [])];
    if (!ops.length || (ops.length > 1 && !confirm(`¿Eliminar ${ops.length} cosas del tablero?`))) return;
    for (let i = 0; i < ops.length; i += 40) if (!(await send(...ops.slice(i, i + 40)))) break;
    selected = null;
    endGroup();
  }
  async function removeTokens(list) {
    if (list.length > 1 && !confirm(`¿Eliminar ${list.length} fichas del tablero?`)) return;
    for (let i = 0; i < list.length; i += 40) if (!(await send(...list.slice(i, i + 40).map((t) => ({ t: 'token.remove', id: t.id }))))) break;
    selected = null;
    endGroup();
  }
  /** Guarda las imágenes de esas fichas en una carpeta de Personajes. */
  async function fileTokens(list) {
    const seen = new Set();
    const things = list.filter((t) => t.img && !seen.has(t.img) && seen.add(t.img))
      .map((t) => (t.img.startsWith('asset:') ? { id: t.img.slice(6), name: t.name } : { id: t.img, name: t.name, builtin: true }));
    if (!things.length) return toast('Esas fichas no tienen imagen para guardar.');
    if (await window.BoardLibrary.fileAway(things, 'token')) endGroup();
  }
  groupBar.addEventListener('click', (e) => {
    const act = e.target.closest('[data-g]')?.dataset.g;
    if (act === 'done') endGroup();
    else if (act === 'del') removeGroup();
    else if (act === 'folder') fileTokens(grouped());
  });
  function tokenContext(id, x, y) {
    const t = tokenById(id);
    if (!t) return;
    if (group && !group.has(id)) { group.add(id); renderGroup(); redraw(); }
    const list = group ? grouped() : [t];
    if (!group) { selected = id; renderSheet(); redraw(); }
    const many = list.length > 1;
    window.BoardUI.menu(x, y, [
      !group && ['Seleccionar varias', () => startGroup(id)],
      group && ['Terminar la selección', endGroup],
      dm() && list.some((i) => i.img) && [many ? `Guardar ${list.length} en carpeta` : 'Guardar en carpeta', () => fileTokens(list)],
      [many ? `Eliminar ${list.length} fichas` : 'Eliminar', () => removeTokens(list), true]
    ]);
  }

  async function eraseAt(p) {
    if (!dm()) {
      const mine = hitDrawing(p);
      if (mine?.mine) return send({ t: 'draw.remove', id: mine.id });
      const own = hitToken(p);
      return own && canControl(own) ? send({ t: 'token.remove', id: own.id }) : toast('Ahí no hay nada tuyo para borrar.');
    }
    const t = hitToken(p);
    if (t) return send({ t: 'token.remove', id: t.id });
    const thing = hitThing(p);
    if (thing) return send({ t: 'thing.remove', id: thing.id });
    const pad = hitPad(p);
    if (pad) return send({ t: 'pad.remove', id: pad.id });
    const wall = hitWall(p);
    if (wall) return send({ t: 'wall.remove', id: wall.id });
    const light = hitLight(p);
    if (light) return send({ t: 'light.remove', id: light.id });
    const d = hitDrawing(p);
    if (d) return send({ t: 'draw.remove', id: d.id });
    const zone = [...floor().zones].reverse().find((z) => G.inRect(p, z));
    if (zone) return send({ t: 'zone.remove', id: zone.id });
    const shape = [...floor().fog.shapes].reverse().find((s) => G.inRect(p, s));
    if (shape && floor().fog.on) return send({ t: 'fog.remove', id: shape.id });
    return toast('Ahí no hay nada para borrar.');
  }

  function finishWall() {
    const points = chain;
    chain = []; preview = null;
    if (points.length > 1) send({ t: 'wall.add', kind: opts.wall, points });
    redraw();
  }

  async function placeThing(kind, p, free) {
    const [x, y] = snapSpot(p, free);
    if (kind === 'poi' || kind === 'trap') { await editPoi(null, { x, y, trap: kind === 'trap' }); return setMode('move'); }
    if (kind === 'lever') {
      const doors = floor().walls.filter((w) => w.kind === 'door');
      const v = await form({ title: 'Nueva palanca', ok: 'Crear', fields: [{ name: 'name', label: 'Nombre', value: 'Palanca' }, { name: 'door', label: 'Puerta que acciona', type: 'select', value: doors[0]?.id || '', options: [['', 'Ninguna (solo avisa)'], ...doors.map((d, i) => [d.id, `Puerta ${i + 1}`])] }] });
      if (v) await send({ t: 'thing.add', kind, x, y, ...v });
    } else if (kind === 'text') {
      const v = await form({ title: 'Nuevo cartel o nota', ok: 'Crear', fields: [{ name: 'name', label: 'Nombre', value: 'Cartel' }, { name: 'text', label: 'Texto', type: 'textarea' }, { name: 'hidden', label: 'Escondido (solo lo ves vos)', type: 'checkbox' }] });
      if (v) await send({ t: 'thing.add', kind, x, y, ...v });
    } else {
      const v = await form({ title: 'Nuevo cofre', ok: 'Crear', fields: [{ name: 'name', label: 'Nombre', value: 'Cofre' }, { name: 'cols', label: 'Columnas', type: 'number', value: 5, min: 1, maxValue: 10 }, { name: 'rows', label: 'Filas', type: 'number', value: 4, min: 1, maxValue: 8 }] });
      if (!v) return;
      const res = await send({ t: 'thing.add', kind, x, y, ...v });
      if (res?.thing) openThing(floor().things.find((t) => t.id === res.thing));
    }
    setMode('move');
  }

  async function openThing(thing) {
    if (!thing) return;
    if (thing.kind === 'loot') return openLoot(thing.id);
    if (thing.kind === 'deco') return dm() ? decoDialog(thing) : useDeco(thing);
    if (thing.kind === 'poi') return dm() ? editPoi(thing) : readPoi(thing);
    if (!dm()) {
      if (thing.near === false) return toast('Acercate para verlo.');
      if (thing.kind === 'text') return readPoi({ ...thing, name: thing.name || 'Nota', text: thing.text || 'No dice nada.' });
      return void (await send({ t: 'thing.use', id: thing.id }) && toast(`Usaste ${thing.name || 'la palanca'}.`));
    }
    const isText = thing.kind === 'text';
    const v = await form({
      title: thing.name || (isText ? 'Nota' : 'Palanca'),
      fields: [{ name: 'name', label: 'Nombre', value: thing.name }, ...(isText ? [{ name: 'text', label: 'Texto', type: 'textarea', value: thing.text }] : []), { name: 'hidden', label: 'Escondido (solo lo ves vos)', type: 'checkbox', value: thing.hidden }],
      extra: [...(isText ? [] : [['use', 'Accionar']]), ['img', 'Poner imagen'], ...(thing.img ? [['noimg', 'Quitar imagen']] : []), ['del', 'Borrar', true]]
    });
    if (v?.extra === 'img' || v?.extra === 'noimg') {
      const { extra, ...rest } = v;
      await send({ t: 'thing.update', id: thing.id, ...rest, ...(extra === 'noimg' ? { img: '' } : {}) });
      if (extra === 'img') chooseFor('thing.update', thing.id);
    } else if (v?.extra === 'del') send({ t: 'thing.remove', id: thing.id });
    else if (v?.extra === 'use') send({ t: 'thing.use', id: thing.id });
    else if (v) send({ t: 'thing.update', id: thing.id, ...v });
  }

  /** El DM elige en la barra de abajo la imagen de un portal, cofre o cartel. */
  const chooseFor = (op, id) => {
    setMode('move');
    // La sala y el piso de ahora: podés cambiar de sala mientras elegís la imagen
    const at = { scene: sceneId, floor: floorId };
    window.BoardLibrary.choose((img) => send({ t: op, id, img, ...at }));
  };

  /** Qué poner en un casillero: algo del Mercado o un objeto inventado. */
  let catalog = null;
  async function pickItem(current) {
    const modal = $('modal');
    let tab = current && !current.slug ? 'custom' : current ? 'custom' : 'market';
    if (!catalog) catalog = await apiClient.get('/market').then((r) => r.items).catch(() => []);
    return new Promise((done) => {
      let result = null;
      const finish = (value) => { result = value; modal.close(); };
      const list = (q) => catalog.filter((i) => i.name.toLowerCase().includes(q.toLowerCase())).slice(0, 60)
        .map((i) => `<li><button type="button" class="row" data-slug="${esc(i.slug)}" title="${esc(i.description || '')}"><span>${esc(i.name)}</span><small>${i.price} blines</small></button></li>`).join('') || '<li><small>No hay objetos con ese nombre.</small></li>';
      const paint = () => {
        modal.innerHTML = `<form><h2>${current ? 'Editar objeto' : 'Poner un objeto'}</h2>
          <div class="btns"><button type="button" class="btn${tab === 'market' ? ' btn--main' : ''}" data-tab="market">Del Mercado</button><button type="button" class="btn${tab === 'custom' ? ' btn--main' : ''}" data-tab="custom">Personalizado</button></div>
          <label class="field">Cantidad<input type="number" name="qty" min="1" value="${current?.qty || 1}"></label>
          ${tab === 'market'
            ? `<label class="field">Buscar<input type="search" name="q" placeholder="Poción, espada, cuerda…"></label><ul class="market">${list('')}</ul>`
            : `<label class="field">Objeto<input type="text" name="name" maxlength="60" value="${esc(current?.name || '')}"></label><label class="field">Descripción<textarea name="desc" rows="3" maxlength="600">${esc(current?.desc || '')}</textarea></label><label class="field">Peso de cada uno (lb)<input type="number" name="weight" min="0" step="0.1" value="${current?.weight ?? ''}"></label>`}
          <div class="btns">${current ? '<button type="button" class="btn btn--danger" data-out>Sacar</button>' : ''}<button type="button" class="btn" data-cancel>Cancelar</button>${tab === 'custom' ? '<button class="btn btn--main">Guardar</button>' : ''}</div></form>`;
        const form_ = modal.querySelector('form');
        const qty = () => Math.max(1, Number(form_.elements.qty.value) || 1);
        form_.onsubmit = (e) => {
          e.preventDefault();
          if (tab !== 'custom') return;
          const name = form_.elements.name.value.trim();
          if (!name) return toast('Poné un nombre.');
          // Si no le cambiaron el nombre sigue siendo el objeto del Mercado
          const same = current && current.name === name;
          finish({ name, desc: form_.elements.desc.value.trim(), qty: qty(), slug: same ? current.slug : '', price: same ? current.price : null, weight: form_.elements.weight.value });
        };
        form_.onclick = (e) => {
          const el = e.target.closest('[data-tab], [data-slug], [data-out], [data-cancel]');
          if (!el) return;
          if (el.dataset.tab) { tab = el.dataset.tab; paint(); }
          else if (el.dataset.slug) { const i = catalog.find((x) => x.slug === el.dataset.slug); finish({ name: i.name, desc: (i.description || '').slice(0, 600), slug: i.slug, price: i.price, weight: i.weight, qty: qty() }); }
          else finish(el.hasAttribute('data-out') ? { del: true } : null);
        };
        const search = form_.elements.q;
        if (search) search.oninput = () => { modal.querySelector('.market').innerHTML = list(search.value); };
      };
      modal.onclose = () => { modal.onclose = null; done(result); };
      paint();
      if (!modal.open) modal.showModal();
    });
  }

  // ─────────────── Caja del DM ───────────────

  const TOOLS = [
    ['poi', 'Punto de interés', 'Un marcador con nombre, color, imagen y texto. Los jugadores lo abren como una tarjeta.'],
    ['trap', 'Trampa o evento', 'Invisible hasta que un personaje se acerca: entonces aparece y muestra su texto a toda la mesa.'],
    ['keydoor', 'Puerta con llave', 'Tocá una puerta y decí qué objeto la abre. Quien lo tome de un cofre puede pasar.'],
    ['reveal', 'Revelar al acercarse', 'Escondé una ficha, un cofre o un cartel hasta que alguien llegue cerca.']
  ];

  /** Sin apoyo activo se explica qué es en vez de dejar usarlo. */
  const locked = () => {
    if (view.studio) return false;
    form({ title: 'Parte del Estudio', help: 'Los enemigos automáticos y el clima vienen con el Estudio de la Cripta (desde US$5 por mes).', ok: 'Ver el Estudio' })
      .then((v) => v && window.open('estudio.html', '_blank', 'noopener'));
    return true;
  };

  async function autoDialog() {
    if (locked()) return;
    const v = await form({
      title: 'Enemigos automáticos',
      fields: [{ name: 'on', label: 'Prendidos', type: 'checkbox', value: view.auto?.on }, { name: 'damage', label: 'Restar el daño a los personajes automáticamente', type: 'checkbox', value: view.auto?.damage }],
      extra: [['one', 'Configurar un enemigo']]
    });
    if (!v) return;
    if (v.extra === 'one') return pick('Tocá el enemigo que querés configurar.', enemyDialog);
    await send({ t: 'auto.set', on: v.on, damage: v.damage });
  }

  async function enemyDialog(t) {
    if (!t || t.prop || t.linkId) return toast('Eso no es un enemigo.');
    const a = t.auto || { on: true, target: 'cerca', style: 'cuerpo', name: 'Ataque', speed: 30, range: 60, bonus: 4, damage: '1d6+2' };
    const v = await form({
      title: `Turno de ${t.name}`,
      fields: [{ name: 'on', label: 'Juega solo', type: 'checkbox', value: a.on },
        { name: 'target', label: 'A quién elige', type: 'select', value: a.target, options: [['cerca', 'El más cercano'], ['debil', 'El que tiene menos vida'], ['azar', 'Al azar entre los que alcanza']] },
        { name: 'style', label: 'Cómo pelea', type: 'select', value: a.style, options: [['cuerpo', 'Se acerca y golpea'], ['distancia', 'Se aleja y dispara'], ['quieto', 'No se mueve']] },
        { name: 'name', label: 'Ataque o habilidad', value: a.name }, { name: 'bonus', label: 'Bono al ataque', type: 'number', value: a.bonus },
        { name: 'damage', label: 'Daño (ej. 2d6+3)', value: a.damage }, { name: 'range', label: 'Alcance a distancia (pies)', type: 'number', value: a.range }, { name: 'speed', label: 'Velocidad (pies)', type: 'number', value: a.speed }]
    });
    if (!v) return;
    await send({ t: 'token.update', id: t.id, auto: v });
    if (!view.auto?.on) await send({ t: 'auto.set', on: true });
    toast('Listo: tocá «Juegan los enemigos» cuando sea su turno.');
  }

  /** Efectos: reacciones, hechizos y (DM King) presentación de un jefe. */
  function effectsDock() {
    window.CriptaFX.dock({
      ref: view.campaign,
      onSound: () => window.CriptaFX.ambience(scene().ambience),
      onSpell: (kind) => { casting = kind; toast('Tocá el mapa para lanzarlo.'); },
      onBoss: !dm() ? null : () => pick('Tocá la ficha del jefe.', async (t) => {
        if (!t || t.prop) return toast('Eso no es una ficha con personaje o criatura.');
        try { await window.CriptaFX.send(view.campaign, { type: 'boss', name: t.name, img: t.img || '' }); } catch (err) { toast(err.message); }
      })
    });
  }
  addEventListener('pointerdown', () => { if (view) window.CriptaFX.ambience(scene().ambience); });

  async function weatherDialog() {
    if (locked()) return;
    const v = await form({ title: 'Clima y sonido de la sala', fields: [{ name: 'ambience', label: 'Sonido ambiente', type: 'select', value: scene().ambience || '', options: [['', 'Silencio'], ['taberna', 'Taberna'], ['bosque', 'Bosque'], ['mazmorra', 'Mazmorra']] }, { name: 'weather', label: 'Lo ven todos', type: 'select', value: scene().weather || '', options: [['', 'Despejado'], ['lluvia', 'Lluvia'], ['nieve', 'Nieve'], ['brasas', 'Brasas'], ['niebla', 'Niebla']] }] });
    if (v) send({ t: 'scene.update', id: scene().id, weather: v.weather, ambience: v.ambience });
  }

  async function playEnemies() {
    const before = view.log.at(-1)?.id;
    if (!(await send({ t: 'auto.run' }))) return;
    const from = view.log.findIndex((l) => l.id === before);
    toast(view.log.slice(from + 1).map((l) => l.text).join(' · '));
  }

  const xy = ([x, y]) => ({ x, y });
  const hitSheet = (p) => [...(floor().maps || [])].reverse().find((m) => !m.roof && G.inRect(p, m));

  /** Una casa del pack: interior, paredes, puertas, ventanas y techo de una vez. */
  async function placeHouse([x, y]) {
    const pack = await window.BoardPack.load();
    const h = pack.edificios.find((e) => e.id === opts.house);
    if (!h) return;
    await send({ t: 'house.add', x, y, w: h.w, h: h.h, margin: h.margenCasillas, walls: h.paredes, doors: h.puertas, windows: h.ventanas, interior: window.BoardPack.ref(h.interior), img: window.BoardPack.ref(h.techo) });
  }

  async function sheetDialog(m) {
    const v = await form({ title: 'Cuadro de mapa', fields: [{ name: 'url', label: 'Link de la imagen (https)', value: m.url?.startsWith('https') ? m.url : '' }, { name: 'w', label: 'Ancho en casilleros', type: 'number', value: Math.round(m.w / scene().grid.size), min: 1 }, { name: 'h', label: 'Alto en casilleros', type: 'number', value: Math.round(m.h / scene().grid.size), min: 1 }], extra: [['del', 'Borrar cuadro', true]] });
    if (!v) return;
    if (v.extra === 'del') return send({ t: 'sheet.remove', id: m.id });
    await send({ t: 'sheet.update', id: m.id, url: v.url || (m.url?.startsWith('https') ? '' : m.url), w: v.w * scene().grid.size, h: v.h * scene().grid.size });
  }

  async function decoDialog(thing) {
    const { DECOS } = window.BoardExtras;
    const v = await form({ title: thing.name || DECOS[thing.deco]?.[0] || 'Objeto', fields: [
      { name: 'deco', label: 'Qué es', type: 'select', value: thing.deco || 'silla', options: Object.entries(DECOS).map(([k, d]) => [k, d[0]]) },
      { name: 'name', label: 'Nombre', value: thing.name }, { name: 'text', label: 'Qué ven al acercarse', type: 'textarea', value: thing.text },
      { name: 'use', label: 'Al usarlo se anota «Nombre…» (ej. se sienta)', value: thing.use || '' }, { name: 'rot', label: 'Giro en grados', type: 'number', value: thing.rot || 0 },
      { name: 'color', label: 'Color', type: 'color', value: thing.color || '#d6a96a' }, { name: 'hidden', label: 'Invisible para los jugadores', type: 'checkbox', value: thing.hidden }], extra: [['del', 'Borrar', true]] });
    if (!v) return;
    send(v.extra === 'del' ? { t: 'thing.remove', id: thing.id } : { t: 'thing.update', id: thing.id, ...v });
  }

  async function useDeco(thing) {
    if (thing.near === false) return toast('Acercate para verlo.');
    if (thing.use && await send({ t: 'thing.use', id: thing.id })) return toast(thing.text || `Usaste ${thing.name}.`);
    toast(thing.text || thing.name);
  }

  const arm = (next, help) => () => { setMode(next); renderTop(); toast(help); };
  /** Todo lo que el DM puede poner en el mapa. */
  function toolList() {
    const t = (id, name, help, icon, run) => ({ id, name, help, icon, run });
    return [
      ['Objetos y botín', [t('loot', 'Cofre', 'Con botín en casilleros.', 'loot', arm('loot', 'Tocá dónde va el cofre.')), t('deco', 'Mobiliario', 'Sillas, mesas, camas, fogatas… visibles o invisibles.', 'zone', arm('deco', 'Elegí el mueble en el panel y tocá el mapa.')), t('note', 'Cartel o placa', 'Se lee al acercarse.', 'note', arm('note', 'Tocá dónde va la nota.')), t('poi', 'Punto de interés', 'Marcador con nombre, imagen y texto.', 'eye', arm('poi', 'Tocá dónde va el punto de interés.'))]],
      ['Movimiento', [t('stairs', 'Escaleras', 'Un toque y quedan la subida y la bajada.', 'layers', arm('stairs', 'Tocá dónde va la escalera.')), t('pad', 'Portal', 'Entrada y salida, incluso entre pisos.', 'sync', arm('pad', 'Tocá la entrada del portal.')), t('lever', 'Palanca', 'Abre o cierra una puerta.', 'move', arm('lever', 'Tocá dónde va la palanca.')), t('keydoor', 'Puerta con llave', 'Decí qué objeto la abre.', 'locked', arm('keydoor', 'Tocá la puerta.'))]],
      ['Interiores', [t('house', 'Casas con techo', 'Once casas de ejemplo: abrí una puerta o ventana y se ve adentro.', 'map', arm('house', 'Elegí la casa en el panel y tocá el mapa.')), t('roof', 'Techo a medida', 'Arrastrá un rectángulo para taparlo hasta que entren.', 'layers', arm('roof', 'Arrastrá sobre lo que querés techar.'))]],
      ['Mapas', [t('mapmove', 'Mover mapas', 'Arrastrá un mapa: se lleva sus paredes, techos, luces y fichas.', 'map', arm('mapmove', 'Arrastrá el mapa que quieras mover.'))]],
      ['Escena', [t('sheet', 'Cuadros de mapa', 'Varios mapas o cuadros blancos en la misma sala.', 'map', arm('sheet', 'Tocá para agregar un cuadro; arrastrá para moverlo.')), t('trap', 'Trampa o evento', 'Invisible hasta que alguien se acerca.', 'draw', arm('trap', 'Tocá dónde está la trampa.')), t('reveal', 'Revelar al acercarse', 'Escondé algo hasta que lleguen.', 'vision', arm('reveal', 'Tocá la ficha, el cofre o el cartel.'))]],
      ['Estudio', [t('auto', 'Enemigos automáticos', 'Atacan solos según lo que configures.', 'play', autoDialog), t('weather', 'Clima y sonido', 'Lluvia, niebla, taberna, bosque…', 'ring', weatherDialog)]]
    ];
  }

  function toolbox() { window.BoardExtras.toolbox(toolList(), renderTop); }
  async function lockDoor(door) {
    if (!door) return toast('Tocá sobre una puerta (Esc para salir).');
    setMode('move');
    const v = await form({ title: 'Puerta con llave', fields: [{ name: 'locked', label: 'Cerrada con llave', type: 'checkbox', value: door.locked ?? true }, { name: 'key', label: 'Objeto que la abre (vacío: solo vos)', value: door.key || 'Llave' }] });
    if (v) send({ t: 'wall.update', id: door.id, locked: v.locked, key: v.key });
  }

  async function setReveal(t, thing) {
    if (!t && !thing) return toast('Tocá una ficha, un cofre o un cartel (Esc para salir).');
    setMode('move');
    const v = await form({ title: `Revelar ${(t || thing).name || 'esto'}`, ok: 'Esconder', fields: [{ name: 'reveal', label: 'Distancia (pies)', type: 'number', value: (t || thing).reveal || 10, min: 0 }] });
    if (v) send({ t: t ? 'token.update' : 'thing.update', id: (t || thing).id, hidden: true, reveal: v.reveal });
  }

  async function editPoi(thing, at) {
    const trap = at?.trap || thing?.alert;
    const d = thing || { name: trap ? 'Trampa' : 'Punto de interés', text: '', color: trap ? '#d9534f' : '#38bdf8', hidden: trap, alert: trap, reveal: trap ? 5 : 0 };
    const v = await form({
      title: thing ? d.name || 'Punto de interés' : trap ? 'Nueva trampa' : 'Nuevo punto de interés',
      ok: thing ? 'Guardar' : 'Crear',
      fields: [{ name: 'name', label: 'Nombre', value: d.name }, { name: 'text', label: 'Qué ven o qué pasa', type: 'textarea', value: d.text }, { name: 'color', label: 'Color', type: 'color', value: d.color || '#38bdf8' },
        { name: 'hidden', label: 'Escondido (solo lo ves vos)', type: 'checkbox', value: d.hidden }, { name: 'reveal', label: 'Aparece al acercarse a (pies, 0 = nunca)', type: 'number', value: d.reveal || 0, min: 0 },
        { name: 'alert', label: 'Al aparecer, mostrar el texto a toda la mesa', type: 'checkbox', value: d.alert }],
      extra: thing ? [['img', 'Poner imagen'], ...(thing.img ? [['noimg', 'Quitar imagen']] : []), ['del', 'Borrar', true]] : []
    });
    if (!v) return;
    const { extra, ...fields } = v;
    if (extra === 'del') return send({ t: 'thing.remove', id: thing.id });
    await send(thing ? { t: 'thing.update', id: thing.id, ...fields, ...(extra === 'noimg' ? { img: '' } : {}) } : { t: 'thing.add', kind: 'poi', x: at.x, y: at.y, ...fields });
    if (extra === 'img') chooseFor('thing.update', thing.id);
  }

  /** Tarjeta que abre el jugador. */
  function readPoi(thing) {
    if (thing.near === false) return toast(`${thing.name || 'Algo interesante'}: acercate para verlo mejor.`);
    const modal = $('modal');
    const paint = () => {
      const face = window.BoardRender.img(thing.img, () => modal.open && paint());
      modal.innerHTML = `<form method="dialog"><h2>${esc(thing.name || 'Punto de interés')}</h2>${face ? `<img class="poi__img" src="${esc(face.src)}" alt="" referrerpolicy="no-referrer">` : ''}<div class="poi__text md">${window.BoardDialogs.md(thing.text || 'No hay nada más que ver.')}</div><div class="btns"><button class="btn">Cerrar</button></div></form>`;
    };
    modal.onclose = null;
    paint();
    if (!modal.open) modal.showModal();
  }

  /** Cofre como rejilla: el DM pone objetos en los casilleros; los jugadores los toman. */
  function openLoot(id) {
    const thing = floor().things.find((t) => t.id === id);
    if (!thing) return;
    if (!dm() && thing.near === false) return toast('Acercate para abrirlo.');
    const modal = $('modal');
    const cells = [];
    for (let y = 0; y < thing.rows; y++) {
      for (let x = 0; x < thing.cols; x++) {
        const it = thing.items.find((i) => i.x === x && i.y === y);
        cells.push(`<button type="button" class="cell${it ? ' cell--full' : ''}" data-x="${x}" data-y="${y}" ${!it && !dm() ? 'disabled' : ''} title="${it?.desc ? esc(it.desc) : ''}" aria-label="${it ? esc(it.name) : 'Casillero vacío'}">${it ? `${esc(it.name)}${it.qty > 1 ? ` ×${it.qty}` : ''}` : ''}</button>`);
      }
    }
    modal.innerHTML = `<form method="dialog"><h2>${esc(thing.name || 'Cofre')}</h2>${!dm() && !thing.items.length ? '<p>Está vacío.</p>' : ''}
      <div class="loot" style="grid-template-columns:repeat(${thing.cols},1fr)">${cells.join('')}</div>
      <div class="btns">${dm() ? '<button type="button" class="btn" data-img>Imagen del cofre</button><button type="button" class="btn btn--danger" data-del>Borrar cofre</button>' : ''}<button class="btn">Cerrar</button></div></form>`;
    modal.onclose = null;
    if (!modal.open) modal.showModal();
    modal.querySelector('[data-img]')?.addEventListener('click', () => { modal.close(); chooseFor('thing.update', id); });
    modal.querySelector('[data-del]')?.addEventListener('click', () => { modal.close(); send({ t: 'thing.remove', id }); });
    modal.querySelectorAll('.cell').forEach((cell) => cell.addEventListener('click', async () => {
      const x = Number(cell.dataset.x), y = Number(cell.dataset.y);
      const it = thing.items.find((i) => i.x === x && i.y === y);
      if (!dm()) {
        if (it && await send({ t: 'loot.take', id, item: it.id })) { toast(`Tomaste ${it.name}.`); openLoot(id); }
        return;
      }
      // Sin cerrar antes: el aviso de cierre llega tarde y cancelaría el diálogo nuevo
      const v = await pickItem(it);
      if (v) {
        const items = thing.items.filter((o) => o !== it);
        if (!v.del) items.push({ id: it?.id, x, y, ...v });
        await send({ t: 'thing.update', id, items });
      }
      openLoot(id);
    }));
  }

  // ─────────────── Arrastrar cualquier cosa (DM) ───────────────

  const hitRoof = (p) => [...(floor().roofs || [])].reverse().find((r) => G.inRect(p, r));
  const hitZone = (p) => [...floor().zones].reverse().find((z) => G.inRect(p, z));
  /** Lo que hay bajo el puntero además de las fichas, de lo más chico a lo más grande. */
  const hitItem = (p) => hitLight(p) || hitThing(p) || hitPad(p) || hitDoor(p) || hitDrawing(p) || hitWall(p, ['wall', 'window']);
  /** Hay algo agarrable encima del mapa: un doble toque ahí no elige el mapa de abajo. */
  const onItem = (p) => hitLight(p) || hitThing(p) || hitPad(p) || hitDrawing(p) || [hitWall(p, ['wall', 'window']), hitZone(p), hitRoof(p)].some((x) => x && x.id === selected);
  const anchorOf = (id) => {
    const t = tokenById(id);
    if (t) return [t.x, t.y];
    const f = floor();
    const d = f.drawings.find((x) => x.id === id);
    if (d) return d.pts[0];
    const w = f.walls.find((x) => x.id === id);
    if (w) return w.a;
    const o = [f.things, f.pads, f.lights, f.zones, f.roofs || []].flat().find((x) => x.id === id);
    return o ? [o.x, o.y] : null;
  };
  /** Prepara el arrastre de esas cosas: guarda dónde estaban para poder correrlas desde ahí. */
  function itemsDrag(ids, lead, p, e) {
    const f = floor(), s = scene(), tokens = new Map(), was = new Map();
    const add = (t) => { if (tokens.has(t.id)) return; tokens.set(t.id, [t.x, t.y]); s.tokens.filter((c) => c.parent === t.id).forEach(add); };
    s.tokens.filter((t) => ids.has(t.id) && !t.locked && t.floor === f.id).forEach(add);
    for (const o of [f.things, f.pads, f.lights, f.zones, f.roofs || []].flat()) if (ids.has(o.id)) was.set(o.id, [o.x, o.y]);
    for (const d of f.drawings) if (ids.has(d.id)) was.set(d.id, d.pts.map((q) => [...q]));
    for (const w of f.walls) if (w.draw ? ids.has(w.draw) : ids.has(w.id)) was.set(w.id, [[...w.a], [...w.b]]);
    // Las que van enganchadas a otra elegida las arrastra esa
    const roots = [...tokens].filter(([id]) => !tokens.has(tokenById(id)?.parent));
    const anchor = anchorOf(lead) || p;
    const snap = tokens.has(lead) || f.things.concat(f.pads, f.lights).some((o) => o.id === lead) ? snapSpot : f.drawings.some((d) => d.id === lead) ? (q) => q : snapCorner;
    return { kind: 'items', ids: new Set([...ids, ...tokens.keys()]), lead, from: p, anchor, snap, roots, was, by: [0, 0], moved: false, sx: e.clientX, sy: e.clientY };
  }
  function slideItems() {
    const f = floor(), [dx, dy] = drag.by;
    const to = ([x, y]) => [x + dx, y + dy];
    for (const [id, from] of drag.roots) shift(id, ...to(from));
    for (const o of [f.things, f.pads, f.zones, f.roofs || []].flat()) if (drag.was.has(o.id)) [o.x, o.y] = to(drag.was.get(o.id));
    for (const l of f.lights) if (drag.was.has(l.id)) { const [x, y] = to(drag.was.get(l.id)); if (x !== l.x || y !== l.y) relight(f, l, x, y); }
    for (const d of f.drawings) if (drag.was.has(d.id)) d.pts = drag.was.get(d.id).map(to);
    for (const w of f.walls) if (drag.was.has(w.id)) [w.a, w.b] = drag.was.get(w.id).map(to);
  }
  /** Tocar sin arrastrar hace lo de siempre: abrir la puerta, el cofre… */
  function tapItem(id) {
    const f = floor();
    const door = f.walls.find((w) => w.id === id && (w.kind === 'door' || w.kind === 'window'));
    if (door) return void send({ t: 'door.toggle', id });
    const thing = f.things.find((t) => t.id === id);
    if (thing) openThing(thing);
  }
  /** Recuadro: suma todo lo que queda adentro. */
  function boxSelect(r) {
    const f = floor(), inside = (p) => G.inRect(p, r);
    const found = scene().tokens.filter((t) => t.floor === f.id && canControl(t) && inside([t.x, t.y]));
    if (dm()) found.push(
      ...[...f.things, ...f.pads, ...f.lights].filter((o) => inside([o.x, o.y])),
      ...f.walls.filter((w) => !w.draw && inside(w.a) && inside(w.b)),
      ...f.drawings.filter((d) => d.pts.every(inside)),
      ...[...f.zones, ...(f.roofs || [])].filter((z) => inside([z.x, z.y]) && inside([z.x + z.w, z.y + z.h])));
    found.forEach((x) => group.add(x.id));
  }

  // ─────────────── Puntero ───────────────

  const pointers = new Map();
  let pinch = 0;

  // ── Elegir un mapa con doble clic (o doble toque) ──
  let mapSel = null, lastTap = null;
  const chosenMap = () => (mapSel === 'main' ? floor().map : (floor().maps || []).find((m) => m.id === mapSel && !m.roof));
  const mapAt = (p) => hitSheet(p) || (floor().map && G.inRect(p, floor().map) ? floor().map : null);
  const mapDrag = (m, p) => ({ kind: 'mapmove', id: m.id || 'main', from: p, x: m.x, y: m.y, w: m.w, h: m.h, by: [0, 0] });
  const mapBar = Object.assign(document.createElement('div'), { id: 'mapbar', hidden: true });
  canvas.parentElement.append(mapBar);
  function renderMapBar() {
    const m = view && dm() && mapSel && chosenMap();
    if (!m) { mapSel = null; mapBar.hidden = true; return; }
    const off = m.locked ? ' disabled' : '';
    mapBar.hidden = false;
    mapBar.innerHTML = `<strong>Mapa</strong><button type="button" class="btn" data-map="lock" aria-pressed="${!!m.locked}">${m.locked ? 'Desbloquear' : 'Bloquear'}</button>
      <button type="button" class="btn" data-map="smaller" aria-label="Achicar"${off}>−</button><button type="button" class="btn" data-map="bigger" aria-label="Agrandar"${off}>+</button>
      <button type="button" class="btn" data-map="rotate"${off}>Girar 90°</button><button type="button" class="btn btn--danger" data-map="remove"${off}>Eliminar</button>
      <button type="button" class="btn" data-map="close">Listo</button>`;
  }
  async function mapAction(action) {
    const m = chosenMap();
    if (!m || action === 'close') { mapSel = null; renderMapBar(); return redraw(); }
    if (action === 'remove' && !confirm('¿Eliminar este mapa con sus paredes, techos y luces?')) return;
    // De a una casilla de ancho, sin deformarlo
    const g = scene().grid.size, cells = m.w / g;
    const op = action === 'bigger' || action === 'smaller' ? { action: 'scale', k: (cells + (action === 'bigger' ? 1 : -1)) / cells } : { action };
    await send({ t: 'map.edit', id: mapSel, ...op });
    renderMapBar(); redraw();
  }
  mapBar.addEventListener('click', (e) => { const b = e.target.closest('[data-map]'); if (b) mapAction(b.dataset.map); });

  canvas.addEventListener('pointerdown', (e) => {
    if (!view) return;
    canvas.setPointerCapture(e.pointerId);
    canvas.focus({ preventScroll: true });
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2 && drag?.kind === 'token' && drag.moved) load().catch(() => {});
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); drag = null; preview = null; return; }
    const p = at(e);
    const pan = { kind: 'pan', sx: e.clientX, sy: e.clientY, cx: camera.x, cy: camera.y };
    if (e.button === 1) { drag = pan; return; }
    // Clic derecho sobre una ficha: menú. Si se arrastra, sigue siendo el puntero
    if (e.button === 2 && mode === 'move' && !viewAs && !picking) {
      const t = hitToken(p);
      if (t && canControl(t)) { drag = { kind: 'menu', id: t.id, from: p, sx: e.clientX, sy: e.clientY }; return; }
    }
    if (!group && e.shiftKey && dm() && e.button === 0 && mode === 'move' && !picking) startGroup();
    // Eligiendo varias: tocar suma o saca; arrastrar lo elegido mueve todo; arrastrar en el vacío marca un recuadro
    if (group && e.button === 0 && mode === 'move') {
      const t = hitToken(p);
      const hit = t ? (canControl(t) && t) : dm() && (hitItem(p) || [hitZone(p), hitRoof(p)].find((z) => z && group.has(z.id)));
      if (!hit) { drag = { kind: 'group', from: p, sx: e.clientX, sy: e.clientY }; return; }
      const had = group.has(hit.id);
      group.add(hit.id);
      if (dm()) { drag = itemsDrag(group, hit.id, p, e); drag.had = had; } else if (had) group.delete(hit.id);
      renderGroup(); redraw();
      return;
    }
    // Botón derecho (o la herramienta de señalar): puntero en vivo; un toque sin mover marca el punto
    if (e.button === 2 || mode === 'ping') {
      drag = { kind: 'laser', from: p, sx: e.clientX, sy: e.clientY, pts: [p], moved: false };
      addLaser(view.me, 'Vos', floor().id, [p], window.BoardExtras.pointer());
      return;
    }
    const free = isFree(e);
    if (dm() && e.button === 0 && (mode === 'move' || mode === 'mapmove') && !hitToken(p) && !hitDoor(p) && !onItem(p)) {
      const m = mapAt(p), id = m && (m.id || 'main');
      const double = m && lastTap && lastTap.id === id && Date.now() - lastTap.at < 400 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 24;
      lastTap = m ? { id, at: Date.now(), x: e.clientX, y: e.clientY } : null;
      if (double) { mapSel = id; lastTap = null; renderMapBar(); redraw(); return; }
      // El elegido se arrastra directamente
      if (mapSel && id === mapSel && !m.locked) { drag = mapDrag(m, p); return; }
      if (mapSel && id !== mapSel) { mapSel = null; renderMapBar(); redraw(); }
    }
    if (mode === 'sheet') {
      const m = hitSheet(p);
      drag = m ? { kind: 'sheet', id: m.id, from: p, x: m.x, y: m.y, moved: false } : { kind: 'newsheet', from: p };
      return;
    }
    if (mode === 'stairs') { send({ t: 'stairs.add', ...xy(snapSpot(p, free)) }).then((r) => r && toast('Escalera lista: también quedó la bajada en el otro piso.')); setMode('move'); return; }
    if (mode === 'mapmove') {
      const m = hitSheet(p) || (floor().map && G.inRect(p, floor().map) ? floor().map : null);
      drag = m && !m.locked ? mapDrag(m, p) : pan;
      if (m?.locked) toast('Ese mapa está bloqueado: doble clic para desbloquearlo.');
      return;
    }
    if (mode === 'house') { placeHouse(snapCorner(p, free)); return; }
    if (mode === 'roof') { drag = { kind: 'roof', from: snapCorner(p, free) }; return; }
    if (mode === 'deco') { send({ t: 'thing.add', kind: 'deco', deco: opts.deco, name: window.BoardExtras.DECOS[opts.deco][0], ...xy(snapSpot(p, free)) }); return; }
    if (casting) {
      const kind = casting; casting = '';
      window.CriptaFX.send(view.campaign, { type: 'spell', kind, x: p[0], y: p[1], scene: scene().id, floor: floor().id }).catch((err) => toast(err.message));
      return;
    }
    if (picking) { const done = picking; picking = null; done(hitToken(p)); redraw(); return; }

    if (mode === 'move') {
      const t = hitToken(p);
      if (t) {
        const wasSelected = selected === t.id;
        if (!wasSelected) window.BoardMenu.close();
        selected = t.id;
        // Lo que está en la capa Mapa se elige primero y recién después se arrastra, para no correrlo sin querer
        if (canControl(t) && !t.locked && (t.layer !== 'map' || wasSelected)) {
          const kids = (id) => scene().tokens.filter((x) => x.parent === id).flatMap((x) => [x.id, ...kids(x.id)]);
          drag = { kind: 'token', id: t.id, ids: kids(t.id), x: t.x, y: t.y, ox: t.x, oy: t.y, path: [[t.x, t.y]], pending: [], sentAt: Date.now(), size: t.w ? Math.max(1, Math.round(t.w / scene().grid.size)) : t.size, noSnap: !!t.prop, moved: false };
        } else drag = pan;
        renderSheet(); redraw();
        return;
      }
      const light = dm() && hitLight(p);
      if (light) { selected = light.id; drag = { kind: 'light', id: light.id, moved: false }; renderSheet(); redraw(); return; }
      // El DM agarra puertas, objetos y teleports: arrastrar los mueve, tocar los usa
      const small = dm() && (hitThing(p) || hitPad(p) || hitDoor(p));
      if (small) { selected = small.id; drag = itemsDrag(new Set([small.id]), small.id, p, e); renderSheet(); redraw(); return; }
      const door = hitDoor(p);
      if (door) return void send({ t: 'door.toggle', id: door.id });
      const thing = hitThing(p);
      if (thing) return void openThing(thing);
      // Los dibujos propios se agarran y se arrastran
      const line = hitDrawing(p);
      if (line && (dm() || line.mine)) { selected = line.id; drag = { kind: 'drawing', id: line.id, from: p, pts: line.pts, by: [0, 0] }; renderSheet(); redraw(); return; }
      // Paredes, alturas y techos: un toque los elige y ya elegidos se arrastran (así no se corren al pasear el mapa)
      const item = dm() && (hitWall(p, ['wall', 'window']) || hitZone(p) || hitRoof(p));
      const held = item && selected === item.id;
      selected = item ? item.id : null;
      drag = held ? itemsDrag(new Set([item.id]), item.id, p, e) : pan;
      renderSheet();
    } else if (mode === 'light') {
      const l = hitLight(p);
      if (l) { selected = l.id; drag = { kind: 'light', id: l.id, moved: false }; }
      else { const [x, y] = snapToken(p, 1, free); send({ t: 'light.add', x, y, ...opts.light }); }
    } else if (mode === 'ruler') {
      const from = hitToken(p);
      const a = from ? [from.x, from.y] : snapToken(p, 1, free);
      measure = { a, b: a, fa: from?.fly || 0, fb: 0 };
      drag = { kind: 'ruler' };
    } else if (mode === 'draw') drag = { kind: 'draw', pts: [p] };
    
    else if (mode === 'fog' || mode === 'zone') drag = { kind: 'rect', from: p };
    else if (mode === 'wall' && opts.wall === 'wall' && opts.wallShape !== 'line') drag = { kind: 'shape', from: snapCorner(p, free) };
    else if (mode === 'wall') {
      const q = snapCorner(p, free);
      const last = chain[chain.length - 1];
      if (last && near(q, last, free ? 6 / camera.zoom : 4)) return finishWall();
      chain.push(q);
      preview = { line: [...chain] };
      if (opts.wall !== 'wall' && chain.length === 2) return finishWall();
    } else if (mode === 'erase') eraseAt(p);
    else if (mode === 'text') {
      setMode('move');
      form({ title: 'Texto en el mapa', ok: 'Poner', fields: [{ name: 'text', label: 'Texto', value: '' }] }).then((v) => v?.text && send({ t: 'draw.add', points: [p], text: v.text }));
    } else if (mode === 'pad') {
      const q = snapToken(p, 1, free);
      if (!chain.length) { chain = [q]; opts.padFloor = floor().id; toast('Ahora tocá la salida (podés cambiar de piso antes).'); preview = { dot: q }; }
      else {
        send({ t: 'pad.add', a: { floor: opts.padFloor, x: chain[0][0], y: chain[0][1] }, b: { floor: floor().id, x: q[0], y: q[1] } });
        setMode('move');
      }
    } else if (mode === 'keydoor') lockDoor(hitDoor(p));
    else if (mode === 'reveal') setReveal(hitToken(p), hitThing(p));
    else if (['loot', 'note', 'lever', 'poi', 'trap'].includes(mode)) placeThing(mode === 'note' ? 'text' : mode, p, free);
    redraw();
  });

  let over = null; // dónde está el puntero: Supr borra lo que señala
  canvas.addEventListener('pointerleave', () => { over = null; });
  canvas.addEventListener('pointermove', (e) => {
    if (!view) return;
    over = at(e);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoomAt(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      pinch = d;
      return;
    }
    const p = at(e);
    const free = isFree(e);
    if (drag?.kind === 'menu') {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
      drag = { kind: 'laser', from: drag.from, sx: drag.sx, sy: drag.sy, pts: [drag.from], moved: true };
    }
    if (drag?.kind === 'group') { preview = { rect: { x: Math.min(drag.from[0], p[0]), y: Math.min(drag.from[1], p[1]), w: Math.abs(p[0] - drag.from[0]), h: Math.abs(p[1] - drag.from[1]) } }; redraw(); return; }
    if (mode === 'wall' && chain.length && !drag) { preview = { line: [...chain, snapCorner(p, free)] }; redraw(); return; }
    if (!drag) {
      const t = e.pointerType === 'mouse' ? hitToken(p) : null;
      if ((t?.id || null) !== hover) { hover = t?.id || null; redraw(); }
      return;
    }
    if (drag.kind === 'pan') { camera.x = drag.cx - (e.clientX - drag.sx) / camera.zoom; camera.y = drag.cy - (e.clientY - drag.sy) / camera.zoom; }
    else if (drag.kind === 'laser') {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) drag.moved = true;
      drag.pts.push(p);
      addLaser(view.me, 'Vos', floor().id, [p], window.BoardExtras.pointer());
      sendLaser();
    } else if (drag.kind === 'light') {
      const l = floor().lights.find((x) => x.id === drag.id);
      if (l) {
        drag.moved = true; drag.to = snapToken(p, 1, free); slideLight();
        // Con niebla la luz se va guardando mientras se arrastra, para que los jugadores la vean moverse
        if (floor().fog.on && Date.now() - (drag.sentAt || 0) > 450) { drag.sentAt = Date.now(); apiClient.post(`${url}/ops`, { ops: [{ t: 'light.update', scene: scene().id, floor: floor().id, id: drag.id, x: drag.to[0], y: drag.to[1] }] }).catch(() => {}); }
      }
    } else if (drag.kind === 'items') {
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
      drag.moved = true;
      const target = [drag.anchor[0] + p[0] - drag.from[0], drag.anchor[1] + p[1] - drag.from[1]];
      const q = drag.snap(target, free);
      drag.by = [q[0] - drag.anchor[0], q[1] - drag.anchor[1]];
      slideItems();
    } else if (drag.kind === 'token') {
      if (!drag.moved && Math.hypot(p[0] - drag.ox, p[1] - drag.oy) * camera.zoom < 4) return;
      drag.x = p[0]; drag.y = p[1]; drag.moved = true; drag.free = free || drag.noSnap;
      // El recorrido se guarda para que el servidor compruebe que no atraviesa paredes
      const last = drag.path[drag.path.length - 1];
      if (!near(p, last, scene().grid.size * 0.8)) {
        const q = snapSpot(p, drag.free);
        drag.path.push(q); drag.pending.push(q);
        if (drag.path.length > 78) drag.path = drag.path.filter((_, i) => i % 2 === 0);
        if (drag.pending.length > 58) drag.pending = drag.pending.filter((_, i) => i % 2 === 1);
      }
      shift(drag.id, drag.x, drag.y);
      streamToken();
    } else if (drag.kind === 'ruler') { const to = hitToken(p); measure.b = to ? [to.x, to.y] : snapToken(p, 1, free); measure.fb = to?.fly || 0; }
    else if (drag.kind === 'draw') { if (opts.shape === 'free') drag.pts.push(p); else drag.pts = [drag.pts[0], p]; preview = { drawing: { pts: drag.pts, shape: opts.shape, color: opts.draw, width: opts.width, fill: opts.fill } }; emitLive({ kind: 'draw', drawing: preview.drawing }); }
    else if (drag.kind === 'drawing') {
      if (!drag.moved && Math.hypot(p[0] - drag.from[0], p[1] - drag.from[1]) * camera.zoom < 5) return;
      drag.moved = true; drag.by = [p[0] - drag.from[0], p[1] - drag.from[1]]; slideDrawing();
    }
    else if (drag.kind === 'rect') preview = { rect: cellRect(drag.from, p, free) };
    else if (drag.kind === 'roof') preview = { rect: cellRect(drag.from, p, free) };
    else if (drag.kind === 'shape') { drag.pts = window.BoardExtras.shapePoints(opts.wallShape, drag.from, snapCorner(p, free)); preview = { line: [...drag.pts, drag.pts[0]] }; }
    else if (drag.kind === 'mapmove') {
      const step = scene().grid.snap && !free ? scene().grid.size : 1;
      drag.by = [Math.round((p[0] - drag.from[0]) / step) * step, Math.round((p[1] - drag.from[1]) / step) * step];
      preview = { rect: { x: drag.x + drag.by[0], y: drag.y + drag.by[1], w: drag.w, h: drag.h } };
    } else if (drag.kind === 'sheet') {
      const m = floor().maps.find((x) => x.id === drag.id);
      if (m && (drag.moved || Math.hypot(p[0] - drag.from[0], p[1] - drag.from[1]) * camera.zoom > 6)) { drag.moved = true; [m.x, m.y] = snapCorner([drag.x + p[0] - drag.from[0], drag.y + p[1] - drag.from[1]], free); }
    }
    redraw();
  });

  async function release(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = 0;
    if (!drag || !view) return;
    const d = drag;
    drag = null;
    flushStale();
    if (d.kind === 'menu') { tokenContext(d.id, e.clientX, e.clientY); return; }
    if (d.kind === 'group') {
      const r = preview?.rect;
      preview = null;
      if (r && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) boxSelect(r);
      // Un toque sin arrastrar sobre una altura o un techo también lo suma
      else { const z = dm() && (hitZone(d.from) || hitRoof(d.from)); if (z && !group.delete(z.id)) group.add(z.id); }
      renderGroup();
    } else if (d.kind === 'laser') {
      if (!d.moved) { addPing({ floor: floor().id, x: d.from[0], y: d.from[1], by: 'Vos' }); send({ t: 'ping', x: d.from[0], y: d.from[1] }); }
      else { drag = d; sendLaser(true); drag = null; }
    } else if (d.kind === 'items') {
      if (d.moved && (d.by[0] || d.by[1])) {
        const ids = [...d.ids];
        await send({ t: 'items.move', ids, dx: d.by[0], dy: d.by[1] });
      } else if (!d.moved && group) { if (d.had) group.delete(d.lead); renderGroup(); }
      else if (!d.moved) tapItem(d.lead);
    } else if (d.kind === 'light') {
      if (d.moved) await send({ t: 'light.update', id: d.id, x: d.to[0], y: d.to[1] });
      renderSheet();
    } else if (d.kind === 'token' && d.moved) {
      const to = snapSpot([d.x, d.y], d.free || isFree(e));
      const t = tokenById(d.id);
      if (t) {
        const stayed = !d.committed && near(to, [d.ox, d.oy], 1);
        shift(t.id, ...(stayed ? [d.ox, d.oy] : to));
        if (!stayed) walk(t, d.committed ? [...d.pending, to] : [...d.path.slice(1), to]);
        if (socket && !viewAs && !t.hidden && (!floor().fog.on || isPj(t))) socket.emit('board:live', { kind: 'token', campaign: view.campaign, scene: scene().id, floor: floor().id, id: t.id, x: t.x, y: t.y });
      }
    } else if (d.kind === 'drawing') {
      if (d.moved) await send({ t: 'draw.move', id: d.id, dx: d.by[0], dy: d.by[1] });
      renderSheet();
    } else if (d.kind === 'draw') {
      preview = null;
      const step = Math.ceil(d.pts.length / 190) || 1;
      const pts = d.pts.filter((_, i) => i % step === 0 || i === d.pts.length - 1);
      if (pts.length > 1 && !near(pts[0], pts[pts.length - 1], 4 / camera.zoom) || pts.length > 3) {
        const solid = dm() && opts.solid && opts.shape !== 'arrow';
        await send({ t: 'draw.add', points: pts, color: opts.draw, shape: opts.shape, width: opts.width, fill: opts.fill, solid: solid || undefined, outline: solid ? outlineOf(pts, opts.shape) : undefined });
      }
    } else if (d.kind === 'mapmove') {
      preview = null;
      if (d.by[0] || d.by[1]) await send({ t: 'map.move', id: d.id, dx: d.by[0], dy: d.by[1] });
      redraw();
    } else if (d.kind === 'roof') {
      const r = preview?.rect;
      preview = null;
      if (r && r.w > 20 && r.h > 20) await send({ t: 'roof.add', ...r });
    } else if (d.kind === 'shape') {
      preview = null;
      if (d.pts && !near(d.pts[0], d.pts[1], 4 / camera.zoom)) await send({ t: 'wall.add', kind: 'wall', points: [...d.pts, d.pts[0]] });
    } else if (d.kind === 'sheet') {
      const m = floor().maps.find((x) => x.id === d.id);
      if (m) await (d.moved ? send({ t: 'sheet.update', id: m.id, x: m.x, y: m.y }) : sheetDialog(m));
    } else if (d.kind === 'newsheet') {
      const [x, y] = snapCorner(d.from, isFree(e));
      const res = await send({ t: 'sheet.add', x, y });
      if (res?.sheet) toast('Cuadro agregado: arrastralo para moverlo, tocalo para ponerle imagen.');
    } else if (d.kind === 'rect') {
      const r = preview?.rect || cellRect(d.from, d.from, isFree(e));
      preview = null;
      if (mode === 'fog') await send(...(floor().fog.on ? [] : [{ t: 'fog.set', on: true }]), { t: 'fog.paint', ...r, show: opts.brush === 'reveal' });
      else {
        const v = await form({ title: 'Terreno elevado o hundido', ok: 'Crear', fields: [{ name: 'feet', label: 'Altura en pies (negativo = pozo)', type: 'number', value: opts.feet }, { name: 'label', label: 'Nombre (opcional)', value: '' }] });
        if (v) { opts.feet = v.feet; await send({ t: 'zone.add', ...r, ...v }); }
      }
    }
    redraw();
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); if (drag?.moved) load().catch(() => {}); drag = null; preview = null; flushStale(); redraw(); });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerleave', () => { if (hover) { hover = null; redraw(); } });
  canvas.addEventListener('dblclick', (e) => {
    if (mode === 'wall' && chain.length > 1) return finishWall();
    // Doble clic sobre una ficha: el DM la edita
    const t = mode === 'move' && dm() && hitToken(at(e));
    if (t && !t.prop && t.layer !== 'note') editToken(t);
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    // Proporcional al giro: con panel táctil llegan muchos eventos chicos y saltar 12% en cada uno era brusco
    const delta = Math.max(-100, Math.min(100, e.deltaY * (e.deltaMode === 1 ? 33 : 1)));
    if (delta) zoomAt(Math.exp(-delta * (e.ctrlKey ? 0.006 : 0.00113)), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  // Teclado: vale con el foco en cualquier parte del tablero, salvo escribiendo o con una ventana abierta
  window.addEventListener('keydown', (e) => {
    if (!view || $('modal').open || e.defaultPrevented || e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (key === 'z' || key === 'y') { e.preventDefault(); if (!e.repeat) send({ t: key === 'y' || e.shiftKey ? 'redo' : 'undo' }); }
      return;
    }
    if (e.altKey) return;
    if (group && key === 'escape') { e.preventDefault(); return endGroup(); }
    if (group && (key === 'delete' || key === 'backspace')) { e.preventDefault(); return void removeGroup(); }
    if (mapSel && key === 'escape') { e.preventDefault(); return void mapAction('close'); }
    if (mapSel && (key === 'delete' || key === 'backspace')) { e.preventDefault(); return void mapAction('remove'); }
    const dir = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (dir) {
      e.preventDefault();
      const t = tokenById(selected);
      if (canControl(t)) { const g = scene().grid.size; walk(t, [[t.x + dir[0] * g, t.y + dir[1] * g]]); }
      else { camera.x += dir[0] * 70; camera.y += dir[1] * 70; redraw(); }
    } else if (key === 'd') window.BoardTable.toggleDice();
    else if (key === 'c') centerMine();
    else if (key === 'h') window.BoardView.toggleAll();
    else if (key === 'escape') { if (picking) { picking = null; redraw(); } else setMode('move'); }
    else if ((key === 'delete' || key === 'backspace') && !viewAs) { e.preventDefault(); if (selected) removeSelected(); else if (over) eraseAt(over); }
    else if (key === 'enter' && mode === 'wall') finishWall();
    else if (key === '+' || key === '=') zoomAt(1.2);
    else if (key === '-') zoomAt(1 / 1.2);
  });

  // ─────────────── Paneles ───────────────

  /** Lleva la cámara a la ficha elegida, o a la propia. */
  function centerMine() {
    const t = tokenById(selected) || myToken() || scene().tokens.find(isPj);
    if (!t) return toast('Todavía no hay ningún personaje en esta sala.');
    focus({ floor: t.floor, x: t.x, y: t.y });
  }

  function renderAll() {
    renderHome(); window.BoardTable.refresh(); renderPlayers(); renderTop(); renderTools(); renderScenes(); renderSheet(); renderTimers(); renderDialog(); window.BoardLibrary.render();
    $('scale').textContent = `${scene().grid.feet} pies`;
    renderExtras();
    renderMapBar();
    redraw();
  }

  function renderHome() {
    $('home').innerHTML = window.BoardView.zen() ? tool('unzen', 'eye', 'Mostrar todo (tecla H)')
      : `${tool('exit', 'back', 'Volver a la campaña')}${tool('players', 'users', 'Personajes y jugadores')}${tool('center', 'ring', 'Ir a mi ficha (tecla C)')}${tool('view', 'eye', 'Elegir qué se ve (H oculta todo)')}`;
  }

  function renderPlayers() {
    const tokens = scene().tokens.filter((t) => !['map', 'status', 'note'].includes(t.layer) && !t.prop);
    const pjs = tokens.filter(isPj), foes = tokens.filter((t) => !isPj(t));
    const floors = scene().floors;
    const list = (items) => items.map((t) => {
      const life = t.hp !== undefined && t.hpMax > 0 ? Math.max(0, Math.min(100, (t.hp / t.hpMax) * 100)) : null;
      const art = !t.img ? null : t.img.startsWith('asset:') ? window.BoardAssets.data(t.img.slice(6), () => renderPlayers()) : t.img.replace(/^site:/, '../');
      return `<li><button type="button" class="row" data-do="pick" data-id="${t.id}"${selected === t.id ? ' aria-current="true"' : ''}>
      <span class="face" style="border-color:${esc(t.color)}" aria-hidden="true">${art ? `<img src="${esc(art)}" alt="" referrerpolicy="no-referrer">` : '<span class="noart"></span>'}</span><span class="who">${esc(t.name || '???')}${t.hidden ? ' (oculta)' : ''}${life === null ? '' : `<i class="life${life <= 20 ? ' life--low' : life <= 50 ? ' life--mid' : ''}"><b style="width:${life}%"></b><em>${t.hp} / ${t.hpMax}</em></i>`}</span>
      <small>${floors.length > 1 ? esc(floors.find((f) => f.id === t.floor)?.name || '') : t.mine ? 'vos' : ''}</small></button></li>`;
    }).join('');
    const as = players ? `<label class="field">Ver el tablero como<select data-change="as"><option value="">DM (todo)</option>${players.map((p) => `<option value="${esc(p.id)}"${p.id === viewAs ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : '';
    $('players').innerHTML = `<div class="panel__head"><h3>Personajes</h3>${dm() ? tool('token', 'token', 'Agregar ficha') : ''}</div>
      <ul>${list(pjs) || '<li><small>Todavía no hay personajes en esta sala.</small></li>'}</ul>
      ${dm() && foes.length ? `<button type="button" class="btn foes" data-do="foes" aria-expanded="${showFoes}">${showFoes ? '▾' : '▸'} Criaturas (${foes.length})</button>${showFoes ? `<ul>${list(foes)}</ul>` : ''}` : ''}
      ${view.log.length ? `<h3>Registro</h3><ul>${view.log.slice(-4).map((l) => `<li><small>${esc(l.text)}</small></li>`).join('')}</ul>` : ''}${as}`;
  }

  const history = () => [tool('undo', 'undo', 'Deshacer (Ctrl+Z)', { disabled: !view.canUndo }), tool('redo', 'redo', 'Rehacer (Ctrl+Y)', { disabled: !view.canRedo })];

  function renderTop() {
    const everyone = [tool('dice', 'dice', 'Tiradas de dados (tecla D)', { pressed: window.BoardTable.isDiceOpen() }), tool('bag', 'bag', 'Mochila de campaña y peso')];
    everyone.push(tool('prefs', 'gear', 'Ajustes de vista y rendimiento'));
    const all = toolList().flatMap(([, list]) => list);
    const favs = dm() ? window.BoardExtras.favorites().map((id) => all.find((t) => t.id === id)).filter(Boolean).map((t) => tool('fav', t.icon, t.name, { pressed: mode === t.id, data: `data-fav-id="${t.id}"` })) : [];
    $('topbar').innerHTML = !dm() ? everyone.join('') : [
      ...everyone, tool('rules', 'shield', 'Permisos de los jugadores'), '<span class="sep"></span>',
      tool('timer', 'clock', 'Reloj compartido'), tool('speak', 'talk', 'Diálogo para todos'),
      tool('toolbox', 'tools', 'Caja de herramientas'), ...favs, tool('seeas', 'vision', 'Ver como un jugador'), ...(view.auto?.on && view.studio ? [tool('autorun', 'play', 'Juegan los enemigos')] : []), tool('lever', 'lever', 'Palanca', { pressed: mode === 'lever' }), tool('pad', 'pad', 'Teleport (entrada y salida)', { pressed: mode === 'pad' }),
      '<span class="sep"></span>', tool('map', 'map', 'Poner mapa'), tool('grid', 'grid', 'Editar la cuadrícula'), tool('sync', 'sync', 'Traer a todos a lo que estoy mirando'), tool('room', 'gear', 'Configurar la sala')
    ].join('');
  }

  /** Aviso de «estás viendo como…» y flechas para mover en el celular. */
  function renderExtras() {
    let bar = document.querySelector('.as-bar');
    if (viewAs) {
      if (!bar) { bar = document.createElement('div'); bar.className = 'as-bar'; document.body.append(bar); }
      bar.innerHTML = `Viendo como <b>${esc(players?.find((p) => p.id === viewAs)?.name || 'jugador')}</b><button type="button" class="btn" data-do="unsee">Volver a mi vista</button>`;
    } else bar?.remove();
    const mover = () => { const t = tokenById(selected); return canControl(t) ? t : myToken(); };
    window.BoardExtras.dpad(canControl(mover()), (x, y) => {
      const t = mover(), g = scene().grid.size;
      if (canControl(t)) walk(t, [[t.x + x * g, t.y + y * g]]);
    });
  }

  function renderTools() {
    const p = (m) => ({ pressed: mode === m });
    const list = [tool('mode', 'move', 'Mover', { ...p('move'), data: 'data-mode="move"' }), tool('mode', 'ping', 'Señalar un punto (tocalo dos veces para personalizarlo)', { ...p('ping'), data: 'data-mode="ping"' }),
      tool('mode', 'ruler', 'Regla', { ...p('ruler'), data: 'data-mode="ruler"' }), tool('mode', 'draw', 'Dibujar', { ...p('draw'), data: 'data-mode="draw"' }),
      tool('mode', 'text', 'Escribir en el mapa', { ...p('text'), data: 'data-mode="text"' }), tool('mode', 'erase', 'Borrar', { ...p('erase'), data: 'data-mode="erase"' })];
    if (!dm()) list.push('<span class="sep"></span>', ...history());
    if (!dm()) list.splice(4, 1);
    else list.splice(1, 0, tool('multi', 'multi', 'Elegir y mover varias cosas (o Shift + arrastrar)', { pressed: !!group }));
    if (dm()) {
      list.push('<span class="sep"></span>', tool('mode', 'fog', 'Niebla de guerra', { ...p('fog'), data: 'data-mode="fog"' }),
        ...[['wall', 'Pared'], ['door', 'Puerta'], ['window', 'Ventana']].map(([k, n]) => tool('wallkind', k, n, { pressed: mode === 'wall' && opts.wall === k, data: `data-kind="${k}"` })),
        tool('mode', 'zone', 'Terreno elevado', { ...p('zone'), data: 'data-mode="zone"' }), tool('mode', 'light', 'Luces', { ...p('light'), data: 'data-mode="light"' }), '<span class="sep"></span>', ...history());
    }
    $('tools').innerHTML = list.join('');
    renderOptions();
  }

  function renderOptions() {
    const box = $('options');
    const seg = (act, value, label) => `<button type="button" class="btn${opts[act] === value ? ' btn--main' : ''}" data-do="${act}" data-kind="${value}">${label}</button>`;
    let html = '';
    if (mode === 'fog') {
      html = `<h3>Niebla de guerra</h3><label class="check"><input type="checkbox" data-change="fogon"${floor().fog.on ? ' checked' : ''}> Activada en este piso</label>
        <div class="btns">${seg('brush', 'reveal', 'Revelar')}${seg('brush', 'hide', 'Tapar')}</div>
        <label class="check"><input type="checkbox" data-change="soft"${scene().soft ? ' checked' : ''}> Visión degradada en los bordes</label>
        <label class="check"><input type="checkbox" data-change="shared"${scene().shared ? ' checked' : ''}> Los jugadores comparten visión</label>
        ${inventory('fog')}`;
    } else if (mode === 'light') {
      html = `<h3>Luces</h3>
        <label class="field">Alcance (pies)<input type="number" min="5" step="5" data-change="ofeet" value="${opts.light.feet}"></label>
        <label class="field">Color<input type="color" data-change="ocolor" value="${opts.light.color}"></label>
        <label class="check"><input type="checkbox" data-change="osoft"${opts.light.soft ? ' checked' : ''}> Degradada en los bordes</label>
        ${floor().fog.on ? '' : '<p>La niebla está apagada: la luz solo da color.</p>'}${inventory('lights')}`;
    } else if (mode === 'wall') html = `<h3>Paredes</h3>${opts.wall === 'wall' ? `<div class="btns">${Object.entries(window.BoardExtras.SHAPES).map(([k, n]) => seg('wallShape', k, n)).join('')}</div>` : ''}${inventory('walls')}`;
    else if (mode === 'deco') html = `<h3>Mobiliario</h3><div class="btns">${Object.entries(window.BoardExtras.DECOS).map(([k, d]) => seg('deco', k, d[0])).join('')}</div>`;
    else if (mode === 'mapmove') html = '<h3>Mover mapas</h3>';
    else if (mode === 'house' || mode === 'roof') {
      const houses = window.BoardPack.data?.edificios || [];
      if (!window.BoardPack.data) window.BoardPack.load().then(renderOptions);
      const list = (floor().roofs || []).map((r, i) => `<li data-hl="${r.id}"><span>Techo ${i + 1}</span><select data-change="roofmode" data-id="${r.id}" aria-label="Cómo se ve el techo ${i + 1}">${[['auto', 'Automático'], ['show', 'Abierto'], ['hide', 'Cerrado']].map(([v, n]) => `<option value="${v}"${r.mode === v ? ' selected' : ''}>${n}</option>`).join('')}</select><button type="button" class="btn btn--danger" data-do="roofdel" data-id="${r.id}">Quitar</button></li>`).join('');
      html = mode === 'house' ? `<h3>Casas con techo</h3><div class="btns">${houses.map((h) => seg('house', h.id, h.nombre)).join('') || 'Cargando…'}</div>` : `<h3>Techo a medida</h3>`;
      if (list) html += `<ul class="rooflist">${list}</ul>`;
    } else if (mode === 'sheet') html = `<h3>Cuadros de mapa</h3>`;
    else if (mode === 'draw') {
      html = `<h3>Dibujar</h3><div class="btns">${seg('shape', 'free', 'Libre')}${seg('shape', 'line', 'Línea')}${seg('shape', 'arrow', 'Flecha')}${seg('shape', 'rect', 'Rect.')}${seg('shape', 'circle', 'Círculo')}${seg('shape', 'diamond', 'Rombo')}${seg('shape', 'triangle', 'Triángulo')}${seg('shape', 'hex', 'Hexágono')}${seg('shape', 'star', 'Estrella')}</div>
        <div class="swatches">${['#f5d76e', '#ff5d73', '#63d69a', '#58b8e8', '#c084fc', '#ffffff'].map((c) => `<button type="button" class="swatch" data-do="swatch" data-kind="${c}" style="background:${c}" aria-pressed="${opts.draw === c}" aria-label="Color ${c}"></button>`).join('')}<input type="color" data-change="color" value="${opts.draw}" aria-label="Otro color"></div>
        <label class="field">Grosor<input type="range" min="2" max="16" data-change="width" value="${opts.width}"></label>
        <label class="check"><input type="checkbox" data-change="fill"${opts.fill ? ' checked' : ''}> Rellenar las formas</label>${dm() ? `<label class="check"><input type="checkbox" data-change="solid"${opts.solid ? ' checked' : ''}> Tangible: frena fichas y vista (las flechas no)</label>` : ''}${inventory('drawings')}`;
    } else if (mode === 'zone') html = `<h3>Alturas</h3>${inventory('zones')}`;
    else if (mode === 'pad') html = `<h3>Teleport</h3>${inventory('pads')}`;
    else if (mode === 'erase') html = `<h3>Borrar</h3>${dm() ? `<div class="btns">${Object.keys(CATS).filter((c) => listOf(c).length).map((c) => `<button type="button" class="btn btn--danger" data-do="clear" data-what="${c}">${CATS[c].title} (${listOf(c).length})</button>`).join('') || '<p>El piso está limpio.</p>'}</div>` : inventory('drawings')}`;
    
    box.innerHTML = html;
    box.hidden = !html;
  }

  /** Las salas, para la barra de abajo. */
  const roomsHtml = () => view.scenes.map((s) => tool('scene', '', s.id === view.active ? `${s.name} (los jugadores están acá)` : s.name, { text: `${s.id === view.active && view.scenes.length > 1 ? '● ' : ''}${s.name}`, pressed: s.id === scene().id, data: `data-id="${s.id}"` })).join('')
    + tool('sceneadd', 'plus', 'Nueva sala') + (scene().id !== view.active ? tool('activate', '', 'Llevar a los jugadores a esta sala', { text: 'Traer jugadores' }) : '');

  function renderScenes() {
    $('scenes').hidden = dm(); // el DM las tiene en la barra de abajo
    $('scenes').innerHTML = view.scenes.map((s) => tool('scene', '', s.id === view.active ? `${s.name} (los jugadores están acá)` : s.name, { text: `${s.id === view.active && view.scenes.length > 1 ? '● ' : ''}${s.name}`, pressed: s.id === scene().id, data: `data-id="${s.id}"` })).join('')
      + (dm() ? `${tool('sceneadd', 'plus', 'Nueva sala')}${scene().id !== view.active ? tool('activate', '', 'Llevar a los jugadores a esta sala', { text: 'Traer jugadores' }) : ''}` : '');
    const floors = scene().floors;
    $('floors').innerHTML = floors.length > 1 || dm()
      ? floors.map((f) => tool('floor', '', f.name, { text: f.name, pressed: f.id === floor().id, data: `data-id="${f.id}"` })).join('') + (dm() ? tool('flooradd', 'plus', 'Nuevo piso') : '')
      : '';
  }

  /** Todo lo borrable del piso actual, por categoría. */
  const CATS = {
    walls: { title: 'Paredes, puertas y ventanas', del: 'wall.remove', name: (w, i) => `${{ wall: 'Pared', door: 'Puerta', window: 'Ventana' }[w.kind]} ${i + 1}` },
    zones: { title: 'Alturas de terreno', del: 'zone.remove', name: (z) => `${z.label || 'Zona'} (${z.feet > 0 ? '+' : ''}${z.feet} pies)` },
    lights: { title: 'Luces', del: 'light.remove', name: (l, i) => `Luz ${i + 1} (${l.feet} pies)` },
    fog: { title: 'Zonas pintadas de niebla', del: 'fog.remove', name: (s, i) => `${s.show ? 'Revelado' : 'Tapado'} ${i + 1}` },
    drawings: { title: 'Dibujos y textos', del: 'draw.remove', name: (d, i) => d.text || `${{ free: 'Trazo', line: 'Línea', arrow: 'Flecha', rect: 'Rectángulo', circle: 'Círculo', diamond: 'Rombo', triangle: 'Triángulo', hex: 'Hexágono', star: 'Estrella' }[d.shape || 'free']} ${i + 1}` },
    pads: { title: 'Teleports', del: 'pad.remove', name: (p) => p.name },
    things: { title: 'Cofres, notas y palancas', del: 'thing.remove', name: (t) => t.name || { loot: 'Cofre', text: 'Nota', lever: 'Palanca', poi: 'Punto de interés', deco: 'Mueble' }[t.kind] },
    roofs: { title: 'Techos', del: 'roof.remove', name: (r, i) => `Techo ${i + 1}` }
  };
  const listOf = (cat) => (cat === 'fog' ? floor().fog.shapes : cat === 'walls' ? floor().walls.filter((w) => !w.draw) : floor()[cat] || []);
  const findItem = (id) => Object.keys(CATS).map((cat) => ({ cat, item: listOf(cat).find((x) => x.id === id) })).find((x) => x.item);

  function inventory(cat) {
    const list = listOf(cat).filter((x) => dm() || x.mine);
    if (!list.length) return `<p>No hay ${CATS[cat].title.toLowerCase()} en este piso.</p>`;
    return `<ul class="items">${list.map((x, i) => `<li data-hl="${x.id}"><span>${esc(CATS[cat].name(x, i))}</span><button type="button" class="tool" data-do="del" data-cat="${cat}" data-id="${x.id}" title="Borrar" aria-label="Borrar ${esc(CATS[cat].name(x, i))}">${icon('erase')}</button></li>`).join('')}</ul>
      ${dm() ? `<button type="button" class="btn btn--danger" data-do="clear" data-what="${cat}">Borrar todo</button>` : ''}`;
  }

  function removeSelected() {
    const t = tokenById(selected);
    if (t) { if (canControl(t)) { send({ t: 'token.remove', id: t.id }); selected = null; } return; }
    const found = dm() && findItem(selected);
    if (found) { send({ t: CATS[found.cat].del, id: selected }); selected = null; }
  }

  function renderSheet() {
    renderPlayers();
    const box = $('sheet');
    if (drag?.kind === 'drawing' && drag.moved) return;
    const t = tokenById(selected);
    const found = !t && dm() && selected && findItem(selected);
    if (found) {
      const { cat, item } = found;
      const name = CATS[cat].name(item, listOf(cat).indexOf(item));
      const zone = cat === 'zones' ? `<label class="field">Altura (pies, negativo = pozo)<input type="number" step="5" data-change="zfeet" value="${item.feet}"></label><label class="field">Etiqueta<input type="text" maxlength="40" data-change="zlabel" value="${esc(item.label)}"></label><label class="check"><input type="checkbox" data-change="zhidden"${item.hidden ? ' checked' : ''}> Invisible para los jugadores</label>` : '';
      const light = cat === 'lights' ? `<label class="field">Alcance (pies)<input type="number" min="5" step="5" data-change="lfeet" value="${item.feet}"></label><label class="field">Color<input type="color" data-change="lcolor" value="${item.color}"></label><label class="check"><input type="checkbox" data-change="lsoft"${item.soft ? ' checked' : ''}> Degradada en los bordes</label>` : '';
      const portal = cat === 'pads' ? `<label class="field">Nombre del portal<input type="text" data-change="pname" maxlength="40" value="${esc(item.name)}"></label><div class="btns"><button type="button" class="btn" data-do="pimg">Poner imagen</button>${item.img ? '<button type="button" class="btn" data-do="pnoimg">Quitar imagen</button>' : ''}</div>` : '';
      const line = cat === 'drawings' && !item.text ? `<label class="check"><input type="checkbox" data-change="dsolid"${item.solid ? ' checked' : ''}> Tangible: frena fichas y vista</label>` : '';
      box.innerHTML = `<div class="panel__head"><h3>${esc(name)}</h3><button type="button" class="btn" data-do="close">✕</button></div>${line}${portal}${zone}${light}<button type="button" class="btn btn--danger" data-do="remove">Borrar</button>`;
      box.hidden = false;
      return;
    }
    if (!t || mode !== 'move' || t.prop) { box.hidden = true; return; }
    const control = canControl(t) && !t.prop;
    const up = G.groundAt([t.x, t.y], scene().floors.find((f) => f.id === t.floor)?.zones || []) + t.fly;
    if (!window.BoardView.shows('sheet')) { box.hidden = true; return; }
    const stat = (label, value) => (value === undefined ? '' : `<span class="stat"><b>${esc(value)}</b><small>${label}</small></span>`);
    box.innerHTML = `<div class="panel__head"><h3>${esc(t.name || 'Criatura desconocida')}</h3><button type="button" class="btn" data-do="close">✕</button></div>
      <div class="stats">${stat('PG', t.hp === undefined ? undefined : `${t.hp}/${t.hpMax}`)}${stat('CA', t.ac)}${stat('Altura', `${up} pies`)}</div>
      ${control ? `<div class="grid2"><label class="field">Cantidad<input type="number" id="hpAmount" min="1" value="1"></label><div class="btns"><button type="button" class="btn btn--danger" data-do="hp" data-sign="-1">Daño</button><button type="button" class="btn" data-do="hp" data-sign="1">Curar</button></div></div>
      <div class="grid2"><label class="field">Vuelo (pies)<input type="number" min="0" step="5" data-change="fly" value="${t.fly}"></label><label class="field">Aura (pies)<input type="number" min="0" step="5" data-change="aura" value="${t.auras[0]?.feet || 0}"></label></div>` : ''}
      <div class="btns">${control && (t.fly || t.auras.length) ? '<button type="button" class="btn" data-do="noextra">Quitar vuelo y aura</button>' : ''}${t.linkId ? `<a class="btn" href="mesa.html?c=${esc(view.campaign)}" target="_blank" rel="noopener">Abrir la Mesa</a>` : ''}${dm() ? '<button type="button" class="btn" data-do="edit">Editar ficha</button>' : ''}<button type="button" class="btn" data-do="nosheet">No abrir al tocar</button></div>`;
    box.hidden = false;
  }

  async function editToken(t) {
    const g = view.players || [];
    const linked = !!t?.linkId;
    const v = await form({
      title: t ? `Ficha de ${t.name}` : 'Nueva ficha', ok: t ? 'Guardar' : 'Crear',
      fields: [
        ...(t ? [] : [{ name: 'linkId', label: 'Personaje de Cripta20', type: 'select', value: '', options: [['', 'Ninguno (criatura o PNJ)'], ...(view.pjs || []).filter((p) => !scene().tokens.some((x) => x.linkId === p.linkId)).map((p) => [p.linkId, p.name])] }]),
        ...(linked ? [] : [{ name: 'name', label: 'Nombre', value: t?.name || 'Criatura' }, { name: 'hp', label: 'PG actuales', type: 'number', value: t?.hp ?? 10 }, { name: 'hpMax', label: 'PG máximos', type: 'number', value: t?.hpMax ?? 10 }, { name: 'ac', label: 'CA', type: 'number', value: t?.ac ?? 12 }]),
        { name: 'size', label: 'Tamaño', type: 'select', value: t?.size || 1, options: [[0.5, 'Diminuto'], [1, 'Mediano (1 cuadro)'], [2, 'Grande (2×2)'], [3, 'Enorme (3×3)'], [4, 'Gargantuesco (4×4)']] },
        { name: 'color', label: 'Color', type: 'color', value: t?.color || '#d9534f' },
        { name: 'img', label: 'Imagen (enlace https, opcional)', value: t?.img || '' },
        { name: 'vision', label: 'Visión en la niebla (pies, 0 = no ve)', type: 'number', value: t ? t.vision : 60, min: 0 },
        ...(g.length ? [{ name: 'owner', label: 'La controla además', type: 'select', value: t?.owners?.[0] || '', options: [['', 'Solo el DM'], ...g.map((p) => [p.id, p.name])] }] : []),
        { name: 'showName', label: 'Los jugadores ven el nombre', type: 'checkbox', value: t ? t.show.name : true },
        { name: 'showHp', label: 'Los jugadores ven la vida', type: 'checkbox', value: t ? t.show.hp : false },
        { name: 'showAc', label: 'Los jugadores ven la CA', type: 'checkbox', value: t ? t.show.ac : false },
        { name: 'hidden', label: 'Oculta para los jugadores', type: 'checkbox', value: t?.hidden }
      ],
      extra: t ? [['del', 'Sacar del tablero', true]] : []
    });
    if (!v) return;
    if (v.extra === 'del') return void send({ t: 'token.remove', id: t.id });
    const { showName, showHp, showAc, owner, linkId, ...rest } = v;
    const data = { ...rest, size: Number(rest.size), show: { name: showName, hp: showHp, ac: showAc }, ...(owner !== undefined ? { owners: owner ? [owner] : [] } : {}) };
    if (t) return void send({ t: 'token.update', id: t.id, ...data });
    const pj = linkId && view.pjs.find((p) => p.linkId === linkId);
    // Un PJ entra con la vida a la vista; su nombre y sus PG salen de la ficha
    if (pj) { delete data.name; delete data.hp; delete data.hpMax; delete data.ac; data.show.hp = true; data.color = v.color === '#d9534f' ? '#8b5cf6' : v.color; }
    const [x, y] = snapSpot([camera.x, camera.y]);
    const res = await send({ t: 'token.add', linkId: linkId || undefined, x, y, ...data });
    if (res?.token) { selected = res.token; renderSheet(); redraw(); }
  }

  async function mapDialog() {
    const m = floor().map;
    const g = scene().grid;
    let size = null;
    const v = await form({
      title: `Mapa de ${floor().name}`, ok: 'Poner mapa',
      fields: [{ name: 'url', label: 'Enlace de la imagen (https)', value: m?.url || '' }, { name: 'cells', label: 'Ancho del mapa en cuadros', type: 'number', value: m ? Math.round(m.w / g.size) : 30, min: 2, maxValue: 200 }],
      extra: m ? [['del', 'Quitar mapa', true]] : [],
      check: async ({ url: link }) => {
        if (!/^https:\/\//i.test(link)) return 'El enlace tiene que empezar con https://';
        if (/(cdn|media)\.discordapp\.(com|net)/i.test(link)) return 'Los enlaces de Discord vencen: subí la imagen a otro lado.';
        size = await new Promise((done) => { const i = new Image(); i.referrerPolicy = 'no-referrer'; i.onload = () => done([i.naturalWidth, i.naturalHeight]); i.onerror = () => done(null); i.src = link; });
        return size ? '' : 'No se pudo cargar esa imagen. Probá que el enlace abra la imagen sola.';
      }
    });
    if (!v) return;
    if (v.extra === 'del') return void send({ t: 'floor.update', map: null });
    const w = Math.max(2, v.cells) * g.size;
    await send({ t: 'floor.update', map: { url: v.url, x: g.ox, y: g.oy, w, h: Math.round(w * size[1] / size[0]) } });
  }

  async function gridDialog() {
    const g = scene().grid;
    const v = await form({
      title: 'Cuadrícula', fields: [
        { name: 'size', label: 'Tamaño del cuadro (px)', type: 'number', value: g.size, min: 20, maxValue: 300 }, { name: 'feet', label: 'Pies por cuadro', type: 'number', value: g.feet, min: 1 },
        { name: 'ox', label: 'Correr a la derecha (px)', type: 'number', value: g.ox }, { name: 'oy', label: 'Correr hacia abajo (px)', type: 'number', value: g.oy },
        { name: 'color', label: 'Color', type: 'color', value: g.color }, { name: 'alpha', label: 'Opacidad', type: 'range', value: g.alpha, min: 0.05, maxValue: 1, step: 0.05 },
        { name: 'show', label: 'Mostrar la cuadrícula', type: 'checkbox', value: g.show }, { name: 'snap', label: 'Encajar fichas y paredes', type: 'checkbox', value: g.snap }
      ]
    });
    if (v) send({ t: 'grid.set', ...v, alpha: Number(v.alpha) });
  }

  async function rename(kind, item, canDelete) {
    const v = await form({ title: kind === 'scene' ? 'Sala' : 'Piso', fields: [{ name: 'name', label: 'Nombre', value: item.name }], extra: canDelete ? [['del', 'Borrar', true]] : [] });
    if (!v) return;
    if (v.extra === 'del') {
      const sure = await form({ title: `¿Borrar ${item.name}?`, help: 'Se borra con todo lo que tiene. Podés deshacerlo con la flecha mientras el servidor no se reinicie.', ok: 'Borrar' });
      if (sure) send(kind === 'scene' ? { t: 'scene.remove', id: item.id } : { t: 'floor.remove', floor: item.id });
    } else send(kind === 'scene' ? { t: 'scene.update', id: item.id, name: v.name } : { t: 'floor.update', floor: item.id, name: v.name });
  }

  function renderTimers() {
    const now = Date.now() + clock;
    const html = view.timers.map((t) => {
      const left = t.endsAt ? Math.max(0, Math.round((t.endsAt - now) / 1000)) : t.left;
      const text = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      return `<div class="timer${left === 0 ? ' timer--end' : ''}"><span>${esc(t.name)}</span><b>${text}</b>${dm() ? `<button type="button" class="btn" data-do="ttoggle" data-id="${t.id}">${t.endsAt ? 'Pausar' : 'Seguir'}</button><button type="button" class="btn" data-do="tremove" data-id="${t.id}" aria-label="Quitar reloj">✕</button>` : ''}</div>`;
    }).join('');
    // Reescribir sin cambios cada medio segundo hacía parpadear los botones y se perdían clics
    if (html !== timersHtml) $('timers').innerHTML = timersHtml = html;
  }
  let timersHtml = '';
  setInterval(() => { if (view?.timers.some((t) => t.endsAt)) renderTimers(); }, 500);

  const renderDialog = () => window.BoardDialogs.render();

  // ─────────────── Botones ───────────────

  const actions = {
    exit: () => { location.href = `campanas.html?c=${encodeURIComponent(code)}`; },
    players: () => $('players').classList.toggle('open'),
    center: centerMine,
    foes: () => { showFoes = !showFoes; renderPlayers(); },
    // Tocar otra vez el puntero abre su personalización
    mode: (el) => { if (el.dataset.mode === 'ping' && mode === 'ping') return window.BoardExtras.pointerDialog(); setMode(el.dataset.mode); renderTop(); renderSheet(); },
    wallShape: (el) => { opts.wallShape = el.dataset.kind; chain = []; preview = null; renderOptions(); redraw(); },
    deco: (el) => { opts.deco = el.dataset.kind; renderOptions(); },
    house: (el) => { opts.house = el.dataset.kind; renderOptions(); },
    roofdel: (el) => send({ t: 'roof.remove', id: el.dataset.id }),
    multi: () => (group ? endGroup() : (setMode('move'), startGroup())),
    wallkind: (el) => { opts.wall = el.dataset.kind; setMode('wall'); renderTop(); renderSheet(); },
    brush: (el) => { opts.brush = el.dataset.kind; renderOptions(); },
    shape: (el) => { opts.shape = el.dataset.kind; renderOptions(); },
    swatch: (el) => { opts.draw = el.dataset.kind; renderOptions(); },
    del: (el) => { highlight = null; send({ t: CATS[el.dataset.cat].del, id: el.dataset.id }); },
    clear: (el) => send({ t: 'clear', what: el.dataset.what }).then((r) => r && view.dm && toast('Borrado. Podés deshacerlo con la flecha.')),
    remove: () => removeSelected(),
    pimg: () => chooseFor('pad.update', selected),
    pnoimg: () => send({ t: 'pad.update', id: selected, img: '' }),
    noextra: () => send({ t: 'token.update', id: selected, fly: 0, auras: [] }),
    undo: () => send({ t: 'undo' }),
    fav: (el) => toolList().flatMap(([, list]) => list).find((t) => t.id === el.dataset.favId)?.run(),
    prefs: () => window.BoardExtras.settings(renderAll),
    seeas: async () => {
      if (!players?.length) return toast('Todavía no hay jugadores en la campaña.');
      const v = await form({ title: 'Ver como un jugador', ok: 'Ver', fields: [{ name: 'as', label: 'Jugador', type: 'select', value: players[0].id, options: players.map((p) => [p.id, p.name]) }] });
      if (v?.as) changes.as({ value: v.as });
    },
    unsee: () => changes.as({ value: '' }),
    loot: () => { setMode('loot'); renderTop(); toast('Tocá dónde va el cofre.'); },
    note: () => { setMode('note'); renderTop(); toast('Tocá dónde va la nota.'); },
    toolbox,
    autorun: playEnemies,
    dice: () => window.BoardTable.toggleDice(),
    bag: () => window.BoardTable.openBag(),
    rules: () => window.BoardTable.openRules(),
    lever: () => { setMode('lever'); renderTop(); toast('Tocá dónde va la palanca.'); },
    pad: () => { setMode('pad'); renderTop(); toast('Tocá la entrada del teleport.'); },
    map: mapDialog,
    grid: gridDialog,
    sync: () => { send({ t: 'view.sync', x: camera.x, y: camera.y, zoom: camera.zoom }).then((r) => r && toast('Todos están mirando lo mismo que vos.')); },
    timer: () => form({ title: 'Reloj compartido', ok: 'Empezar', fields: [{ name: 'name', label: 'Nombre', value: 'Cuenta regresiva' }, { name: 'min', label: 'Minutos', type: 'number', value: 1, min: 0 }, { name: 'sec', label: 'Segundos', type: 'number', value: 0, min: 0 }] })
      .then((v) => v && send({ t: 'timer.add', name: v.name, seconds: v.min * 60 + v.sec })),
    speak: () => window.BoardDialogs.open(),
    view: () => window.BoardView.menu(),
    unzen: () => window.BoardView.toggleAll(),
    redo: () => send({ t: 'redo' }),
    nosheet: () => { window.BoardView.set('sheet', false); toast('Para volver a verlo: botón del ojo, arriba a la izquierda.'); },
    dnext: () => send({ t: 'dialog.next' }),
    dclose: () => send({ t: 'dialog.close' }),
    ttoggle: (el) => send({ t: 'timer.toggle', id: el.dataset.id }),
    tremove: (el) => send({ t: 'timer.remove', id: el.dataset.id }),
    scene: (el) => {
      const id = el.dataset.id;
      if (dm() && id === scene().id && id === view.active) return rename('scene', scene(), view.scenes.length > 1);
      sceneId = id; floorId = null; selected = null; renderAll();
      // La sala que elige el DM es la que ven todos
      if (dm() && id !== view.active) send({ t: 'scene.activate', id }).then((r) => r && toast('Todos pasaron a esta sala.'));
    },
    sceneadd: () => send({ t: 'scene.add' }).then((r) => { if (r?.scene) { sceneId = r.scene; floorId = null; renderAll(); toast('Sala nueva: la ves solo vos. Tocá «Traer jugadores» cuando esté lista.'); } }),
    activate: () => send({ t: 'scene.activate', id: scene().id }),
    room: () => rename('scene', scene(), view.scenes.length > 1),
    floor: (el) => {
      if (dm() && el.dataset.id === floor().id && mode === 'move') return rename('floor', floor(), scene().floors.length > 1);
      floorId = el.dataset.id; renderAll();
    },
    flooradd: () => send({ t: 'floor.add' }).then((r) => { if (r?.floor) { floorId = r.floor; renderAll(); } }),
    token: () => editToken(null),
    pick: (el) => { const t = tokenById(el.dataset.id); selected = t.id; if (mode !== 'move') setMode('move'); $('players').classList.remove('open'); focus({ floor: t.floor, x: t.x, y: t.y }); },
    close: () => { selected = null; renderSheet(); redraw(); },
    edit: () => editToken(tokenById(selected)),
    hp: (el) => { const n = Math.abs(Number($('hpAmount').value) || 0); if (n) send({ t: 'token.hp', id: selected, delta: n * Number(el.dataset.sign) }); }
  };

  const changes = {
    roofmode: (el) => send({ t: 'roof.update', id: el.dataset.id, mode: el.value }),
    zfeet: (el) => send({ t: 'zone.update', id: selected, feet: Number(el.value) }),
    zlabel: (el) => send({ t: 'zone.update', id: selected, label: el.value }),
    zhidden: (el) => send({ t: 'zone.update', id: selected, hidden: el.checked }),
    as: (el) => { viewAs = el.value; setMode('move'); selected = null; load().catch((e) => toast(e.message)); },
    fogon: (el) => send({ t: 'fog.set', on: el.checked }),
    shared: (el) => send({ t: 'scene.update', id: scene().id, shared: el.checked }),
    color: (el) => { opts.draw = el.value; renderOptions(); },
    width: (el) => { opts.width = Number(el.value); },
    fill: (el) => { opts.fill = el.checked; },
    solid: (el) => { opts.solid = el.checked; },
    dsolid: (el) => { const d = floor().drawings.find((x) => x.id === selected); if (d) send({ t: 'draw.solid', id: d.id, on: el.checked, outline: outlineOf(d.pts, d.shape) }); },
    soft: (el) => send({ t: 'scene.update', id: scene().id, soft: el.checked }),
    ofeet: (el) => { opts.light.feet = Number(el.value) || 20; },
    ocolor: (el) => { opts.light.color = el.value; },
    osoft: (el) => { opts.light.soft = el.checked; },
    pname: (el) => send({ t: 'pad.update', id: selected, name: el.value }),
    lfeet: (el) => send({ t: 'light.update', id: selected, feet: Number(el.value) }),
    lcolor: (el) => send({ t: 'light.update', id: selected, color: el.value }),
    lsoft: (el) => send({ t: 'light.update', id: selected, soft: el.checked }),
    fly: (el) => send({ t: 'token.update', id: selected, fly: Number(el.value) }),
    aura: (el) => send({ t: 'token.update', id: selected, auras: Number(el.value) > 0 ? [{ feet: Number(el.value), color: '#a48bff' }] : [] })
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-do]');
    if (el && view) actions[el.dataset.do]?.(el);
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (el && view) changes[el.dataset.change]?.(el);
  });
  // Clic derecho sobre una sala: prepararla sin mover a nadie
  document.addEventListener('contextmenu', (e) => {
    const el = e.target.closest?.('[data-do="scene"]');
    if (!el || !view || !dm()) return;
    e.preventDefault();
    const id = el.dataset.id;
    menu(e.clientX, e.clientY, [
      ['Mirar solo yo', () => { sceneId = id; floorId = null; selected = null; renderAll(); }],
      ['Nombre y ajustes', () => rename('scene', view.scenes.find((s) => s.id === id), view.scenes.length > 1)]
    ]);
  });
  window.addEventListener('resize', redraw);
  // Al volver a la pestaña las animaciones (clima, auras, fichas animadas) quedaban congeladas
  document.addEventListener('visibilitychange', () => { if (!document.hidden) redraw(); });
  // Al pasar por una fila de la lista se resalta en el mapa
  document.addEventListener('pointerover', (e) => {
    const id = e.target.closest?.('[data-hl]')?.dataset.hl || null;
    if (id !== highlight) { highlight = id; redraw(); }
  });

  window.BoardRooms = { floor: () => floor(), moveMaps: () => { setMode('mapmove'); toast('Arrastrá el mapa que quieras mover.'); }, html: roomsHtml, open: (id) => { sceneId = id; floorId = null; selected = null; const g = scene().floors[0].map; if (g) { camera.x = g.x + g.w / 2; camera.y = g.y + g.h / 2; camera.zoom = Math.max(0.1, Math.min(canvas.clientWidth / g.w, canvas.clientHeight / g.h)); } renderAll(); } };
  window.BoardDialogs.init({ send, dm, view: () => view, redraw });
  window.BoardView.init({ refresh: () => { if (view) renderAll(); } });
  window.BoardTable.init({ code, send, dm, view: () => view, scene, pickItem, refresh: () => renderTop() });
  window.BoardMenu.init({
    send, redraw, dm, canControl, pick,
    can: (rule) => dm() || view.rules?.[rule] !== false,
    softDefault: () => !!scene().soft,
    chooseImage: (done) => window.BoardLibrary.choose(done),
    selectedToken: () => tokenById(selected),
    select: (id) => { selected = id; renderSheet(); redraw(); },
    ready: () => mode === 'move' && !drag?.moved && !viewAs && !picking,
    grid: () => scene().grid,
    screen: (t) => ({ x: (t.x - camera.x) * camera.zoom + canvas.clientWidth / 2, y: (t.y - camera.y) * camera.zoom + canvas.clientHeight / 2, zoom: camera.zoom }),
    image: (ref) => R.img(ref, redraw)
  });

  window.BoardLibrary.init({
    url, send, redraw,
    view: () => view,
    dm,
    selectedToken: () => tokenById(selected),
    token: tokenById,
    grid: () => scene().grid,
    canControl,
    center: () => [camera.x, camera.y],
    worldAt: (clientX, clientY) => at({ clientX, clientY }),
    snap: (p, size, free) => snapSpot(p, free),
    canvas
  });

  // ─────────────── Arranque ───────────────

  function gate(html) { $('gate').innerHTML = html; $('gate').hidden = false; }

  async function start() {
    if (!apiClient.isLoggedIn()) {
      gate('<p>Para entrar al tablero tenés que iniciar sesión.</p><button type="button" class="btn btn--main" id="login">Entrar con Discord</button>');
      $('login').onclick = () => apiClient.loginWithDiscord();
      return;
    }
    if (!code) return gate('<p>Abrí el tablero desde una campaña.</p><a class="btn" href="campanas.html">Ir a Campañas</a>');
    try {
      await load();
    } catch (e) {
      return gate(`<p>${esc(e.message)}</p><a class="btn" href="campanas.html">Ir a Campañas</a>`);
    }
    $('gate').hidden = true;
    const first = myToken() || scene().tokens[0];
    if (first) focus({ floor: first.floor, x: first.x, y: first.y });
    canvas.style.cursor = 'grab';
    connect();
  }
  start();
})();
