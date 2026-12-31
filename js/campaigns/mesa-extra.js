// Mesa: avisos con el estilo de la campaña, pie de página, acciones propias del personaje y acciones conjuntas.
(function () {
  const { esc } = window.CriptaUI;
  const A = window.CampaignsApi;
  const $ = (id) => document.getElementById(id);
  const ICON = {
    cripta: 'M12 2l8 5v10l-8 5-8-5V7z M12 7v10 M8 11h8', espada: 'M4 20l4-4 M6 14l4 4 M8 16L19 5V3h-2L6 14',
    dragon: 'M4 18c2-8 7-12 16-13-2 3-2 5 0 8-4-1-6 1-7 4-2-2-5-2-9 1z M15 8h.01', calavera: 'M12 3a8 8 0 0 0-5 14v3h10v-3a8 8 0 0 0-5-14z M9 11h.01 M15 11h.01 M10 20v-3 M14 20v-3',
    corona: 'M3 8l5 4 4-7 4 7 5-4-2 11H5z', luna: 'M19 14A8 8 0 1 1 10 5a6 6 0 0 0 9 9z'
  };
  const ACCENTS = { violeta: ['Violeta', 0], carmesi: ['Carmesí', 1], esmeralda: ['Esmeralda', 1], oceano: ['Océano', 1], oro: ['Oro', 2], abismo: ['Abismo', 2] };
  const EMBLEMS = { cripta: ['Cripta', 0], espada: ['Espada', 0], dragon: ['Dragón', 1], calavera: ['Calavera', 1], corona: ['Corona', 2], luna: ['Luna', 2] };
  // Fondos del registro y la bandeja: [nombre, nivel]
  const BACKDROPS = { '': ['Sin imagen', 0], taberna: ['Taberna', 1], bosque: ['Bosque', 1], mazmorra: ['Mazmorra', 1], cripta: ['Cripta', 1], puerto: ['Puerto', 1], nieve: ['Paso nevado', 1], pantano: ['Pantano', 1], guarida: ['Guarida', 2], volcan: ['Volcán', 2], trono: ['Trono', 2], biblioteca: ['Biblioteca', 2], ciudad: ['Ciudad', 2] };
  const backdropUrl = (image) => (!image ? '' : /^https:/i.test(image) ? image : new URL(`../images/escenas/${image}.webp`, location.href).href);
  /** Pone el fondo de la campaña en un elemento (la mesa entera o la vista previa). */
  function skin(el, l) {
    el.classList.toggle('camp-skin', !!(l.bg || l.image));
    el.style.setProperty('--camp-bg', l.bg || '#111219');
    el.style.setProperty('--camp-img', l.image ? `url("${backdropUrl(l.image)}")` : 'none');
  }
  const CATS = { action: 'Acción', bonus: 'Adicional', reaction: 'Reacción', free: 'Libre' };
  const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[k] || ICON.cripta}"/></svg>`;
  let env = null, look = { accent: 'violeta', emblem: 'cripta' }, table = null;

  // ─────────────── Avisos ───────────────

  /** Título según de qué habla el mensaje. */
  function context(message, type) {
    if (type === 'error') return ['No se pudo', 'error'];
    if (/es tu turno|turnos activados/i.test(message)) return ['Turno', 'turn'];
    if (/crítico/i.test(message)) return ['¡Crítico!', 'crit'];
    if (/pifia/i.test(message)) return ['Pifia', 'error'];
    if (/combate|iniciativa/i.test(message)) return ['Combate', 'combat'];
    if (/aprobó|rechazó|corregir|DM/.test(message)) return ['El DM', 'info'];
    if (/daño|vida|curad|PG/i.test(message)) return ['Vida', 'info'];
    return ['Listo', 'info'];
  }
  function notice(message, type = 'ok', title) {
    let host = $('mesaNotices');
    if (!host) { host = document.createElement('div'); host.id = 'mesaNotices'; host.setAttribute('role', 'status'); host.setAttribute('aria-live', 'polite'); document.body.append(host); }
    const top = document.querySelector('dialog[open]') || document.body;
    if (host.parentNode !== top) top.append(host);
    const [head, kind] = context(String(message), type);
    const el = document.createElement('div');
    el.className = `nt nt--${kind} nt-look--${look.accent}`;
    el.innerHTML = `<span class="nt__mark">${svg(look.emblem)}</span><span><strong>${esc(title || head)}</strong><span>${esc(message)}</span></span>`;
    el.addEventListener('click', () => el.remove());
    host.append(el);
    while (host.children.length > 3) host.firstElementChild.remove();
    setTimeout(() => el.classList.add('is-gone'), 4200);
    setTimeout(() => el.remove(), 4600);
  }
  // Los módulos de la mesa toman toast al cargarse: hay que reemplazarlo antes
  window.CriptaUI.toast = notice;

  // ─────────────── Estilo y pie de la campaña ───────────────

  function apply(t) {
    table = t;
    const s = t.campaign.settings;
    look = s.look || look;
    document.body.dataset.look = look.accent;
    skin(document.body, look);
    window.CampaignLook?.apply(look);
    let foot = $('campFooter');
    if (!foot) { foot = document.createElement('footer'); foot.id = 'campFooter'; foot.className = 'camp-footer'; $('mesaMain').append(foot); }
    foot.innerHTML = `<span class="camp-footer__mark">${svg(look.emblem)}</span><strong>${esc(t.campaign.name)}</strong>${s.footer ? `<span>${esc(s.footer)}</span>` : ''}
      <nav><a href="campanas.html?c=${esc(t.campaign.shortId)}">Campaña</a><a href="tablero.html?c=${esc(t.campaign.shortId)}">Tablero</a><a href="../index.html">La Cripta</a></nav>`;
    if (t.me.isDm && !$('mesaLookBtn')) {
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'mesaLookBtn'; b.className = 'mesa-tool'; b.textContent = 'Estilo';
      b.addEventListener('click', openLook);
      $('mesaSearchBtn').before(b);
    }
  }

  async function openLook() {
    const me = await window.CriptaStudio.load();
    const s = table.campaign.settings;
    const pick = (name, list, cur, draw) => Object.entries(list).map(([id, [label, tier]]) => `<label class="look__opt nt-look--${name === 'accent' ? id : look.accent}"><input type="radio" name="${name}" value="${id}" ${cur === id ? 'checked' : ''} ${tier > me.tier && cur !== id ? 'disabled' : ''}>
      <span>${draw(id)}<b>${label}</b>${tier > me.tier ? `<small>${tier === 2 ? 'Esmeralda' : 'Plateado'}</small>` : ''}</span></label>`).join('');
    const d = env.dialog('Estilo de la campaña', `<form class="look">
      <fieldset><legend>Color de acento</legend>${pick('accent', ACCENTS, look.accent, () => '<i></i>')}</fieldset>
      <fieldset><legend>Emblema</legend>${pick('emblem', EMBLEMS, look.emblem, svg)}</fieldset>
<fieldset><legend>Fondo del registro y la bandeja</legend>
        <label class="look__color"><input type="checkbox" name="useBg" ${look.bg ? 'checked' : ''} ${me.tier < 1 && !look.bg ? 'disabled' : ''}>Color propio <input type="color" name="bg" value="${esc(look.bg || '#2a1a4a')}" aria-label="Color de fondo">${me.tier < 1 ? '<small>Plateado</small>' : ''}</label>
        <div class="look__bgs">${Object.entries(BACKDROPS).map(([id, [label, tier]]) => `<label class="look__opt look__bg"><input type="radio" name="image" value="${id}" ${(look.image || '') === id ? 'checked' : ''} ${tier > me.tier && look.image !== id ? 'disabled' : ''}>
          <span ${id ? `style="background-image:url('${backdropUrl(id)}')"` : ''}><b>${label}</b>${tier > me.tier ? `<small>${tier === 2 ? 'Esmeralda' : 'Plateado'}</small>` : ''}</span></label>`).join('')}</div>
        <label class="look__foot">O una imagen tuya (enlace https)${me.tier < 2 ? ' · Esmeralda' : ''}<input name="url" type="url" maxlength="500" value="${esc(/^https:/i.test(look.image || '') ? look.image : '')}" ${me.tier < 2 ? 'disabled' : ''}></label>
        <div class="look__preview" data-preview><span>Prueba DM · Ataque</span><b>18</b></div>
        ${me.tier < 1 ? '<a class="mesa-link" href="estudio.html" target="_blank" rel="noopener">Desbloqueá colores y fondos con un plan</a>' : ''}</fieldset>
      <a class="mesa-link" href="campanas.html?c=${esc(table.campaign.shortId)}&s=config">Fondo, recuadros, texto y tipografía de la campaña</a>
      <label class="look__foot">Pie de la campaña<input name="footer" maxlength="200" value="${esc(s.footer || '')}" placeholder="Jugamos los viernes a las 21"></label>
      <p class="res__err" data-err role="alert"></p>
      <div class="hpd__btns"><button type="button" class="hpd__b" data-try>Probar aviso</button><button class="hpd__b">Guardar</button></div></form>`);
    const f = d.querySelector('form');
    const read = () => ({
      accent: f.elements.accent.value, emblem: f.elements.emblem.value,
      bg: f.elements.useBg.checked ? f.elements.bg.value : '',
      image: f.elements.url.value.trim() || f.querySelector('[name=image]:checked')?.value || ''
    });
    const preview = () => skin(d.querySelector('[data-preview]'), read());
    // Elegir un color marca «Color propio»; elegir una escena vacía el enlace para que no la tape
    f.addEventListener('input', (e) => {
      if (e.target.name === 'bg') f.elements.useBg.checked = true;
      if (e.target.name === 'image') f.elements.url.value = '';
      preview();
    });
    preview();
    d.querySelector('[data-try]').addEventListener('click', () => { const keep = look; look = read(); notice('Así se ven los avisos de tu campaña.', 'ok', table.campaign.name); look = keep; });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await A.update(env.ref, { settings: { look: read(), footer: f.elements.footer.value } });
        d.close(); await env.reload(); notice('Estilo guardado.');
      } catch (ex) { d.querySelector('[data-err]').textContent = ex.message; }
    });
  }

  // ─────────────── Acciones propias ───────────────

  /** Imagen o gif que acompaña una tirada de este personaje. */
  function media(card, label) {
    const c = card?.custom;
    if (!c || !label) return '';
    const own = c.items.find((i) => label === i.name || label.startsWith(`${i.name} ·`));
    if (own?.image) return own.image;
    const key = Object.keys(c.media).find((k) => label === k || label.startsWith(`${k} ·`));
    return key ? c.media[key] : '';
  }

  function renderCustom(card) {
    let box = $('mesaCustom');
    if (!box) { box = document.createElement('div'); box.id = 'mesaCustom'; box.className = 'mesa-custom'; $('mesaQuick').before(box); }
    if (!card) { box.innerHTML = ''; return; }
    box.innerHTML = `${(card.custom?.items || []).map((i) => `<button type="button" class="cust" data-cust="${esc(i.id)}" title="${esc(i.text || i.formula || i.name)}">${i.image ? `<img src="${esc(i.image)}" alt="">` : ''}<span><b>${esc(i.name)}</b><small>${CATS[i.cat]}${i.formula ? ` · ${esc(i.formula)}` : ''}</small></span></button>`).join('')}
      ${card.mine ? '<button type="button" class="cust cust--add" data-cust-edit>＋ Mis acciones</button>' : ''}`;
  }

  async function useCustom(id) {
    const card = env.card();
    const it = card?.custom.items.find((i) => i.id === id);
    if (!it) return;
    try {
      if (!it.formula && !it.damage) return env.add(await A.say(env.ref, card.linkId, it.id));
      const rolls = [];
      if (it.formula) rolls.push(await A.roll(env.ref, { formula: it.formula, label: it.name, linkId: card.linkId, mode: env.mode() }));
      if (it.damage) rolls.push(await A.roll(env.ref, { formula: it.damage, label: `${it.name} · daño`, linkId: card.linkId }));
      rolls.forEach(env.add);
      env.show(...rolls);
    } catch (ex) { notice(ex.message, 'error'); }
  }

  async function openActions() {
    const card = env.card();
    if (!card?.mine) return;
    const data = { items: structuredClone(card.custom?.items || []), media: { ...(card.custom?.media || {}) } };
    let names = [];
    try {
      const con = await window.MesaConsole.ensure(card.linkId);
      names = [...new Set([...(con?.entries || []).filter((e) => !e.hidden).map((e) => e.name), ...(con?.checks || []).map((k) => k.label)])];
    } catch { /* sin consola solo se arman las propias */ }
    const d = env.dialog(`Acciones de ${card.character.name}`, '<form class="custd"></form>', { wide: true });
    const f = d.querySelector('form');
    const field = (i, k, label, max, ph = '') => `<label>${label}<input data-i="${i}" data-k="${k}" maxlength="${max}" value="${esc(data.items[i][k] || '')}" placeholder="${ph}"></label>`;
    const draw = () => {
      f.innerHTML = `${data.items.map((it, i) => `<fieldset><div>${field(i, 'name', 'Nombre', 60, 'Grito de guerra')}
          <label>Tipo<select data-i="${i}" data-k="cat">${Object.entries(CATS).map(([v, l]) => `<option value="${v}" ${it.cat === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          ${field(i, 'formula', 'Tirada', 40, '1d20+5')}${field(i, 'damage', 'Daño', 40, '1d8+3')}</div>
          ${field(i, 'text', 'Texto que se canta', 500, '¡Por la Cripta!')}${field(i, 'image', 'Imagen o GIF (link https)', 500, 'https://…gif')}
          <button type="button" class="mesa-link" data-del="${i}">Quitar</button></fieldset>`).join('')}
        <button type="button" class="hpd__b" data-new>＋ Nueva acción</button>
        ${names.length ? `<h3 class="mesa-h3">Imagen para una acción normal</h3><div class="custd__media"><select data-mk>${names.map((n) => `<option>${esc(n)}</option>`).join('')}</select><input data-mv placeholder="https://…gif" maxlength="500"><button type="button" class="hpd__b" data-madd>Agregar</button></div>
        <ul class="custd__list">${Object.entries(data.media).map(([k, v]) => `<li><img src="${esc(v)}" alt=""><span>${esc(k)}</span><button type="button" class="mesa-link" data-mdel="${esc(k)}">Quitar</button></li>`).join('')}</ul>` : ''}
        <p class="res__err" data-err role="alert"></p><div class="hpd__btns"><button class="hpd__b">Guardar</button></div>`;
    };
    f.addEventListener('input', (e) => { const t = e.target; if (t.dataset.k) data.items[t.dataset.i][t.dataset.k] = t.value; });
    f.addEventListener('click', (e) => {
      const b = e.target.closest('button[type=button]');
      if (!b) return;
      if (b.dataset.del) data.items.splice(Number(b.dataset.del), 1);
      else if (b.dataset.new !== undefined) data.items.push({ name: '', cat: 'action' });
      else if (b.dataset.mdel) delete data.media[b.dataset.mdel];
      else if (b.dataset.madd !== undefined) {
        const v = f.querySelector('[data-mv]').value.trim();
        if (!/^https:\/\//i.test(v)) { f.querySelector('[data-err]').textContent = 'Pegá un link que empiece con https://'; return; }
        data.media[f.querySelector('[data-mk]').value] = v;
      }
      draw();
    });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      try { await A.saveActions(env.ref, card.linkId, data); d.close(); await env.reload(); notice('Acciones guardadas en tu personaje.'); }
      catch (ex) { f.querySelector('[data-err]').textContent = ex.message; }
    });
    draw();
  }

  // ─────────────── Acciones conjuntas ───────────────

  function openJoint() {
    const d = env.dialog('Acción conjunta', `<form class="look">
      <label class="look__foot">¿Qué van a intentar?<input name="title" maxlength="80" required placeholder="Empujar la puerta de piedra"></label>
      <label class="look__foot">Dificultad (opcional)<input name="dc" type="number" min="1" max="40" placeholder="15"></label>
      <p class="mesa-note">Aparece en el registro y cada uno se suma con su tirada. Con dificultad, sale bien si la supera la mitad.</p>
      <p class="res__err" data-err role="alert"></p><div class="hpd__btns"><button class="hpd__b">Proponer</button></div></form>`);
    d.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      try { env.add(await A.joint(env.ref, { title: f.get('title'), dc: f.get('dc') })); d.close(); }
      catch (ex) { d.querySelector('[data-err]').textContent = ex.message; }
    });
  }

  function jointHtml(r, rolls) {
    const { id, dc } = r.context;
    const joined = rolls.filter((x) => x.context?.joint === id && !x.context.voided).reverse();
    const ok = dc ? joined.filter((x) => x.total >= dc).length : 0;
    const sum = joined.reduce((n, x) => n + x.total, 0);
    const verdict = !joined.length ? 'Nadie se sumó todavía.' : dc ? `${ok} de ${joined.length} superan CD ${dc}: ${ok * 2 >= joined.length ? '<b class="ok">lo logran</b>' : '<b class="no">no lo logran</b>'}` : `Total ${sum} · mejor ${Math.max(...joined.map((x) => x.total))}`;
    return `<li class="roll--joint"><p class="joint__title">Acción conjunta: <strong>${esc(r.label)}</strong></p>
      <ul>${joined.map((x) => `<li><span>${esc(x.character?.name || x.user)}</span><b class="${dc ? (x.total >= dc ? 'ok' : 'no') : ''}">${x.total}</b></li>`).join('')}</ul>
      <p>${verdict}</p>
      <div class="joint__join"><label>Mi modificador <input type="number" min="-20" max="30" value="0"></label><button type="button" class="hpd__b" data-join="${esc(id)}" data-title="${esc(r.label)}">Sumarme</button></div></li>`;
  }

  async function join(btn) {
    const mod = Math.trunc(Number(btn.parentElement.querySelector('input').value) || 0);
    btn.disabled = true;
    try {
      const r = await A.roll(env.ref, { formula: `1d20 ${mod < 0 ? '-' : '+'} ${Math.abs(mod)}`, label: `Conjunta · ${btn.dataset.title}`, joint: btn.dataset.join, linkId: env.card()?.linkId });
      env.add(r); env.show(r);
    } catch (ex) { notice(ex.message, 'error'); btn.disabled = false; }
  }

  function init(e) {
    env = e;
    document.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-cust],[data-cust-edit],[data-join]');
      if (!b) return;
      if (b.dataset.cust) useCustom(b.dataset.cust);
      else if (b.dataset.join) join(b);
      else openActions();
    });
    const j = document.createElement('button');
    j.type = 'button'; j.className = 'mesa-link'; j.textContent = 'Acción conjunta';
    j.addEventListener('click', openJoint);
    $('mesaBuild').after(j);
  }

  /** Lo que merece aviso cuando lo tira otra persona. */
  function onRoll(r, me) {
    if (r.userId === me) return;
    const t = r.terms?.[0];
    const d20 = t?.kind === 'dice' && t.sides === 20 && t.count === 1 ? t.results[0] : null;
    const who = r.character?.name || r.user || '';
    if (d20 === 20) notice(`${who}: ${r.label || 'tirada'} (${r.total})`, 'ok', '¡Crítico!');
    else if (d20 === 1) notice(`${who}: ${r.label || 'tirada'}`, 'ok', 'Pifia');
    else if (r.context?.kind === 'conjunta') notice(`${r.label}: sumate desde el registro.`, 'ok', 'Acción conjunta');
    else if (r.context?.combat === 'start' || r.context?.combat === 'round') notice(r.label, 'ok', 'Combate');
  }

  window.MesaExtra = { init, apply, notice, media, renderCustom, jointHtml, onRoll };
})();
