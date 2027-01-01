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
