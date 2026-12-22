// Facciones de la Temporada 1: lore, afiliación, puntos, recompensas y venta de objetos.
// Todo viene de /api/t1, que responde 404 antes del lanzamiento: en ese caso queda el cartel "Próximamente".
(function () {
  const { esc, toast } = CriptaUI;
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => Number(n).toLocaleString('es-AR');
  const GROUPS = { herbolaria: 'Herbolaria', minerales: 'Minerales', animales: 'Animales', magicos: 'Mágicos' };

  let data = null;
  let chars = [];
  let state = null; // estado del personaje elegido
  const char = () => chars.find((c) => c.id === $('who')?.value);

  const specialtyChips = (f) => Object.entries(f.specialties).filter(([, v]) => v).map(([g, v]) =>
    `<span class="fac-chip ${v}">${GROUPS[g]} · ${v === 'principal' ? 'principal' : 'secundaria'}</span>`).join('');

  function card(f) {
    const mine = state?.member && state.faction.slug === f.slug;
    const canJoin = state && !state.member && state.canJoin;
    return `
    <article class="card fac-card" id="f-${esc(f.slug)}">
      <header>
        <p class="fac-kind">${f.kind === 'CITY' ? `Facción de ciudad · ${esc(f.city)}` : `Facción privada${f.city ? ` · ${esc(f.city)}` : ''}`}</p>
        <h3 class="font-title text-2xl text-violet-primary">${esc(f.name)}</h3>
        <p class="fac-tag">${esc(f.tagline)}</p>
      </header>
      <p>${esc(f.concept)}</p>
      <div class="fac-cols">
        <div><h4>Objetivos</h4><ul>${f.objectives.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
        <div><h4>Cómo se juega</h4><ul>${f.roleplay.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
      </div>
      <p><strong>Ventajas:</strong> ${esc(f.advantages)}</p>
      <p class="fac-limits"><strong>Límites:</strong> ${esc(f.limits)}</p>
      <div class="fac-foot">${specialtyChips(f)}
        ${mine ? '<span class="fac-chip mine">Tu facción</span>' : canJoin ? `<button type="button" class="btn-secondary" data-join="${esc(f.slug)}">Afiliarme</button>` : ''}
      </div>
    </article>`;
  }

  function rewardRow(r) {
    const items = (list) => list.map((i) => `${i.quantity > 1 ? `${i.quantity}× ` : ''}${esc(i.name)}`).join(', ');
    let what;
    if (r.tier === 'chest') {
      what = `<div class="rw-choices">${r.choices.map((c, i) => `
        <button type="button" class="btn-secondary" data-claim="${r.points}" data-choice="${i}" ${r.reached && !r.claimed ? '' : 'disabled'}>
          ${esc(c.label)}: ${[c.blines ? `${fmt(c.blines)} blines` : '', items(c.items)].filter(Boolean).join(' + ')}</button>`).join('')}</div>`;
    } else {
      what = `<p>${[r.blines ? `${fmt(r.blines)} blines` : '', items(r.items)].filter(Boolean).join(' + ')}</p>
        <button type="button" class="btn-secondary" data-claim="${r.points}" data-choice="0" ${r.reached && !r.claimed ? '' : 'disabled'}>Retirar</button>`;
    }
    return `<li class="rw ${r.claimed ? 'done' : r.reached ? 'ready' : ''}"><span class="rw-pts">${fmt(r.points)} PF</span><div><strong>${esc(r.title)}${r.tier === 'chest' ? ' (elegí 1 de 3)' : ''}</strong>${what}</div>${r.claimed ? '<span class="rw-state">retirada</span>' : ''}</li>`;
  }

  function panel() {
    if (!apiClient.isLoggedIn()) return '<p>Entrá con tu cuenta para afiliarte.</p>';
    if (!chars.length) return '<p>Necesitás un personaje <strong>Cripta aprobado</strong> para afiliarte.</p>';
    const head = `<label for="who" class="purse-label">Personaje</label>
      <select id="who" class="purse-select">${chars.map((c) => `<option value="${esc(c.id)}" ${state?.id === c.id ? 'selected' : ''}>${esc(c.name)} · nivel ${c.level}</option>`).join('')}</select>`;
    if (!state) return head;
    if (!state.member) return `${head}<p class="fac-note">${state.canJoin ? 'Elegí una facción abajo para afiliarte.' : esc(state.reason || '')}</p>`;
    const pct = Math.min(100, (state.points / data.maxPoints) * 100);
    return `${head}
      <p class="fac-note">Pertenecés a <strong>${esc(state.faction.name)}</strong>. <button type="button" class="btn-secondary" id="leave">Dejar la facción</button></p>
      <div class="fac-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${data.maxPoints}" aria-valuenow="${state.points}"><span style="width:${pct}%"></span></div>
      <p class="fac-note">${fmt(state.points)} / ${fmt(data.maxPoints)} puntos de facción. Se ganan al jugar partidas.</p>
      <ul class="rw-list">${state.rewards.map(rewardRow).join('')}</ul>
      <div class="fac-sell"><h4>Vender un objeto a una facción</h4>
        <p class="fac-note">Se paga entre -5% y +30% del valor (puede ser pérdida). Si no es tu facción hay arancel. La especialidad mejora el pago.</p>
        <div class="fac-sell-row"><select id="sellItem" class="purse-select"><option value="">Cargando inventario…</option></select>
        <select id="sellFac" class="purse-select">${data.factions.map((f) => `<option value="${esc(f.slug)}">${esc(f.name)}</option>`).join('')}</select>
        <button type="button" class="btn-secondary" id="sellGo">Vender</button></div><p class="fac-note" id="sellInfo"></p></div>`;
  }

  async function loadState() {
    const c = char() || chars[0];
    if (!c) { state = null; return; }
    try { state = { id: c.id, ...(await apiClient.get(`/t1/factions/me/${encodeURIComponent(c.id)}`)) }; } catch (e) { toast(e.message, 'error'); state = { id: c.id, member: false, canJoin: false, reason: e.message }; }
  }

  function render() {
    $('facPanel').innerHTML = panel();
    const city = data.factions.filter((f) => f.kind === 'CITY');
    const priv = data.factions.filter((f) => f.kind !== 'CITY');
    $('factionsContainer').innerHTML = `<h2 class="fac-h">Facciones de ciudad</h2>${city.map(card).join('')}<h2 class="fac-h">Facciones privadas</h2>${priv.map(card).join('')}`;
    if (state?.member) loadInventory();
  }

  async function loadInventory() {
    const sel = $('sellItem'); if (!sel) return;
    try {
      const inv = await apiClient.get(`/characters/${encodeURIComponent(state.id)}/inventory`);
      const rows = inv.entries.filter((e) => !e.equipped && e.item.type !== 'servicio');
      sel.innerHTML = rows.length ? rows.map((e) => `<option value="${esc(e.item.slug)}">${esc(e.item.name)} ×${e.quantity} (${fmt(e.item.value)})</option>`).join('') : '<option value="">Sin objetos sueltos</option>';
    } catch { sel.innerHTML = '<option value="">No se pudo leer el inventario</option>'; }
  }

  async function act(fn) {
    try { await fn(); await loadState(); render(); } catch (e) { toast(e.message, 'error'); }
  }

  async function init() {
    try { data = await apiClient.get('/t1/factions'); } catch { return; } // 404 antes de la fecha: queda el "Próximamente"
    $('facSearch').hidden = true;
    $('facPanel').hidden = false;
    if (apiClient.isLoggedIn()) {
      try { chars = (await apiClient.listCharacters()).filter((c) => c.mode === 'CRIPTA' && c.status === 'APROBADO'); } catch { /* sin sesión válida */ }
    }
    await loadState();
    render();

    document.addEventListener('change', async (e) => {
      if (e.target.id === 'who') { await loadState(); render(); }
      if (e.target.id === 'sellItem' || e.target.id === 'sellFac') preview();
    });
    document.addEventListener('click', (e) => {
      const j = e.target.closest('[data-join]');
      if (j) act(async () => { await apiClient.post('/t1/factions/join', { characterId: state.id, factionSlug: j.dataset.join }); toast('Te afiliaste.'); });
      if (e.target.id === 'leave') act(async () => { if ((await CriptaUI.confirm({ title: 'Dejar la facción', body: 'Conservás tus puntos, pero tendrás que esperar para afiliarte de nuevo.', confirmLabel: 'Dejarla' })).ok) { await apiClient.post('/t1/factions/leave', { characterId: state.id }); } });
      const c = e.target.closest('[data-claim]');
      if (c) act(async () => { const r = await apiClient.post('/t1/factions/claim', { characterId: state.id, points: Number(c.dataset.claim), choice: Number(c.dataset.choice) }); toast(`Retiraste: ${r.reward}.`); });
      if (e.target.id === 'sellGo') sell();
    });
  }

  async function preview() {
    const item = $('sellItem')?.value; const fac = $('sellFac')?.value;
    if (!item) { if ($('sellInfo')) $('sellInfo').textContent = ''; return; }
    try {
      const r = await apiClient.get(`/t1/factions/sell-preview?characterId=${encodeURIComponent(state.id)}&itemSlug=${encodeURIComponent(item)}&factionSlug=${encodeURIComponent(fac)}`);
      $('sellInfo').textContent = `Podrías recibir entre ${fmt(r.min)} y ${fmt(r.max)} blines${r.linked ? ' (sin arancel)' : ''}${r.specialty ? ` · ${r.specialty === 'principal' ? 'especialidad principal' : 'especialidad secundaria'}` : ''}.`;
    } catch (e) { $('sellInfo').textContent = e.message; }
  }

  async function sell() {
    const item = $('sellItem').value; const fac = $('sellFac').value;
    if (!item) return;
    const ok = await CriptaUI.confirm({ title: 'Vender objeto', body: `${$('sellInfo').textContent} El resultado exacto se sortea al vender.`, confirmLabel: 'Vender' });
    if (!ok.ok) return;
    act(async () => {
      const r = await apiClient.post('/t1/factions/sell', { characterId: state.id, factionSlug: fac, itemSlug: item, idempotencyKey: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random() });
      toast(`${r.item.name} vendido a ${r.faction.name}: ${r.net >= 0 ? '+' : ''}${fmt(r.net)} blines (${r.pct}% del valor${r.tariff ? `, arancel ${r.tariff}` : ''}).`);
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
