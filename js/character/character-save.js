// Fase 6 del asistente: guardar el personaje en Cripta20.
// Depende de character-creation.js (characterState, buildCharacterSheet) y cripta-ui.js.
(function () {
  const $ = (id) => document.getElementById(id);

  function refreshSaveBlock() {
    const loggedIn = apiClient.isLoggedIn();
    $('saveLoggedOut').classList.toggle('hidden', loggedIn);
    $('saveForm').classList.toggle('hidden', !loggedIn);
    syncButtons();
  }

  // En modo Libre no hay revisión: un solo botón "Guardar".
  function syncButtons() {
    const mode = new FormData($('saveForm')).get('mode');
    $('saveSubmitBtn').textContent = mode === 'CRIPTA' ? 'Guardar y enviar a revisión' : 'Guardar personaje';
    $('saveDraftBtn').classList.toggle('hidden', mode !== 'CRIPTA');
  }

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
    const mode = form.get('mode');

    if (!name) {
      showNameError('Poné un nombre para tu personaje.');
      $('charName').focus();
      return;
    }
    if (!characterState.race || !characterState.class || !characterState.background) {
      CriptaUI.toast('Te falta elegir raza, clase o trasfondo.', 'error');
      return;
    }
    showNameError('');

    const buttons = [$('saveSubmitBtn'), $('saveDraftBtn')];
    const original = event.submitter?.textContent;
    buttons.forEach((b) => (b.disabled = true));
    if (event.submitter) event.submitter.textContent = 'Guardando…';

    try {
      const created = await apiClient.createCharacter({
        mode,
        name,
        race: characterState.race.name,
        class: characterState.class.name,
        background: characterState.background.name,
        sheet: buildCharacterSheet()
      });

      let sent = false;
      if (mode === 'CRIPTA' && intent === 'submit') {
        try {
          await apiClient.characterAction(created.shortId, 'submit');
          sent = true;
        } catch (e) {
          // Quedó guardado como borrador aunque falle el envío.
          CriptaUI.toast(`Se guardó como borrador, pero no se pudo enviar: ${e.message}`, 'error');
        }
      }

      localStorage.removeItem('characterCreationState');
      const params = new URLSearchParams({ nuevo: created.shortId, ...(sent ? { enviado: '1' } : {}) });
      window.location.href = `mis-personajes.html?${params}`;
    } catch (e) {
      if (e.status === 401) {
        CriptaUI.toast('Tu sesión venció. Entrá de nuevo para guardar.', 'error');
        refreshSaveBlock();
      } else {
        CriptaUI.toast(e.message, 'error');
      }
      buttons.forEach((b) => (b.disabled = false));
      if (event.submitter) event.submitter.textContent = original;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('saveLoginBtn').addEventListener('click', () => apiClient.loginWithDiscord());
    $('saveForm').addEventListener('submit', save);
    $('saveForm').addEventListener('change', syncButtons);
    $('charName').addEventListener('input', () => showNameError(''));
    refreshSaveBlock();
  });
})();
