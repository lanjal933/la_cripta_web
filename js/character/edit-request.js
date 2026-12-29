// Pedir a un guía verificado la edición de un personaje Cripta ya aprobado (se aprueba en Discord).
(function () {
  const esc = (v) => String(v).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

  /** Botón según el estado. Solo para el dueño de un PJ Cripta aprobado. */
  function html(c, size) {
    if (c.mode !== 'CRIPTA' || c.communityId || c.status !== 'APROBADO') return '';
    if (c.editUnlockedUntil) {
      const until = new Date(c.editUnlockedUntil).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' });
      return `<a class="btn-primary ${size}" href="creacion-personaje.html?editar=${encodeURIComponent(c.shortId)}" title="Un guía aprobó la edición: se guarda una vez">Editar ficha (hasta el ${until})</a>`;
    }
    if (c.editPending) return `<button type="button" class="btn-secondary ${size}" data-edit-cancel="${esc(c.shortId)}" title="Un guía verificado la tiene que aprobar en Discord">Edición pedida · Cancelar</button>`;
    return `<button type="button" class="btn-secondary ${size}" data-edit-ask="${esc(c.shortId)}">Pedir edición</button>`;
  }

  document.addEventListener('click', async (e) => {
    const btn = e.target.closest?.('[data-edit-ask], [data-edit-cancel]');
    if (!btn) return;
    const asking = btn.hasAttribute('data-edit-ask');
    const ref = asking ? btn.dataset.editAsk : btn.dataset.editCancel;
    const answer = await CriptaUI.confirm(asking
      ? { title: 'Pedir edición', body: 'Un guía verificado tiene que aprobarla. Después podés corregir la ficha de este personaje y guardarla una vez. No crea uno nuevo, y el nivel y la experiencia no cambian.', confirmLabel: 'Mandar pedido', reason: true, reasonLabel: '¿Qué querés corregir? (mínimo 10 letras)' }
      : { title: 'Cancelar el pedido', body: '¿Cancelar el pedido de edición?', confirmLabel: 'Cancelar pedido' });
    if (!answer.ok) return;
    btn.disabled = true;
    const url = `/characters/${encodeURIComponent(ref)}/edit-request`;
    try {
      if (asking) await apiClient.post(url, { reason: answer.reason });
      else await apiClient.delete(url);
      location.reload();
    } catch (err) {
      CriptaUI.toast(err.message, 'error');
      btn.disabled = false;
    }
  });

  window.PjEdit = { html };
})();
