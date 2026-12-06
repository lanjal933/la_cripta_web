// pages/campanas.html?c=…&s=biblioteca (solo DM) — Etapa 5.
// Biblioteca de criaturas: buscar y filtrar (SRD 5.1, La Cripta y las propias), ver la ficha completa,
// crear desde cero, duplicar, editar, compartir con otras campañas y borrar. También las notas privadas del DM.
// El servidor valida todo y rechaza a quien no sea DM de la campaña.
(function () {
  const A = window.CampaignsApi;
  const { esc, toast, confirm } = window.CriptaUI;
  const CS = () => window.CreatureSheet;
  const errText = (e) => e?.message || 'Algo salió mal.';
  const ORIGIN = { campaign: 'De la campaña', shared: 'Compartida', global: 'Biblioteca Cripta20', srd: 'SRD 5.1', cripta: 'La Cripta' };
  const LABELS = { SRD_5_1: 'SRD 5.1', SRD_5_2_1: 'SRD 5.2.1', CRIPTA_ORIGINAL: 'Cripta20 Original', DM_CUSTOM: 'Personalizado por DM', EXTERNAL_AUTHORIZED: 'Fuente externa autorizada' };
  const labelTag = (l) => (l ? `<span class="adm-label adm-label--${esc(l.key)}">${esc(l.text)}</span>` : '');
  const ADV_NOTE = 'Crear, duplicar o editar criaturas, objetos y rasgos propios es del rol DM CRIPTA AVANZADO. Podés usar el bestiario en tus combates igual; si necesitás crear contenido, pedíselo a la administración de Cripta20.';

  function dialog(title, body) {
    const d = document.createElement('dialog');
    d.className = 'mesa-dlg mesa-dlg--wide';
    d.innerHTML = `<div class="mesa-dlg__head"><h2>${esc(title)}</h2><button type="button" class="mesa-dlg__x" data-close aria-label="Cerrar">✕</button></div><div class="mesa-dlg__body">${body}</div>`;
    document.body.appendChild(d);
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    d.addEventListener('close', () => d.remove());
    d.showModal();
    return d;
  }

  function render(box, ref) {
    const st = { items: [], filters: {}, seq: 0 };
    box.innerHTML = `
      <div class="crl">
        <div class="crl__head">
          <h2 class="camp-h2">Criaturas</h2>
          <button class="btn-primary" type="button" data-new hidden>Crear criatura</button>
        </div>
        <p class="camp-note">Bestiario del SRD 5.1, criaturas originales de La Cripta, la biblioteca global de Cripta20 y las que crees o dupliques. Para cambiar una del bestiario, duplicala: la copia es de esta campaña y la plantilla original no se toca. <a href="licencias.html">Fuentes y licencias</a> · <a class="camp-link" href="libros.html?campana=${encodeURIComponent(ref)}">Libros de la campaña</a>.</p>
        <p class="camp-note camp-note--warn" data-adv hidden>${esc(ADV_NOTE)}</p>
        <form class="crl__filters" role="search" aria-label="Filtrar criaturas">
          <label class="crl__q">Buscar<input name="q" type="search" maxlength="60" placeholder="Nombre o tipo…" autocomplete="off"></label>
          <label>Tipo<select name="type"><option value="">Todos</option>${CS().TYPES.map((t) => `<option>${esc(t)}</option>`).join('')}</select></label>
          <label>Tamaño<select name="size"><option value="">Todos</option>${CS().SIZES.map((t) => `<option>${esc(t)}</option>`).join('')}</select></label>
          <label>Entorno<select name="env"><option value="">Todos</option>${Object.entries(CS().ENVIRONMENTS).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label>
          <label>VD mín.<select name="crMin"><option value="">—</option>${CS().CRS.map((c) => `<option>${c}</option>`).join('')}</select></label>
          <label>VD máx.<select name="crMax"><option value="">—</option>${CS().CRS.map((c) => `<option>${c}</option>`).join('')}</select></label>
          <label>Origen<select name="origin"><option value="">Todos</option>${Object.entries(ORIGIN).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
          <label>Procedencia<select name="label"><option value="">Todas</option>${Object.entries(LABELS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
          <button class="camp-btn camp-btn--ghost" type="reset">Limpiar</button>
        </form>
        <p class="camp-hint" data-count aria-live="polite"></p>
        <ul class="crl__list" data-list></ul>
      </div>`;
    const $ = (s) => box.querySelector(s);
    const form = $('.crl__filters');
    let timer = null;

    async function load() {
      const my = ++st.seq;
      try {
        const r = await A.creatures(ref, st.filters);
        if (my !== st.seq) return;
        st.items = r.items;
        const adv = !!r.can?.createContent;
        $('[data-new]').hidden = !adv; $('[data-adv]').hidden = adv;
        $('[data-count]').textContent = `${r.items.length} de ${r.total} criaturas`;
        $('[data-list]').innerHTML = r.items.length ? r.items.map((m) => `
          <li class="crl__item">
            <button type="button" class="crl__open" data-open="${esc(m.ref)}">
              <span class="crl__cr" title="Valor de desafío">VD ${esc(m.cr)}</span>
              <span class="crl__name">${esc(m.name)}</span>
              <span class="crl__meta">${esc(m.type)} ${esc(m.size.toLowerCase())} · CA ${m.ac} · PG ${m.hp} · ${m.xp.toLocaleString('es-AR')} PX</span>
              <span class="crl__src crl__src--${m.origin}">${ORIGIN[m.origin]}${m.shared && m.origin === 'campaign' ? ' · compartida' : ''} ${labelTag(m.label)}</span>
            </button>
          </li>`).join('') : '<li class="camp-empty">Ninguna criatura coincide con los filtros.</li>';
      } catch (e) { $('[data-list]').innerHTML = `<li class="camp-empty camp-empty--error" role="alert">${esc(errText(e))}</li>`; }
    }

    async function openSheet(cref) {
      let full;
      try { full = await A.creature(ref, cref); } catch (e) { return toast(errText(e), 'error'); }
      const d = dialog(full.data.name, `
        ${CS().html(full)}
        <div class="crl__actions">
          ${full.can?.createContent ? '<button type="button" class="camp-btn" data-dup>Duplicar en la campaña</button>' : ''}
          ${full.editable && full.can?.createContent ? `
            <button type="button" class="camp-btn" data-edit>Editar</button>
            <button type="button" class="camp-btn camp-btn--ghost" data-versions>Historial</button>
            <label class="camp-switch"><input type="checkbox" data-share ${full.shared ? 'checked' : ''}><span>Compartir con mis otras campañas</span></label>
            <button type="button" class="camp-btn camp-btn--ghost" data-del>Borrar</button>` : full.origin === 'shared' ? `<span class="camp-hint">Compartida por ${esc(full.author || 'otro DM')}: duplicala para cambiarla acá.</span>` : ''}
        </div>
        <p class="res__err" data-err role="alert"></p>`);
      const err = d.querySelector('[data-err]');
      d.addEventListener('click', async (e) => {
        if (e.target.closest('[data-dup]')) {
          try { const r = await A.creatureDuplicate(ref, full.ref); toast('Criatura duplicada en la campaña.'); d.close(); await load(); openEditor(r.ref); } catch (ex) { err.textContent = errText(ex); }
        }
        if (e.target.closest('[data-edit]')) { d.close(); openEditor(full.ref); }
        if (e.target.closest('[data-versions]')) { d.close(); openVersions(full); }
        if (e.target.closest('[data-del]')) {
          const ok = await confirm({ title: 'Borrar criatura', body: `«${full.data.name}» deja de estar en la biblioteca. Las que ya están en un combate no cambian.`, confirmLabel: 'Borrar', danger: true });
          if (!ok.ok) return;
          try { await A.creatureDelete(ref, full.ref); toast('Criatura borrada.'); d.close(); await load(); } catch (ex) { err.textContent = errText(ex); }
        }
      });
      d.querySelector('[data-share]')?.addEventListener('change', async (e) => {
        try { await A.creatureUpdate(ref, full.ref, { shared: e.target.checked }); toast(e.target.checked ? 'Ahora la podés usar en tus otras campañas.' : 'Ya no se comparte.'); await load(); }
        catch (ex) { err.textContent = errText(ex); e.target.checked = !e.target.checked; }
      });
    }

    // Historial de cambios (Etapa 7): cada guardado es una versión y se puede volver a cualquiera
    async function openVersions(full) {
      const d = dialog(`Historial · ${full.data.name}`, '<ul class="camp-list" data-v><li class="camp-empty">Cargando…</li></ul>');
      const fmt = (x) => new Date(x).toLocaleString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
      try {
        const r = await A.creatureVersions(ref, full.ref);
        d.querySelector('[data-v]').innerHTML = r.versions.map((v) => `
          <li class="camp-row"><span>
            <strong>Versión ${v.version}${v.version === r.current ? ' <span class="camp-hint">(actual)</span>' : ''}</strong>
            <span class="camp-row__meta">${fmt(v.at)} · ${esc(v.by)} · VD ${esc(v.cr ?? '—')} · CA ${esc(v.ac ?? '—')} · PG ${esc(v.hp ?? '—')}</span>
            ${v.note ? `<span class="camp-row__meta">${esc(v.note)}</span>` : ''}
          </span>${v.version === r.current ? '' : `<span class="camp-row__actions"><button class="camp-btn camp-btn--ghost" type="button" data-restore="${v.version}">Volver a esta</button></span>`}</li>`).join('') || '<li class="camp-empty">Todavía no hay cambios guardados.</li>';
      } catch (e) { d.querySelector('[data-v]').innerHTML = `<li class="camp-empty camp-empty--error">${esc(errText(e))}</li>`; }
      d.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-restore]');
        if (!b) return;
        const ok = await confirm({ title: `Volver a la versión ${b.dataset.restore}`, body: 'Se guarda como una versión nueva: no se pierde nada del historial. Las criaturas que ya están en un combate no cambian.', confirmLabel: 'Restaurar' });
        if (!ok.ok) return;
        b.disabled = true;
        try { await A.creatureRestore(ref, full.ref, b.dataset.restore); toast('Versión restaurada.'); d.close(); await load(); openSheet(full.ref); } catch (ex) { toast(errText(ex), 'error'); b.disabled = false; }
      });
    }

    async function openEditor(cref) {
      let full = null;
      if (cref) { try { full = await A.creature(ref, cref); } catch (e) { return toast(errText(e), 'error'); } }
      const d = dialog(full ? `Editar ${full.data.name}` : 'Nueva criatura', `
        <form class="cre-form" novalidate>
          ${CS().editorHtml(full?.data || {})}
          <p class="res__err" data-err role="alert"></p>
          <div class="crl__actions crl__actions--sticky">
            <button type="button" class="camp-btn camp-btn--ghost" data-close>Cancelar</button>
            <button class="btn-primary" type="submit">Guardar</button>
          </div>
        </form>`);
      const f = d.querySelector('form');
      CS().bindEditor(f);
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = e.submitter;
        const data = CS().readEditor(f);
        if (data.name.length < 2) { d.querySelector('[data-err]').textContent = 'La criatura necesita un nombre.'; return; }
        btn.disabled = true;
        try {
          if (full) await A.creatureUpdate(ref, full.ref, { data });
          else await A.creatureCreate(ref, { data });
          toast(full ? 'Criatura actualizada.' : 'Criatura creada.');
          d.close(); await load();
        } catch (ex) { d.querySelector('[data-err]').textContent = errText(ex); btn.disabled = false; }
      });
    }

    box.addEventListener('click', (e) => {
      const o = e.target.closest('[data-open]');
      if (o) return openSheet(o.dataset.open);
      if (e.target.closest('[data-new]')) return openEditor(null);
    });
    const apply = () => { st.filters = Object.fromEntries(new FormData(form)); load(); };
    form.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(apply, 200); });
    form.addEventListener('submit', (e) => e.preventDefault());
    form.addEventListener('reset', () => setTimeout(apply, 0));
    load();
  }

  // ─────────────── Notas privadas del DM ───────────────

  function renderNotes(box, ref) {
    const when = (d) => new Date(d).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    let notes = [];
    async function load() {
      try { notes = await A.dmNotes(ref); } catch (e) { box.innerHTML = `<p class="camp-empty camp-empty--error">${esc(errText(e))}</p>`; return; }
      box.innerHTML = `
        <h2 class="camp-h2">Notas del DM <button class="camp-btn camp-btn--ghost" type="button" data-note-new>Nueva nota</button></h2>
        <p class="camp-note">Solo las ven el DM y los co-DM de la campaña.</p>
        ${notes.length ? `<ul class="dmn">${notes.map((n) => `
          <li class="dmn__item ${n.pinned ? 'is-pinned' : ''}">
            <div class="dmn__head"><strong>${n.pinned ? '📌 ' : ''}${esc(n.title)}</strong><span class="camp-hint">${esc(n.author || '')} · ${when(n.updatedAt)}</span></div>
            <div class="dmn__body">${esc(n.body)}</div>
            <p class="dmn__actions">
              <button class="camp-btn camp-btn--ghost" type="button" data-note-pin="${n.id}">${n.pinned ? 'Desfijar' : 'Fijar'}</button>
              <button class="camp-btn camp-btn--ghost" type="button" data-note-edit="${n.id}">Editar</button>
              <button class="camp-btn camp-btn--ghost" type="button" data-note-del="${n.id}">Borrar</button>
            </p>
          </li>`).join('')}</ul>` : '<p class="camp-note">Todavía no hay notas.</p>'}`;
    }
    function edit(n) {
      const d = dialog(n ? 'Editar nota' : 'Nueva nota', `
        <form class="dia-form">
          <label>Título<input name="title" required minlength="2" maxlength="120" value="${esc(n?.title || '')}"></label>
          <label>Contenido<textarea name="body" rows="8" required maxlength="10000">${esc(n?.body || '')}</textarea></label>
          <label class="camp-switch"><input type="checkbox" name="pinned" ${n?.pinned ? 'checked' : ''}><span>Fijar arriba</span></label>
          <p class="res__err" data-err role="alert"></p>
          <div class="dia-form__actions"><button class="camp-btn camp-btn--ghost" type="button" data-close>Cancelar</button><button class="btn-primary">Guardar</button></div>
        </form>`);
      d.querySelector('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const data = { title: f.get('title'), body: f.get('body'), pinned: f.get('pinned') === 'on' };
        e.submitter.disabled = true;
        try { if (n) await A.dmNoteUpdate(ref, n.id, data); else await A.dmNoteCreate(ref, data); d.close(); toast('Nota guardada.'); await load(); }
        catch (ex) { d.querySelector('[data-err]').textContent = errText(ex); e.submitter.disabled = false; }
      });
    }
    box.addEventListener('click', async (e) => {
      const by = (k) => notes.find((x) => x.id === e.target.closest(`[data-note-${k}]`)?.dataset[`note${k[0].toUpperCase()}${k.slice(1)}`]);
      if (e.target.closest('[data-note-new]')) return edit(null);
      if (e.target.closest('[data-note-edit]')) return edit(by('edit'));
      if (e.target.closest('[data-note-pin]')) { const n = by('pin'); try { await A.dmNoteUpdate(ref, n.id, { pinned: !n.pinned }); await load(); } catch (ex) { toast(errText(ex), 'error'); } return; }
      if (e.target.closest('[data-note-del]')) {
        const n = by('del');
        const ok = await confirm({ title: 'Borrar nota', body: `«${n.title}» se borra de tus notas.`, confirmLabel: 'Borrar', danger: true });
        if (!ok.ok) return;
        try { await A.dmNoteDelete(ref, n.id); toast('Nota borrada.'); await load(); } catch (ex) { toast(errText(ex), 'error'); }
      }
    });
    load();
  }

  window.CampaignCreatures = { render, renderNotes };
})();
