// Cuenta por correo: entrar, crear cuenta, confirmar correo y restablecer contraseña.
(function () {
  const page = document.currentScript.dataset.page;
  const $ = (id) => document.getElementById(id);
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function showError(el, msg) {
    el.textContent = msg || '';
    el.hidden = !msg;
  }

  // Botón ocupado mientras espera la respuesta
  async function busy(btn, label, fn) {
    const original = btn.textContent;
    btn.disabled = true;
    btn.textContent = label;
    try { return await fn(); } finally { btn.disabled = false; btn.textContent = original; }
  }

  // Vuelve a la página desde la que se pidió entrar (solo mismo origen)
  function goBack() {
    const back = sessionStorage.getItem('postLoginReturn');
    sessionStorage.removeItem('postLoginReturn');
    try {
      const u = back && new URL(back);
      if (u && u.origin === location.origin && !/\/(cuenta|verificar|restablecer)\.html/.test(u.pathname)) {
        location.replace(u.href);
        return;
      }
    } catch { /* URL rara: al inicio */ }
    location.replace('../index.html');
  }

  // Mostrar u ocultar la contraseña
  document.querySelectorAll('.pw-toggle').forEach((b) => b.addEventListener('click', () => {
    const input = $(b.dataset.for);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    b.textContent = show ? 'ocultar' : 'ver';
    b.setAttribute('aria-pressed', String(show));
    b.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
  }));

  // Reenvío con espera visible de 60 s
  function cooldown(btn, seconds = 60) {
    const label = btn.textContent;
    btn.disabled = true;
    let left = seconds;
    btn.textContent = `Podés reenviar en ${left} s`;
    const t = setInterval(() => {
      left -= 1;
      if (left <= 0) { clearInterval(t); btn.disabled = false; btn.textContent = label; }
      else btn.textContent = `Podés reenviar en ${left} s`;
    }, 1000);
  }

  // ─────────────── cuenta.html ───────────────
  if (page === 'cuenta') {
    if (apiClient.isLoggedIn()) {
      CriptaUI.getMe().then((me) => { if (me) goBack(); });
    }
    let lastEmail = '';
    const tabs = [...document.querySelectorAll('[role="tab"]')];
    const panels = { entrar: $('panel-entrar'), crear: $('panel-crear') };

    function select(name, focus = false) {
      $('panel-enviado').hidden = true;
      document.querySelector('.tabs').hidden = false;
      tabs.forEach((t) => {
        const on = t.dataset.tab === name;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        panels[t.dataset.tab].hidden = !on;
        if (on && focus) t.focus();
      });
      history.replaceState(null, '', `#${name}`);
      const first = panels[name].querySelector('input');
      if (first && !focus) first.focus({ preventScroll: true });
    }
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(t.dataset.tab));
      t.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
          select(next.dataset.tab, true);
        }
      });
    });
    select(location.hash === '#crear' ? 'crear' : 'entrar');

    function showSent(email) {
      lastEmail = email;
      $('sentTo').textContent = email;
      Object.values(panels).forEach((p) => (p.hidden = true));
      document.querySelector('.tabs').hidden = true;
      $('panel-enviado').hidden = false;
      $('panel-enviado').querySelector('h1').focus?.();
    }

    $('loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = $('loginEmail').value.trim();
      const password = $('loginPassword').value;
      const err = $('loginError');
      if (!EMAIL_RE.test(email) || !password) return showError(err, 'Completá tu correo y tu contraseña.');
      showError(err, '');
      await busy(e.submitter || e.target.querySelector('[type=submit]'), 'Entrando…', async () => {
        try {
          await apiClient.loginEmail(email, password);
          goBack();
        } catch (ex) {
          if (ex.data?.needsVerification) {
            err.innerHTML = '';
            err.append(ex.message + ' ');
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'link-inline';
            b.textContent = 'Mandarme otro enlace';
            b.addEventListener('click', async () => {
              await apiClient.resendVerification(email).catch(() => {});
              showSent(email);
            });
            err.append(b);
            err.hidden = false;
          } else {
            showError(err, ex.message);
          }
        }
      });
    });

    $('signupForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('signupName').value.trim();
      const email = $('signupEmail').value.trim();
      const password = $('signupPassword').value;
      const err = $('signupError');
      if (name.length < 2) return showError(err, 'Poné un nombre de al menos 2 caracteres.');
      if (!EMAIL_RE.test(email)) return showError(err, 'Ese correo no parece válido.');
      if (password.length < 10) return showError(err, 'La contraseña tiene que tener al menos 10 caracteres.');
      showError(err, '');
      await busy(e.target.querySelector('[type=submit]'), 'Creando…', async () => {
        try {
          await apiClient.registerEmail(name, email, password);
          showSent(email);
          cooldown($('resendBtn'));
        } catch (ex) {
          showError(err, ex.message);
        }
      });
    });

    $('resendBtn').addEventListener('click', async () => {
      try {
        await apiClient.resendVerification(lastEmail);
        $('resendNote').textContent = 'Listo: si la cuenta está pendiente, te llega otro enlace.';
      } catch (ex) {
        $('resendNote').textContent = ex.message;
      }
      cooldown($('resendBtn'));
    });
    $('backToLogin').addEventListener('click', () => select('entrar'));
    $('discordBtn').addEventListener('click', () => {
      // Mantiene la vuelta guardada por goToLogin
      window.location.href = `${apiClient.baseURL}/auth/discord`;
    });
  }

  // ─────────────── verificar.html ───────────────
  if (page === 'verificar') {
    const token = new URLSearchParams(location.search).get('token');
    // El token no queda en el historial ni en la barra
    history.replaceState(null, '', location.pathname);
    const fail = (msg) => {
      $('vLoading').hidden = true;
      $('vFail').hidden = false;
      $('vFailMsg').textContent = msg;
    };
    if (!token) fail('Falta el código del enlace. Abrí el enlace completo del correo.');
    else {
      apiClient.verifyEmail(token)
        .then((r) => {
          $('vLoading').hidden = true;
          $('vName').textContent = r.username || '';
          $('vOk').hidden = false;
        })
        .catch((ex) => fail(ex.status === 0 ? ex.message : 'El enlace no es válido, ya se usó o venció. Pedí uno nuevo.'));
    }
    $('vResendForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = $('vEmail').value.trim();
      if (!EMAIL_RE.test(email)) { $('vResendNote').textContent = 'Ese correo no parece válido.'; return; }
      const btn = e.target.querySelector('[type=submit]');
      await busy(btn, 'Enviando…', async () => {
        try {
          await apiClient.resendVerification(email);
          $('vResendNote').textContent = 'Listo: si la cuenta está pendiente, te llega otro enlace.';
        } catch (ex) { $('vResendNote').textContent = ex.message; }
      });
      cooldown(btn);
    });
  }

  // ─────────────── restablecer.html ───────────────
  if (page === 'restablecer') {
    const token = new URLSearchParams(location.search).get('token');
    if (token) {
      history.replaceState(null, '', location.pathname);
      $('rAsk').hidden = true;
      $('rSet').hidden = false;
    }
    $('rAskForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = $('rEmail').value.trim();
      if (!EMAIL_RE.test(email)) return showError($('rAskError'), 'Ese correo no parece válido.');
      showError($('rAskError'), '');
      const btn = e.target.querySelector('[type=submit]');
      await busy(btn, 'Enviando…', async () => {
        try {
          const r = await apiClient.forgotPassword(email);
          $('rAskNote').textContent = r.message;
        } catch (ex) { showError($('rAskError'), ex.message); }
      });
      cooldown(btn);
    });
    $('rSetForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const password = $('rPassword').value;
      if (password.length < 10) return showError($('rSetError'), 'La contraseña tiene que tener al menos 10 caracteres.');
      showError($('rSetError'), '');
      await busy(e.target.querySelector('[type=submit]'), 'Guardando…', async () => {
        try {
          await apiClient.resetPassword(token, password);
          CriptaUI.toast('Contraseña nueva guardada.');
          setTimeout(() => location.replace('../index.html'), 900);
        } catch (ex) { showError($('rSetError'), ex.message); }
      });
    });
  }
})();
