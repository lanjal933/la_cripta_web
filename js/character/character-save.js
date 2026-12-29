// Fase 6 del asistente: guardar el personaje en Cripta20.
// Depende de character-creation.js (characterState, buildCharacterSheet, criptaErrors) y cripta-ui.js.
  // En modo Cripta no se guarda una ficha ilegal: el backend la rechazaría igual.
(function () {
  const $ = (id) => document.getElementById(id);

  function refreshSaveBlock() {
    const loggedIn = apiClient.isLoggedIn();
    $('saveLoggedOut').classList.toggle('hidden', loggedIn);
    $('saveForm').classList.toggle('hidden', !loggedIn);
    if (loggedIn) loadCommunities();
    syncButtons();
  }

  // En modo Libre no hay revisión: un solo botón "Guardar".
  // En Cripta, con la ficha ilegal no se puede guardar (el resumen muestra por qué).
  function syncButtons() {
    const mode = characterState.mode;
    $('saveCommunityBox').classList.toggle('hidden', mode !== 'CRIPTA' || !!editing || $('saveCommunity').options.length < 2);
    const illegal = (mode === 'CRIPTA' && criptaErrors().length > 0) || missingErrors().length > 0;
    $('saveSubmitBtn').textContent = mode === 'CRIPTA' ? 'Guardar y mandar a revisión' : 'Guardar personaje';
    $('saveDraftBtn').classList.toggle('hidden', mode !== 'CRIPTA');
    if (editing) {
      const canSubmit = mode === 'CRIPTA' && !['PENDIENTE', 'APROBADO'].includes(editing.status);
      $('saveSubmitBtn').textContent = canSubmit ? 'Guardar y mandar a revisión' : 'Guardar cambios';
      $('saveDraftBtn').textContent = 'Guardar cambios';
      $('saveDraftBtn').classList.toggle('hidden', !canSubmit);
    }
    [$('saveSubmitBtn'), $('saveDraftBtn')].forEach((b) => {
      b.disabled = illegal;
      b.title = illegal ? 'Corregí la ficha antes de guardarla' : '';
    });
  }

  // Con comunidades propias se elige dónde juega (La Cripta primero). Sin ellas, todo queda como siempre.
  let asked = false;
  async function loadCommunities() {
    if (asked || editing) return;
    asked = true;
    let mine = [];
    try { mine = (await apiClient.get('/communities')).communities.filter((c) => !c.isDefault); } catch { return; }
    if (!mine.length) return;
    const select = $('saveCommunity');
    select.append(...mine.map((c) => new Option(c.name, c.slug)));
    select.value = new URLSearchParams(location.search).get('comunidad') || '';
    if (select.selectedIndex < 0) select.value = '';
    syncButtons();
  }
  // Solo las fichas de tipo Cripta pueden ir a una comunidad (mismas reglas)
  const chosenCommunity = () => (characterState.mode === 'CRIPTA' && !editing ? $('saveCommunity').value : '');

  function showNameError(msg) {
    const el = $('charNameError');
    el.textContent = msg || '';
    el.classList.toggle('hidden', !msg);
    $('charName').setAttribute('aria-invalid', msg ? 'true' : 'false');
  }

  async function save(event) {
    event.preventDefault();
    const intent = event.submitter?.dataset.intent || 'submit';
    const form = new FormData($('saveForm'));
    const name = String(form.get('name') || '').trim();
    const mode = characterState.mode;

    if (!name) {
      showNameError('Poné un nombre para tu personaje.');
      $('charName').focus();
      return;
    }
    if (!characterState.race || !characterState.class || !characterState.background) {
      CriptaUI.toast('Te falta elegir raza, clase o trasfondo.', 'error');
      return;
    }
    if (mode === 'CRIPTA' && criptaErrors().length) {
      CriptaUI.toast('La ficha todavía no es legal para la Cripta: revisá el resumen.', 'error');
      return;
    }
    if (missingErrors().length) {
      CriptaUI.toast(`Te falta completar la ficha: ${missingErrors()[0]}`, 'error');
      return;
    }
    showNameError('');

    const buttons = [$('saveSubmitBtn'), $('saveDraftBtn')];
    const original = event.submitter?.textContent;
    const tab = mode === 'CRIPTA' && !chosenCommunity() && editing?.mode !== 'COMUNIDAD' && intent === 'submit' && !['PENDIENTE', 'APROBADO'].includes(editing?.status) ? CriptaUI.reviewTab() : null;
    buttons.forEach((b) => (b.disabled = true));
    if (event.submitter) event.submitter.textContent = 'Guardando…';

    try {
      const data = {
        name,
        race: characterState.race,
        class: characterState.class,
        background: characterState.background,
        sheet: buildCharacterSheet()
      };
      const created = editing
        ? await apiClient.updateCharacter(editing.shortId, data)
        : chosenCommunity()
          ? await apiClient.request('/characters', { method: 'POST', headers: { 'X-Community': chosenCommunity() }, body: JSON.stringify({ ...data, mode: 'COMUNIDAD' }) })
          : await apiClient.createCharacter({ mode, ...data });

      let sent = false;
      if (mode === 'CRIPTA' && intent === 'submit' && !['PENDIENTE', 'APROBADO'].includes(editing?.status)) {
        try {
          await apiClient.characterAction(created.shortId, 'submit');
          sent = true;
          tab?.go();
        } catch (e) {
          tab?.close();
          // Quedó guardado como borrador aunque falle el envío.
          CriptaUI.toast(`Se guardó como borrador, pero no se pudo enviar: ${e.message}`, 'error');
        }
      }

      if (editing) {
        window.location.href = `ficha.html?pj=${encodeURIComponent(editing.shortId)}`;
        return;
      }
      localStorage.removeItem(STORAGE_KEY);
      const params = new URLSearchParams({ nuevo: created.shortId, ...(sent ? { enviado: '1' } : {}) });
      window.location.href = `mis-personajes.html?${params}`;
    } catch (e) {
      tab?.close();
      if (e.status === 401) {
        CriptaUI.toast('Tu sesión venció. Entrá de nuevo para guardar.', 'error');
        refreshSaveBlock();
      } else {
        const detail = e.data?.errors?.length > 1 ? ` (y ${e.data.errors.length - 1} más)` : '';
        CriptaUI.toast(`${e.message}${detail}`, 'error');
      }
      buttons.forEach((b) => (b.disabled = false));
      if (event.submitter) event.submitter.textContent = original;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('saveLoginBtn').addEventListener('click', () => apiClient.goToLogin());
    $('saveForm').addEventListener('submit', save);
    document.addEventListener('cripta:summary', syncButtons);
    $('charName').addEventListener('input', () => showNameError(''));
    refreshSaveBlock();
  });
})();
