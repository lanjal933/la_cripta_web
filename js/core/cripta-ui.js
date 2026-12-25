// Utilidades de interfaz compartidas por las páginas de Cripta20.
// Requiere api-config.js y api-client.js cargados antes.
(function () {
  const esc = (v) =>
    String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Estado: icono + texto + color (nunca solo color).
  const STATUS = {
    BORRADOR:    { label: 'Borrador',     icon: '✎', cls: 'border-silver-muted/40 text-silver-soft bg-white/5' },
    PENDIENTE:   { label: 'Falta revisión',  icon: '⌛', cls: 'border-amber-400/40 text-amber-200 bg-amber-400/10' },
    APROBADO:    { label: 'Aprobado',     icon: '✓', cls: 'border-emerald-400/40 text-emerald-200 bg-emerald-400/10' },
    SUSPENDIDO:  { label: 'Suspendido',   icon: '⛔', cls: 'border-red-400/40 text-red-200 bg-red-400/10' },
    ARCHIVADO:   { label: 'Archivado',    icon: '▣', cls: 'border-silver-muted/30 text-silver-muted bg-white/5' },
    SIN_APROBAR: { label: 'Sin aprobar',  icon: '◇', cls: 'border-violet-primary/40 text-violet-bright bg-violet-primary/10' }
  };
  const MODE = {
    CRIPTA:  { label: 'Cripta', hint: 'West Marches' },
    LIBRE:   { label: 'Libre', hint: 'Partidas externas' },
    CAMPANA: { label: 'Campaña', hint: 'Campaña privada' },
    COMUNIDAD: { label: 'Comunidad', hint: 'De otra comunidad' }
  };

  const EXP_STATUS = {
    BORRADOR:   { label: 'Borrador',   icon: '✎', cls: 'border-silver-muted/40 text-silver-soft bg-white/5' },
    ABIERTA:    { label: 'Inscripción abierta', icon: '◉', cls: 'border-emerald-400/40 text-emerald-200 bg-emerald-400/10' },
    CERRADA:    { label: 'Inscripción cerrada', icon: '◎', cls: 'border-amber-400/40 text-amber-200 bg-amber-400/10' },
    EN_CURSO:   { label: 'En curso',   icon: '⚔', cls: 'border-violet-soft/50 text-violet-bright bg-violet-primary/15' },
    FINALIZADA: { label: 'Finalizada', icon: '✓', cls: 'border-silver-muted/30 text-silver-soft bg-white/5' },
    CANCELADA:  { label: 'Cancelada',  icon: '✕', cls: 'border-red-400/40 text-red-200 bg-red-400/10' }
  };
  const SIGNUP_STATUS = {
    PENDIENTE:  { label: 'Esperando al DM', icon: '⌛', cls: 'border-amber-400/40 text-amber-200 bg-amber-400/10' },
    CONFIRMADO: { label: 'Confirmado',      icon: '✓', cls: 'border-emerald-400/40 text-emerald-200 bg-emerald-400/10' },
    ESPERA:     { label: 'Lista de espera', icon: '⋯', cls: 'border-violet-primary/40 text-violet-bright bg-violet-primary/10' },
    RETIRADO:   { label: 'Retirado',        icon: '↩', cls: 'border-silver-muted/30 text-silver-muted bg-white/5' },
    RECHAZADO:  { label: 'Rechazado',       icon: '✕', cls: 'border-red-400/40 text-red-200 bg-red-400/10' },
    ASISTIO:    { label: 'Asistió',         icon: '✓', cls: 'border-emerald-400/40 text-emerald-200 bg-emerald-400/10' },
    AUSENTE:    { label: 'Ausente',         icon: '—', cls: 'border-silver-muted/30 text-silver-muted bg-white/5' }
  };

  const pill = (map) => (s) => {
    const st = map[s] || { label: s, icon: '•', cls: '' };
    return `<span class="cripta-badge border ${st.cls}"><span aria-hidden="true">${st.icon}</span>${esc(st.label)}</span>`;
  };
  const expStatusBadge = pill(EXP_STATUS);
  const signupBadge = pill(SIGNUP_STATUS);

  // Fecha y hora en la zona del navegador, con su abreviatura (ej. "sáb 5 dic, 19:00 GMT-3")
  const fmtDateTime = (d) =>
    new Date(d).toLocaleString('es-AR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });

  // Canal de Discord donde se revisan los personajes
  const REVIEW_URL = 'https://discord.com/channels/1467738240567083133/1583710536544030770';
  // Se llama dentro del clic: abre la pestaña antes de esperar al servidor para que el navegador no la bloquee.
  const reviewTab = () => {
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    return { go: () => { if (tab) tab.location.href = REVIEW_URL; }, close: () => tab?.close() };
  };

  const statusBadge = (s, mode) => {
    if (mode === 'CRIPTA' && ['BORRADOR', 'SIN_APROBAR'].includes(s)) s = 'PENDIENTE';
    const st = STATUS[s] || { label: s, icon: '•', cls: '' };
    return `<span class="cripta-badge border ${st.cls}"><span aria-hidden="true">${st.icon}</span>${esc(st.label)}</span>`;
  };
  const modeBadge = (m) =>
    `<span class="cripta-badge border border-violet-primary/30 text-violet-soft" title="${esc(MODE[m]?.hint || '')}">${esc(MODE[m]?.label || m)}</span>`;

  // Aviso flotante breve (role=status para lectores de pantalla)
  function toast(message, type = 'ok') {
    let host = document.getElementById('criptaToasts');
    if (!host) {
      host = document.createElement('div');
      host.id = 'criptaToasts';
      host.setAttribute('role', 'status');
      host.setAttribute('aria-live', 'polite');
      host.className = 'fixed bottom-6 right-6 z-[100] flex flex-col gap-2 max-w-sm';
      document.body.appendChild(host);
    }
    const el = document.createElement('div');
    const tone = type === 'error'
      ? 'border-red-400/50 bg-[#1a0d12]/95 text-red-100'
      : 'border-violet-primary/50 bg-bg-panel/95 text-white-warm';
    el.className = `px-4 py-3 rounded-lg border backdrop-blur-md shadow-lg text-sm transition-opacity duration-300 ${tone}`;
    el.textContent = message;
    host.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, 4200);
  }

  // Diálogo de confirmación accesible (<dialog> nativo). Con `reason`, pide motivo (mín. 3 caracteres).
  // Devuelve Promise<{ ok: boolean, reason?: string }>.
  function confirmDialog({ title, body = '', confirmLabel = 'Confirmar', danger = false, reason = false, reasonLabel = 'Motivo (lo verá el jugador)' }) {
    return new Promise((resolve) => {
      const dlg = document.createElement('dialog');
      dlg.className = 'rounded-xl border border-violet-primary/40 bg-bg-panel text-white-warm p-0 w-[min(92vw,30rem)] backdrop:bg-black/70 backdrop:backdrop-blur-sm';
      dlg.innerHTML = `
        <form method="dialog" class="p-6 space-y-4">
          <h2 class="font-title text-2xl text-violet-bright">${esc(title)}</h2>
          ${body ? `<p class="text-silver-soft leading-relaxed">${esc(body)}</p>` : ''}
          ${reason ? `
            <div>
              <label for="dlgReason" class="block text-sm text-violet-soft mb-1">${esc(reasonLabel)}</label>
              <textarea id="dlgReason" rows="3" maxlength="500" class="w-full bg-bg-card border border-violet-primary/30 rounded-lg px-3 py-2 text-white-warm focus:outline-none focus:border-violet-soft focus:ring-2 focus:ring-violet-primary/40"></textarea>
              <p id="dlgReasonErr" class="hidden text-red-300 text-sm mt-1" role="alert">Escribí un motivo de al menos 3 caracteres.</p>
            </div>` : ''}
          <div class="flex justify-end gap-3 pt-2">
            <button value="cancel" class="btn-secondary !py-2 !px-5">Cancelar</button>
            <button value="ok" id="dlgOk" class="${danger ? 'bg-red-500/80 hover:bg-red-500 text-white rounded-lg font-semibold' : 'btn-primary'} !py-2 !px-5">${esc(confirmLabel)}</button>
          </div>
        </form>`;
      document.body.appendChild(dlg);
      const ta = dlg.querySelector('#dlgReason');
      ta?.addEventListener('input', () => dlg.querySelector('#dlgReasonErr').classList.add('hidden'));
      dlg.querySelector('#dlgOk').addEventListener('click', (e) => {
        if (ta && ta.value.trim().length < 3) {
          e.preventDefault();
          dlg.querySelector('#dlgReasonErr').classList.remove('hidden');
          ta.focus();
        }
      });
      dlg.addEventListener('close', () => {
        resolve({ ok: dlg.returnValue === 'ok', reason: ta?.value.trim() });
        dlg.remove();
      });
      dlg.showModal();
      (ta || dlg.querySelector('#dlgOk')).focus();
    });
  }

  let mePromise = null;
  // Usuario actual o null. Se pide una sola vez por página.
  function getMe() {
    if (!apiClient.isLoggedIn()) return Promise.resolve(null);
    if (!mePromise) mePromise = apiClient.getCurrentUser().catch(() => null);
    return mePromise;
  }

  // Sin Discord vinculado no hay revisión de ficha: a los 10 minutos de estar en la web se avisa.
  const LINK_WAIT = 10 * 60 * 1000;
  const LINK_SNOOZE = 24 * 60 * 60 * 1000;
  function remindLink(me, href) {
    if (location.pathname.endsWith('vincular-discord.html')) return;
    const key = `linkReminder:${me.id}`;
    let state;
    try {
      state = JSON.parse(localStorage.getItem(key)) || {};
      if (!state.since) { state.since = Date.now(); localStorage.setItem(key, JSON.stringify(state)); }
    } catch { state = { since: Date.now() }; }
    const due = Math.max(state.since + LINK_WAIT, state.until || 0);
    setTimeout(() => {
      if (document.getElementById('linkNotice')) return;
      const box = document.createElement('aside');
      box.id = 'linkNotice';
      box.className = 'link-notice';
      box.setAttribute('role', 'status');
      box.innerHTML = `
        <p class="link-notice__title">Vinculá tu Discord para la revisión</p>
        <p>Sin eso el bot no encuentra tu personaje y no puede revisar tu ficha. Es una sola vez y lleva un minuto.</p>
        <div class="link-notice__actions">
          <a class="btn-primary !py-2 !px-4" href="${href}">Vincular ahora</a>
          <button type="button" class="btn-secondary !py-2 !px-4">Más tarde</button>
        </div>`;
      box.querySelector('button').addEventListener('click', () => {
        try { localStorage.setItem(key, JSON.stringify({ ...state, until: Date.now() + LINK_SNOOZE })); } catch { /* sin almacenamiento */ }
        box.remove();
      });
      document.body.appendChild(box);
    }, Math.max(0, due - Date.now()));
  }

  // Inserta en la barra de navegación el acceso a la cuenta.
  async function mountAuthNav() {
    const links = document.querySelector('nav .flex.flex-wrap');
    if (!links || document.getElementById('authNav')) return;
    const inPages = location.pathname.includes('/pages/');
    const p = (f) => (inPages ? f : `pages/${f}`);

    const slot = document.createElement('div');
    slot.id = 'authNav';
    slot.className = 'flex flex-wrap items-center justify-center gap-4';
    links.appendChild(slot);

    const here = location.pathname.split('/').pop();
    const link = (file, label) =>
      `<a href="${p(file)}" class="nav-link text-sm uppercase tracking-wider ${here === file ? 'active' : ''}">${label}</a>`;

    // La cuenta vive en la franja de arriba; los enlaces, en la fila de abajo
    const account = document.querySelector('nav .site-account') || slot.appendChild(document.createElement('span'));
    const shell = window.CriptaShell || {};

    const me = await getMe();
    if (!me) {
      account.innerHTML = `<button type="button" class="acct">${shell.avatar || ''}<span class="acct__name">Iniciar sesión</span>${shell.enter || ''}</button>`;
      account.querySelector('button').addEventListener('click', () => apiClient.goToLogin());
      return;
    }
    slot.innerHTML = `
      ${me.role === 'ADMIN' ? link('admin.html', 'Panel ADMIN') : ''}`;
    account.innerHTML = `
      <span class="acct">
        <a class="acct__me" href="${p('perfil.html')}" title="Mi perfil" aria-label="Mi perfil${me.friendRequests ? `: ${me.friendRequests} solicitudes de amistad` : ''}">
          ${me.avatar ? `<img src="${esc(me.avatar)}" alt="" class="acct__pic">` : shell.avatar || ''}
          <span class="acct__name">${esc(me.username)}</span>
          ${me.friendRequests ? `<span class="acct__count">${Number(me.friendRequests)}</span>` : ''}
        </a>
        <button type="button" id="logoutBtn" class="acct__out" aria-label="Cerrar sesión" title="Cerrar sesión">${shell.exit || 'Salir'}</button>
      </span>`;
    // Sin Discord vinculado, un botón lleva a vincularlo
    if (!me.discordId && !document.getElementById('linkDiscordBtn')) {
      account.insertAdjacentHTML('beforebegin', `<a id="linkDiscordBtn" class="acct-link" href="${p('vincular-discord.html')}">Vincular Discord</a>`);
      remindLink(me, p('vincular-discord.html'));
    }
    account.querySelector('#logoutBtn').addEventListener('click', async () => {
      try { await apiClient.logout(); } catch { apiClient.setToken(null); }
      location.reload();
    });
  }


  document.addEventListener('DOMContentLoaded', mountAuthNav);

  window.CriptaUI = {
    REVIEW_URL, reviewTab, esc, statusBadge, modeBadge, expStatusBadge, signupBadge, fmtDateTime, toast,
    confirm: confirmDialog, getMe, STATUS, MODE, EXP_STATUS, SIGNUP_STATUS
  };
})();
