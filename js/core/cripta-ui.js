// Utilidades de interfaz compartidas por las páginas de Cripta20.
// Requiere api-config.js y api-client.js cargados antes.
(function () {
  const esc = (v) =>
    String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Estado: icono + texto + color (nunca solo color).
  const STATUS = {
    BORRADOR:    { label: 'Borrador',     icon: '✎', cls: 'border-silver-muted/40 text-silver-soft bg-white/5' },
    PENDIENTE:   { label: 'En revisión',  icon: '⌛', cls: 'border-amber-400/40 text-amber-200 bg-amber-400/10' },
    APROBADO:    { label: 'Aprobado',     icon: '✦', cls: 'border-emerald-400/40 text-emerald-200 bg-emerald-400/10' },
    SUSPENDIDO:  { label: 'Suspendido',   icon: '⛔', cls: 'border-red-400/40 text-red-200 bg-red-400/10' },
    ARCHIVADO:   { label: 'Archivado',    icon: '▣', cls: 'border-silver-muted/30 text-silver-muted bg-white/5' },
    SIN_APROBAR: { label: 'Sin aprobar',  icon: '◇', cls: 'border-violet-primary/40 text-violet-bright bg-violet-primary/10' }
  };
  const MODE = {
    CRIPTA:  { label: 'Cripta', hint: 'West Marches' },
    LIBRE:   { label: 'Libre', hint: 'Partidas externas' },
    CAMPANA: { label: 'Campaña', hint: 'Campaña privada' }
  };

  const EXP_STATUS = {
    BORRADOR:   { label: 'Borrador',   icon: '✎', cls: 'border-silver-muted/40 text-silver-soft bg-white/5' },
    ABIERTA:    { label: 'Inscripción abierta', icon: '◉', cls: 'border-emerald-400/40 text-emerald-200 bg-emerald-400/10' },
    CERRADA:    { label: 'Inscripción cerrada', icon: '◎', cls: 'border-amber-400/40 text-amber-200 bg-amber-400/10' },
    EN_CURSO:   { label: 'En curso',   icon: '⚔', cls: 'border-violet-soft/50 text-violet-bright bg-violet-primary/15' },
    FINALIZADA: { label: 'Finalizada', icon: '✦', cls: 'border-silver-muted/30 text-silver-soft bg-white/5' },
    CANCELADA:  { label: 'Cancelada',  icon: '✕', cls: 'border-red-400/40 text-red-200 bg-red-400/10' }
  };
  const SIGNUP_STATUS = {
    PENDIENTE:  { label: 'Esperando al DM', icon: '⌛', cls: 'border-amber-400/40 text-amber-200 bg-amber-400/10' },
    CONFIRMADO: { label: 'Confirmado',      icon: '✓', cls: 'border-emerald-400/40 text-emerald-200 bg-emerald-400/10' },
    ESPERA:     { label: 'Lista de espera', icon: '⋯', cls: 'border-violet-primary/40 text-violet-bright bg-violet-primary/10' },
    RETIRADO:   { label: 'Retirado',        icon: '↩', cls: 'border-silver-muted/30 text-silver-muted bg-white/5' },
    RECHAZADO:  { label: 'Rechazado',       icon: '✕', cls: 'border-red-400/40 text-red-200 bg-red-400/10' },
    ASISTIO:    { label: 'Asistió',         icon: '✦', cls: 'border-emerald-400/40 text-emerald-200 bg-emerald-400/10' },
    AUSENTE:    { label: 'Ausente',         icon: '—', cls: 'border-silver-muted/30 text-silver-muted bg-white/5' }
  };

  const pill = (map) => (s) => {
    const st = map[s] || { label: s, icon: '•', cls: '' };
    return `<span class="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full border ${st.cls}"><span aria-hidden="true">${st.icon}</span>${esc(st.label)}</span>`;
  };
  const expStatusBadge = pill(EXP_STATUS);
  const signupBadge = pill(SIGNUP_STATUS);

  // Fecha y hora en la zona del navegador, con su abreviatura (ej. "sáb 5 dic, 19:00 GMT-3")
  const fmtDateTime = (d) =>
    new Date(d).toLocaleString('es-AR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });

  const statusBadge = (s) => {
    const st = STATUS[s] || { label: s, icon: '•', cls: '' };
    return `<span class="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full border ${st.cls}"><span aria-hidden="true">${st.icon}</span>${esc(st.label)}</span>`;
  };
  const modeBadge = (m) =>
    `<span class="text-xs uppercase tracking-wider px-2.5 py-1 rounded-full border border-violet-primary/30 text-violet-soft" title="${esc(MODE[m]?.hint || '')}">${esc(MODE[m]?.label || m)}</span>`;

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
  function confirmDialog({ title, body = '', confirmLabel = 'Confirmar', danger = false, reason = false }) {
    return new Promise((resolve) => {
      const dlg = document.createElement('dialog');
      dlg.className = 'rounded-xl border border-violet-primary/40 bg-bg-panel text-white-warm p-0 w-[min(92vw,30rem)] backdrop:bg-black/70 backdrop:backdrop-blur-sm';
      dlg.innerHTML = `
        <form method="dialog" class="p-6 space-y-4">
          <h2 class="font-title text-2xl text-violet-bright">${esc(title)}</h2>
          ${body ? `<p class="text-silver-soft leading-relaxed">${esc(body)}</p>` : ''}
          ${reason ? `
            <div>
              <label for="dlgReason" class="block text-sm text-violet-soft mb-1">Motivo (lo verá el jugador)</label>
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

  // Inserta en la barra de navegación el acceso a la cuenta.
  async function mountAuthNav() {
    const links = document.querySelector('nav .flex.flex-wrap');
    if (!links || document.getElementById('authNav')) return;
    const inPages = location.pathname.includes('/pages/');
    const p = (f) => (inPages ? f : `pages/${f}`);

    const slot = document.createElement('div');
    slot.id = 'authNav';
    slot.className = 'flex items-center gap-4';
    links.appendChild(slot);

    const here = location.pathname.split('/').pop();
    const link = (file, label) =>
      `<a href="${p(file)}" class="nav-link text-sm uppercase tracking-wider ${here === file ? 'active' : ''}">${label}</a>`;

    const me = await getMe();
    if (!me) {
      slot.innerHTML = `<button type="button" class="nav-link text-sm uppercase tracking-wider text-violet-bright">Entrar con Discord</button>`;
      slot.querySelector('button').addEventListener('click', () => apiClient.loginWithDiscord());
      return;
    }
    slot.innerHTML = `
      ${link('mis-personajes.html', 'Mis personajes')}
      ${me.role !== 'PLAYER' ? link('panel-dm.html', 'Panel DM') : ''}
      <span class="flex items-center gap-2 text-sm text-silver-soft">
        ${me.avatar ? `<img src="${esc(me.avatar)}" alt="" class="w-6 h-6 rounded-full border border-violet-primary/40">` : ''}
        <span>${esc(me.username)}</span>
        <button type="button" id="logoutBtn" class="text-xs text-silver-muted hover:text-violet-soft underline-offset-4 hover:underline">Salir</button>
      </span>`;
    slot.querySelector('#logoutBtn').addEventListener('click', async () => {
      try { await apiClient.logout(); } catch { apiClient.setToken(null); }
      location.reload();
    });
  }

  // La barra fija cambia de alto (mobile, login): el contenido siempre arranca debajo.
  function keepMainBelowNav() {
    const nav = document.querySelector('nav.fixed');
    const main = document.querySelector('main');
    if (!nav || !main || !window.ResizeObserver) return;
    new ResizeObserver(() => { main.style.paddingTop = `${nav.offsetHeight + 16}px`; }).observe(nav);
  }

  document.addEventListener('DOMContentLoaded', () => {
    keepMainBelowNav();
    mountAuthNav();
  });

  window.CriptaUI = {
    esc, statusBadge, modeBadge, expStatusBadge, signupBadge, fmtDateTime, toast,
    confirm: confirmDialog, getMe, STATUS, MODE, EXP_STATUS, SIGNUP_STATUS
  };
})();
