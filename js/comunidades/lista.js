// pages/comunidades.html: mis comunidades, crear e unirse.
(function () {
  const $ = (id) => document.getElementById(id);
  const { esc, toast } = window.CriptaUI;
  const ROLE = { OWNER: 'Dueño', ADMIN: 'Admin', DM_AVANZADO: 'DM avanzado', DM: 'DM', PLAYER: 'Jugador' };
  const show = (msg) => { $('msg').hidden = false; $('msg').textContent = msg; };

  // Acepta el código pelado o el enlace completo de invitación
  const inviteCode = (text) => (/[?&]invitacion=([\w-]+)/.exec(text)?.[1] || text.trim());

  async function join(code) {
    try {
      const c = await apiClient.post(`/communities/invite/${encodeURIComponent(code)}/join`, {});
      location.href = `comunidad.html?c=${encodeURIComponent(c.slug)}`;
    } catch (e) { toast(e.message, 'error'); }
  }

  // Toda la tarjeta es el enlace; el color de cada comunidad la distingue
  const card = (c) => `<li><a href="comunidad.html?c=${encodeURIComponent(c.slug)}" style="--com:${esc(c.color || '#7b5ce8')}">
      <span class="com-tile__art"></span>
      <span class="com-badge" aria-hidden="true">${c.logo ? `<img src="${esc(c.logo)}" alt="">` : '<span class="noart noart--crest"></span>'}</span>
      <strong>${esc(c.name)}</strong>
      <small>${esc(ROLE[c.myRole] || '')}${c.visibility === 'PRIVADA' ? ' · Privada' : ' · Abierta'}</small>
    </a></li>`;

  // La tarjeta «+» la ve todo el mundo; lo que falta para crear se explica al tocarla
  const plus = `<li><button type="button" class="com-plus" data-new><span aria-hidden="true">+</span><strong>Crear mi comunidad</strong><small>Gratis, para tu servidor de Discord</small></button></li>`;
  let allowed = false;

  function create() {
    if (!apiClient.isLoggedIn()) {
      sessionStorage.setItem('postLoginReturn', new URL('comunidades.html?crear=1', location.href).href);
      location.href = 'cuenta.html#entrar';
      return;
    }
    if (!allowed) {
      show('Para crear tu comunidad, primero confirmá tu correo en Cuenta o vinculá tu Discord.');
      $('msg').insertAdjacentHTML('beforeend', ' <a href="cuenta.html">Ir a mi cuenta</a> · <a href="vincular-discord.html">Vincular Discord</a>');
      $('msg').scrollIntoView({ block: 'center' });
      return;
    }
    $('createBox').hidden = false;
    $('createBox').scrollIntoView({ block: 'start' });
    $('createForm').elements.name.focus({ preventScroll: true });
  }

  async function load() {
    const params = new URLSearchParams(location.search);
    const invite = params.get('invitacion');
    if (invite) $('joinCode').value = invite;
    $('mineBox').hidden = false;
    if (!apiClient.isLoggedIn()) {
      $('mine').innerHTML = plus;
      if (invite) show('Iniciá sesión y volvé a abrir el enlace de invitación.');
      return;
    }
    let data;
    try { data = await apiClient.get('/communities'); } catch (e) {
      return show(e.status === 404 ? 'Las comunidades todavía no están abiertas.' : e.message);
    }
    const mine = data.communities.filter((c) => !c.isDefault);
    $('joinBox').hidden = false;
    allowed = data.canCreate;
    $('mine').innerHTML = mine.map(card).join('') + plus;
    if (params.has('crear')) create();
    if (invite) $('joinBox').scrollIntoView({ block: 'center' });
    loadAll();
  }

  // Solo responde a la administración de Cripta20: para el resto la sección no aparece
  async function loadAll() {
    const me = await window.CriptaUI.getMe().catch(() => null);
    if (me?.role !== 'ADMIN') return;
    const all = await apiClient.get('/communities/all').catch(() => null);
    if (!all?.length) return;
    $('allBox').hidden = false;
    $('all').innerHTML = all.map((c) => `<li><a href="comunidad.html?c=${encodeURIComponent(c.slug)}">${esc(c.name)}</a>
      <small>${c.members} ${c.members === 1 ? 'miembro' : 'miembros'} · ${c.visibility === 'PRIVADA' ? 'privada' : 'abierta'} · plan ${esc(c.plan)}</small></li>`).join('');
  }

  $('mine').addEventListener('click', (e) => { if (e.target.closest('[data-new]')) create(); });
  $('joinForm').addEventListener('submit', (e) => { e.preventDefault(); join(inviteCode($('joinCode').value)); });

  // El nombre corto se propone solo, hasta que lo escriban a mano
  let typedSlug = false;
  $('createForm').addEventListener('input', (e) => {
    const f = $('createForm').elements;
    queueMicrotask(() => { $('slugHint').textContent = f.slug.value ? `Tu enlace: cripta20.lat/pages/comunidad.html?c=${f.slug.value}` : ''; });
    if (e.target === f.slug) typedSlug = true;
    if (e.target === f.name && !typedSlug) {
      f.slug.value = f.name.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/, '');
    }
  });
  $('createForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const button = e.submitter;
    button.disabled = true;
    try {
      const c = await apiClient.post('/communities', Object.fromEntries(new FormData($('createForm'))));
      location.href = `comunidad.html?c=${encodeURIComponent(c.slug)}#administrar`;
    } catch (err) {
      toast(err.message, 'error');
      button.disabled = false;
    }
  });

  load();
})();
