// Crafteos: mesa de trabajo, saquito de materiales y libro de recetas del Taller General.
(function () {
  const { esc, toast } = CriptaUI;
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => Number(n).toLocaleString('es-AR');
  const GROUP_NAMES = { herbolaria: 'Herbolaria', minerales: 'Minerales', animales: 'Animales', magicos: 'Mágicos' };

  let chars = [];
  let recipes = [];
  let groups = [];            // saquito: [{ group, materials: [{slug,name,rarity,quantity}] }]
  let group = 'herbolaria';
  const table = new Map();    // slug -> cantidad puesta en la mesa
  const MAX_SLOTS = 9;

  const char = () => chars.find((c) => c.id === $('buyer').value);
  const allMaterials = () => groups.flatMap((g) => g.materials);
  const nameOf = (slug) => allMaterials().find((m) => m.slug === slug)?.name || slug;
  const have = (slug) => allMaterials().find((m) => m.slug === slug)?.quantity || 0;
  const rarClass = (r) => `rar-${r.replace(' ', '-')}`;

  // La mesa coincide con una receta si tiene exactamente sus materiales y cantidades.
  const matching = () => recipes.find((r) => r.ingredients.length === table.size && r.ingredients.every((i) => table.get(i.material) === i.quantity));

  function renderBag() {
    $('bagTabs').innerHTML = groups.map((g) => `<button role="tab" type="button" data-group="${g.group}" aria-selected="${g.group === group}">${GROUP_NAMES[g.group]}</button>`).join('');
    const g = groups.find((x) => x.group === group);
    $('bag').innerHTML = (g?.materials || []).map((m) => {
      const free = m.quantity - (table.get(m.slug) || 0);
      return `<li><button type="button" class="bag-item ${rarClass(m.rarity)}" data-add="${esc(m.slug)}" ${free > 0 ? '' : 'disabled'}>
        <span class="bag-name">${esc(m.name)}</span><span class="bag-rarity">${esc(m.rarity)}</span><span class="bag-qty">${free}</span></button></li>`;
    }).join('');
  }

  function renderGrid() {
    const slots = [...table];
    $('grid').innerHTML = Array.from({ length: MAX_SLOTS }, (_, i) => {
      const s = slots[i];
      return s
        ? `<button type="button" class="slot filled" data-remove="${esc(s[0])}" aria-label="Sacar una unidad de ${esc(nameOf(s[0]))}"><span class="slot-name">${esc(nameOf(s[0]))}</span><span class="slot-n">${s[1]}</span></button>`
        : '<div class="slot" aria-hidden="true"></div>';
    }).join('');
  }

  function renderResult() {
    const out = $('result');
    $('accept').disabled = true;
    if (!table.size) { out.innerHTML = 'Poné materiales en la mesa para ver qué podés crear.'; return; }
    const r = matching();
    if (!r) {
      const partial = recipes.filter((x) => [...table].every(([slug, n]) => x.ingredients.some((i) => i.material === slug && i.quantity >= n)));
      out.innerHTML = partial.length
        ? `Todavía no es una receta. Podría ser: ${partial.slice(0, 4).map((x) => `<strong>${esc(x.name)}</strong>`).join(', ')}${partial.length > 4 ? '…' : ''}.`
        : 'Esa combinación no crea nada. Abrí la lista de recetas.';
      return;
    }
    const bal = char()?.wallet?.balance ?? 0;
    const enough = bal >= r.fee.fee;
    out.innerHTML = `<strong>${esc(r.name)}</strong>
      <div class="craft-fee">${r.fee.gratis ? 'Tu taller: gratis' : `Taller General: ${r.fee.discounted ? `<span class="was">${fmt(r.fee.base)}</span><span class="disc">${fmt(r.fee.fee)} blines (con descuento)</span>` : `${fmt(r.fee.fee)} blines`}`}</div>
      ${r.otherInputs.length ? `<div class="craft-fee">Además se necesita: ${esc(r.otherInputs.join(', '))} (lo resuelve el taller).</div>` : ''}
      ${enough ? '' : '<div class="craft-missing">No alcanzan los blines.</div>'}`;
    $('accept').disabled = !enough;
  }

  const refresh = () => { renderBag(); renderGrid(); renderResult(); };

  function add(slug) {
    if ((table.get(slug) || 0) >= have(slug)) return;
    if (!table.has(slug) && table.size >= MAX_SLOTS) return toast('La mesa está llena.', 'error');
    table.set(slug, (table.get(slug) || 0) + 1);
    refresh();
  }
  function removeOne(slug) {
    const n = (table.get(slug) || 0) - 1;
    if (n <= 0) table.delete(slug); else table.set(slug, n);
    refresh();
  }

  // ─── Libro de recetas ───
  function renderBook() {
    const q = $('bookSearch').value.trim().toLowerCase();
    const list = recipes.filter((r) => !q || `${r.name} ${r.ingredients.map((i) => i.name).join(' ')}`.toLowerCase().includes(q));
    $('recipes').innerHTML = list.map((r) => {
      const can = r.ingredients.every((i) => have(i.material) >= i.quantity);
      return `<li><button type="button" class="recipe" data-recipe="${esc(r.marketId)}">
        <span class="recipe-name">${esc(r.name)}</span>${can ? '<span class="can">podés hacerla</span>' : ''}
        <div class="recipe-ing">${r.ingredients.map((i) => `${i.quantity}× ${esc(i.name)}`).join(' · ')}</div></button></li>`;
    }).join('') || '<li class="recipe-ing">Ninguna receta coincide.</li>';
  }
  function pickRecipe(marketId) {
    const r = recipes.find((x) => x.marketId === marketId);
    table.clear();
    for (const i of r.ingredients) table.set(i.material, Math.min(i.quantity, have(i.material)));
    $('book').hidden = true;
    refresh();
    const miss = r.ingredients.filter((i) => have(i.material) < i.quantity);
    if (miss.length) toast(`Te faltan: ${miss.map((i) => `${i.quantity - have(i.material)}× ${i.name}`).join(', ')}`, 'error');
  }

  // ─── Fabricar ───
  async function accept() {
    const r = matching();
    if (!r) return;
    const c = char();
    const ok = await CriptaUI.confirm({
      title: `Fabricar ${r.name}`,
      body: r.fee.gratis ? `${c.name} gasta los materiales de la mesa y fabrica en su taller, gratis.` : `${c.name} gasta los materiales de la mesa y paga ${fmt(r.fee.fee)} blines al Taller General.`,
      confirmLabel: r.fee.gratis ? 'Fabricar' : `Pagar ${fmt(r.fee.fee)} blines`
    });
    if (!ok.ok) return;
    $('accept').disabled = true;
    try {
      const res = await apiClient.post('/t1/crafting/craft', {
        characterId: c.id, marketId: r.marketId,
        idempotencyKey: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()
      });
      c.wallet = { ...(c.wallet || {}), balance: res.balance };
      toast(`${c.name} fabricó ${res.item.name}.`);
      table.clear();
      await loadBag();
      showBalance();
    } catch (e) {
      toast(e.message, 'error');
      renderResult();
    }
  }

  function showBalance() { $('balance').textContent = fmt(char()?.wallet?.balance ?? 0); refresh(); }

  async function loadBag() {
    groups = (await apiClient.get(`/t1/crafting/bag/${encodeURIComponent(char().id)}`)).groups;
    refresh();
  }

  async function start() {
    try { await apiClient.get('/t1/status'); } catch {
      $('craftGate').hidden = false;
      $('craftGate').textContent = 'El Taller General todavía no abrió sus puertas.';
      return;
    }
    if (!apiClient.isLoggedIn()) { $('purseOut').hidden = false; return; }
    try {
      chars = (await apiClient.listCharacters()).filter((c) => c.mode === 'CRIPTA' && c.status === 'APROBADO');
    } catch (e) {
      if (e.status === 401) { $('purseOut').hidden = false; return; }
      return toast(e.message, 'error');
    }
    if (!chars.length) { $('purseNone').hidden = false; return; }
    $('buyer').innerHTML = chars.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} · ${esc(c.shortId)}</option>`).join('');
    $('purseOn').hidden = false;
    try {
      const r = await loadRecipes();
      $('feePct').textContent = r.feePct;
      $('craftLayout').hidden = false;
      await loadBag();
      showBalance();
    } catch (e) { toast(e.message, 'error'); }
  }

  // Las tarifas dependen del personaje: su facción puede rebajar las recetas de su especialidad.
  async function loadRecipes() {
    const r = await apiClient.get(`/t1/crafting/recipes?characterId=${encodeURIComponent($('buyer').value)}`);
    recipes = r.recipes;
    return r;
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('purseLogin').addEventListener('click', () => apiClient.goToLogin());
    $('buyer').addEventListener('change', async () => {
      table.clear();
      try { await loadRecipes(); } catch (e) { toast(e.message, 'error'); }
      await loadBag(); showBalance(); renderBook();
    });
    $('bagTabs').addEventListener('click', (e) => { const t = e.target.closest('[data-group]'); if (t) { group = t.dataset.group; renderBag(); } });
    $('bag').addEventListener('click', (e) => { const b = e.target.closest('[data-add]'); if (b) add(b.dataset.add); });
    $('grid').addEventListener('click', (e) => { const b = e.target.closest('[data-remove]'); if (b) removeOne(b.dataset.remove); });
    $('clear').addEventListener('click', () => { table.clear(); refresh(); });
    $('accept').addEventListener('click', accept);
    $('openBook').addEventListener('click', () => { $('book').hidden = false; renderBook(); $('bookSearch').focus(); });
    $('closeBook').addEventListener('click', () => { $('book').hidden = true; });
    $('book').addEventListener('click', (e) => { if (e.target === $('book')) $('book').hidden = true; });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('book').hidden = true; });
    $('bookSearch').addEventListener('input', renderBook);
    $('recipes').addEventListener('click', (e) => { const b = e.target.closest('[data-recipe]'); if (b) pickRecipe(b.dataset.recipe); });
    start();
  });
})();
