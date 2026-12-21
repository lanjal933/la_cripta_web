// Mercado: catálogo real del backend y compras con los blines de un personaje Cripta aprobado.
(function () {
  const { esc, toast } = CriptaUI;
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => Number(n).toLocaleString('es-AR');

  let catalog = { categories: [], items: [] };
  let buyers = [];
  let category = 'armas';
  let query = '';

  const buyer = () => buyers.find((c) => c.id === $('buyer').value);
  const balanceOf = (c) => c?.wallet?.balance ?? 0;

  // ─────────────── Personaje que paga ───────────────

  async function loadBuyers() {
    if (!apiClient.isLoggedIn()) { $('purseOut').hidden = false; return; }
    try {
      const chars = await apiClient.listCharacters();
      buyers = chars.filter((c) => c.mode === 'CRIPTA' && c.status === 'APROBADO');
    } catch (e) {
      if (e.status === 401) { $('purseOut').hidden = false; return; }
      toast(e.message, 'error');
    }
    if (!buyers.length) { $('purseNone').hidden = false; return; }
    $('buyer').innerHTML = buyers.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} · ${esc(c.shortId)}</option>`).join('');
    const remembered = localStorage.getItem('marketBuyer');
    if (buyers.some((c) => c.id === remembered)) $('buyer').value = remembered;
    $('purseOn').hidden = false;
    showBalance();
  }

  function showBalance() {
    $('balance').textContent = fmt(balanceOf(buyer()));
    render();
  }

  // ─────────────── Catálogo ───────────────

  function renderTabs() {
    $('tabs').innerHTML = catalog.categories.map((c) => `
      <button role="tab" type="button" data-cat="${esc(c.id)}" aria-selected="${c.id === category}" tabindex="${c.id === category ? 0 : -1}">${esc(c.name)}</button>`).join('');
  }

  // Mercado vivo: flecha con lo que cambió el valor la última semana (rojo sube, verde baja: para quien compra).
  function trendTag(i) {
    if (!i.trend) return '';
    const up = i.trend > 0;
    const pct = `${up ? '+' : ''}${String(i.trend).replace('.', ',')}%`;
    return ` <small class="ware-trend ${up ? 'up' : 'down'}" title="Cambió ${pct} esta semana${i.basePrice ? ` (valor base ${fmt(i.basePrice)})` : ''}">${up ? '▲' : '▼'} ${pct}</small>`;
  }

  function row(i) {
    const b = buyer();
    const can = b && balanceOf(b) >= i.price;
    const weight = i.kind === 'service' ? 'servicio' : i.weight ? `${fmt(i.weight)} lb` : '—';
    return `
      <li class="ware">
        <div class="ware-main">
          <p class="ware-name">${esc(i.name)}${i.hasFicha ? ` · <a class="ware-ficha" href="objeto.html?slug=${encodeURIComponent(i.slug)}">Ver ficha${i.actions != null ? ` (${i.actions} ${i.actions === 1 ? 'acción' : 'acciones'})` : ''}</a>` : ''}</p>
          ${i.description ? `<p class="ware-desc">${esc(i.description)}</p>` : ''}
        </div>
        <span class="ware-weight">${weight}</span>
        <span class="ware-price figure">${fmt(i.price)}${trendTag(i)}</span>
        <div class="ware-buy">
          ${b ? `
            <label class="sr-only" for="q-${esc(i.slug)}">Cantidad de ${esc(i.name)}</label>
            <input type="number" id="q-${esc(i.slug)}" class="ware-qty" min="1" max="20" value="1" inputmode="numeric">
            <button type="button" class="btn-secondary ware-btn" data-buy="${esc(i.slug)}" ${can ? '' : 'disabled title="No alcanzan los blines"'}>Comprar</button>` : ''}
        </div>
      </li>`;
  }

  function render() {
    renderTabs();
    const q = query.trim().toLowerCase();
    const items = catalog.items.filter((i) =>
      q ? `${i.name} ${i.description || ''} ${i.shopSubcategory || ''}`.toLowerCase().includes(q) : i.shopCategory === category);
    if (!items.length) {
      $('shop').innerHTML = `<p class="shop-empty">${q ? `Nada coincide con “${esc(query)}”.` : 'No hay objetos en esta categoría.'}</p>`;
      return;
    }
    // Agrupado por subcategoría, como secciones de un catálogo
    const groups = new Map();
    items.forEach((i) => {
      const key = q ? catalog.categories.find((c) => c.id === i.shopCategory)?.name : (i.shopSubcategory || 'General');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(i);
    });
    $('shop').innerHTML = [...groups].map(([name, list]) => `
      <section class="ware-group">
        <h2 class="ware-group-title">${esc(name)}</h2>
        <div class="ware-head" aria-hidden="true"><span>objeto</span><span>peso</span><span>precio</span><span></span></div>
        <ul class="ware-list">${list.map(row).join('')}</ul>
      </section>`).join('');
  }

  // ─────────────── Compra ───────────────

  async function buy(slug, btn) {
    const b = buyer();
    const item = catalog.items.find((i) => i.slug === slug);
    const qtyInput = document.getElementById(`q-${slug}`);
    const qty = Math.max(1, Math.min(20, parseInt(qtyInput?.value, 10) || 1));
    const total = item.price * qty;
    if (total > balanceOf(b)) return toast(`No alcanza: ${b.name} tiene ${fmt(balanceOf(b))} blines.`, 'error');

    const ok = await CriptaUI.confirm({
      title: `Comprar ${item.name}${qty > 1 ? ` ×${qty}` : ''}`,
      body: `${b.name} paga ${fmt(total)} blines y le quedan ${fmt(balanceOf(b) - total)}.${item.kind === 'service' ? ' Es un servicio: no ocupa lugar en el inventario.' : ' Va a su inventario.'}`,
      confirmLabel: `Pagar ${fmt(total)} blines`
    });
    if (!ok.ok) return;

    btn.disabled = true;
    try {
      const r = await apiClient.post('/market/buy', {
        characterId: b.id, slug, quantity: qty,
        idempotencyKey: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random())
      });
      b.wallet = { ...(b.wallet || {}), balance: r.balance };
      toast(`${b.name} compró ${item.name}${qty > 1 ? ` ×${qty}` : ''}. Quedan ${fmt(r.balance)} blines.`);
      showBalance();
    } catch (e) {
      toast(e.message, 'error');
      btn.disabled = false;
    }
  }

  // ─────────────── Inicio ───────────────

  document.addEventListener('DOMContentLoaded', async () => {
    $('purseLogin').addEventListener('click', () => apiClient.goToLogin());
    $('buyer').addEventListener('change', () => { localStorage.setItem('marketBuyer', $('buyer').value); showBalance(); });
    $('tabs').addEventListener('click', (e) => {
      const t = e.target.closest('[data-cat]');
      if (!t) return;
      category = t.dataset.cat;
      query = ''; $('search').value = '';
      render();
    });
    $('tabs').addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const ids = catalog.categories.map((c) => c.id);
      category = ids[(ids.indexOf(category) + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length];
      render();
      $('tabs').querySelector(`[data-cat="${category}"]`).focus();
    });
    $('search').addEventListener('input', (e) => { query = e.target.value; render(); });
    $('shop').addEventListener('click', (e) => {
      const b = e.target.closest('[data-buy]');
      if (b) buy(b.dataset.buy, b);
    });

    try {
      catalog = await apiClient.get('/market');
    } catch (e) {
      $('shop').innerHTML = `<p class="shop-empty">No se pudo abrir el mercado: ${esc(e.message)}</p>`;
      return;
    }
    render();
    loadBuyers();
  });
})();
