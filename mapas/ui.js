// Viste el panel: íconos, fichas con muestra, filtros y zoom. Se carga después de editor.js / mundo.js
// y no toca sus datos: solo decora el DOM y maneja los mismos <select> que ellos leen.
'use strict';
(() => {
  const el = (id) => document.getElementById(id);
  const crear = (tag, clase, texto) => { const n = document.createElement(tag); if (clase) n.className = clase; if (texto) n.textContent = texto; return n; };

  // ───────── Íconos (24 × 24, trazo) ─────────
  const ICONOS = {
    marca: 'M4 21V11a8 8 0 0 1 16 0v10M2.5 21h19M8.5 21v-9a3.5 3.5 0 0 1 7 0v9M12 3v3M12 12.5v5M10.3 14.2h3.4',
    mazmorras: 'M4 21V11a8 8 0 0 1 16 0v10zM8 21v-9M12 21V9M16 21v-9M4.5 15h15',
    mundos: 'M3 6l6-2.5L15 6l6-2.5V18l-6 2.5L9 18l-6 2.5zM9 3.5V18M15 6v14.5',
    ciudades: 'M3 21V11l4-3 4 3v10M11 21V5h1.5v1.5h2V5h2v1.5h2V5H20v16M2 21h20M6 15h2M14.5 21v-4a1.5 1.5 0 0 1 3 0v4M15 11h1.5',
    // mazmorra
    sala: 'M4 4h16v12h-5v4H9v-4H4zM4 10h16M12 4v12',
    cueva: 'M3 20c-.6-4 1-5 1.500-8C5 8.500 8 8 9 5.500c1.500-2.500 5-2 6.500.5 1 2 3.500 2.500 4 6 .5 3 2 4 1.500 8zM9 20c0-3.500 1-5.500 3-5.500s3 2 3 5.500',
    pared: 'M3 5h18v14H3zM3 9.700h18M3 14.300h18M9 5v4.700M16 5v4.700M6 9.700v4.600M13 9.700v4.600M9 14.300V19M17 14.300V19',
    puerta: 'M6 21V9a6 6 0 0 1 12 0v12M3.500 21h17M10 3.400V21M14 3.400V21M15.800 14v.1',
    terreno: 'M12 3c3.500 4.500 5.500 7.300 5.500 10.300a5.500 5.500 0 0 1-11 0C6.500 10.300 8.500 7.500 12 3zM9.300 13.500a2.800 2.800 0 0 0 2.700 2.800M3 21c2-1.300 4-1.300 6 0s4 1.300 6 0 4-1.300 6 0',
    piso: 'M3.5 3.5h17v17h-17zM3.5 12h17M12 3.5v17',
    objeto: 'M3.500 10.500C3.500 7 5 5.500 8 5.500h8c3 0 4.500 1.500 4.500 5V19h-17zM3.500 11.500h17M10 10h4v4.500h-4zM7 5.700V19M17 5.700V19',
    nota: 'M5 20V5.500A2.500 2.500 0 0 1 7.500 3H19v14H7.500a2.500 2.500 0 0 0 0 5H19M9 7.500h6.500M9 11h4.500',
    elegir: 'M5 3.500l13.500 8-6 1.600-3 5.900zM12.500 13.100l4.500 7',
    mano: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
    // mundo
    tierra: 'M3 15c1-4 3-3.500 4.500-6.500S12 4.500 14 6.500s1 3.500 3.500 4.500 3.500 2 3.500 4c0 2.500-4 3-9 3s-9.500-.5-9-3zM4 21.500c1.500-1 3-1 4.500 0s3 1 4.500 0 3-1 4.500 0',
    mar: 'M3 8c2-1.700 4-1.700 6 0s4 1.700 6 0 4-1.700 6 0M3 13c2-1.700 4-1.700 6 0s4 1.700 6 0 4-1.700 6 0M3 18c2-1.700 4-1.700 6 0s4 1.700 6 0 4-1.700 6 0',
    montana: 'M2 20L9.500 5l4.500 9 2.500-4L22 20zM7 10l2 1.500 1.500-1.500 1.500 1',
    colina: 'M2 19c2-6.500 5-8 7.500-8s5 2.500 6.500 8M13 13c1.300-2 2.500-2.500 4-2.500 2.500 0 4 3 5 8.500M2 19h20M6 15.500c.8-1 1.500-1.500 2.500-1.800',
    bosque: 'M8 3L3.500 10H6l-3.500 6h11L10 10h2.500zM8 16v5M16.500 8l-2 3.500M16.500 8l4 6.500H18.500l3 4.500h-7M17 19v2',
    llano: 'M4 20h16M14 4l-5.500 9M6 12.500l6 3.500-2 4H4c1-2.300 1.500-5 2-7.500zM16.500 9h4M17.500 13h3',
    forma: 'M4 4h8v8H4zM17 11a6 6 0 1 1-6 6M4 21l4-7 4 7z',
    territorio: 'M5 21V4M5 4h11l-2 4 2 4H5',
    rellenar: 'M10 3.500l8.500 8.500-7 7a2 2 0 0 1-2.800 0L3.500 13.800a2 2 0 0 1 0-2.800zM3.200 12h15M7 6.500L4.500 4M20.500 15c1 1.500 1.500 2.400 1.500 3.200a1.500 1.500 0 0 1-3 0c0-.8.500-1.700 1.500-3.200z',
    medir: 'M3 16.500L16.500 3 21 7.500 7.500 21zM6.500 13l2 2M9.500 10l3 3M12.500 7l2 2',
    rio: 'M8 3c5 3 1 5.500 4.500 8.500S18 17 14 21M3.500 3c4.500 4 0 6.500 3.500 9.500s5 5 1 8.500',
    camino: 'M5 21c0-5 9-5.500 7-10.500C11 7.500 12 5 15 3M14 21c0-4 7-6 5-11-1-2.700 0-4.500 2-7M9.800 20.500l.6-1.500M13.200 15.800l1.200-1.500M15.300 11V9.300',
    lugar: 'M12 21.500c-4-5-6.500-8-6.500-11.500a6.500 6.500 0 0 1 13 0c0 3.500-2.500 6.500-6.500 11.500zM9 12.500V9.700l3-2.500 3 2.500v2.800z',
    texto: 'M5 7V4.500h14V7M12 4.500v15M9 19.500h6',
    // acciones
    deshacer: 'M8 5L3.500 9.500 8 14M4 9.500h10a6 6 0 0 1 0 11h-4',
    rehacer: 'M16 5l4.500 4.500L16 14M20 9.500H10a6 6 0 0 0 0 11h4',
    nuevo: 'M6 3h8l4 4v14H6zM14 3v4h4M9.500 12l5 5M14.500 12l-5 5',
    abrir: 'M3 19V5h6l2 2.500h8V10M3 19l3-9h16l-3 9z',
    guardar: 'M12 3v11M8 10.500l4 4 4-4M4 16v4.500h16V16',
    luz: 'M10 21l-1.500-9h7L14 21zM12 9.500c-2.500 0-3.500-1.500-3.500-3C8.500 4.500 11 4 11 2c2.500 1 4.500 2.700 4.500 4.700 0 1.500-1.200 2.800-3.500 2.800z',
    cuad: 'M4 4h16v16H4zM9.300 4v16M14.700 4v16M4 9.300h16M4 14.700h16',
    dm: 'M2 12c2.700-4.300 6-6.500 10-6.500S19.300 7.700 22 12c-2.700 4.300-6 6.500-10 6.500S4.700 16.300 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    generar: 'M12 2.500l8.200 4.800v9.400L12 21.500l-8.200-4.800V7.300zM12 7l5 8H7zM12 7V2.500M17 15l3.200 1.700M7 15l-3.200 1.700',
    girar: 'M19.500 12a7.500 7.500 0 1 1-2.300-5.400L20 9M20 4v5h-5',
    oculto: 'M4 4l16 16M9.500 6c.8-.3 1.600-.5 2.500-.5 4 0 7.300 2.200 10 6.500-.9 1.500-1.900 2.700-3 3.700M15.500 17.700c-1.100.5-2.300.8-3.500.8-4 0-7.300-2.200-10-6.500 1.200-2 2.600-3.500 4.200-4.600M9.900 9.900a3 3 0 0 0 4.200 4.200',
    menos: 'M5 12h14',
    mas: 'M12 5v14M5 12h14',
    borrar: 'M4 6.500h16M9 6.500V4h6v2.500M6 6.500L7 21h10l1-14.500M10 10.500v6.500M14 10.500v6.500',
    ver3d: 'M12 2.500l8.500 4.700v9.600L12 21.500l-8.500-4.700V7.200zM3.500 7.200L12 12l8.500-4.800M12 12v9.500',
    encuadrar: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
    otro: 'M12 3l2.300 6.700L21 12l-6.700 2.300L12 21l-2.300-6.700L3 12l6.700-2.300z'
  };
  // "borrar" es la goma entre las herramientas y el tacho en los demás botones
  const GOMA = 'M9 20l-5.500-5.500a1.500 1.500 0 0 1 0-2L12.500 3.500a1.500 1.500 0 0 1 2 0l6 6a1.500 1.500 0 0 1 0 2L12 20zM8 8l8 8M9 20h12';
  function icono(d) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ico'); s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', d); s.append(p); return s;
  }
  function vestir(n) {
    if (n.querySelector('svg, canvas, .muestra') || n.closest('#objetos, .fichas, .filtros, .nota, .manija')) return;
    const herramienta = n.parentElement?.id === 'herramientas';
    const clave = n.dataset.icono || n.dataset.id || n.dataset.a || n.id;
    const d = herramienta && clave === 'borrar' ? GOMA : ICONOS[clave] || (/\b3D\b/i.test(n.textContent) ? ICONOS.ver3d : herramienta ? ICONOS.otro : null);
    if (d) n.prepend(icono(d));
  }

  // ───────── Fichas: botones con muestra que manejan un <select> ─────────
  const COLORES = { // por nombre de la opción, para que sirva aunque se agreguen más
    agua: '#2f7288', lava: '#d9581a', abismo: '#050406', quitar: 'repeating-linear-gradient(45deg,#77726c 0 3px,#4b4640 3px 6px)',
    pradera: '#7d9a4a', desierto: '#d9b873', nieve: '#eef2f4', pantano: '#56683f', estepa: '#b3a45c', 'tierra quemada': '#4a3430',
    hielo: '#a9d5e4', barro: '#6b4d33', acido: '#9bc43a', veneno: '#6f9a2c', sangre: '#8c1f1f', arena: '#d9c08a', pasto: '#6d8f42', cesped: '#6d8f42', jungla: '#2f6b36', selva: '#2f6b36',
    tundra: '#a9b3a2', volcan: '#7a2d1b', volcanico: '#7a2d1b', magico: '#8a5cc4', encantado: '#8a5cc4', corrupto: '#5b2f63', sabana: '#c9a94f', taiga: '#4f6f5b', cristal: '#8fc7de', madera: '#8a5f38', piedra: '#8b867e', nether: '#5b2f63', niebla: '#a8a5b0', otonal: '#b8622b', salar: '#e5dfd2', roca: '#7d756b'
  };
  const llano = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  function color(nombre) {
    const t = llano(nombre);
    const clave = COLORES[t] ? t : Object.keys(COLORES).find((k) => t.includes(k));
    if (clave) return COLORES[clave];
    let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 360;
    return `hsl(${h} 32% 48%)`;
  }
  /** Dibuja el lugar con el mismo ícono que usa el mapa (función global de mundo.js). */
  function dibujo(tipo) {
    const c = document.createElement('canvas'); c.width = c.height = 92;
    try { const g = c.getContext('2d'); g.translate(46, 52); g.scale(14, 14); window.icono(g, tipo); } catch { /* sin dibujo queda el nombre */ }
    return c;
  }
  function fichas(sel) {
    const modo = sel.dataset.fichas, caja = crear('div', 'campo'), lista = crear('div', `fichas ${modo}`);
    const nombre = sel.getAttribute('aria-label');
    lista.setAttribute('role', 'group'); lista.setAttribute('aria-label', nombre);
    if (modo !== 'dibujos') caja.append(crear('span', 'rotulo', nombre));
    caja.append(lista); sel.after(caja);
    sel.classList.add('lectores'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
    const marcar = () => { for (const b of lista.children) b.setAttribute('aria-pressed', b.dataset.valor === sel.value); };
    const armar = () => {
      lista.replaceChildren(...[...sel.options].map((o) => {
        const b = crear('button'); b.type = 'button'; b.dataset.valor = o.value;
        if (modo === 'colores') { const m = crear('span', 'muestra'); m.style.setProperty('--c', o.dataset.color || color(o.text)); b.append(m); }
        if (modo === 'dibujos') b.append(dibujo(o.value));
        b.append(modo === 'tamanos' ? o.text.replace(/ casillas?$/, '') : o.text);
        if (modo === 'tamanos') b.setAttribute('aria-label', o.text);
        b.onclick = () => { sel.value = o.value; for (const t of ['input', 'change']) sel.dispatchEvent(new Event(t, { bubbles: true })); };
        return b;
      }));
      marcar();
    };
    // el editor también cambia el valor por código, y eso no avisa con ningún evento
    const { get, set } = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    Object.defineProperty(sel, 'value', { configurable: true, get() { return get.call(this); }, set(v) { set.call(this, v); marcar(); } });
    sel.addEventListener('change', marcar);
    const visible = () => { caja.hidden = sel.hidden; };
    new MutationObserver(visible).observe(sel, { attributes: true, attributeFilter: ['hidden'] });
    new MutationObserver(armar).observe(sel, { childList: true, subtree: true });
    armar(); visible();
  }

  // ───────── Deslizadores con su valor a la vista ─────────
  function deslizador(r) {
    const fila = crear('div', 'rotulo'), v = crear('output');
    fila.append(r.getAttribute('aria-label') || '', v); r.before(fila);
    const ver = () => { v.textContent = r.value; r.style.setProperty('--lleno', `${(r.value - r.min) / (r.max - r.min) * 100}%`); };
    r.addEventListener('input', ver); ver();
  }

  // ───────── Paleta de objetos: buscador y categorías ─────────
  const objetos = el('objetos');
  let categoria = '', busqueda = '';
  const filtros = crear('div', 'filtros'), buscador = crear('input'), nada = crear('p', 'vacio', 'Ningún objeto coincide con la búsqueda.');
  function filtrar() {
    let hay = 0;
    for (const b of objetos.children) {
      if (!b.matches('button')) continue;
      const va = (!categoria || b.dataset.cat === categoria) && llano(b.title + ' ' + b.textContent).includes(llano(busqueda));
      b.classList.toggle('fuera', !va); hay += va;
    }
    nada.hidden = !!hay || !objetos.children.length;
    for (const b of filtros.children) b.setAttribute('aria-pressed', b.dataset.cat === categoria);
  }
  function paleta() {
    const botones = [...objetos.querySelectorAll('button')], cats = [...new Set(botones.map((b) => b.dataset.cat).filter(Boolean))];
    buscador.hidden = botones.length < 13; filtros.hidden = cats.length < 2;
    if (!filtros.hidden && filtros.childElementCount !== cats.length + 1) filtros.replaceChildren(...['', ...cats].map((c) => {
      const b = crear('button', '', c ? c[0].toUpperCase() + c.slice(1) : 'Todos'); b.type = 'button'; b.dataset.cat = c;
      b.onclick = () => { categoria = c; filtrar(); }; return b;
    }));
    filtrar();
  }
  if (objetos) {
    buscador.type = 'search'; buscador.placeholder = 'Buscar objeto'; buscador.setAttribute('aria-label', 'Buscar objeto');
    buscador.oninput = () => { busqueda = buscador.value; filtrar(); };
    objetos.before(buscador, filtros); objetos.after(nada);
    new MutationObserver(paleta).observe(objetos, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-cat'] }); paleta();
  }

  // ───────── Zoom sobre el mapa ─────────
  const lienzo = el('lienzo');
  if (lienzo && typeof window.zoom === 'function' && typeof window.encuadrar === 'function') {
    const caja = crear('div', 'flotante'); caja.setAttribute('role', 'group'); caja.setAttribute('aria-label', 'Zoom');
    const acercar = (f) => { const r = lienzo.getBoundingClientRect(); window.zoom(f, r.left + r.width / 2, r.top + r.height / 2); };
    for (const [ico, nombre, fn] of [['mas', 'Acercar', () => acercar(1.25)], ['menos', 'Alejar', () => acercar(.8)], ['encuadrar', 'Ver todo el mapa', () => { window.encuadrar(); window.pintar(); }]]) {
      const b = crear('button'); b.type = 'button'; b.title = nombre; b.dataset.icono = ico; b.setAttribute('aria-label', nombre); b.onclick = fn; caja.append(b);
    }
    lienzo.after(caja);
  }

  // ───────── Hoja de abajo en celular ─────────
  const panel = document.querySelector('.panel');
  if (panel) {
    const m = crear('button', 'manija'); m.type = 'button';
    const poner = (plegado) => { document.body.classList.toggle('panel-plegado', plegado); m.setAttribute('aria-expanded', !plegado); m.setAttribute('aria-label', plegado ? 'Abrir el panel' : 'Plegar el panel'); };
    m.onclick = () => poner(!document.body.classList.contains('panel-plegado'));
    poner(false); panel.prepend(m);
  }

  // ───────── Estado: avisa si está trabajando o si algo falló ─────────
  const estado = el('estado');
  if (estado) {
    const leer = () => {
      document.body.classList.toggle('ocupado', /^(Dibujando|Exportando|Generando|Cargando)/.test(estado.textContent));
      document.body.classList.toggle('con-error', /falló|No pude/.test(estado.textContent));
    };
    new MutationObserver(leer).observe(estado, { childList: true, characterData: true, subtree: true }); leer();
  }

  // ───────── Mantener todo al día ─────────
  const soloDM = document.querySelector('#op-elegido [data-a="oculto"]');
  const alDia = () => {
    const activa = document.querySelector('#herramientas [aria-pressed="true"]');
    if (activa) document.body.dataset.herramienta = activa.dataset.id;
    // `elegido` es la variable global de editor.js; en otras páginas puede no existir
    if (soloDM) soloDM.setAttribute('aria-pressed', typeof elegido !== 'undefined' && !!elegido?.oculto);
  };
  for (const t of ['click', 'pointerup', 'keyup']) addEventListener(t, alDia);

  // Los editores usan la barra espaciadora para mover el mapa. Si se llegó al botón con Tab, que lo active.
  let conTab = false;
  addEventListener('pointerdown', () => { conTab = false; }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') conTab = true;
    else if (e.code === 'Space' && conTab && e.target.closest('button, summary, a')) e.stopPropagation();
  });

  const vestirTodo = () => document.querySelectorAll('.barra button, .panel button, .flotante button, [data-icono]').forEach(vestir);
  document.querySelectorAll('select[data-fichas]').forEach(fichas);
  document.querySelectorAll('.panel input[type="range"]').forEach(deslizador);
  vestirTodo(); alDia();
  for (const zona of document.querySelectorAll('.barra, .panel')) new MutationObserver(vestirTodo).observe(zona, { childList: true, subtree: true });
  // en celular los ajustes del mapa arrancan cerrados para dejar lugar a las herramientas
  const ajustes = document.querySelector('.ajustes'), celular = matchMedia('(max-width: 760px)');
  const segunAncho = () => { if (ajustes) ajustes.open = !celular.matches; };
  celular.addEventListener('change', segunAncho); segunAncho();
})();
