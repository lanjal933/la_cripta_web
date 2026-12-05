// Panel del DM: cola de aprobación (DM+) y gestión de roles (ADMIN).
(function () {
  const { esc, statusBadge, modeBadge, toast } = CriptaUI;
  const $ = (id) => document.getElementById(id);
  let me = null;

  const ROLE_LABEL = { PLAYER: 'Jugador', DM: 'DM CRIPTA', DM_AVANZADO: 'DM CRIPTA AVANZADO', ADMIN: 'ADMIN' };
  const fmtDate = (d) => new Date(d).toLocaleString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

  // ─────────────── Tabs ───────────────

  function selectTab(name) {
    document.querySelectorAll('.panel-tab').forEach((t) => {
      const on = t.dataset.tab === name;
      t.setAttribute('aria-selected', String(on));
      t.className = `panel-tab px-4 py-2 rounded-md text-sm font-semibold transition-colors ${on ? 'bg-violet-primary/25 text-violet-bright' : 'text-silver-soft hover:text-white-warm'} ${t.dataset.tab === 'users' && me.role !== 'ADMIN' ? 'hidden' : ''}`;
    });
    $('panel-review').classList.toggle('hidden', name !== 'review');
    $('panel-expeditions').classList.toggle('hidden', name !== 'expeditions');
    $('panel-users').classList.toggle('hidden', name !== 'users');
    if (name === 'users' && !$('userRows').dataset.loaded) loadUsers('');
    if (name === 'expeditions') DMExpeditions.open(me);
  }

  // ─────────────── Aprobaciones ───────────────

  function pendingCard(c) {
    const s = c.sheet || {};
    const own = c.ownerId === me.id;
    const langs = (s.languages || []).map(esc).join(', ');
    const equip = (s.equipment || []).map((e) => `<li>${esc(e.item)}</li>`).join('');
    return `
      <article class="card" aria-labelledby="p-${esc(c.shortId)}">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="min-w-0">
            <div class="flex flex-wrap gap-2 mb-2">${statusBadge(c.status)} ${modeBadge(c.mode)}</div>
            <h2 id="p-${esc(c.shortId)}" class="font-title text-2xl text-white-warm">${esc(c.name)}</h2>
            <p class="text-silver-soft text-sm">
              <span class="font-mono text-violet-bright">${esc(c.shortId)}</span> ·
              de <strong class="text-white-warm">${esc(c.owner?.username || '—')}</strong> ·
              enviado ${fmtDate(c.updatedAt)}
            </p>
            ${c.copiedFrom ? `<p class="text-xs text-amber-200 mt-1">⚠ Copia de ${esc(c.copiedFrom.name)} (${esc(c.copiedFrom.shortId)}), nivel ${c.level}</p>` : ''}
          </div>
          <div class="flex gap-2 shrink-0">
            ${own
              ? `<p class="text-sm text-silver-muted max-w-[14rem]">Es tu personaje: tiene que revisarlo otro DM${me.role === 'ADMIN' ? ' (como admin igual podés).' : '.'}</p>`
              : ''}
            ${!own || me.role === 'ADMIN' ? `
              <button type="button" data-act="reject" data-ref="${esc(c.shortId)}" data-name="${esc(c.name)}" class="btn-secondary !py-2 !px-4 text-sm">Rechazar</button>
              <button type="button" data-act="approve" data-ref="${esc(c.shortId)}" data-name="${esc(c.name)}" class="btn-primary !py-2 !px-4 text-sm">Aprobar</button>` : ''}
          </div>
        </div>

        <dl class="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5 text-sm">
          ${[['Raza', c.race], ['Clase', c.class], ['Trasfondo', c.background], ['Nivel', c.level]]
            .map(([k, v]) => `<div class="rounded-lg bg-bg-panel/70 px-3 py-2"><dt class="text-silver-muted text-xs uppercase tracking-wider">${k}</dt><dd class="text-white-warm">${esc(v ?? '—')}</dd></div>`).join('')}
        </dl>

        <div class="grid md:grid-cols-2 gap-5 mt-5 text-sm">
          <div class="space-y-2 text-silver-soft">
            ${s.race?.bonuses ? `<p><span class="text-violet-soft">Bonos raciales:</span> ${esc(s.race.bonuses)}</p>` : ''}
            ${s.race?.skills ? `<p><span class="text-violet-soft">Habilidades raciales:</span> ${esc(s.race.skills)}</p>` : ''}
            ${s.race?.spells ? `<p><span class="text-violet-soft">Conjuros raciales:</span> ${esc(s.race.spells)}</p>` : ''}
            ${s.class?.hitDie ? `<p><span class="text-violet-soft">Dado de golpe:</span> ${esc(s.class.hitDie)}</p>` : ''}
            ${langs ? `<p><span class="text-violet-soft">Idiomas:</span> ${langs}</p>` : ''}
          </div>
          ${equip ? `<div><p class="text-violet-soft mb-1">Equipo</p><ul class="list-disc list-inside text-silver-soft space-y-0.5">${equip}</ul></div>` : ''}
        </div>
      </article>`;
  }

  async function loadPending() {
    $('pendingList').innerHTML = `<div class="card animate-pulse h-40" aria-hidden="true"></div>`;
    try {
      const list = await apiClient.pendingCharacters();
      $('pendingCount').textContent = list.length || '';
      $('pendingList').innerHTML = list.length
        ? list.map(pendingCard).join('')
        : `<div class="card text-center py-12">
             <div class="text-5xl mb-3" aria-hidden="true">✦</div>
             <p class="font-title text-xl text-violet-bright">No hay personajes esperando revisión</p>
             <p class="text-silver-soft mt-1">Cuando un jugador envíe uno, aparece acá.</p>
           </div>`;
    } catch (e) {
      $('pendingList').innerHTML = `<div class="card text-center"><p class="text-red-200 mb-4">${esc(e.message)}</p><button type="button" id="retryPending" class="btn-secondary">Reintentar</button></div>`;
      $('retryPending').addEventListener('click', loadPending);
    }
  }

  async function review(btn) {
    const { act, ref, name } = btn.dataset;
    const res = act === 'approve'
      ? await CriptaUI.confirm({ title: `Aprobar a ${name}`, body: 'Podrá participar en el West Marches. El jugador recibe una notificación.', confirmLabel: 'Aprobar' })
      : await CriptaUI.confirm({ title: `Rechazar a ${name}`, body: 'Vuelve a borrador para que el jugador lo corrija.', confirmLabel: 'Rechazar', danger: true, reason: true });
    if (!res.ok) return;

    btn.closest('article').querySelectorAll('button').forEach((b) => (b.disabled = true));
    try {
      await apiClient.characterAction(ref, act, res.reason);
      toast(act === 'approve' ? `${name} aprobado.` : `${name} devuelto a borrador.`);
    } catch (e) {
      toast(e.message, 'error');
    }
    loadPending();
  }

  // ─────────────── Usuarios (ADMIN) ───────────────

  async function loadUsers(q) {
    $('userRows').innerHTML = `<tr><td colspan="3" class="px-5 py-6 text-silver-muted">Cargando…</td></tr>`;
    try {
      const users = await apiClient.adminUsers(q);
      $('userRows').dataset.loaded = '1';
      $('userRows').innerHTML = users.length ? users.map((u) => `
        <tr class="border-b border-violet-primary/10 last:border-0">
          <td class="px-5 py-3">
            <span class="flex items-center gap-3">
              ${u.avatar ? `<img src="${esc(u.avatar)}" alt="" class="w-7 h-7 rounded-full">` : ''}
              <span class="text-white-warm">${esc(u.username)}</span>
            </span>
          </td>
          <td class="px-5 py-3 font-mono text-silver-muted">${esc(u.discordId || '—')}</td>
          <td class="px-5 py-3">
            <label class="sr-only" for="role-${esc(u.id)}">Rol de ${esc(u.username)}</label>
            <select id="role-${esc(u.id)}" data-user="${esc(u.id)}" data-name="${esc(u.username)}" data-prev="${u.role}"
              ${u.id === me.id ? 'disabled title="No podés cambiar tu propio rol"' : ''}
              class="bg-bg-panel border border-violet-primary/30 rounded-lg px-3 py-2 text-white-warm focus:outline-none focus:ring-2 focus:ring-violet-primary/40 disabled:opacity-50">
              ${Object.entries(ROLE_LABEL).map(([v, l]) => `<option value="${v}" ${u.role === v ? 'selected' : ''}>${l}</option>`).join('')}
            </select>
          </td>
        </tr>`).join('') : `<tr><td colspan="3" class="px-5 py-6 text-silver-muted">Sin resultados.</td></tr>`;
    } catch (e) {
      $('userRows').innerHTML = `<tr><td colspan="3" class="px-5 py-6 text-red-200">${esc(e.message)}</td></tr>`;
    }
  }

  async function changeRole(sel) {
    const { user, name, prev } = sel.dataset;
    const role = sel.value;
    const res = await CriptaUI.confirm({
      title: `Cambiar rol de ${name}`,
      body: `${ROLE_LABEL[prev]} → ${ROLE_LABEL[role]}. Se cerrarán sus sesiones abiertas.`,
      confirmLabel: 'Cambiar rol',
      reason: true
    });
    if (!res.ok) { sel.value = prev; return; }
    sel.disabled = true;
    try {
      await apiClient.adminSetRole(user, role, res.reason);
      sel.dataset.prev = role;
      toast(`${name} ahora es ${ROLE_LABEL[role]}.`);
    } catch (e) {
      sel.value = prev;
      toast(e.message, 'error');
    }
    sel.disabled = false;
  }

  // ─────────────── Inicio ───────────────

  function deny(msg, { login = false } = {}) {
    $('deniedMsg').textContent = msg;
    $('loginBtn').classList.toggle('hidden', !login);
    $('homeLink').classList.toggle('hidden', login);
    $('denied').classList.remove('hidden');
  }

  document.addEventListener('DOMContentLoaded', async () => {
    $('loginBtn').addEventListener('click', () => apiClient.goToLogin());
    me = await CriptaUI.getMe();
    if (!me) return deny('Entrá con tu cuenta de Discord para ver el panel.', { login: true });
    if (me.role === 'PLAYER') return deny('Este panel es para DMs y administración.');

    $('app').classList.remove('hidden');
    document.querySelectorAll('.panel-tab').forEach((t) => t.addEventListener('click', () => selectTab(t.dataset.tab)));
    $('pendingList').addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) review(b); });
    $('userRows').addEventListener('change', (e) => { if (e.target.matches('select[data-user]')) changeRole(e.target); });
    $('userSearch').addEventListener('submit', (e) => { e.preventDefault(); loadUsers($('userQuery').value.trim()); });

    // #exp-<id> (desde el tablón) abre directo la pestaña de expediciones
    selectTab(location.hash.startsWith('#exp-') ? 'expeditions' : 'review');
    loadPending();
  });
})();
