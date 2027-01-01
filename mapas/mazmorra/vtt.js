// «Enviar al VTT»: la mazmorra pasa como sala nueva a una campaña, con imagen, paredes, puertas y luces.
// Usa las globales de editor.js.
'use strict';

(() => {
  const PESO_MAX = 780000; // caracteres de la imagen; el servidor admite hasta 800.000 en los mapas del DM
  const crear = (tag, props, ...hijos) => { const n = Object.assign(document.createElement(tag), props); n.append(...hijos); return n; };

  /** Junta los tramos de una casilla que van seguidos: el tablero admite pocas paredes y así sobran. */
  function unir(tramos) {
    const filas = new Map();
    for (const [x1, y1, , y2] of tramos) {
      const v = y2 !== y1, clave = `${v}:${v ? x1 : y1}`;
      if (!filas.has(clave)) filas.set(clave, { v, fijo: v ? x1 : y1, de: new Set() });
      filas.get(clave).de.add(v ? y1 : x1);
    }
    const out = [];
    for (const { v, fijo, de } of filas.values()) {
      const orden = [...de].sort((a, b) => a - b);
      for (let i = 0; i < orden.length;) {
        let j = i;
        while (orden[j + 1] === orden[j] + 1) j++;
        out.push(v ? [fijo, orden[i], fijo, orden[j] + 1] : [orden[i], fijo, orden[j] + 1, fijo]);
        i = j + 1;
      }
    }
    return out;
  }

  /** Lo que necesita el tablero, en casillas. */
  function datos(p, conLuces) {
    const tramo = (d) => [d.x, d.y, d.x + (d.v ? 0 : 1), d.y + (d.v ? 1 : 0)];
    const secretas = p.puertas.filter((d) => d.tipo === 'secreta').map(tramo); // para los jugadores son pared
    const colorDe = (l) => '#' + (l.c || estilos.find((e) => e.id === p.estilo)?.fuego || [255, 150, 62]).map((v) => v.toString(16).padStart(2, '0')).join('');
    return {
      walls: unir([...paredes(), ...secretas]),
      doors: p.puertas.filter((d) => d.tipo !== 'secreta').map(tramo),
      windows: [],
      // las columnas y estatuas tapan la vista
      solids: p.objetos.filter((o) => !o.oculto && /columna|pilar|estatua/i.test(o.id)).map((o) => [o.x - .5, o.y - .5, 1, 1, true]),
      lights: !conLuces ? [] : p.objetos.filter((o) => !o.oculto).map((o) => [o, catalogo.find((c) => c.id === o.id)?.luz]).filter(([, l]) => l).slice(0, 60)
        .map(([o, l]) => ({ x: o.x, y: o.y, radioPies: Math.round(l.radio * 5), color: colorDe(l) })),
    };
  }

  /** La imagen que ven los jugadores, achicada hasta que entre. */
  async function imagen(p) {
    const hecho = await enAlta(p, { antorchas: vista.antorchas, dm: false });
    if (!hecho) throw new Error('No pude dibujar la mazmorra en este navegador.');
    let porCasilla = Math.min(hecho.px, 72), calidad = .86;
    for (let i = 0; i < 16; i++) {
      const c = crear('canvas', { width: Math.round(p.cols * porCasilla), height: Math.round(p.filas * porCasilla) });
      c.getContext('2d').drawImage(hecho.lienzo, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/webp', calidad), sirve = url.startsWith('data:image/webp') ? url : c.toDataURL('image/jpeg', calidad);
      if (sirve.length <= PESO_MAX) return sirve;
      if (calidad > .62) calidad -= .08; else porCasilla *= .85;
    }
    throw new Error('La imagen quedó demasiado pesada.');
  }

  // ───────── Ventana ─────────
  const campana = crear('select'), nombre = crear('input', { maxLength: 40 }), luces = crear('input', { type: 'checkbox', checked: true }), abierta = crear('input', { type: 'checkbox' });
  const aviso = crear('p', { className: 'vacio' }), enviar = crear('button', { type: 'button', className: 'primario', textContent: 'Enviar' });
  const cerrar = crear('button', { type: 'button', textContent: 'Cerrar' }), entrar = crear('button', { type: 'button', textContent: 'Iniciar sesión con Discord', hidden: true });
  const abrir = crear('a', { className: 'primario', textContent: 'Abrir el tablero', target: '_blank', rel: 'noopener', hidden: true });
  const campos = crear('div', {}, crear('label', {}, 'Campaña', campana), crear('label', {}, 'Nombre de la sala', nombre),
    crear('label', { className: 'linea' }, luces, 'Con las luces de antorchas y fuegos'), crear('label', { className: 'linea' }, abierta, 'Que los jugadores ya puedan entrar'));
  const ventana = crear('dialog', { className: 'vtt' }, crear('h2', { textContent: 'Enviar al VTT' }), campos, aviso, crear('div', { className: 'grupo' }, cerrar, entrar, abrir, enviar));
  document.body.append(ventana);
  cerrar.onclick = () => ventana.close();
  entrar.onclick = () => apiClient.loginWithDiscord();

  async function preparar() {
    abrir.hidden = entrar.hidden = true; enviar.hidden = campos.hidden = false; enviar.disabled = true;
    nombre.value ||= plan.notas[0]?.t?.slice(0, 40) || 'Mazmorra';
    const sinSesion = () => { campos.hidden = enviar.hidden = true; entrar.hidden = false; aviso.textContent = 'Iniciá sesión para elegir una de tus campañas. El plano no se pierde.'; };
    if (!apiClient.isLoggedIn()) return sinSesion();
    aviso.textContent = 'Buscando tus campañas…';
    try {
      const mias = (await apiClient.get('/campaigns')).campaigns.filter((c) => c.isDm);
      campana.replaceChildren(...mias.map((c) => new Option(c.name, c.shortId)));
      const antes = localStorage.getItem('cripta-vtt-campana');
      if (mias.some((c) => c.shortId === antes)) campana.value = antes;
      enviar.disabled = !mias.length;
      aviso.textContent = mias.length ? 'Se crea una sala nueva; la que están usando no se toca.' : 'Todavía no dirigís ninguna campaña.';
    } catch (e) { if (e.status === 401) sinSesion(); else aviso.textContent = e.message; }
  }

  enviar.onclick = async () => {
    const codigo = campana.value, ruta = `/campaigns/${encodeURIComponent(codigo)}/board`;
    enviar.disabled = true;
    try {
      const p = copiar(plan);
      p.objetos = p.objetos.filter((o) => !o.oculto); // lo del DM no sale del editor
      const geo = datos(p, luces.checked);
      if (geo.walls.length > 600) throw new Error(`Esta mazmorra tiene demasiadas paredes (${geo.walls.length}) para una sala. Probá con una más chica.`);
      aviso.textContent = 'Dibujando la imagen…';
      const data = await imagen(p);
      aviso.textContent = 'Subiendo…';
      const titulo = nombre.value.trim() || 'Mazmorra';
      const foto = await apiClient.post(`${ruta}/images`, { name: titulo, kind: 'map', data });
      const res = await apiClient.post(`${ruta}/ops`, { ops: [{ t: 'scene.preset', name: titulo, image: `asset:${foto.id}`, cols: p.cols, rows: p.filas, ...geo }] });
      const sala = res.result?.scene || res.results?.[0]?.scene || res.scene || '';
      if (!abierta.checked && sala) await apiClient.post(`${ruta}/ops`, { ops: [{ t: 'scene.update', id: sala, shared: false }] });
      localStorage.setItem('cripta-vtt-campana', codigo);
      aviso.textContent = `Lista: «${titulo}» está en el tablero con sus paredes y puertas. Las puertas secretas quedaron como pared.`;
      campos.hidden = enviar.hidden = true;
      abrir.href = `../../pages/tablero.html?c=${encodeURIComponent(codigo)}${sala ? `&sala=${encodeURIComponent(sala)}` : ''}`; abrir.hidden = false;
    } catch (e) { aviso.textContent = e.message; enviar.disabled = false; }
  };

  const boton = crear('button', { type: 'button', id: 'al-vtt', textContent: 'Enviar al VTT', title: 'Manda esta mazmorra como sala nueva a una de tus campañas' });
  boton.onclick = () => { ventana.showModal(); preparar(); };
  $('exportar').before(boton);
})();
