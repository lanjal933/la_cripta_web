// La versión web de los mapas: los trae del servidor, se actualizan solos y el ADMIN los edita.
'use strict';

(() => {
  const API = API_CONFIG.BASE_URL, ORIGEN = API_CONFIG.SOCKET_URL;
  const token = () => localStorage.getItem('token');
  const pedirApi = async (ruta, opciones = {}) => {
    const res = await fetch(API + ruta, { ...opciones, headers: { 'Content-Type': 'application/json', ...(token() ? { Authorization: `Bearer ${token()}` } : {}) } });
    const cuerpo = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(cuerpo.error || 'No pude hablar con el servidor'), { status: res.status });
    return cuerpo;
  };
  const avisar = (texto) => { $('estado').textContent = texto; };
  const CAPAS = ['bioma', 'relieve', 'bosque'];
  const OTRAS = ['politica', 'recto']; // capas que no todos los mapas tienen

  const comprimir = (a) => { const r = []; for (const v of a) if (r.length && r[r.length - 2] === v) r[r.length - 1]++; else r.push(v, 1); return r; };
  const abrirCapa = (r) => { const a = []; for (let i = 0; i < r.length; i += 2) for (let k = 0; k < r[i + 1]; k++) a.push(r[i]); return a; };
  const empaquetar = (p) => ({ ...p, ...Object.fromEntries([...CAPAS, ...OTRAS.filter((k) => p[k])].map((k) => [k, comprimir(p[k])])) });
  const desempaquetar = (d) => ({ ...d, ...Object.fromEntries([...CAPAS, ...OTRAS.filter((k) => d[k])].map((k) => [k, abrirCapa(d[k])])) });

  let slug = null, version = 0, esAdmin = false, sucio = false, guardando = false, reloj = 0, terrenoVisto = '';
  const editando = () => editable;

  // ───────── Mapa en pantalla ─────────
  function mostrar(data, reencuadrar) {
    plan = desempaquetar(data);
    const terreno = JSON.stringify([data.cols, data.filas, data.estilo, data.semilla, data.bioma, data.relieve, data.bosque, data.rios, data.recto]);
    medidas(); sincronizar(); elegir(null);
    if (reencuadrar) { camTocada = false; base = null; dibujos = null; encuadrar(); }
    if (terreno !== terrenoVisto || reencuadrar) { terrenoVisto = terreno; pedir(); } else reilustrar();
    pintar();
  }

  async function cargar(nuevo, reencuadrar = true) {
    const m = await pedirApi(`/maps/${nuevo}`);
    slug = m.slug; version = m.version; sucio = false;
    pasado.length = futuro.length = 0; cerrarFicha();
    history.replaceState(null, '', `?m=${slug}`);
    if (window.top !== window) window.top.history.replaceState(null, '', `?m=${slug}`);
    $('mapa').value = slug;
    mostrar(m.data, reencuadrar);
    enchufe?.emit('map:join', slug);
  }

  // ───────── Guardado automático ─────────
  addEventListener('plan:cambio', () => {
    if (!editando()) return;
    sucio = true; clearTimeout(reloj); reloj = setTimeout(guardar, 1200);
  });
  async function guardar() {
    if (guardando) { clearTimeout(reloj); reloj = setTimeout(guardar, 800); return; }
    if (!sucio) return;
    guardando = true; sucio = false;
    const destino = slug;
    try {
      const r = await pedirApi(`/maps/${destino}`, { method: 'PUT', body: JSON.stringify({ data: empaquetar(plan), baseVersion: version }) });
      if (destino === slug) version = r.version;
      avisar('Guardado y publicado');
    } catch (e) {
      if (e.status === 409) { avisar('El mapa cambió desde otra ventana: traje esa versión.'); await cargar(destino, false); }
      else { sucio = true; avisar(`No se guardó: ${e.message}`); clearTimeout(reloj); reloj = setTimeout(guardar, 8000); }
    } finally { guardando = false; }
  }
  addEventListener('beforeunload', (e) => { if (sucio || guardando) e.preventDefault(); });

  // ───────── Tiempo real ─────────
  let enchufe = null;
  function conectar() {
    const s = document.createElement('script');
    s.src = `${ORIGEN}/socket.io/socket.io.js`;
    s.onload = () => {
      enchufe = io(ORIGEN, { auth: { token: token() || undefined } });
      enchufe.on('connect', () => { if (slug) { enchufe.emit('map:join', slug); alDia(); } });
      enchufe.on('map:update', (m) => { if (m.slug === slug && m.version > version && !guardando) alDia(); });
    };
    document.head.append(s);
  }
  /** Trae la versión nueva sin mover la vista. Si hay cambios propios sin guardar, manda el guardado. */
  async function alDia() {
    if (sucio || guardando) return;
    try {
      const m = await pedirApi(`/maps/${slug}`);
      if (m.version <= version || m.slug !== slug) return;
      version = m.version; cerrarFicha(); mostrar(m.data, false); avisar('Mapa actualizado');
    } catch { /* se reintenta con el próximo aviso */ }
  }

  // ───────── Ficha de un lugar (modo visor) ─────────
  const el = (tag, texto, clase) => { const n = document.createElement(tag); if (texto) n.textContent = texto; if (clase) n.className = clase; return n; };
  const cerrarFicha = () => { $('ficha').hidden = true; };
  function ficha(l) {
    const f = $('ficha'); f.replaceChildren();
    const cerrar = el('button', '×', 'cerrar'); cerrar.type = 'button'; cerrar.setAttribute('aria-label', 'Cerrar'); cerrar.onclick = cerrarFicha;
    f.append(cerrar, el('h2', l.nombre));
    if (l.cita) f.append(el('p', l.cita, 'cita'));
    if (l.desc) f.append(el('p', l.desc));
    const reino = l.x !== undefined && Politica.en(l.x, l.y);
    const datos = [...(l.datos || []), ...(reino ? [['Territorio', reino.nombre]] : [])];
    if (datos.length) {
      const dl = el('dl');
      for (const [k, v] of datos) { const d = el('div'); d.append(el('dt', k), el('dd', v)); dl.append(d); }
      f.append(dl);
    }
    if (l.sitios?.length) {
      const ul = el('ul');
      for (const [k, v] of l.sitios) { const li = el('li'); li.append(el('strong', k), document.createTextNode(` — ${v}`)); ul.append(li); }
      f.append(ul);
    }
    if (CIUDAD_3D[l.tipo]) { const a = el('a', 'Ver en 3D', 'boton'); a.href = enlace3D(l); a.target = '_blank'; a.rel = 'noopener'; f.append(a); }
    if (l.ficha && /^[a-z0-9-]+$/.test(l.ficha)) { const a = el('a', 'Ver la ciudad', 'boton'); a.href = `../pages/ciudad.html?c=${l.ficha}`; a.target = '_top'; f.append(a); }
    if (l.mapa && /^[a-z0-9-]+$/.test(l.mapa)) { const b = el('button', 'Abrir su mapa', 'boton'); b.type = 'button'; b.onclick = () => cargar(l.mapa); f.append(b); }
    f.hidden = false;
  }
  let abajo = null;
  lienzo.addEventListener('pointerdown', (e) => { abajo = [e.clientX, e.clientY]; });
  lienzo.addEventListener('pointerup', (e) => {
    if (editando() || herramienta === 'medir' || !abajo || Math.hypot(e.clientX - abajo[0], e.clientY - abajo[1]) > 6) return;
    const s = buscar(aMapa(e));
    const p = aMapa(e), reino = Politica.en(p.x, p.y);
    if (s?.lista === 'lugares') ficha(s.obj); else if (reino && plan.fronteras !== false) ficha(Politica.datos(reino)); else cerrarFicha();
  });

  addEventListener('plan:medir', () => cerrarFicha());
  addEventListener('plan:ir', ({ detail }) => { if (editando()) { usar('elegir'); elegir(detail); } else if (detail.lista === 'lugares') ficha(detail.obj); else cerrarFicha(); });

  // ───────── Modo, lista de mapas y arranque ─────────
  function modo(si) {
    editable = si && esAdmin;
    document.body.classList.toggle('visor', !editable);
    $('modo').setAttribute('aria-pressed', editable);
    $('modo').textContent = editable ? 'Terminar edición' : 'Editar';
    verDM = editable; $('dm').setAttribute('aria-pressed', verDM);
    cerrarFicha(); elegir(null); llenarIr();
    if (editable) usar('elegir'); else { usar('mano'); $('ayuda').textContent = 'Arrastrá para mover, acercá con la rueda o dos dedos y tocá un lugar.'; if (sucio) guardar(); }
    camTocada = false; requestAnimationFrame(medir);
  }
  async function listar() {
    const mapas = await pedirApi('/maps');
    $('mapa').replaceChildren(...mapas.map((m) => new Option(m.title, m.slug)));
    otroMapa.replaceChildren(...mapas.map((m) => new Option(m.title, m.slug)));
    return mapas;
  }
  $('mapa').onchange = async (e) => { if (sucio) await guardar(); cargar(e.target.value).catch((err) => avisar(err.message)); };
  $('modo').onclick = () => modo(!editable);
  $('nuevo-mapa').onclick = async () => {
    const op = await preguntarMapa(true), nombre = op?.nombre;
    if (!nombre) return;
    const nuevo = nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    try {
      if (sucio) await guardar();
      const mar = () => new Array(op.cols * op.filas).fill(0);
      await pedirApi(`/maps/${nuevo}`, { method: 'PUT', body: JSON.stringify({ data: empaquetar({ ...vacio(), cols: op.cols, filas: op.filas, bioma: mar(), relieve: mar(), bosque: mar(), estilo: op.estilo, titulo: nombre.slice(0, 40) }), baseVersion: 0 }) });
      await listar(); await cargar(nuevo); modo(true);
      if (op.generar) generar({ ...op, titulo: nombre.slice(0, 40) });
    } catch (e) { avisar(e.message); }
  };

  // ───────── Traer el detalle de otro mapa sobre la región con su nombre ─────────
  /** Casillas de tierra unidas a la más cercana al punto, y el rectángulo que ocupan. */
  function masa(p, x, y) {
    const C = p.cols, F = p.filas;
    let inicio = -1, cerca = Infinity;
    for (let n = 0; n < p.bioma.length; n++) if (p.bioma[n]) { const d = Math.hypot(n % C - x, (n / C | 0) - y); if (d < cerca) { cerca = d; inicio = n; } }
    if (inicio < 0) return null;
    const celdas = new Set([inicio]), cola = [inicio], caja = [C, F, 0, 0];
    while (cola.length) {
      const n = cola.pop(), i = n % C, j = n / C | 0;
      caja[0] = Math.min(caja[0], i); caja[1] = Math.min(caja[1], j); caja[2] = Math.max(caja[2], i + 1); caja[3] = Math.max(caja[3], j + 1);
      for (const [vale, m] of [[i > 0, n - 1], [i < C - 1, n + 1], [j > 0, n - C], [j < F - 1, n + C]]) if (vale && p.bioma[m] && !celdas.has(m)) { celdas.add(m); cola.push(m); }
    }
    return { celdas, caja };
  }
  function pegarRegion(origen, ancla) {
    const C = plan.cols, F = plan.filas, destino = masa(plan, ancla.x, ancla.y);
    if (!destino) return avisar('No encontré tierra cerca de ese nombre.');
    // el recuadro de todo lo que es tierra en el mapa de origen
    const a = [origen.cols, origen.filas, 0, 0];
    origen.bioma.forEach((v, n) => { if (v) { const i = n % origen.cols, j = n / origen.cols | 0; a[0] = Math.min(a[0], i); a[1] = Math.min(a[1], j); a[2] = Math.max(a[2], i + 1); a[3] = Math.max(a[3], j + 1); } });
    const b = destino.caja, k = Math.min((b[2] - b[0]) / (a[2] - a[0]), (b[3] - b[1]) / (a[3] - a[1]));
    const ox = (b[0] + b[2]) / 2 - (a[0] + a[2]) / 2 * k, oy = (b[1] + b[3]) / 2 - (a[1] + a[3]) / 2 * k;
    const va = ([x, y]) => [Math.round((ox + x * k) * 10) / 10, Math.round((oy + y * k) * 10) / 10];
    const dentro = (x, y) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
    recordar();
    for (const n of destino.celdas) { plan.bioma[n] = plan.relieve[n] = plan.bosque[n] = 0; if (plan.politica) plan.politica[n] = 0; if (plan.recto) plan.recto[n] = 0; }
    for (let j = b[1]; j < b[3]; j++) for (let i = b[0]; i < b[2]; i++) {
      const x = Math.floor((i + .5 - ox) / k), y = Math.floor((j + .5 - oy) / k), n = j * C + i;
      if (x < 0 || y < 0 || x >= origen.cols || y >= origen.filas || plan.bioma[n]) continue;
      const m = y * origen.cols + x;
      for (const capa of CAPAS) plan[capa][n] = origen[capa][m];
    }
    const fuera = (linea) => !linea.every(([x, y]) => dentro(x, y));
    for (const capa of ['rios', 'caminos']) plan[capa] = [...plan[capa].filter(fuera), ...origen[capa].map((l) => l.map(va))];
    const llegan = origen.lugares.map((l) => {
      const [x, y] = va([l.x, l.y]), nuevo = { ...l, x, y };
      if (Pueblos.es(l)) nuevo.tam = Math.max(3, Math.round(Pueblos.radio(l) * k * 1.3));
      else nuevo.esc = Math.round(Math.max(.5, (l.esc || 1) * Math.min(1, k * 1.6)) * 10) / 10;
      return nuevo;
    });
    plan.lugares = [...plan.lugares.filter((l) => !destino.celdas.has(Math.floor(l.y) * C + Math.floor(l.x)) && !llegan.some((o) => o.nombre === l.nombre)), ...llegan];
    const ya = new Set(plan.textos.map((t) => t.nombre));
    plan.textos.push(...origen.textos.filter((t) => !ya.has(t.nombre)).map((t) => { const [x, y] = va([t.x, t.y]); return { ...t, x, y }; }));
    llenarIr(); cambiado(true);
    avisar(`Listo: ${llegan.length} lugares traídos. Si no te convence, Deshacer lo saca.`);
  }
  const otroMapa = document.createElement('select'), traer = document.createElement('button');
  otroMapa.setAttribute('aria-label', 'Mapa de donde traer el detalle');
  traer.type = 'button'; traer.textContent = 'Traer su detalle';
  traer.onclick = async () => {
    const titulo = otroMapa.selectedOptions[0]?.textContent, norma = (t) => t.trim().toLowerCase();
    const ancla = plan.textos.find((t) => norma(t.nombre) === norma(titulo || ''));
    if (!ancla) return avisar(`Primero poné un nombre «${titulo}» sobre la isla donde va.`);
    try {
      const m = await pedirApi(`/maps/${otroMapa.value}`);
      pegarRegion(desempaquetar(m.data), ancla);
    } catch (e) { avisar(e.message); }
  };
  const seccionRegion = document.createElement('details'), tituloRegion = document.createElement('summary'), notaRegion = document.createElement('p');
  seccionRegion.className = 'seccion'; seccionRegion.id = 'op-region'; tituloRegion.textContent = 'Traer una región'; notaRegion.className = 'vacio';
  notaRegion.textContent = 'Reemplaza la isla que tenga ese nombre por el terreno, ciudades y caminos de su mapa de detalle.';
  seccionRegion.append(tituloRegion, notaRegion, otroMapa, traer);
  document.querySelector('.panel').append(seccionRegion);

  (async () => {
    avisar('Cargando el mapa…');
    modo(false);
    try {
      if (token()) esAdmin = (await pedirApi('/auth/me').catch(() => null))?.role === 'ADMIN';
      document.body.classList.toggle('admin', esAdmin);
      const mapas = await listar(), pedido = new URLSearchParams(location.search).get('m');
      if (!mapas.length) return avisar('Todavía no hay mapas.');
      await cargar((mapas.find((m) => m.slug === pedido) || mapas.find((m) => m.slug === 'isla-comienzo') || mapas[0]).slug);
      conectar();
    } catch (e) { avisar(e.message); }
  })();
})();
