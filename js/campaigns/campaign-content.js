// pages/campanas.html?c=… (solo DM) — Objetos y rasgos personalizados de la campaña (Etapa 2).
// Crear, editar, asignar a un PJ, entregar o retirar objetos y ver el historial de cada uno.
// El servidor valida todo y rechaza a quien no sea DM de la campaña.
(function () {
  const A = window.CampaignsApi;
  const { esc, toast, confirm } = window.CriptaUI;
  const errText = (e) => e?.message || 'Algo salió mal.';

  const ACT = { PASIVO: 'Pasivo', ACCION: 'Acción', ADICIONAL: 'Acción adicional', REACCION: 'Reacción', ESPECIAL: 'Especial' };
  const ACT_CSS = { PASIVO: 'passive', ACCION: 'action', ADICIONAL: 'bonus', REACCION: 'reaction', ESPECIAL: 'special' };
  const REC = { corto: 'Descanso corto o largo', largo: 'Descanso largo', dia: 'Al amanecer', ninguna: 'No se recupera' };
  const RARITY = { comun: 'Común', 'poco-comun': 'Poco común', rara: 'Rara', 'muy-rara': 'Muy rara', legendaria: 'Legendaria', artefacto: 'Artefacto' };
  const TYPE = { arma: 'Arma', armadura: 'Armadura', escudo: 'Escudo', consumible: 'Consumible', herramienta: 'Herramienta', 'objeto-magico': 'Objeto mágico', otro: 'Otro' };
  const KINDS = ['Rasgo de clase', 'Rasgo de especie', 'Rasgo de subclase', 'Dote', 'Capacidad especial', 'Bendición', 'Maldición'];
  const HIST = { 'trait.create': 'Creado', 'trait.update': 'Editado', 'trait.delete': 'Eliminado', 'item.create': 'Creado', 'item.update': 'Editado', 'item.delete': 'Eliminado' };
  const when = (d) => new Date(d).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const opt = (map, sel) => Object.entries(map).map(([v, l]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${esc(l)}</option>`).join('');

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
    const state = { data: null };
    const charOpts = (sel, empty = 'Biblioteca de la campaña (sin asignar)') => `<option value="">${esc(empty)}</option>${state.data.characters.map((c) => `<option value="${c.linkId}" ${c.linkId === sel ? 'selected' : ''}>${esc(c.name)} · ${esc(c.shortId)}</option>`).join('')}`;

    async function load() {
      try { state.data = await A.content(ref); draw(); } catch (e) { box.innerHTML = `<p class="camp-empty camp-empty--error">${esc(errText(e))}</p>`; }
    }

    function draw() {
      const { traits, items } = state.data;
      const adv = !!state.data.can?.createContent;
      const ifAdv = (h) => (adv ? h : '');
      box.innerHTML = `
        <h2 class="camp-h2">Objetos y rasgos de la campaña</h2>
        <p class="camp-note">Lo que crees acá queda asociado a esta campaña. Los rasgos asignados y los objetos entregados aparecen solos en la consola del personaje. Los jugadores no pueden modificarlos.</p>
        ${adv ? '' : '<p class="camp-note camp-note--warn">Crear, duplicar o editar criaturas, objetos y rasgos propios es del rol DM CRIPTA AVANZADO. Podés usar el bestiario en tus combates igual; si necesitás crear contenido, pedíselo a la administración de Cripta20.</p>'}
        <h3 class="camp-h3">Rasgos ${ifAdv('<button class="camp-btn" type="button" data-new="trait">Nuevo rasgo</button>')}</h3>
        <ul class="camp-list">${traits.map((t) => `
          <li class="camp-row">
            <span><strong>${esc(t.name)}</strong> <span class="cx__tag cx__tag--${ACT_CSS[t.activation]}">${ACT[t.activation]}</span>
              <span class="camp-row__meta">${esc(t.kind)} · ${t.characterName ? `para <strong>${esc(t.characterName)}</strong>` : 'sin asignar'}${t.uses ? ` · ${t.uses} ${t.uses === 1 ? 'uso' : 'usos'} (${esc(REC[t.recovery] || '')})` : ''} · ${esc(t.author?.username || '')}, ${when(t.updatedAt)}</span></span>
            <span class="camp-row__actions">
              ${ifAdv(`<button class="camp-btn" data-edit-trait="${t.id}">Editar</button>`)}
              <button class="camp-btn camp-btn--ghost" data-hist="trait" data-id="${t.id}" data-name="${esc(t.name)}">Historial</button>
              ${ifAdv(`<button class="camp-btn camp-btn--ghost" data-del-trait="${t.id}" data-name="${esc(t.name)}">Eliminar</button>`)}
            </span>
          </li>`).join('') || '<li class="camp-empty">Todavía no creaste rasgos.</li>'}</ul>
        <h3 class="camp-h3">Objetos ${ifAdv('<button class="camp-btn" type="button" data-new="item">Nuevo objeto</button>')}</h3>
        <ul class="camp-list">${items.map((it) => `
          <li class="camp-row">
            <span><strong>${esc(it.name)}</strong>
              <span class="camp-row__meta">${esc(TYPE[it.type] || it.type)} · ${esc(RARITY[it.rarity] || it.rarity)}${it.properties?.damage ? ` · ${esc(it.properties.damage)} ${esc(it.properties.damageType || '')}` : ''}${it.properties?.charges ? ` · ${it.properties.charges} cargas` : ''} · ${esc(it.author?.username || '')}, ${when(it.updatedAt)}</span>
              ${it.holders.length ? `<span class="camp-row__meta">Lo tienen: ${it.holders.map((h) => `${esc(h.name)}${h.qty > 1 ? ` ×${h.qty}` : ''}${ifAdv(` <button class="mesa-link" data-take="${it.id}" data-entry="${h.entryId}" data-name="${esc(h.name)}">retirar</button>`)}`).join(' · ')}</span>` : ''}</span>
            <span class="camp-row__actions">
              ${ifAdv(`<button class="camp-btn" data-give="${it.id}" data-name="${esc(it.name)}">Entregar</button>
              <button class="camp-btn camp-btn--ghost" data-edit-item="${it.id}">Editar</button>`)}
              <button class="camp-btn camp-btn--ghost" data-hist="item" data-id="${it.id}" data-name="${esc(it.name)}">Historial</button>
              ${ifAdv(`<button class="camp-btn camp-btn--ghost" data-del-item="${it.id}" data-name="${esc(it.name)}" ${it.holders.length ? 'disabled title="Retiralo primero de los personajes que lo tienen"' : ''}>Eliminar</button>`)}
            </span>
          </li>`).join('') || '<li class="camp-empty">Todavía no creaste objetos.</li>'}</ul>`;
    }

    // ── Rasgo ──
    function traitForm(t) {
      t = t || { activation: 'PASIVO', kind: 'Capacidad especial' };
      const d = dialog(t.id ? `Editar: ${t.name}` : 'Nuevo rasgo', `
        <form class="condd" novalidate>
          <div class="condd__row">
            <label>Nombre<input name="name" required maxlength="80" value="${esc(t.name || '')}"></label>
            <label>Tipo de rasgo<input name="kind" maxlength="60" list="cc-kinds" value="${esc(t.kind || '')}"><datalist id="cc-kinds">${KINDS.map((k) => `<option value="${esc(k)}">`).join('')}</datalist></label>
          </div>
          <div class="condd__row">
            <label>Activación<select name="activation">${opt(ACT, t.activation)}</select></label>
            <label>Personaje destinatario<select name="linkId">${charOpts(t.linkId)}</select></label>
          </div>
          <label>Descripción<textarea name="description" rows="3" maxlength="4000">${esc(t.description || '')}</textarea></label>
          <label>Efecto <span class="mesa-hint">(qué hace en juego)</span><textarea name="effect" rows="2" maxlength="2000">${esc(t.effect || '')}</textarea></label>
          <div class="condd__row">
            <label>Requisitos<input name="requirements" maxlength="300" value="${esc(t.requirements || '')}"></label>
            <label>Restricciones<input name="restrictions" maxlength="300" value="${esc(t.restrictions || '')}"></label>
          </div>
          <div class="condd__row">
            <label>Usos <span class="mesa-hint">(vacío = sin límite)</span><input name="uses" type="number" min="1" max="99" value="${t.uses ?? ''}"></label>
            <label>Recuperación<select name="recovery">${opt(REC, t.recovery || 'largo')}</select></label>
          </div>
          <div class="condd__row">
            <label>Recursos que consume <span class="mesa-hint">(texto)</span><input name="cost" maxlength="120" value="${esc(t.cost || '')}" placeholder="Ej.: 1 punto de ki"></label>
            <label>Tirada <span class="mesa-hint">(opcional)</span><input name="roll" maxlength="60" value="${esc(t.roll || '')}" placeholder="2d6+3"></label>
          </div>
          ${t.id ? '<label>Motivo del cambio <span class="mesa-hint">(opcional, queda en el historial)</span><input name="reason" maxlength="200"></label>' : ''}
          <p class="res__err" data-err role="alert"></p>
          <div class="hpd__btns"><button class="hpd__b" value="save">${t.id ? 'Guardar cambios' : 'Crear rasgo'}</button></div>
        </form>`);
      d.querySelector('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.target));
        e.submitter.disabled = true;
        try {
          if (t.id) await A.updateTrait(ref, t.id, f); else await A.createTrait(ref, f);
          d.close(); toast(t.id ? 'Rasgo actualizado.' : 'Rasgo creado.'); load();
        } catch (ex) { d.querySelector('[data-err]').textContent = errText(ex); e.submitter.disabled = false; }
      });
    }

    // ── Objeto ──
    function itemForm(it) {
      const p = it?.properties || { itemType: 'objeto-magico', rarity: 'poco-comun', actions: [] };
      const acts = [...(p.actions || []), {}, {}].slice(0, Math.max(2, (p.actions || []).length + 1));
      const d = dialog(it ? `Editar: ${it.name}` : 'Nuevo objeto', `
        <form class="condd" novalidate>
          <div class="condd__row">
            <label>Nombre<input name="name" required maxlength="80" value="${esc(it?.name || '')}"></label>
            <label>Tipo<select name="itemType">${opt(TYPE, p.itemType)}</select></label>
          </div>
          <div class="condd__row">
            <label>Rareza<select name="rarity">${opt(RARITY, p.rarity)}</select></label>
            <label>Peso (lb)<input name="weight" type="number" min="0" max="9999" step="0.1" value="${it ? it.weight : ''}"></label>
          </div>
          <label>Descripción<textarea name="description" rows="3" maxlength="4000">${esc(it?.description || '')}</textarea></label>
          <label>Imagen <span class="mesa-hint">(enlace https, opcional)</span><input name="image" type="url" maxlength="300" value="${esc(p.image || '')}" placeholder="https://…"></label>
          <fieldset class="cxd__rolls"><legend>Arma</legend>
            <div class="condd__row">
              <label>Daño<input name="damage" maxlength="10" value="${esc(p.damage || '')}" placeholder="1d8"></label>
              <label>Tipo de daño<input name="damageType" maxlength="30" value="${esc(p.damageType || '')}" placeholder="cortante"></label>
            </div>
            <div class="condd__row">
              <label>Categoría<select name="weaponCat">${opt({ simple: 'Sencilla', martial: 'Marcial' }, p.weaponCat)}</select></label>
              <label>Propiedades <span class="mesa-hint">(separadas por coma)</span><input name="weaponProps" maxlength="200" value="${esc((p.weaponProps || []).join(', '))}" placeholder="ligera, arrojadiza"></label>
            </div>
            <label class="camp-switch"><input type="checkbox" name="ranged" ${p.ranged ? 'checked' : ''}><span>A distancia</span></label>
            <label class="camp-switch"><input type="checkbox" name="finesse" ${p.finesse ? 'checked' : ''}><span>Sutil (puede usar Destreza)</span></label>
          </fieldset>
          <div class="condd__row">
            <label>Bonificador mágico <span class="mesa-hint">(ataque y daño, −5 a +5)</span><input name="magic" type="number" min="-5" max="5" value="${p.magic || 0}"></label>
            <label>Bonificador a la CA<input name="acBonus" type="number" min="-5" max="10" value="${p.acBonus || 0}"></label>
          </div>
          <label>Otros bonificadores <span class="mesa-hint">(texto)</span><input name="bonuses" maxlength="300" value="${esc(p.bonuses || '')}" placeholder="Ej.: +1 a salvaciones de Sabiduría"></label>
          <div class="condd__row">
            <label>Cargas <span class="mesa-hint">(0 = sin cargas)</span><input name="charges" type="number" min="0" max="99" value="${p.charges || 0}"></label>
            <label>Recuperación de cargas<select name="recovery">${opt(REC, p.recovery || 'dia')}</select></label>
          </div>
          <div class="condd__row">
            <label>Requisitos<input name="requirements" maxlength="300" value="${esc(p.requirements || '')}" placeholder="Ej.: sintonización"></label>
            <label>Restricciones<input name="restrictions" maxlength="300" value="${esc(p.restrictions || '')}"></label>
          </div>
          <label>Efectos especiales<textarea name="effects" rows="2" maxlength="2000">${esc(p.effects || '')}</textarea></label>
          <fieldset class="cxd__rolls"><legend>Acciones asociadas</legend>
            ${acts.map((a, i) => `
              <div class="cc-act">
                <label>Nombre<input name="a${i}name" maxlength="60" value="${esc(a.name || '')}" placeholder="Ej.: Drenar"></label>
                <label>Activación<select name="a${i}activation">${opt({ ACCION: 'Acción', ADICIONAL: 'Acción adicional', REACCION: 'Reacción', ESPECIAL: 'Especial' }, a.activation || 'ACCION')}</select></label>
                <label>Tirada<input name="a${i}roll" maxlength="60" value="${esc(a.roll || '')}" placeholder="2d6"></label>
                <label>Cargas<input name="a${i}charges" type="number" min="0" max="20" value="${a.charges || 0}"></label>
                <label class="cc-act__text">Qué hace<input name="a${i}text" maxlength="1000" value="${esc(a.text || '')}"></label>
              </div>`).join('')}
          </fieldset>
          ${it ? '<label>Motivo del cambio <span class="mesa-hint">(opcional)</span><input name="reason" maxlength="200"></label>'
            : `<label>Entregar a <span class="mesa-hint">(opcional)</span><select name="giveTo">${charOpts('', 'Nadie todavía (queda en la campaña)')}</select></label>`}
          <p class="res__err" data-err role="alert"></p>
          <div class="hpd__btns"><button class="hpd__b" value="save">${it ? 'Guardar cambios' : 'Crear objeto'}</button></div>
        </form>`);
      d.querySelector('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const f = Object.fromEntries(fd);
        f.ranged = fd.get('ranged') === 'on';
        f.finesse = fd.get('finesse') === 'on';
        f.actions = acts.map((_, i) => ({ name: f[`a${i}name`], activation: f[`a${i}activation`], roll: f[`a${i}roll`], charges: Number(f[`a${i}charges`]) || 0, text: f[`a${i}text`] })).filter((a) => a.name?.trim());
        for (const k of Object.keys(f)) if (/^a\d/.test(k)) delete f[k];
        e.submitter.disabled = true;
        try {
          if (it) await A.updateItem(ref, it.id, f);
          else {
            const made = await A.createItem(ref, f);
            if (f.giveTo) await A.giveItem(ref, made.id, f.giveTo, 1);
          }
          d.close(); toast(it ? 'Objeto actualizado.' : f.giveTo ? 'Objeto creado y entregado.' : 'Objeto creado.'); load();
        } catch (ex) { d.querySelector('[data-err]').textContent = errText(ex); e.submitter.disabled = false; }
      });
    }

    function giveForm(id, name) {
      const d = dialog(`Entregar: ${name}`, `
        <form class="condd" novalidate>
          <label>Personaje<select name="linkId" required>${charOpts('', 'Elegí un personaje')}</select></label>
          <label>Cantidad<input name="qty" type="number" min="1" max="99" value="1"></label>
          <p class="mesa-note">El objeto pasa al inventario del personaje y queda registrado.</p>
          <p class="res__err" data-err role="alert"></p>
          <div class="hpd__btns"><button class="hpd__b" value="save">Entregar</button></div>
        </form>`);
      d.querySelector('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.target));
        if (!f.linkId) { d.querySelector('[data-err]').textContent = 'Elegí a quién se lo das.'; return; }
        e.submitter.disabled = true;
        try { await A.giveItem(ref, id, f.linkId, Number(f.qty) || 1); d.close(); toast('Objeto entregado.'); load(); } catch (ex) { d.querySelector('[data-err]').textContent = errText(ex); e.submitter.disabled = false; }
      });
    }

    async function history(type, id, name) {
      const d = dialog(`Historial: ${name}`, '<p class="mesa-note">Cargando…</p>');
      try {
        const rows = await A.contentHistory(ref, type, id);
        const changed = (b, a) => (b && a ? Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])) : []);
        d.querySelector('.mesa-dlg__body').innerHTML = rows.length ? `<ol class="hist">${rows.map((h) => {
          const keys = changed(h.before, h.after);
          return `<li><span class="hist__when">${when(h.at)}</span> <strong>${esc(HIST[h.action] || h.action)}</strong> por ${esc(h.by)}${keys.length ? ` · cambió: ${esc(keys.join(', '))}` : ''}${h.reason ? ` <em>«${esc(h.reason)}»</em>` : ''}</li>`;
        }).join('')}</ol>` : '<p class="mesa-note">Sin registros.</p>';
      } catch (e) { d.querySelector('.mesa-dlg__body').innerHTML = `<p class="res__err">${esc(errText(e))}</p>`; }
    }

    box.addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (!b || !state.data) return;
      const ds = b.dataset;
      if (ds.new === 'trait') return traitForm();
      if (ds.new === 'item') return itemForm();
      if (ds.editTrait) return traitForm(state.data.traits.find((t) => t.id === ds.editTrait));
      if (ds.editItem) return itemForm(state.data.items.find((t) => t.id === ds.editItem));
      if (ds.give) return giveForm(ds.give, ds.name);
      if (ds.hist) return history(ds.hist, ds.id, ds.name);
      if (ds.delTrait || ds.delItem || ds.take) {
        const ok = await confirm(ds.take
          ? { title: 'Retirar objeto', body: `Se quita del inventario de ${ds.name}. Queda registrado.`, confirmLabel: 'Retirar', danger: true }
          : { title: 'Eliminar', body: `«${ds.name}» deja de estar disponible en la campaña${ds.delTrait ? ' y desaparece de la consola del personaje' : ''}. El historial se conserva.`, confirmLabel: 'Eliminar', danger: true });
        if (!ok.ok) return;
        b.disabled = true;
        try {
          if (ds.take) await A.takeItem(ref, ds.take, ds.entry);
          else if (ds.delTrait) await A.deleteTrait(ref, ds.delTrait);
          else await A.deleteItem(ref, ds.delItem);
          load();
        } catch (ex) { toast(errText(ex), 'error'); b.disabled = false; }
      }
    });
    load();
  }

  window.CampaignContent = { render };
})();
