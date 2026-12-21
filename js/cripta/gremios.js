// Gremios: fundar, miembros, bandera, bóveda, H.O. en el mapa de cuadros y guerra.
(function () {
  const { esc, toast } = CriptaUI;
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => Number(n).toLocaleString('es-AR');
  const RANK = { LEADER: 'Líder', COLEADER: 'Colíder', MEMBER: 'Miembro' };
  const EMBLEM = { espada: '⚔', escudo: '🛡', corona: '♛', calavera: '☠', dragon: '🐉', lobo: '🐺', cuervo: '🐦', arbol: '🌳', luna: '☾', sol: '☀', estrella: '★', llama: '🔥', martillo: '⚒', ancla: '⚓', llave: '🗝', ojo: '👁', serpiente: '🐍', torre: '♜' };
  const DEFAULT_COLORS = ['#6d4bd8', '#ece4d3', '#c9a24a', '#1e1829'];

  let me = null;       // /t1/guilds/me
  let map = null;      // /t1/guilds/map
  let cfg = null;
  let guildList = [];
  let pickedCell = null;
  const editors = {};  // id del editor -> estado de la bandera

  const idem = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());

  // ───── Bandera (SVG) ─────
  function flagSVG(b, size = 64) {
    const c = (b && b.colors) || DEFAULT_COLORS;
    const [c1, c2, c3 = c[0], c4 = c[1]] = c;
    const p = (b && b.pattern) || 'liso';
    let field = `<rect width="60" height="80" fill="${c1}"/>`;
    if (p === 'mitad') field += `<rect x="30" width="30" height="80" fill="${c2}"/>`;
    if (p === 'franjas') field += `<rect y="16" width="60" height="16" fill="${c2}"/><rect y="48" width="60" height="16" fill="${c2}"/>`;
    if (p === 'cruz') field += `<rect x="24" width="12" height="80" fill="${c2}"/><rect y="30" width="60" height="12" fill="${c2}"/>`;
    if (p === 'diagonal') field += `<polygon points="0,0 60,0 60,80" fill="${c2}"/>`;
    if (p === 'cuarteles') field += `<rect width="30" height="40" fill="${c2}"/><rect x="30" y="40" width="30" height="40" fill="${c3}"/>`;
    if (p === 'borde') field += `<rect x="6" y="6" width="48" height="68" fill="none" stroke="${c2}" stroke-width="5"/>`;
    const glyph = EMBLEM[b && b.emblem] || '✦';
    const ink = c4 || c[c.length - 1];
    return `<svg class="flag" viewBox="0 0 60 80" width="${size}" height="${size * 4 / 3}" role="img" aria-label="Bandera"><defs><clipPath id="fc${size}"><path d="M0 0h60v80L30 68 0 80z"/></clipPath></defs><g clip-path="url(#fc${size})">${field}</g><text x="30" y="46" text-anchor="middle" font-size="26" fill="${ink}" stroke="#0007" stroke-width=".6">${glyph}</text></svg>`;
  }

  // Editor de bandera: diseño, emblema y 2 a 4 colores, con vista previa.
  function bannerEditor(id, initial) {
    const o = cfg.banner;
    const st = editors[id] = { pattern: initial?.pattern || o.patterns[0], emblem: initial?.emblem || o.emblems[0], colors: [...(initial?.colors || DEFAULT_COLORS.slice(0, 3))] };
    const el = $(id);
    const draw = () => {
      el.innerHTML = `<div class="be-preview" id="${id}-pv">${flagSVG(st, 96)}</div><div class="be-fields">
        <label>Diseño<select data-k="pattern">${o.patterns.map((p) => `<option ${p === st.pattern ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
        <label>Emblema<select data-k="emblem">${o.emblems.map((p) => `<option value="${p}" ${p === st.emblem ? 'selected' : ''}>${EMBLEM[p] || ''} ${p}</option>`).join('')}</select></label>
        <div class="be-colors">${st.colors.map((c, i) => `<label class="swatch"><input type="color" value="${c}" data-color="${i}" aria-label="Color ${i + 1}"><span>${i + 1}</span></label>`).join('')}
          ${st.colors.length < o.maxColors ? '<button type="button" class="btn-secondary mini" data-addcolor>+ color</button>' : ''}
          ${st.colors.length > o.minColors ? '<button type="button" class="btn-secondary mini" data-delcolor>− color</button>' : ''}</div></div>`;
    };
    el.onchange = (e) => {
      const t = e.target;
      if (t.dataset.k) st[t.dataset.k] = t.value;
      if (t.dataset.color !== undefined) st.colors[Number(t.dataset.color)] = t.value;
      $(`${id}-pv`).innerHTML = flagSVG(st, 96);
    };
    el.oninput = (e) => { if (e.target.dataset.color !== undefined) { st.colors[Number(e.target.dataset.color)] = e.target.value; $(`${id}-pv`).innerHTML = flagSVG(st, 96); } };
    el.onclick = (e) => {
      if (e.target.dataset.addcolor !== undefined && st.colors.length < o.maxColors) { st.colors.push(DEFAULT_COLORS[st.colors.length] || '#888888'); draw(); }
      if (e.target.dataset.delcolor !== undefined && st.colors.length > o.minColors) { st.colors.pop(); draw(); }
    };
    draw();
  }
  const bannerOf = (id) => ({ pattern: editors[id].pattern, emblem: editors[id].emblem, colors: editors[id].colors });

  // ───── Render ─────
  const opt = (c) => `<option value="${esc(c.id)}">${esc(c.name)}${c.level ? ` · nv ${c.level}` : ''}</option>`;

  function renderInvites() {
    $('invites').hidden = !me.invites.length;
    $('inviteList').innerHTML = me.invites.map((i) => `<li><span class="g-flag">${flagSVG(i.guild.banner, 28)}</span><span><strong>${esc(i.guild.name)}</strong> invita a <em>${esc(i.character.name)}</em> como ${RANK[i.rank]}</span>
      <span class="g-btns"><button class="btn-primary mini" data-accept="${esc(i.id)}">Aceptar</button><button class="btn-secondary mini" data-decline="${esc(i.id)}">Rechazar</button></span></li>`).join('');
  }

  function renderCreate() {
    const free = me.characters.filter((c) => !c.guildMember);
    $('create').hidden = !!me.guild || !free.length;
    if ($('create').hidden) return;
    $('cost').textContent = fmt(cfg.createCost);
    const mine = free.map(opt).join('');
    $('fPayer').innerHTML = mine; $('fLeader').innerHTML = mine; $('fCo').innerHTML = `<option value="">Sin colíder</option>${mine}`;
    bannerEditor('createBanner');
  }

  const reqRow = (r, withGuild) => `<li><span><strong>${esc(r.character.name)}</strong>${r.character.level ? ` <small>nv ${r.character.level}</small>` : ''}${withGuild ? ` quiere entrar a <em>${esc(r.guild.name)}</em>` : ' pide entrar'}</span>
      <span class="g-btns"><button class="btn-primary mini" data-req-ok="${esc(r.id)}">Aceptar</button><button class="btn-secondary mini" data-req-no="${esc(r.id)}">Rechazar</button></span></li>`;

  function renderBrowse() {
    const free = me.characters.filter((c) => !c.guildMember);
    $('browse').hidden = !free.length || !!me.guild || !guildList.length;
    if ($('browse').hidden) return;
    $('bChar').innerHTML = free.map(opt).join('');
    const sent = new Set(me.sentRequests.map((r) => r.guild.id));
    $('guildList').innerHTML = guildList.map((g) => `<li><span class="g-flag">${flagSVG(g.banner, 28)}</span><span><strong>${esc(g.name)}</strong> <small>${g.members}/${g.maxMembers}</small>${g.ideals ? `<br><small>${esc(g.ideals)}</small>` : ''}</span>
      <span class="g-btns">${sent.has(g.id) ? '<small>Solicitud enviada</small>' : (g.members >= g.maxMembers ? '<small>Completo</small>' : `<button class="btn-secondary mini" data-ask="${esc(g.id)}">Pedir entrada</button>`)}</span></li>`).join('');
    $('sentReqs').innerHTML = me.sentRequests.map((r) => `<li>Pediste entrada a ${esc(r.guild.name)} con ${esc(r.character.name)} <button class="btn-secondary mini" data-decline="${esc(r.id)}">Cancelar</button></li>`).join('');
  }

  function renderAdmin() {
    $('adminBox').hidden = !me.isAdmin;
    if (!me.isAdmin) return;
    $('adminReqs').innerHTML = me.adminRequests.length ? me.adminRequests.map((r) => reqRow(r, true)).join('') : '<li><small>No hay solicitudes pendientes.</small></li>';
    $('aGuild').innerHTML = guildList.map((g) => `<option value="${esc(g.id)}">${esc(g.name)} (${g.members}/${g.maxMembers})</option>`).join('');
  }

  function renderMine() {
    const g = me.guild;
    $('mine').hidden = !g;
    if (!g) return;
    $('mineFlag').innerHTML = flagSVG(g.banner, 72);
    $('mineTitle').textContent = g.name;
    $('mineIdeals').textContent = g.ideals || '';
    $('vault').textContent = fmt(g.vault);
    $('mCount').textContent = `(${g.members.length}/${g.maxMembers})`;
    $('members').innerHTML = g.members.map((m) => `<li><span>${esc(m.name)} <small>nv ${m.level}${m.patron ? ' · Esmeralda' : ''}</small></span><span class="rank rank-${m.rank}">${RANK[m.rank]}</span>
      ${g.canManage && m.rank !== 'LEADER' ? `<span class="g-btns"><button class="btn-secondary mini" data-kick="${esc(m.characterId)}">Sacar</button>${g.myRanks.some((r) => r.rank === 'LEADER') ? `<button class="btn-secondary mini" data-role="COLEADER" data-char="${esc(m.characterId)}">Colíder</button><button class="btn-secondary mini" data-role="LEADER" data-char="${esc(m.characterId)}">Líder</button>` : ''}</span>` : ''}</li>`).join('');
    $('manage').hidden = !g.canManage;
    $('pending').innerHTML = g.pendingInvites.map((p) => `<li>Invitado: ${esc(p.character.name)} (${RANK[p.rank]})</li>`).join('');
    $('reqs').innerHTML = g.requests.length ? g.requests.map((r) => reqRow(r, false)).join('') : '<li><small>Sin solicitudes por ahora.</small></li>';
    const mineIds = new Set(g.myRanks.map((r) => r.characterId));
    $('vChar').innerHTML = me.characters.filter((c) => mineIds.has(c.id)).map(opt).join('');
    $('flagBox').hidden = !g.canManage;
    if (g.canManage) {
      const changes = Number(g.banner?.changes) || 0;
      $('flagCost').textContent = changes >= 1 ? `· cambiar cuesta ${fmt(cfg.bannerChangeCost)} de la bóveda` : '· el primer cambio es gratis';
      bannerEditor('editBanner', g.banner);
    }
    renderHideout();
    renderWar();
    $('wars').innerHTML = g.wars.map((w) => `<li>${w.attacker ? 'Atacaron' : 'Los atacaron'} · semana ${esc(w.weekKey)} · ${w.outcome === 'ATTACKER_WIN' ? (w.attacker ? 'victoria' : 'derrota') : (w.attacker ? 'derrota' : 'victoria')}${w.loot ? ` · botín ${fmt(w.loot)}` : ''}</li>`).join('');
  }

  function renderHideout() {
    const g = me.guild; const h = g.hideout; const t = cfg.hideout;
    if (!h) {
      $('ho').innerHTML = `<p class="craft-hint">Todavía no tienen H.O. Elegí un cuadro libre del mapa (cuesta ${fmt(t.placeCost)} de la bóveda).${g.canManage ? '' : ' Lo coloca el líder o el colíder.'}</p>`;
    } else {
      const next = h.nextUpgrade;
      $('ho').innerHTML = `<p class="ho-line">Cuadro <strong>${esc(h.cell)}</strong> · nivel <strong>${h.level}</strong>${h.storedLevel > h.level ? ' (bajó a 5: faltan patrons Esmeralda)' : ''} · ${h.revealed ? '<span class="tag tag-open">a la vista de todos</span>' : `<span class="tag tag-secret">secreto hasta el nivel ${t.revealLevel}</span>`}${h.shieldUntil && new Date(h.shieldUntil) > new Date() ? ' · <span class="tag">protegido</span>' : ''}</p>
        <p class="craft-hint">Salas ${h.tier.rooms} · tropas ${h.tier.maxTroops} · trampas ${h.tier.maxTraps} · almacén ${h.tier.storageSlots}${h.tier.miniFaction ? ' · cuenta como minifacción' : ''}</p>
        ${next && g.canManage ? `<button type="button" class="btn-secondary" id="hoUp">${next.level === 6 ? `Abrir nivel 6 (${next.needsPatrons} patrons Esmeralda: hoy ${h.patrons})` : `Subir a nivel ${next.level} · ${fmt(next.price)}`}</button>` : ''}`;
    }
    renderGrid();
  }

  function renderGrid() {
    const g = me.guild; const h = g.hideout;
    const blocked = new Set(map.blocked);
    const at = new Map(map.hideouts.map((x) => [x.cell, x]));
    const head = `<div class="gc corner"></div>${map.cols.map((c) => `<div class="gc head">${c}</div>`).join('')}`;
    let rows = '';
    for (let r = 1; r <= map.rows; r += 1) {
      rows += `<div class="gc head">${r}</div>`;
      for (const c of map.cols) {
        const cell = `${c}${r}`; const x = at.get(cell);
        if (x) rows += `<div class="gc ho ${x.own ? 'own' : ''}" title="${esc(x.guild.name)} · nivel ${x.level}">${flagSVG(x.guild.banner, 18)}</div>`;
        else if (blocked.has(cell)) rows += '<div class="gc blocked" aria-hidden="true"></div>';
        else rows += `<button type="button" class="gc free ${pickedCell === cell ? 'picked' : ''}" data-cell="${cell}" ${h || !g.canManage ? 'disabled' : ''} aria-label="Cuadro ${cell}"></button>`;
      }
    }
    $('grid').style.setProperty('--cols', map.cols.length + 1);
    $('grid').innerHTML = head + rows;
    $('gridHint').innerHTML = h ? 'Solo ves los H.O. de nivel 5 o más de otros gremios (y el tuyo). Los cuadros sin marca pueden estar ocupados por un H.O. secreto.'
      : (g.canManage ? (pickedCell ? `<button type="button" class="btn-primary" id="place">Colocar el H.O. en ${esc(pickedCell)}</button>` : 'Tocá un cuadro libre para elegirlo.') : '');
  }

  function renderWar() {
    const g = me.guild; const h = g.hideout;
    const canWar = g.canManage && h && cfg.hideout.tiers[h.level].unlocksWars;
    $('warBox').hidden = !canWar;
    if (!canWar) return;
    const targets = map.hideouts.filter((x) => !x.own);
    $('wTarget').innerHTML = targets.length ? targets.map((x) => `<option value="${esc(x.hideoutId)}">${esc(x.guild.name)} · ${esc(x.cell)} · nv ${x.level}${x.shielded ? ' (protegido)' : ''}</option>`).join('') : '<option value="">No hay H.O. a la vista</option>';
    $('wMembers').innerHTML = `<legend>Quién va (hasta ${cfg.war.maxParticipants})</legend>${g.members.map((m) => `<label><input type="checkbox" value="${esc(m.characterId)}" checked> ${esc(m.name)}</label>`).join('')}`;
  }

  // ───── Acciones ─────
  const reload = async () => {
    [me, map, guildList] = await Promise.all([apiClient.get('/t1/guilds/me'), apiClient.get('/t1/guilds/map'), apiClient.get('/t1/guilds/list')]);
    cfg = me.config;
    $('reveal').textContent = cfg.hideout.revealLevel;
    renderInvites(); renderAdmin(); renderBrowse(); renderCreate(); renderMine();
  };
  const act = async (fn, okMsg) => { try { const r = await fn(); if (okMsg) toast(typeof okMsg === 'function' ? okMsg(r) : okMsg); await reload(); return r; } catch (e) { toast(e.message, 'error'); } };

  async function onClick(e) {
    const t = e.target.closest('button'); if (!t) return;
    const gid = me.guild?.id;
    if (t.dataset.accept) return act(() => apiClient.post(`/t1/guilds/invites/${t.dataset.accept}/accept`, {}), 'Ya sos parte del gremio.');
    if (t.dataset.decline) return act(() => apiClient.post(`/t1/guilds/invites/${t.dataset.decline}/decline`, {}), 'Invitación rechazada.');
    if (t.dataset.reqOk) return act(() => apiClient.post(`/t1/guilds/requests/${t.dataset.reqOk}/accept`, {}), (r) => `${r.character.name} entró al gremio.`);
    if (t.dataset.reqNo) return act(() => apiClient.post(`/t1/guilds/requests/${t.dataset.reqNo}/reject`, {}), 'Solicitud rechazada.');
    if (t.dataset.ask) return act(() => apiClient.post(`/t1/guilds/${t.dataset.ask}/request`, { characterId: $('bChar').value }), 'Solicitud enviada.');
    if (t.dataset.kick) {
      const ok = await CriptaUI.confirm({ title: 'Sacar del gremio', body: 'El personaje deja el gremio.', confirmLabel: 'Sacar', danger: true });
      if (ok.ok) return act(() => apiClient.post(`/t1/guilds/${gid}/members/${t.dataset.kick}/remove`, {}), 'Listo.');
    }
    if (t.dataset.role) {
      const ok = await CriptaUI.confirm({ title: t.dataset.role === 'LEADER' ? 'Pasar el liderazgo' : 'Nombrar colíder', body: t.dataset.role === 'LEADER' ? 'Dejás de ser líder.' : 'El colíder actual vuelve a miembro.', confirmLabel: 'Confirmar' });
      if (ok.ok) return act(() => apiClient.post(`/t1/guilds/${gid}/role`, { characterId: t.dataset.char, role: t.dataset.role }), 'Puesto cambiado.');
    }
    if (t.dataset.cell) { pickedCell = t.dataset.cell; return renderGrid(); }
    if (t.id === 'place') {
      const ok = await CriptaUI.confirm({ title: `H.O. en ${pickedCell}`, body: `Cuesta ${fmt(cfg.hideout.placeCost)} de la bóveda. Queda en secreto hasta el nivel ${cfg.hideout.revealLevel}.`, confirmLabel: 'Colocar' });
      if (ok.ok) { const cell = pickedCell; pickedCell = null; return act(() => apiClient.post(`/t1/guilds/${gid}/hideout`, { cell }), `H.O. colocado en ${cell}.`); }
    }
    if (t.id === 'hoUp') return act(() => apiClient.post(`/t1/guilds/${gid}/hideout/upgrade`, {}), (r) => `El H.O. es nivel ${r.level}.`);
  }

  async function init() {
    $('gLogin').addEventListener('click', () => apiClient.goToLogin());
    if (!apiClient.isLoggedIn()) { $('gOut').hidden = false; return; }
    try { await reload(); } catch (e) {
      if (e.status === 401) { $('gOut').hidden = false; return; }
      $('gGate').hidden = false; $('gGate').textContent = e.status === 404 ? 'Los gremios se abren con la temporada.' : e.message; return;
    }
    $('gRoot').hidden = false;
    $('gRoot').addEventListener('click', onClick);
    $('fCreate').addEventListener('click', () => act(async () => {
      const r = await apiClient.post('/t1/guilds', { name: $('fName').value, ideals: $('fIdeals').value, payerId: $('fPayer').value, leaderId: $('fLeader').value, coLeaderId: $('fCoDni').value.trim() || $('fCo').value, banner: bannerOf('createBanner') });
      return r;
    }, (r) => `Gremio ${r.guild.name} fundado.${r.invited.length ? ' Quedó la invitación para ' + r.invited.map((i) => i.name).join(', ') + '.' : ''}`));
    $('aBtn').addEventListener('click', () => act(() => apiClient.post(`/t1/guilds/${$('aGuild').value}/members`, { characterId: $('aChar').value.trim() }), (r) => `${r.character.name} ahora es de ${r.guild.name}.`));
    $('invBtn').addEventListener('click', () => act(() => apiClient.post(`/t1/guilds/${me.guild.id}/invite`, { characterId: $('invChar').value.trim() }), 'Invitación enviada.'));
    $('vBtn').addEventListener('click', () => act(() => apiClient.post(`/t1/guilds/${me.guild.id}/vault`, { characterId: $('vChar').value, amount: Number($('vAmount').value) }), 'Aporte hecho.'));
    $('flagSave').addEventListener('click', () => act(() => apiClient.put(`/t1/guilds/${me.guild.id}/banner`, { banner: bannerOf('editBanner') }), (r) => (r.cost ? `Bandera cambiada (−${fmt(r.cost)} de la bóveda).` : 'Bandera cambiada.')));
    $('wGo').addEventListener('click', async () => {
      const ids = [...$('wMembers').querySelectorAll('input:checked')].map((i) => i.value);
      const r = await act(() => apiClient.post(`/t1/guilds/${me.guild.id}/war`, { defenderHideoutId: $('wTarget').value, participantIds: ids, generalId: me.guild.myRanks[0]?.characterId }));
      if (r) $('wResult').innerHTML = `<strong>${r.outcome === 'ATTACKER_WIN' ? 'Victoria' : 'Derrota'}</strong> contra ${esc(r.defender)}: ${r.rounds.map((x) => `${x.attacker}–${x.defender}`).join(' · ')}${r.loot ? ` · botín ${fmt(r.loot)}` : ''}`;
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
