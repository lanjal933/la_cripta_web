// pages/libros.html — Etapa 8 · Libros: los propios, los compartidos por enlace y los de una campaña.
// Los permisos se validan en el servidor; acá solo se muestran las acciones que corresponden.
(function () {
  const { esc, toast, confirm } = window.CriptaUI;
  const MD = (t) => (window.CriptaMarkdown ? window.CriptaMarkdown.render(t) : esc(t));
  const q = new URLSearchParams(location.search);
  const enc = encodeURIComponent;
  const SRD = [
    { code: 'srd51-reglas', title: 'SRD 5.1 · Razas, clases y subclases', hint: '9 razas, 12 clases y sus rasgos por nivel.' },
    { code: 'srd51-conjuros', title: 'SRD 5.1 · Conjuros', hint: 'Los 319 conjuros del SRD.' }
  ];
  const root = () => document.getElementById('bookRoot');
  const camp = (c) => `/campaigns/${enc(c)}/books`;

  // Un solo punto para errores: lo que falla se avisa y no se simula nada
  const run = async (btn, fn) => {
    if (btn) btn.disabled = true;
    try { await fn(); } catch (e) { toast(e?.message || 'No se pudo completar.', 'error'); } finally { if (btn) btn.disabled = false; }
  };
  const on = (sel, ev, fn) => root().querySelectorAll(sel).forEach((el) => el.addEventListener(ev, (e) => { e.preventDefault(); run(el.matches('form') ? el.querySelector('[type=submit]') : el, () => fn(el)); }));
  const link = (url, text) => (url && /^https:\/\//i.test(url) ? `<a class="camp-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>` : '');
  const meta = (b) => `<p class="camp-hint">De ${esc(b.author || '—')} · ${b.sections ?? b.chapters?.length ?? 0} capítulos${b.creatures != null ? ` · ${b.creatures} monstruos` : ''}${b.status === 'WITHDRAWN' ? ' · <strong>Retirado por la administración</strong>' : ''}</p>`;

  // ───────── Piezas de la biblioteca y del libro ─────────
  const KIND_ORDER = ['raza', 'subraza', 'clase', 'subclase', 'rasgo', 'dote', 'conjuro', 'objeto'];
  const https = (u) => u && /^https:\/\//i.test(u);
  const hue = (t) => [...String(t)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);
  /** Portada: la imagen del libro o una tapa dibujada con su título */
  const cover = (b, cls = '') => (https(b.coverUrl)
    ? `<img class="bk-cover ${cls}" src="${esc(b.coverUrl)}" alt="Portada de ${esc(b.title)}" referrerpolicy="no-referrer" loading="lazy">`
    : `<span class="bk-cover bk-cover--drawn ${cls}" style="--h:${hue(b.title)}" aria-hidden="true"><b>${esc(b.title)}</b></span>`);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const when = (d) => (d ? new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const PLAIN = (t) => String(t || '').replace(/[#*_`>|\[\]]/g, '').trim();

  /** «Contenido»: cuánto trae el libro de cada cosa, con algunos nombres */
  function contents(b) {
    const top = (b.entries || []).filter((e) => !e.data?.owner);
    const rows = [['capitulos', 'Capítulos', b.chapters.map((c) => c.title)], ...KIND_ORDER.map((k) => [k, window.BookEntries.PLURAL[k], top.filter((e) => e.kind === k).map((e) => e.name)]),
      ['criaturas', 'Monstruos', (b.creatureList || []).map((c) => c.name)]].filter((r) => r[2].length);
    if (!rows.length) return '';
    return `<ul class="bk-contents">${rows.map(([id, label, names]) => `<li><button type="button" data-go="${id}"><strong>${names.length} ${esc(label)}</strong><span>${esc(names.slice(0, 3).join(', '))}${names.length > 3 ? ` y ${names.length - 3} más` : ''}</span></button></li>`).join('')}</ul>`;
  }

  const hero = (b, actions = '') => `<header class="bk-hero">${cover(b, 'bk-cover--big')}
    <div class="bk-hero__text"><h2 class="camp-h2">${esc(b.title)}</h2>
      <p class="bk-meta">De ${esc(b.author || '—')}${b.updatedAt ? ` · Actualizado el ${when(b.updatedAt)}` : ''}${b.status === 'WITHDRAWN' ? ' · <strong>Retirado por la administración</strong>' : ''}</p>
      ${b.description ? `<div class="lib-chapter__body md">${MD(b.description)}</div>` : ''}${link(b.refUrl, 'Enlace de consulta')}
      ${actions ? `<div class="lib-row">${actions}</div>` : ''}</div></header>`;

  /** Menú de secciones; todas quedan en la página y solo se muestra una (lo escrito no se pierde al cambiar) */
  let section = 'resumen';
  const shell = (tabs, panels) => `<div class="bk-shell"><nav class="bk-nav" aria-label="Secciones del libro">${tabs.map(([id, label, n]) => `<button type="button" data-go="${id}">${esc(label)}${n == null ? '' : `<span>${n}</span>`}</button>`).join('')}</nav>
    <div class="bk-panels">${panels.map(([id, html]) => `<div class="bk-panel" data-panel="${id}">${html}</div>`).join('')}</div></div>`;
  function show(id) {
    const has = (x) => root().querySelector(`[data-panel="${x}"]`);
    section = has(id) ? id : 'resumen';
    root().querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== section; });
    root().querySelectorAll('.bk-nav [data-go]').forEach((b) => b.setAttribute('aria-current', b.dataset.go === section ? 'page' : 'false'));
  }
  const bindNav = () => { root().querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => show(b.dataset.go))); show(section); };

  /** Datos del libro (crear o editar) en una ventana */
  function bookForm(b, save) {
    const d = document.createElement('dialog');
    d.className = 'le-dlg le-dlg--form';
    d.innerHTML = `<form class="le-form"><div class="le-dlg__head"><h3>${b ? 'Editar datos del libro' : 'Nuevo libro'}</h3><button type="button" class="le-x" data-x aria-label="Cerrar">✕</button></div>
      <div class="le-dlg__body">
        <label class="le-f">Título<input name="title" required minlength="2" maxlength="120" value="${esc(b?.title || '')}"></label>
        <label class="le-f">Descripción<textarea name="description" rows="5" maxlength="2000" placeholder="De qué trata. Admite Markdown.">${esc(b?.description || '')}</textarea></label>
        <label class="le-f">Portada (enlace https a una imagen, opcional)<input name="coverUrl" type="url" value="${esc(b?.coverUrl || '')}"></label>
        <label class="le-f">Enlace de consulta (https, opcional; no se importa nada)<input name="refUrl" type="url" value="${esc(b?.refUrl || '')}"></label>
        <p class="le-err" data-err role="alert"></p></div>
      <div class="le-dlg__foot"><button type="button" class="camp-btn camp-btn--ghost" data-x>Cancelar</button><button type="submit" class="btn-primary">${b ? 'Guardar' : 'Crear libro'}</button></div></form>`;
    document.body.appendChild(d);
    const close = () => { d.close(); d.remove(); };
    d.querySelectorAll('[data-x]').forEach((x) => x.addEventListener('click', close));
    d.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    d.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.submitter; if (btn) btn.disabled = true;
      try { await save(Object.fromEntries(new FormData(e.target))); close(); }
      catch (x) { d.querySelector('[data-err]').textContent = x?.message || 'No se pudo guardar.'; if (btn) btn.disabled = false; }
    });
    d.showModal();
    d.querySelector('[name=title]').focus();
  }
  const dmCampaigns = async () => (await apiClient.get('/campaigns')).campaigns.filter((c) => c.isDm || ['DM', 'CO_DM'].includes(c.membership?.role));
  const campaignForm = (list) => (list.length ? `<form class="lib-row" data-addto><label for="libCamp">Sumar a la campaña</label><select id="libCamp" name="c">${list.map((c) => `<option value="${esc(c.shortId || c.id)}">${esc(c.name)}</option>`).join('')}</select><button type="submit" class="btn-primary">Sumar</button></form>` : '<p class="camp-hint">No dirigís ninguna campaña donde sumarlo.</p>');
  const bindAdd = (payload) => on('[data-addto]', 'submit', async (f) => { const c = f.elements.c.value; await apiClient.post(camp(c), payload); location.href = `libros.html?campana=${enc(c)}`; });
  // ───────── Monstruos del libro ─────────
  function sheetDialog(title, body) {
    const d = document.createElement('dialog');
    d.className = 'mesa-dlg mesa-dlg--wide';
    d.innerHTML = `<div class="mesa-dlg__head"><h2>${esc(title)}</h2><button type="button" class="mesa-dlg__x" data-close aria-label="Cerrar">✕</button></div><div class="mesa-dlg__body">${body}</div>`;
    document.body.appendChild(d);
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    d.addEventListener('close', () => d.remove());
    d.showModal();
    return d;
  }
  /** Filas de monstruos; con edit se pueden cambiar y quitar */
  const monsterRows = (list, edit) => `<ul class="bk-rows">${list.map((c) => `<li><span><strong>${esc(c.name)}</strong> · VD ${esc(c.cr)}</span><span class="bk-rows__acts">
    ${c.data ? `<button type="button" class="camp-btn camp-btn--ghost" data-sheet="${esc(c.id)}">Ver ficha</button>` : ''}
    ${edit ? `<button type="button" class="camp-btn camp-btn--ghost" data-mon="${esc(c.id)}">Editar</button><button type="button" class="camp-btn camp-btn--ghost" data-rm="${esc(c.id)}">Quitar</button>` : ''}</span></li>`).join('') || '<li class="camp-empty">Sin monstruos.</li>'}</ul>`;
  const bindSheets = (list) => on('[data-sheet]', 'click', (el) => { const c = list.find((x) => x.id === el.dataset.sheet); sheetDialog(c.name, window.CreatureSheet.html(c)); });
  /** Crear (sin c) o editar un monstruo del libro */
  function monsterForm(base, c, done) {
    const CS = window.CreatureSheet;
    const d = sheetDialog(c ? `Editar ${c.name}` : 'Nuevo monstruo', `<form class="cre-form" novalidate>${CS.editorHtml(c?.data || {})}
      <p class="res__err" data-err role="alert"></p>
      <div class="crl__actions crl__actions--sticky"><button type="button" class="camp-btn camp-btn--ghost" data-close>Cancelar</button><button type="submit" class="btn-primary">Guardar</button></div></form>`);
    const f = d.querySelector('form');
    const err = f.querySelector('[data-err]');
    CS.bindEditor(f);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = CS.readEditor(f);
      if (data.name.length < 2) { err.textContent = 'El monstruo necesita un nombre.'; return; }
      const btn = f.querySelector('[type=submit]');
      btn.disabled = true;
      try {
        if (c) await apiClient.put(`${base}/creatures/${enc(c.id)}`, { data });
        else await apiClient.post(`${base}/creatures`, { data });
        toast(c ? 'Monstruo guardado.' : 'Monstruo creado.');
        d.close();
        await done();
      } catch (ex) { err.textContent = ex?.message || 'No se pudo guardar.'; btn.disabled = false; }
    });
  }

  const chapterText = (b) => b.chapters.map((c) => `<section class="bk-chapter"><h3 class="camp-h3">${esc(c.title)}</h3><div class="lib-chapter__body md">${MD(c.body)}</div></section>`).join('') || '<p class="camp-empty">Sin capítulos todavía.</p>';

  async function mine() {
    const { books, can, saved = [] } = await apiClient.books();
    const card = (b) => `<a class="bk-card" href="libros.html?libro=${enc(b.id)}" data-title="${esc(b.title.toLowerCase())}">${cover(b)}
      <span class="bk-card__text"><strong>${esc(b.title)}</strong>
        <span class="bk-card__desc">${esc(PLAIN(b.description) || 'Sin descripción.')}</span>
        <span class="bk-meta">${plural(b.sections, 'capítulo', 'capítulos')} · ${plural(b.entries, 'entrada', 'entradas')} · ${plural(b.creatures, 'monstruo', 'monstruos')}</span>
        <span class="bk-meta">${b.status === 'WITHDRAWN' ? 'Retirado' : b.shareCode ? 'Compartido por enlace' : 'Privado'} · ${when(b.updatedAt)}</span></span></a>`;
    root().innerHTML = `<div class="lib">
      <div class="bk-toolbar"><h2 class="camp-h2">Mis libros</h2>
        <input type="search" data-search placeholder="Buscar por nombre" aria-label="Buscar libro">
        <select data-sort aria-label="Ordenar"><option value="recent">Más recientes</option><option value="name">Por nombre</option></select>
        ${can.contentTools ? '<button type="button" class="btn-primary" data-create>+ Nuevo libro</button>' : ''}</div>
      ${can.contentTools ? '' : '<p class="camp-note">Crear libros requiere el rol DM CRIPTA AVANZADO. Podés sumar a tus campañas los que te compartan por enlace.</p>'}
      <form class="lib-row bk-addlink" data-addlink><label for="libAdd">Añadir un libro con su enlace</label><input id="libAdd" name="l" required placeholder="Pegá el enlace que te compartieron"><button type="submit" class="camp-btn">Añadir libro</button></form>
      <div class="bk-list">${books.map(card).join('')}</div>
      <p class="camp-empty" data-none ${books.length ? 'hidden' : ''}>${books.length ? 'Ningún libro coincide.' : 'Todavía no armaste ningún libro.'}</p>
      ${saved.length ? `<h2 class="camp-h2">Añadidos</h2><div class="bk-list">${saved.map((b) => `<a class="bk-card" href="libros.html?guardado=${enc(b.id)}">${cover(b)}
        <span class="bk-card__text"><strong>${esc(b.title)}</strong><span class="bk-card__desc">${esc(PLAIN(b.description) || 'Sin descripción.')}</span>
          <span class="bk-meta">De ${esc(b.author || '—')} · ${plural(b.entries, 'entrada', 'entradas')}</span></span></a>`).join('')}</div>` : ''}</div>`;
    on('[data-addlink]', 'submit', (f) => {
      const v = f.elements.l.value.trim();
      const code = v.includes('compartir=') ? v.split('compartir=')[1].split('&')[0] : v;
      location.href = `libros.html?compartir=${encodeURIComponent(decodeURIComponent(code))}`;
    });
    const list = root().querySelector('.bk-list');
    root().querySelector('[data-search]').addEventListener('input', (e) => {
      const q2 = e.target.value.trim().toLowerCase();
      let seen = 0;
      list.querySelectorAll('.bk-card').forEach((c) => { c.hidden = !c.dataset.title.includes(q2); if (!c.hidden) seen++; });
      root().querySelector('[data-none]').hidden = seen > 0;
    });
    root().querySelector('[data-sort]').addEventListener('change', (e) => {
      const rows = [...books].sort((x, y) => (e.target.value === 'name' ? x.title.localeCompare(y.title, 'es') : new Date(y.updatedAt) - new Date(x.updatedAt)));
      rows.forEach((b) => list.appendChild(list.querySelector(`[href="libros.html?libro=${enc(b.id)}"]`)));
    });
    root().querySelector('[data-create]')?.addEventListener('click', () => bookForm(null, async (data) => {
      const r = await apiClient.post('/books', data);
      location.href = `libros.html?libro=${enc(r.id)}`;
    }));
  }

  async function editor(id) {
    const [b, lib, camps] = await Promise.all([apiClient.book(id), apiClient.books(), dmCampaigns()]);
    const edit = lib.can.contentTools;
    const share = b.shareCode ? `${location.origin}${location.pathname}?compartir=${enc(b.shareCode)}` : '';
    const top = (b.entries || []).filter((e) => !e.data?.owner);
    const count = (k) => top.filter((e) => e.kind === k).length;
    const chapter = (s = { title: '', body: '' }, open = false) => `<details class="bk-edit" data-chapter ${open ? 'open' : ''}>
      <summary><span data-name>${esc(s.title || 'Capítulo sin título')}</span>
        <span class="bk-edit__tools"><button type="button" data-peek aria-label="Vista previa del capítulo">👁</button><button type="button" data-move="-1" aria-label="Subir">↑</button><button type="button" data-move="1" aria-label="Bajar">↓</button><button type="button" data-drop aria-label="Quitar capítulo">✕</button></span></summary>
      <label class="le-f">Título<input data-t maxlength="120" value="${esc(s.title)}"></label>
      <label class="le-f">Texto<textarea data-b rows="12" maxlength="20000" placeholder="Admite Markdown: ## subtítulos, **negrita**, listas, tablas…">${esc(s.body)}</textarea></label></details>`;
    const kinds = KIND_ORDER.filter((k) => edit || count(k));
    const tabs = [['resumen', 'Resumen'], ['capitulos', 'Capítulos', b.chapters.length], ...kinds.map((k) => [k, window.BookEntries.PLURAL[k], count(k)]), ['criaturas', 'Monstruos', b.creatureList.length], ['compartir', 'Compartir y usar'], ...(edit ? [['importar', 'Importar con código']] : [])];
    const panels = [
      ['resumen', `<h3 class="camp-h3">Contenido</h3>${contents(b) || `<p class="camp-empty">El libro está vacío. ${edit ? 'Elegí una sección del menú para empezar.' : ''}</p>`}`],
      ['capitulos', edit ? `<div class="le-head"><div><h3 class="camp-h3">Capítulos</h3><p class="camp-hint">El texto del libro: introducción, ambientación, reglas de la casa. Guardá al terminar.</p></div>
          <div class="le-new"><button type="button" class="camp-btn" data-more>+ Agregar capítulo</button><button type="button" class="btn-primary" data-savech>Guardar capítulos</button></div></div>
        <div class="bk-chapters" data-chapters>${b.chapters.map((c) => chapter(c)).join('')}</div>` : chapterText(b)],
      ...kinds.map((k) => [k, `<div data-entries="${k}"></div>`]),
      ['criaturas', `<div class="le-head"><div><h3 class="camp-h3">Monstruos</h3><p class="camp-hint">Creá el tuyo desde cero o copiá uno del bestiario y cambialo.</p></div>
          ${edit ? '<div class="le-new"><button type="button" class="btn-primary" data-newmon>+ Nuevo monstruo</button></div>' : ''}</div>
        ${monsterRows(b.creatureList, edit)}
        ${edit ? `<form class="lib-row" data-creature><label for="libCre">Copiar del bestiario</label><select id="libCre" name="ref">${lib.creatureOptions.map((c) => `<option value="${esc(c.ref)}">${esc(c.name)} · VD ${esc(c.cr)}${c.mine ? ' (tuya)' : ''}</option>`).join('')}</select><button type="submit" class="btn-primary">Copiar al libro</button></form>
        <p class="camp-hint">Las marcadas "(tuya)" son fichas tuyas de otras campañas.</p>` : ''}`],
      ['compartir', `<h3 class="camp-h3">Compartir y usar</h3>
        ${share ? `<label for="libShare">Enlace para compartir</label><input id="libShare" readonly value="${esc(share)}">` : '<p class="camp-hint">Es privado: no tiene enlace.</p>'}
        <div class="lib-row">${b.status === 'ACTIVE' ? `<button type="button" class="camp-btn" data-share>${share ? 'Cambiar enlace' : 'Crear enlace'}</button>` : ''}${share ? '<button type="button" class="camp-btn" data-copy>Copiar</button><button type="button" class="camp-btn camp-btn--ghost" data-unshare>Revocar</button>' : ''}</div>
        ${b.status === 'ACTIVE' ? campaignForm(camps) : ''}
        <p><button type="button" class="camp-btn camp-btn--ghost" data-delete>Borrar libro</button></p>`],
      ...(edit ? [['importar', `<h3 class="camp-h3">Importar con código</h3>
        <p class="camp-hint">Para armar mucho contenido de una: pasale a una IA la <a class="camp-link" href="libros-ia.html" target="_blank">página de instrucciones</a>, pedile lo que querés y pegá acá el código que te devuelva. Lo que ya existe con el mismo nombre no se duplica.</p>
        <div class="lib-row"><button type="button" class="camp-btn" data-aicopy>Copiar instrucciones para la IA</button></div>
        <form class="bk-import" data-import><label class="le-f">Código<textarea name="code" rows="14" required spellcheck="false" placeholder='{ "formato": "cripta20-libro", "entradas": [ … ] }'></textarea></label>
        <div class="lib-row"><button type="button" class="camp-btn" data-check>Ver qué trae</button><button type="submit" class="btn-primary">Importar al libro</button></div></form><div data-import-preview></div><p class="le-err" data-import-msg role="alert"></p>`]] : [])
    ];
    root().innerHTML = `<div class="lib">
      <p><a class="camp-link" href="libros.html">← Mis libros</a></p>
      ${hero(b, `${b.status === 'ACTIVE' ? '<button type="button" class="btn-primary" data-quickshare>Compartir enlace</button>' : ''}${edit ? '<button type="button" class="camp-btn" data-meta>Editar datos</button>' : ''}`)}
      ${b.statusNote && b.status === 'WITHDRAWN' ? `<p class="camp-note">Motivo del retiro: ${esc(b.statusNote)}</p>` : ''}
      ${shell(tabs, panels)}</div>`;
    const base = `/books/${enc(id)}`;
    const done = async (msg) => { toast(msg); await editor(id); };
    // Al redibujar una sección de contenido no se pierden capítulos sin guardar: se guardan antes
    let dirty = false;
    const sections = () => [...root().querySelectorAll('[data-chapter]')].map((el) => ({ title: el.querySelector('[data-t]').value, body: el.querySelector('[data-b]').value }));
    const redo = async () => { if (dirty) await apiClient.put(`${base}/sections`, { sections: sections() }); await editor(id); };
    root().querySelectorAll('[data-entries]').forEach((host) => {
      const k = host.dataset.entries;
      if (edit) window.BookEntries.editor(host, b, redo, k);
      else window.BookEntries.reading(host, b, null, k);
    });
    bindNav();
    const bindChapter = (el) => {
      el.addEventListener('input', (e) => { dirty = true; if (e.target.matches('[data-t]')) el.querySelector('[data-name]').textContent = e.target.value || 'Capítulo sin título'; });
      el.querySelector('[data-peek]').addEventListener('click', (e) => {
        e.preventDefault();
        window.BookEntries.show(el.querySelector('[data-t]').value || 'Capítulo sin título', `<div class="lib-chapter__body md">${MD(el.querySelector('[data-b]').value) || '<p>Sin texto.</p>'}</div>`);
      });
      el.querySelector('[data-drop]').addEventListener('click', (e) => { e.preventDefault(); dirty = true; el.remove(); });
      el.querySelectorAll('[data-move]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.preventDefault();
        const other = btn.dataset.move === '-1' ? el.previousElementSibling : el.nextElementSibling;
        if (!other) return;
        dirty = true;
        if (btn.dataset.move === '-1') other.before(el); else other.after(el);
      }));
    };
    root().querySelectorAll('[data-chapter]').forEach(bindChapter);
    on('[data-aicopy]', 'click', async () => {
      const page = new DOMParser().parseFromString(await (await fetch('libros-ia.html')).text(), 'text/html');
      await navigator.clipboard.writeText(page.querySelector('[data-ai]').textContent.trim());
      toast('Instrucciones copiadas. Pegalas en tu IA y contale qué libro querés.');
    });
    const readCode = () => {
      const raw = root().querySelector('[data-import] textarea').value;
      return JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
    };
    // Revisión antes de guardar: qué entradas y capítulos trae el código, con su texto
    root().querySelector('[data-check]')?.addEventListener('click', () => {
      const box = root().querySelector('[data-import-preview]'), msg = root().querySelector('[data-import-msg]');
      msg.textContent = ''; box.innerHTML = '';
      let data;
      try { data = readCode(); } catch (e) { msg.textContent = `El código no se puede leer: ${e.message}`; return; }
      const line = (label, name, text) => `<details class="bk-edit"><summary><span>${esc(label)} · ${esc(name || 'sin nombre')}</span></summary>${text}</details>`;
      const plain = (v) => (Array.isArray(v) ? v.map((i) => i?.nombre || plain(i)).join(', ') : v && typeof v === 'object' ? Object.entries(v).map(([k, x]) => `${k} ${plain(x)}`).join(', ') : v);
      const fields = (x) => Object.entries(x).filter(([k]) => !['tipo', 'nombre', 'descripcion', 'titulo', 'texto'].includes(k))
        .map(([k, v]) => `<p class="bk-meta"><strong>${esc(k)}:</strong> ${esc(plain(v))}</p>`).join('');
      box.innerHTML = [...(data.capitulos || []).map((c) => line('Capítulo', c.titulo, `<div class="md">${MD(c.texto || '')}</div>`)),
        ...(data.entradas || []).map((x) => line(x.tipo || '¿tipo?', x.nombre, `${fields(x)}<div class="md">${MD(x.descripcion || '')}</div>`))].join('') || '<p class="camp-empty">El código no trae nada.</p>';
    });
    root().querySelector('[data-import]')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const f = ev.target, msg = root().querySelector('[data-import-msg]'), btn = f.querySelector('[type=submit]');
      msg.textContent = '';
      let data;
      // Las IAs suelen envolver el código en ``` y agregar texto alrededor: se toma desde la primera llave hasta la última
      try { data = readCode(); } catch (e) { msg.textContent = `El código no se puede leer: ${e.message}`; return; }
      btn.disabled = true;
      try {
        const r = await apiClient.post(`${base}/import`, data);
        toast(`Importado: ${plural(r.entries, 'entrada', 'entradas')}, ${plural(r.monsters || 0, 'monstruo', 'monstruos')} y ${plural(r.chapters, 'capítulo', 'capítulos')}${r.skipped.length ? `. Ya estaban: ${r.skipped.join(', ')}` : ''}.`);
        section = 'resumen';
        await redo();
      } catch (e) { msg.textContent = e?.message || 'No se pudo importar.'; btn.disabled = false; }
    });
    on('[data-meta]', 'click', () => bookForm(b, async (data) => { await apiClient.request(base, { method: 'PATCH', body: JSON.stringify(data) }); toast('Datos guardados.'); await redo(); }));
    on('[data-more]', 'click', () => { const box = root().querySelector('[data-chapters]'); box.insertAdjacentHTML('beforeend', chapter(undefined, true)); bindChapter(box.lastElementChild); box.lastElementChild.querySelector('[data-t]').focus(); });
    on('[data-savech]', 'click', async () => { await apiClient.put(`${base}/sections`, { sections: sections() }); await done('Capítulos guardados.'); });
    on('[data-creature]', 'submit', async (f) => { await apiClient.post(`${base}/creatures`, { ref: f.elements.ref.value }); toast('Monstruo copiado al libro.'); await redo(); });
    bindSheets(b.creatureList);
    on('[data-newmon]', 'click', () => monsterForm(base, null, redo));
    on('[data-mon]', 'click', (el) => monsterForm(base, b.creatureList.find((c) => c.id === el.dataset.mon), redo));
    on('[data-rm]', 'click', async (el) => { if (!(await confirm({ title: 'Quitar el monstruo del libro', confirmLabel: 'Quitar', danger: true })).ok) return; await apiClient.delete(`${base}/creatures/${enc(el.dataset.rm)}`); toast('Monstruo quitado.'); await redo(); });
    on('[data-share]', 'click', async () => { await apiClient.post(`${base}/share`, {}); toast('Enlace listo.'); await redo(); });
    on('[data-unshare]', 'click', async () => { await apiClient.delete(`${base}/share`); toast('Enlace revocado.'); await redo(); });
    on('[data-quickshare]', 'click', async () => {
      const code = b.shareCode || (await apiClient.post(`${base}/share`, {})).shareCode;
      const url = `${location.origin}${location.pathname}?compartir=${enc(code)}`;
      try { await navigator.clipboard.writeText(url); toast('Enlace copiado. Pasáselo a quien quieras.'); } catch (e) { toast('Enlace listo: copialo desde «Compartir y usar».'); }
      section = 'compartir';
      await redo();
    });
    on('[data-copy]', 'click', async () => { await navigator.clipboard.writeText(share); toast('Enlace copiado.'); });
    on('[data-delete]', 'click', async () => { if (!(await confirm({ title: `Borrar «${b.title}»`, body: 'Se quita de todas las campañas.', confirmLabel: 'Borrar', danger: true })).ok) return; await apiClient.delete(base); location.href = 'libros.html'; });
    bindAdd({ bookId: id });
  }

  /** Un libro de otra persona, completo y de solo lectura (desde su enlace o desde «Añadidos») */
  function reader(b, actions, extra) {
    const top = (b.entries || []).filter((e) => !e.data?.owner);
    const kinds = KIND_ORDER.filter((k) => top.some((e) => e.kind === k));
    const mons = b.creatureList || [];
    root().innerHTML = `<div class="lib"><p><a class="camp-link" href="libros.html">← Mis libros</a></p>${hero(b, actions)}${extra}
      ${shell([['resumen', 'Resumen'], ['capitulos', 'Capítulos', b.chapters.length], ...kinds.map((k) => [k, window.BookEntries.PLURAL[k], top.filter((e) => e.kind === k).length]), ...(mons.length ? [['criaturas', 'Monstruos', mons.length]] : [])],
        [['resumen', `<h3 class="camp-h3">Contenido</h3>${contents(b) || '<p class="camp-empty">El libro está vacío.</p>'}`], ['capitulos', chapterText(b)], ...kinds.map((k) => [k, `<div data-entries="${k}"></div>`]), ...(mons.length ? [['criaturas', `<h3 class="camp-h3">Monstruos</h3>${monsterRows(mons)}`]] : [])])}</div>`;
    bindSheets(mons);
    root().querySelectorAll('[data-entries]').forEach((host) => window.BookEntries.reading(host, b, null, host.dataset.entries));
    bindNav();
  }

  async function shared(code) {
    const [b, camps] = await Promise.all([apiClient.sharedBook(code), dmCampaigns()]);
    const actions = b.mine ? `<a class="btn-primary" href="libros.html?libro=${enc(b.id)}">Es tu libro: editarlo</a>`
      : b.saved ? `<a class="btn-primary" href="libros.html?guardado=${enc(b.id)}">Ya está en tus libros</a>` : '<button type="button" class="btn-primary" data-save>Añadir a mis libros</button>';
    reader(b, actions, camps.length ? campaignForm(camps) : '');
    bindAdd({ code });
    on('[data-save]', 'click', async () => {
      const r = await apiClient.post(`/books/shared/${enc(code)}/save`, {});
      toast('Añadido a tus libros.');
      location.href = `libros.html?guardado=${enc(r.id)}`;
    });
  }

  async function saved(id) {
    const [b, camps] = await Promise.all([apiClient.get(`/books/saved/${enc(id)}`), dmCampaigns()]);
    reader(b, '<button type="button" class="camp-btn camp-btn--ghost" data-unsave>Quitar de mis libros</button>', camps.length ? campaignForm(camps) : '');
    bindAdd({ bookId: id });
    on('[data-unsave]', 'click', async () => { await apiClient.delete(`/books/saved/${enc(id)}`); location.href = 'libros.html'; });
  }

  async function campaign(c, open) {
    const d = await apiClient.get(camp(c));
    if (open) {
      const b = await apiClient.get(`${camp(c)}/${enc(open)}`);
      const top = (b.entries || []).filter((e) => !e.data?.owner);
      const kinds = KIND_ORDER.filter((k) => top.some((e) => e.kind === k));
      root().innerHTML = `<div class="lib"><p><a class="camp-link" href="libros.html?campana=${enc(c)}">← Libros de la campaña</a></p>${hero(b)}
        ${shell([['resumen', 'Resumen'], ['capitulos', 'Capítulos', b.chapters.length], ...kinds.map((k) => [k, window.BookEntries.PLURAL[k], top.filter((e) => e.kind === k).length]), ...(b.creatureList?.length ? [['criaturas', 'Monstruos', b.creatureList.length]] : [])],
          [['resumen', `<h3 class="camp-h3">Contenido</h3>${contents(b) || '<p class="camp-empty">El libro está vacío.</p>'}`], ['capitulos', chapterText(b)], ...kinds.map((k) => [k, `<div data-entries="${k}"></div>`]),
            ...(b.creatureList?.length ? [['criaturas', `<h3 class="camp-h3">Monstruos</h3>${monsterRows(b.creatureList)}`]] : [])])}</div>`;
      root().querySelectorAll('[data-entries]').forEach((host) => window.BookEntries.reading(host, b, { isDm: d.isDm, ref: c }, host.dataset.entries));
      bindSheets(b.creatureList || []);
      bindNav();
      return;
    }
    const own = d.isDm ? (await apiClient.books()).books.filter((b) => b.status === 'ACTIVE' && !d.books.some((x) => x.id === b.id)) : [];
    root().innerHTML = `<div class="lib"><p><a class="camp-link" href="campanas.html">← Campañas</a> · <a class="camp-link" href="libros.html">Mis libros</a></p>
      <h2 class="camp-h2">Libros de ${esc(d.campaign)}</h2>
      ${d.books.map((b) => `<article class="adm-review"><h3><a class="camp-link" href="libros.html?campana=${enc(c)}&ver=${enc(b.id)}">${esc(b.title)}</a></h3>${meta(b)}
        ${d.isDm ? `<div class="lib-row"><button type="button" class="camp-btn" data-vis="${esc(b.id)}" data-to="${!b.visibleToPlayers}">${b.visibleToPlayers ? 'Ocultar a jugadores' : 'Mostrar a jugadores'}</button><button type="button" class="camp-btn camp-btn--ghost" data-out="${esc(b.id)}">Sacar de la campaña</button></div>` : ''}</article>`).join('') || `<p class="camp-empty">${d.isDm ? 'Todavía no sumaste libros.' : 'El DM todavía no compartió libros.'}</p>`}
      ${own.length ? `<form class="lib-row" data-own><label for="libOwn">Sumar uno mío</label><select id="libOwn" name="b">${own.map((b) => `<option value="${esc(b.id)}">${esc(b.title)}</option>`).join('')}</select><button type="submit" class="btn-primary">Sumar</button></form>` : ''}
      ${d.isDm ? SRD.filter((x) => !d.books.some((b) => b.title === x.title)).map((x) => `<div class="lib-row"><button type="button" class="camp-btn" data-srd="${x.code}">Sumar «${esc(x.title)}»</button><span class="camp-hint">${esc(x.hint)}</span></div>`).join('') : ''}
      ${d.isDm ? '<form class="lib-row" data-code><label for="libCode">Sumar por enlace</label><input id="libCode" name="l" required placeholder="Pegá el enlace compartido"><button type="submit" class="camp-btn">Sumar</button></form>' : ''}</div>`;
    const redo = () => campaign(c);
    on('[data-vis]', 'click', async (el) => { await apiClient.request(`${camp(c)}/${enc(el.dataset.vis)}`, { method: 'PATCH', body: JSON.stringify({ visibleToPlayers: el.dataset.to === 'true' }) }); await redo(); });
    on('[data-out]', 'click', async (el) => { await apiClient.delete(`${camp(c)}/${enc(el.dataset.out)}`); await redo(); });
    on('[data-own]', 'submit', async (f) => { await apiClient.post(camp(c), { bookId: f.elements.b.value }); await redo(); });
    on('[data-srd]', 'click', async (el) => { el.disabled = true; await apiClient.post(camp(c), { code: el.dataset.srd }); await redo(); });
    on('[data-code]', 'submit', async (f) => { const v = f.elements.l.value.trim(); const code = v.includes('compartir=') ? decodeURIComponent(v.split('compartir=')[1].split('&')[0]) : v; await apiClient.post(camp(c), { code }); await redo(); });
  }

  async function init() {
    try {
      if (q.get('compartir')) await shared(q.get('compartir'));
      else if (q.get('guardado')) await saved(q.get('guardado'));
      else if (q.get('campana')) await campaign(q.get('campana'), q.get('ver'));
      else if (q.get('libro')) await editor(q.get('libro'));
      else await mine();
    } catch (e) {
      root().innerHTML = `<p class="camp-empty camp-empty--error" role="alert">${esc(e?.message || 'No se pudo cargar. ¿Iniciaste sesión?')}</p>`;
    }
  }
  document.addEventListener('DOMContentLoaded', init);
})();
