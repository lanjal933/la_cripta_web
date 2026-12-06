// Libros de contenido: rasgos, objetos, razas, subrazas, clases y subclases que arma un DM dentro de un libro.
// El servidor valida todo; acá solo se arma el formulario. Lo entregado a un personaje es un Rasgo/Objeto de la
// campaña, así que aparece en la consola según su activación (acción, adicional, reacción, pasivo…).
(function () {
  const { esc, toast, confirm } = window.CriptaUI;
  const enc = encodeURIComponent;
  const KINDS = [['rasgo', 'Rasgo'], ['objeto', 'Objeto'], ['raza', 'Raza'], ['subraza', 'Subraza'], ['clase', 'Clase'], ['subclase', 'Subclase']];
  const LABEL = Object.fromEntries(KINDS);
  const GROUPS = ['raza', 'subraza', 'clase', 'subclase'];
  const ACT = { PASIVO: 'Pasivo', ACCION: 'Acción', ADICIONAL: 'Acción adicional', REACCION: 'Reacción', ESPECIAL: 'Especial' };
  const REC = { corto: 'Descanso corto o largo', largo: 'Descanso largo', dia: 'Al amanecer', ninguna: 'No se recupera' };
  const ITEM_TYPES = { arma: 'Arma', armadura: 'Armadura', escudo: 'Escudo', consumible: 'Consumible', herramienta: 'Herramienta', 'objeto-magico': 'Objeto mágico', otro: 'Otro' };
  const RARITY = { comun: 'Común', 'poco-comun': 'Poco común', rara: 'Rara', 'muy-rara': 'Muy rara', legendaria: 'Legendaria', artefacto: 'Artefacto' };
  const opts = (map, sel) => Object.entries(map).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');

  const summary = (e) => {
    const d = e.data || {};
    if (e.kind === 'rasgo') return `${ACT[d.activation] || ''}${d.level ? ` · nivel ${d.level}` : ''}${d.uses ? ` · ${d.uses} usos` : ''}`;
    if (e.kind === 'objeto') return `${ITEM_TYPES[d.type] || 'Objeto'} · ${RARITY[d.rarity] || ''}${d.properties?.actions?.length ? ' · con acciones' : ''}`;
    return `${d.parent ? `de ${esc(d.parent)} · ` : ''}reparte ${(d.grants || []).length}`;
  };

  /** Formulario de una entrada (nueva o existente). */
  function form(e, all) {
    const kind = e?.kind || 'rasgo', d = e?.data || {}, p = d.properties || {};
    const acts = (p.actions || []).concat([{}, {}, {}]).slice(0, 3);
    const leaves = all.filter((x) => (x.kind === 'rasgo' || x.kind === 'objeto') && x.id !== e?.id);
    const granted = Object.fromEntries((d.grants || []).map((g) => [g.entry, g.level ?? '']));
    return `<form class="camp-form camp-form--wide" data-entry="${esc(e?.id || '')}">
      <label>Tipo<select name="kind" ${e ? 'disabled' : ''}>${KINDS.map(([k, v]) => `<option value="${k}" ${k === kind ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label>Nombre<input name="name" required maxlength="80" value="${esc(e?.name || '')}"></label>
      <label>Descripción<textarea name="description" rows="3" maxlength="4000">${esc(d.description || '')}</textarea></label>
      <div data-for="rasgo">
        <label>Se activa como<select name="activation">${opts(ACT, d.activation || 'PASIVO')}</select></label>
        <p class="camp-hint">Si no es pasivo, aparece como acción en la consola del personaje.</p>
        <label>Nivel en que se obtiene (vacío = siempre)<input name="level" type="number" min="1" max="20" value="${d.level ?? ''}"></label>
        <label>Categoría<input name="kindLabel" maxlength="60" value="${esc(d.kind || '')}" placeholder="Rasgo de clase, de raza…"></label>
        <label>Usos (vacío = sin límite)<input name="uses" type="number" min="1" max="99" value="${d.uses ?? ''}"></label>
        <label>Se recupera con<select name="recovery">${opts(REC, d.recovery || 'largo')}</select></label>
        <label>Costo<input name="cost" maxlength="120" value="${esc(d.cost || '')}" placeholder="1 punto de ki"></label>
        <label>Tirada<input name="roll" maxlength="60" value="${esc(d.roll || '')}" placeholder="2d6+3"></label>
        <label>Efecto<textarea name="effect" rows="2" maxlength="2000">${esc(d.effect || '')}</textarea></label>
        <label>Requisitos<input name="requirements" maxlength="300" value="${esc(kind === 'rasgo' ? d.requirements || '' : '')}"></label>
        <label>Restricciones<input name="restrictions" maxlength="300" value="${esc(kind === 'rasgo' ? d.restrictions || '' : '')}"></label>
      </div>
      <div data-for="objeto">
        <label>Tipo de objeto<select name="itemType">${opts(ITEM_TYPES, d.type || 'otro')}</select></label>
        <label>Rareza<select name="rarity">${opts(RARITY, d.rarity || 'comun')}</select></label>
        <label>Daño (1d8)<input name="damage" maxlength="10" value="${esc(p.damage || '')}"></label>
        <label>Tipo de daño<input name="damageType" maxlength="30" value="${esc(p.damageType || '')}"></label>
        <label>Peso<input name="weight" type="number" min="0" step="0.1" value="${d.weight ?? 0}"></label>
        <label>Bono mágico<input name="magic" type="number" min="-5" max="5" value="${p.magic || 0}"></label>
        <label>Bono a la CA<input name="acBonus" type="number" min="-5" max="10" value="${p.acBonus || 0}"></label>
        <label>Cargas<input name="charges" type="number" min="0" max="99" value="${p.charges || 0}"></label>
        <label>Cargas se recuperan<select name="itemRecovery">${opts(REC, p.recovery || 'dia')}</select></label>
        <label>Efectos<textarea name="effects" rows="2" maxlength="2000">${esc(p.effects || '')}</textarea></label>
        <fieldset class="camp-fieldset"><legend>Acciones del objeto (aparecen en la consola)</legend>
          ${acts.map((a, i) => `<div class="lib-row" data-act="${i}"><input placeholder="Nombre" data-an maxlength="60" value="${esc(a.name || '')}"><select data-aa>${opts(ACT, a.activation || 'ACCION')}</select><input placeholder="Tirada" data-ar maxlength="60" value="${esc(a.roll || '')}"><input placeholder="Cargas que gasta" data-ac type="number" min="0" max="20" value="${a.charges || ''}"><input placeholder="Texto" data-at maxlength="1000" value="${esc(a.text || '')}"></div>`).join('')}
        </fieldset>
      </div>
      <div data-for="grupo">
        <label data-for="parentwrap">De qué raza/clase viene<input name="parent" maxlength="80" value="${esc(d.parent || '')}"></label>
        <fieldset class="camp-fieldset"><legend>Rasgos y objetos que reparte</legend>
          ${leaves.map((x) => `<label class="lib-row"><input type="checkbox" data-grant="${esc(x.id)}" ${x.id in granted ? 'checked' : ''}> ${esc(x.name)} <small>(${LABEL[x.kind]})</small> nivel <input type="number" min="1" max="20" data-glevel="${esc(x.id)}" value="${granted[x.id] ?? ''}" style="width:4rem"></label>`).join('') || '<p class="camp-empty">Creá antes rasgos u objetos en este libro.</p>'}
        </fieldset>
      </div>
      <div class="lib-row"><button type="submit" class="btn-primary">${e ? 'Guardar' : 'Crear'}</button><button type="button" class="camp-btn camp-btn--ghost" data-cancel>Cancelar</button></div>
    </form>`;
  }

  const sync = (f) => {
    const k = f.elements.kind.value;
    f.querySelectorAll('[data-for]').forEach((el) => { const t = el.dataset.for; el.hidden = !(t === k || (t === 'grupo' && GROUPS.includes(k)) || (t === 'parentwrap' && (k === 'subraza' || k === 'subclase'))); });
  };

  /** Arma el cuerpo JSON de la entrada a partir del formulario. */
  function body(f) {
    const v = (n) => f.elements[n]?.value ?? '';
    const kind = f.elements.kind.value;
    const out = { kind, name: v('name'), description: v('description') };
    if (kind === 'rasgo') Object.assign(out, { activation: v('activation'), level: v('level'), kindLabel: v('kindLabel'), uses: v('uses'), recovery: v('recovery'), cost: v('cost'), roll: v('roll'), effect: v('effect'), requirements: v('requirements'), restrictions: v('restrictions') });
    else if (kind === 'objeto') {
      Object.assign(out, { itemType: v('itemType'), rarity: v('rarity'), damage: v('damage'), damageType: v('damageType'), weight: v('weight'), magic: v('magic'), acBonus: v('acBonus'), charges: v('charges'), recovery: v('itemRecovery'), effects: v('effects') });
      out.actions = [...f.querySelectorAll('[data-act]')].map((r) => ({ name: r.querySelector('[data-an]').value, activation: r.querySelector('[data-aa]').value, roll: r.querySelector('[data-ar]').value, charges: r.querySelector('[data-ac]').value, text: r.querySelector('[data-at]').value })).filter((a) => a.name.trim());
    } else {
      out.parent = v('parent');
      out.grants = [...f.querySelectorAll('[data-grant]:checked')].map((c) => ({ entry: c.dataset.grant, level: f.querySelector(`[data-glevel="${CSS.escape(c.dataset.grant)}"]`).value }));
    }
    return out;
  }

  /** Sección de edición dentro del editor del libro. `redo` vuelve a dibujar la página. */
  function editor(host, book, redo) {
    const base = `/books/${enc(book.id)}/entries`;
    const draw = (editing) => {
      const rows = book.entries.map((e) => `<li class="lib-row"><strong>${esc(e.name)}</strong> <small>${LABEL[e.kind]} · ${summary(e)}</small> <button type="button" class="camp-btn" data-edit="${esc(e.id)}">Editar</button> <button type="button" class="camp-btn camp-btn--ghost" data-del="${esc(e.id)}">Quitar</button></li>`).join('');
      host.innerHTML = `<h3 class="camp-h3">Contenido de reglas</h3>
        <p class="camp-hint">Rasgos, objetos, razas, subrazas, clases y subclases. Se los das a un personaje desde la campaña y funcionan en la consola.</p>
        <ul>${rows || '<li class="camp-empty">Sin contenido todavía.</li>'}</ul>
        ${editing === undefined ? '<button type="button" class="btn-primary" data-new>Agregar contenido</button>' : form(editing || null, book.entries)}`;
      const f = host.querySelector('form');
      if (f) {
        sync(f);
        f.elements.kind.addEventListener('change', () => sync(f));
        f.querySelector('[data-cancel]').addEventListener('click', () => draw());
        f.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const btn = f.querySelector('[type=submit]'); btn.disabled = true;
          try {
            const id = f.dataset.entry;
            if (id) await apiClient.request(`${base}/${enc(id)}`, { method: 'PATCH', body: JSON.stringify(body(f)) });
            else await apiClient.post(base, body(f));
            toast(id ? 'Contenido guardado.' : 'Contenido agregado.');
            await redo();
          } catch (e) { toast(e?.message || 'No se pudo guardar.', 'error'); btn.disabled = false; }
        });
      }
      host.querySelector('[data-new]')?.addEventListener('click', () => draw(null));
      host.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => draw(book.entries.find((e) => e.id === b.dataset.edit))));
      host.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        if (!(await confirm({ title: 'Quitar del libro', body: 'Lo ya entregado a personajes no se toca.', confirmLabel: 'Quitar', danger: true })).ok) return;
        try { await apiClient.delete(`${base}/${enc(b.dataset.del)}`); await redo(); } catch (e) { toast(e?.message || 'No se pudo quitar.', 'error'); }
      }));
    };
    draw();
  }

  /** Lista de contenido para leer; el DM de la campaña puede entregarlo a un personaje. */
  function reading(host, book, camp) {
    if (!book.entries?.length) { host.innerHTML = ''; return; }
    const entryHtml = (e) => `<li class="lib-row"><strong>${esc(e.name)}</strong> <small>${LABEL[e.kind]} · ${summary(e)}</small>${e.data?.description ? `<br><span class="lib-chapter__body">${esc(e.data.description)}</span>` : ''}
      ${camp?.isDm ? `<button type="button" class="camp-btn" data-give="${esc(e.id)}">Dar a un personaje</button>` : ''}</li>`;
    host.innerHTML = `<section class="camp-section"><h3 class="camp-h3">Contenido de reglas</h3><ul>${book.entries.map(entryHtml).join('')}</ul>
      ${camp?.isDm ? '<p class="camp-hint">Lo que des aparece en la consola del personaje según su activación.</p>' : ''}</section>`;
    if (!camp?.isDm) return;
    host.querySelectorAll('[data-give]').forEach((b) => b.addEventListener('click', async () => {
      try {
        const { characters } = await apiClient.get(`/campaigns/${enc(camp.ref)}/content`);
        if (!characters.length) { toast('No hay personajes aprobados en la campaña.', 'error'); return; }
        const d = document.createElement('dialog');
        d.className = 'camp-dialog';
        d.innerHTML = `<form method="dialog" class="camp-form"><h3 class="camp-h3">Dar «${esc(book.entries.find((e) => e.id === b.dataset.give).name)}»</h3>
          <label>Personaje<select name="linkId" required>${characters.map((c) => `<option value="${esc(c.linkId)}">${esc(c.name)} · ${esc(c.shortId)}</option>`).join('')}</select></label>
          <label>Cantidad (objetos)<input name="qty" type="number" min="1" max="99" value="1"></label>
          <p class="camp-hint" data-err role="alert"></p>
          <div class="lib-row"><button type="submit" class="btn-primary">Dar</button><button type="button" class="camp-btn camp-btn--ghost" data-x>Cancelar</button></div></form>`;
        document.body.appendChild(d); d.showModal();
        d.querySelector('[data-x]').addEventListener('click', () => { d.close(); d.remove(); });
        d.querySelector('form').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const f = ev.target; const sub = ev.submitter; sub.disabled = true;
          try {
            const r = await apiClient.post(`/campaigns/${enc(camp.ref)}/books/${enc(book.id)}/entries/${enc(b.dataset.give)}/grant`, { linkId: f.elements.linkId.value, qty: Number(f.elements.qty.value) || 1 });
            const n = r.traits.length + r.items.length;
            toast(n ? `Entregado: ${[...r.traits, ...r.items].join(', ')}.` : 'No había nada nuevo para entregar.');
            d.close(); d.remove();
          } catch (e) { d.querySelector('[data-err]').textContent = e?.message || 'No se pudo entregar.'; sub.disabled = false; }
        });
      } catch (e) { toast(e?.message || 'No se pudo abrir.', 'error'); }
    }));
  }

  window.BookEntries = { editor, reading };
})();
