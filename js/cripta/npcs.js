// NPCs comunitarios: tarjetas, ficha (pública y oculta), creador tipo lego y buscador.
// Usa window.CriptaWorld (js/character/sheet/world.js) para las opciones y el bloque de estadísticas.
// pages/npcs.html monta todo; pages/ciudad.html usa CriptaNpcs.mountList para los NPCs de una ciudad.
(function () {
  const W = window.CriptaWorld;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m, t) => (window.CriptaUI?.toast ? window.CriptaUI.toast(m, t) : alert(m));
  const signed = W.signed;
  let me = null;
  const isDm = () => me && ['DM', 'DM_AVANZADO', 'ADMIN'].includes(me.role);

  // ─────────────── Tarjeta y ficha ───────────────
  function cardHtml(n) {
    return `<button type="button" class="npc-card" data-npc="${esc(n.shortId)}">
      <span class="npc-card__seal" aria-hidden="true"><span class="noart"></span></span>
      <span class="npc-card__body">
        <span class="npc-card__name">${esc(n.name)}</span>
        <span class="npc-card__role">${esc(n.jobName)} · ${esc(n.cityName)}</span>
        <span class="npc-card__sum">${esc(n.summary)}</span>
        <span class="npc-card__tags"><span>${esc(n.race)}</span><span>${esc(n.age)}</span><span>${esc(n.archetype)} ${esc(n.tier)}</span>${n.hiddenByDm ? '<span class="is-warn">Oculto por un DM</span>' : ''}</span>
      </span>
    </button>`;
  }

  function statHtml(s) {
    return `<div class="npc-stat">
      <p class="npc-stat__line"><strong>${esc(s.archetype)} ${esc(s.tier)}</strong> · nivel ${s.level} · VD ${esc(s.cr)} · competencia +${s.prof}</p>
      <div class="npc-stat__row"><span><b>CA</b> ${s.ac}</span><span><b>PG</b> ${s.hp} (${esc(s.hitDice)})</span><span><b>Velocidad</b> ${esc(s.speed)}</span><span><b>Percepción pasiva</b> ${s.passivePerception}</span></div>
      <div class="npc-stat__abil">${W.ABILITIES.map(([k, l]) => `<span><b>${l}</b>${s.scores[k]} (${signed(s.mods[k])})</span>`).join('')}</div>
      ${s.skills.length ? `<p><b>Habilidades</b> ${s.skills.map((k) => `${esc(k.name)} ${signed(k.bonus)}`).join(', ')}</p>` : ''}
      ${s.attacks.map((a) => `<p><b>${esc(a.name)}${a.count > 1 ? ` (×${a.count})` : ''}</b> ${signed(a.toHit)} para impactar, ${esc(a.damage)} ${esc(a.type)}${a.range ? `, alcance ${esc(a.range)}` : ''}${a.extra ? `. ${esc(a.extra)}` : ''}</p>`).join('')}
      ${s.spellcasting ? `<p><b>Lanzamiento</b> ${esc(s.spellcasting.ability)}, CD ${s.spellcasting.dc}, ${signed(s.spellcasting.toHit)} para atacar. Espacios: ${esc(s.spellcasting.slots)}. El DM elige los conjuros.</p>` : ''}
    </div>`;
  }

  /** Texto plano para pegar en Discord o en notas de mesa. */
  function statText(n) {
    const s = n.hidden.stats;
    return [
      `${n.name} (${n.shortId}) — ${n.race}, ${n.jobName}, ${n.cityName}`,
      `${s.archetype} ${s.tier} · nivel ${s.level} · VD ${s.cr}`,
      `CA ${s.ac} · PG ${s.hp} (${s.hitDice}) · Velocidad ${s.speed} · Percepción pasiva ${s.passivePerception}`,
      W.ABILITIES.map(([k, l]) => `${l} ${s.scores[k]} (${signed(s.mods[k])})`).join(' · '),
      s.skills.length ? `Habilidades: ${s.skills.map((k) => `${k.name} ${signed(k.bonus)}`).join(', ')}` : '',
      ...s.attacks.map((a) => `${a.name}${a.count > 1 ? ` x${a.count}` : ''}: ${signed(a.toHit)}, ${a.damage} ${a.type}${a.range ? ` (${a.range})` : ''}${a.extra ? `. ${a.extra}` : ''}`),
      s.spellcasting ? `Lanzamiento: ${s.spellcasting.ability}, CD ${s.spellcasting.dc}, ${signed(s.spellcasting.toHit)}. Espacios: ${s.spellcasting.slots}` : '',
      n.hidden.items.length ? `Objetos: ${n.hidden.items.map((i) => i.name).join(', ')}` : '',
      `Lo mueve: ${n.hidden.motive}`,
      n.hidden.secret ? `Secreto: ${n.hidden.secret}` : '',
      `Actitud: ${n.attitude}. ${n.summary}`
    ].filter(Boolean).join('\n');
  }

  function openDialog(html) {
    const d = document.createElement('dialog');
    d.className = 'npc-dialog';
    d.innerHTML = html;
    document.body.appendChild(d);
    d.addEventListener('close', () => d.remove());
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    d.showModal();
    return d;
  }

  async function openNpc(ref, { onChange } = {}) {
    let n;
    try { n = await apiClient.get(`/npcs/${encodeURIComponent(ref)}`); } catch (e) { return toast(e.message, 'error'); }
    const h = n.hidden;
    const d = openDialog(`
      <article class="npc-sheet">
        <header class="npc-sheet__head">
          <div>
            <p class="npc-sheet__kind">${esc(n.jobName)} · ${n.city ? `<a href="ciudad.html?c=${encodeURIComponent(n.city)}">${esc(n.cityName)}</a>` : esc(n.cityName)}</p>
            <h2 class="npc-sheet__name">${esc(n.name)}</h2>
            <p class="npc-sheet__id">${esc(n.shortId)}${n.author ? ` · creado por ${esc(n.author)}` : ''}</p>
          </div>
          <button type="button" class="npc-x" data-close aria-label="Cerrar">✕</button>
        </header>
        <section class="npc-sheet__part">
          <h3>Lo que se ve</h3>
          <p class="npc-sheet__sum">${esc(n.summary)}</p>
          <dl class="npc-facts">
            <div><dt>Raza</dt><dd>${esc(n.race)}</dd></div>
            <div><dt>Edad</dt><dd>${esc(n.age)}</dd></div>
            <div><dt>Porte</dt><dd>${esc(n.height)}, ${esc(n.build.toLowerCase())}</dd></div>
            <div><dt>Actitud</dt><dd>${esc(n.attitude)}</dd></div>
            ${n.features.length ? `<div><dt>Rasgos</dt><dd>${n.features.map(esc).join(', ')}</dd></div>` : ''}
            <div><dt>Personalidad</dt><dd>${n.traits.map(esc).join(', ')}</dd></div>
          </dl>
          <div class="npc-sheet__desc">${esc(n.description).replace(/\n/g, '<br>')}</div>
        </section>
        ${h ? `<section class="npc-sheet__part npc-sheet__part--hidden">
          <h3>Solo para el DM</h3>
          ${statHtml(h.stats)}
          <p><b>Lo mueve</b> ${esc(h.motive)}</p>
          ${h.secret ? `<p><b>Secreto</b> ${esc(h.secret)}</p>` : ''}
          <p><b>Objetos</b> ${h.items.length ? h.items.map((i) => esc(i.name)).join(', ') : 'ninguno'}</p>
        </section>` : '<p class="npc-sheet__locked">Las estadísticas, los objetos y los secretos de este NPC solo los ven los DMs.</p>'}
        <footer class="npc-sheet__foot">
          ${h ? '<button type="button" class="npc-btn" data-copy-text>Copiar para la mesa</button><button type="button" class="npc-btn" data-copy-vtt>Copiar ficha VTT</button>' : ''}
          ${n.mine ? `<a class="npc-btn" href="npcs.html?editar=${encodeURIComponent(n.shortId)}#crear">Editar</a><button type="button" class="npc-btn npc-btn--danger" data-delete>Borrar</button>` : ''}
          ${isDm() && !n.mine ? `<button type="button" class="npc-btn npc-btn--danger" data-hide>${n.hiddenByDm ? 'Volver a mostrar' : 'Ocultar (moderación)'}</button>` : ''}
        </footer>
      </article>`);
    const copy = async (text, msg) => { try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast('No se pudo copiar', 'error'); } };
    d.querySelector('[data-copy-text]')?.addEventListener('click', () => copy(statText(n), 'Ficha copiada'));
    d.querySelector('[data-copy-vtt]')?.addEventListener('click', async () => {
      try { copy(JSON.stringify(await apiClient.get(`/npcs/${encodeURIComponent(n.shortId)}/vtt`), null, 2), 'Ficha VTT copiada'); } catch (e) { toast(e.message, 'error'); }
    });
    d.querySelector('[data-delete]')?.addEventListener('click', async () => {
      if (!confirm(`¿Borrar a ${n.name}? No devuelve el cupo del mes.`)) return;
      try { await apiClient.delete(`/npcs/${encodeURIComponent(n.shortId)}`); d.close(); toast('NPC borrado'); onChange?.(); } catch (e) { toast(e.message, 'error'); }
    });
    d.querySelector('[data-hide]')?.addEventListener('click', async () => {
      try { await apiClient.post(`/npcs/${encodeURIComponent(n.shortId)}/hide`, { hidden: !n.hiddenByDm }); d.close(); toast(n.hiddenByDm ? 'Visible otra vez' : 'NPC oculto'); onChange?.(); } catch (e) { toast(e.message, 'error'); }
    });
  }

  // ─────────────── Listado con filtros ───────────────
  /** Monta un buscador en `root`. opts: { city (fija), mine, compact } */
  function mountList(root, opts = {}) {
    const fixedCity = opts.city;
    root.innerHTML = `
      ${opts.mine ? '' : `<div class="npc-filters">
        <input type="search" data-f="q" placeholder="Buscar por nombre o NP-…" aria-label="Buscar NPC">
        ${fixedCity ? '' : `<select data-f="city" aria-label="Ciudad"><option value="">Todas las ciudades</option>${W.CITIES.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}<option value="none">Sin residencia</option></select>`}
        <select data-f="job" aria-label="Oficio"><option value="">Todos los oficios</option>${W.jobsFor(fixedCity).map((g) => `<optgroup label="${esc(g.group)}">${g.jobs.map((j) => `<option value="${j.id}">${esc(j.name)}</option>`).join('')}</optgroup>`).join('')}</select>
      </div>`}
      <div class="npc-grid" data-grid aria-live="polite"><p class="world-loading">Buscando…</p></div>
      <div class="npc-pager" data-pager></div>`;
    let page = 1, timer;
    const val = (k) => root.querySelector(`[data-f="${k}"]`)?.value || '';
    async function load() {
      const qs = new URLSearchParams({ page });
      if (opts.mine) qs.set('mine', '1');
      if (fixedCity) qs.set('city', fixedCity);
      for (const k of ['q', 'city', 'job']) if (val(k)) qs.set(k, val(k));
      const grid = root.querySelector('[data-grid]');
      try {
        const r = await apiClient.get(`/npcs?${qs}`);
        grid.innerHTML = r.npcs.length ? r.npcs.map(cardHtml).join('')
          : `<p class="world-loading">${opts.mine ? 'Todavía no creaste NPCs.' : 'No hay NPCs con esos filtros.'}</p>`;
        root.querySelector('[data-pager]').innerHTML = r.pages > 1
          ? `<button type="button" class="npc-btn" data-page="-1" ${page <= 1 ? 'disabled' : ''}>Anterior</button><span>Página ${r.page} de ${r.pages}</span><button type="button" class="npc-btn" data-page="1" ${page >= r.pages ? 'disabled' : ''}>Siguiente</button>` : '';
        opts.onTotal?.(r.total);
      } catch (e) {
        grid.innerHTML = `<p class="world-loading">${esc(e.message)}</p>`;
      }
    }
    root.addEventListener('input', (e) => { if (e.target.dataset.f) { clearTimeout(timer); timer = setTimeout(() => { page = 1; load(); }, 250); } });
    root.addEventListener('click', (e) => {
      const c = e.target.closest('[data-npc]');
      if (c) return openNpc(c.dataset.npc, { onChange: load });
      const p = e.target.closest('[data-page]');
      if (p) { page += Number(p.dataset.page); load(); }
    });
    load();
    return { reload: load };
  }

  // ─────────────── Creador tipo lego ───────────────
  const BLANK = () => ({
    name: '', race: '', age: '', build: '', height: '', features: [], traits: [], attitude: '', city: null, job: '',
    summary: '', description: '', archetype: 'plebeyo', tier: 'comun',
    scores: { fue: 8, des: 8, con: 8, int: 8, sab: 8, car: 8 }, skills: [], motive: '', secret: '', items: []
  });

  function mountCreator(root, { editRef, onSaved } = {}) {
    let st = BLANK();
    let editing = null;
    let catalog = null, fullCatalog = false;
    let quota = null;

    const chips = (key, list, max) => `<div class="npc-chips" role="group" data-chips="${key}" data-max="${max}">
      ${list.map((o) => {
        const cur = key === 'city' ? (st.city ?? (st.cityPicked ? '__none' : '')) : st[key];
        const on = max === 1 ? cur === o.id : cur.includes(o.id);
        return `<button type="button" class="npc-chip" data-chip="${o.id}" aria-pressed="${on}">${esc(o.name)}</button>`;
      }).join('')}</div>`;
    const step = (n, title, hint, body, hidden) => `<section class="npc-step${hidden ? ' npc-step--hidden' : ''}">
      <header><span class="npc-step__n">${n}</span><div><h3>${title}</h3><p>${hint}</p></div>${hidden ? '<span class="npc-lock">Oculto: solo DMs</span>' : '<span class="npc-open">Público</span>'}</header>
      ${body}</section>`;

    function render() {
      const arch = W.ARCHETYPES.find((a) => a.id === st.archetype);
      const spent = W.pointsSpent(st.scores);
      const block = W.statBlock(st);
      const full = quota && quota.limit !== null && quota.used >= quota.limit && !editing;
      root.innerHTML = `
        <p class="npc-quota">${editing ? `Editando a <strong>${esc(editing.name)}</strong> (no gasta cupo). <a href="npcs.html#crear">Crear uno nuevo</a>`
          : quota ? (quota.limit === null ? 'Sin límite de NPCs (admin).' : `Te quedan <strong>${Math.max(0, quota.limit - quota.used)}</strong> de ${quota.limit} NPCs este mes. Se renueva el ${new Date(quota.resetsAt).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'long' })}.`) : ''}</p>
        <form class="npc-form" novalidate>
          ${step(1, 'Quién es', 'Nombre, raza y edad. Sin títulos ni cargos: eso lo define el lore.', `
            <label class="npc-field"><span>Nombre</span><input name="name" maxlength="40" value="${esc(st.name)}" placeholder="Ej.: Brena Tallapiedra" autocomplete="off"></label>
            <div class="npc-field"><span>Raza</span>${chips('race', W.RACES, 1)}</div>
            <div class="npc-field"><span>Edad</span>${chips('age', W.AGES, 1)}</div>`)}
          ${step(2, 'Cómo se ve', 'Lo primero que notan los aventureros.', `
            <div class="npc-field"><span>Altura</span>${chips('height', W.HEIGHTS, 1)}</div>
            <div class="npc-field"><span>Complexión</span>${chips('build', W.BUILDS, 1)}</div>
            <div class="npc-field"><span>Rasgos distintivos <small>(hasta 2)</small></span>${chips('features', W.FEATURES, 2)}</div>
            <div class="npc-field"><span>Personalidad <small>(1 o 2)</small></span>${chips('traits', W.TRAITS, 2)}</div>
            <div class="npc-field"><span>Actitud con los aventureros</span>${chips('attitude', W.ATTITUDES, 1)}</div>`)}
          ${step(3, 'Dónde vive y de qué trabaja', 'Solo oficios de la lista. Cada ciudad suma los suyos.', `
            <div class="npc-field"><span>Ciudad</span>${chips('city', [...W.CITIES.map((c) => ({ id: c.id, name: c.name })), { id: '__none', name: 'Sin residencia' }], 1)}</div>
            <label class="npc-field"><span>Oficio</span><select name="job"><option value="">Elegí un oficio…</option>${W.jobsFor(st.city).map((g) => `<optgroup label="${esc(g.group)}">${g.jobs.map((j) => `<option value="${j.id}" ${st.job === j.id ? 'selected' : ''}>${esc(j.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>`)}
          ${step(4, 'Para que un DM lo use', 'Un resumen para encontrarlo rápido y una descripción para jugarlo.', `
            <label class="npc-field"><span>Resumen <small data-count="summary">${st.summary.length}/160</small></span><input name="summary" maxlength="160" value="${esc(st.summary)}" placeholder="Una línea: qué hace y por qué importa en una misión."></label>
            <label class="npc-field"><span>Descripción detallada <small data-count="description">${st.description.length}/1500</small></span><textarea name="description" rows="6" maxlength="1500" placeholder="Cómo habla, qué sabe, a quién conoce, qué puede ofrecer o pedir a los aventureros. Mínimo 80 caracteres.">${esc(st.description)}</textarea></label>`)}
          ${step(5, 'Estadísticas', 'Arquetipo, nivel de poder y 27 puntos para repartir (de 8 a 15).', `
            <div class="npc-field"><span>Arquetipo</span><div class="npc-chips">${W.ARCHETYPES.map((a) => `<button type="button" class="npc-chip" data-arch="${a.id}" aria-pressed="${st.archetype === a.id}" title="${esc(a.note)}">${esc(a.name)}</button>`).join('')}</div><small>${esc(arch.note)}</small></div>
            <div class="npc-field"><span>Nivel de poder</span><div class="npc-chips">${W.TIERS.map((t) => `<button type="button" class="npc-chip" data-tier="${t.id}" aria-pressed="${st.tier === t.id}">${esc(t.name)} · nv ${t.level}</button>`).join('')}</div></div>
            <div class="npc-field"><span>Características <small class="${spent === W.POINTS ? 'is-ok' : ''}">${W.POINTS - spent} puntos libres</small></span>
              <div class="npc-points">${W.ABILITIES.map(([k, l]) => `<div class="npc-point"><b>${l}</b>
                <button type="button" data-ab="${k}" data-d="-1" aria-label="Bajar ${l}" ${st.scores[k] <= 8 ? 'disabled' : ''}>−</button>
                <output>${st.scores[k]}</output>
                <button type="button" data-ab="${k}" data-d="1" aria-label="Subir ${l}" ${st.scores[k] >= 15 || W.pointsSpent({ ...st.scores, [k]: st.scores[k] + 1 }) > W.POINTS ? 'disabled' : ''}>+</button>
                <small>${signed(W.mod(st.scores[k]))}</small></div>`).join('')}</div></div>
            <div class="npc-field"><span>Habilidades <small>(${st.skills.length}/${arch.skills})</small></span>${chips('skills', W.SKILLS, arch.skills)}</div>
            <div class="npc-preview">${statHtml(block)}</div>`, true)}
          ${step(6, 'Secretos y objetos', 'Lo que los jugadores tienen que descubrir.', `
            <div class="npc-field"><span>Qué lo mueve</span>${chips('motive', W.MOTIVES, 1)}</div>
            <label class="npc-field"><span>Secreto <small>(opcional, hasta 400)</small></span><textarea name="secret" rows="3" maxlength="400" placeholder="Algo que no cuenta a cualquiera.">${esc(st.secret)}</textarea></label>
            <div class="npc-field"><span>Objetos que lleva <small>(${st.items.length}/${W.NPC_MAX_ITEMS}, del catálogo del Mercado)</small></span>
              <div class="npc-items">${st.items.map((s) => `<span class="npc-item">${esc(catalog?.find((i) => i.slug === s)?.name || s)}<button type="button" data-unitem="${esc(s)}" aria-label="Quitar">✕</button></span>`).join('')}</div>
              ${st.items.length < W.NPC_MAX_ITEMS ? '<input type="search" data-itemq placeholder="Buscar objeto para agregar…" autocomplete="off"><div class="npc-item-results" data-itemres></div>' : ''}</div>`, true)}
          <div class="npc-errors" data-errors></div>
          <div class="npc-actions"><button type="submit" class="npc-btn npc-btn--primary" ${full ? 'disabled' : ''}>${editing ? 'Guardar cambios' : full ? 'Sin cupo este mes' : 'Crear NPC'}</button></div>
        </form>`;
    }

    // Guarda los textos antes de re-renderizar (el resto vive en `st`)
    const sync = () => {
      const f = root.querySelector('form');
      if (!f) return;
      for (const k of ['name', 'summary', 'description', 'secret', 'job']) if (f[k]) st[k] = f[k].value;
    };
    const rerender = () => { const y = window.scrollY; sync(); render(); window.scrollTo(0, y); };

    root.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-chip]');
      if (chip) {
        const box = chip.closest('[data-chips]');
        const key = box.dataset.chips, max = Number(box.dataset.max), id = chip.dataset.chip;
        sync();
        if (key === 'city') { st.city = id === '__none' ? null : id; st.cityPicked = true; if (!W.jobsFor(st.city).some((g) => g.jobs.some((j) => j.id === st.job))) st.job = ''; }
        else if (max === 1) st[key] = st[key] === id ? '' : id;
        else if (st[key].includes(id)) st[key] = st[key].filter((x) => x !== id);
        else if (st[key].length < max) st[key] = [...st[key], id];
        else return toast(`Como máximo ${max}`, 'error');
        return rerender();
      }
      const a = e.target.closest('[data-arch]');
      if (a) { sync(); st.archetype = a.dataset.arch; st.skills = st.skills.slice(0, W.ARCHETYPES.find((x) => x.id === st.archetype).skills); return rerender(); }
      const t = e.target.closest('[data-tier]');
      if (t) { sync(); st.tier = t.dataset.tier; return rerender(); }
      const ab = e.target.closest('[data-ab]');
      if (ab) { sync(); st.scores[ab.dataset.ab] += Number(ab.dataset.d); return rerender(); }
      const un = e.target.closest('[data-unitem]');
      if (un) { sync(); st.items = st.items.filter((s) => s !== un.dataset.unitem); return rerender(); }
      const add = e.target.closest('[data-additem]');
      if (add) { sync(); if (!st.items.includes(add.dataset.additem)) st.items = [...st.items, add.dataset.additem]; return rerender(); }
    });

    root.addEventListener('input', async (e) => {
      const c = e.target.name && root.querySelector(`[data-count="${e.target.name}"]`);
      if (c) c.textContent = `${e.target.value.length}/${e.target.maxLength}`;
      if (e.target.matches('[data-itemq]')) {
        const q = e.target.value.trim().toLowerCase();
        const res = root.querySelector('[data-itemres]');
        if (q.length < 2) { res.innerHTML = ''; return; }
        if (!fullCatalog) { catalog = [...(catalog || []), ...(await apiClient.get('/market')).items]; fullCatalog = true; }
        const hits = catalog.filter((i) => i.name.toLowerCase().includes(q) && !st.items.includes(i.slug)).slice(0, 8);
        res.innerHTML = hits.length ? hits.map((i) => `<button type="button" data-additem="${esc(i.slug)}">${esc(i.name)}</button>`).join('') : '<p>Sin resultados</p>';
      }
    });

    root.addEventListener('submit', async (e) => {
      e.preventDefault();
      sync();
      const body = { ...st };
      delete body.cityPicked;
      const { errors } = W.validateNpc(body);
      const box = root.querySelector('[data-errors]');
      if (!st.cityPicked && !editing) errors.unshift('Elegí una ciudad (o "Sin residencia")');
      if (errors.length) {
        box.innerHTML = `<p>Falta completar:</p><ul>${errors.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
        return box.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      box.innerHTML = '';
      const btn = root.querySelector('[type=submit]');
      btn.disabled = true;
      try {
        const saved = editing
          ? await apiClient.put(`/npcs/${encodeURIComponent(editing.shortId)}`, body)
          : await apiClient.post('/npcs', body);
        toast(editing ? 'Cambios guardados' : `${saved.name} ya es parte de La Cripta`);
        if (saved.quota) quota = saved.quota;
        if (!editing) st = BLANK();
        render();
        onSaved?.(saved);
      } catch (err) {
        box.innerHTML = `<p>${esc(err.message)}</p>`;
        btn.disabled = false;
      }
    });

    (async () => {
      try { quota = await apiClient.get('/npcs/quota'); } catch { /* sin sesión: lo maneja la página */ }
      if (editRef) {
        try {
          const n = await apiClient.get(`/npcs/${encodeURIComponent(editRef)}`);
          if (n.mine && n.raw) {
            editing = n;
            st = { ...BLANK(), ...n.raw, items: (n.raw.items || []).map((i) => i.slug), cityPicked: true };
            catalog = (n.raw.items || []).map((i) => ({ slug: i.slug, name: i.name }));
          }
        } catch (err) { toast(err.message, 'error'); }
      }
      render();
    })();
  }

  window.CriptaNpcs = {
    cardHtml, openNpc, mountList, mountCreator, statText,
    setMe(u) { me = u; }
  };
})();
