// Lo que es de pago: candado, bloque apagado y la ventana que explica cómo tenerlo.
(function () {
  const LOCK = '<svg class="com-lock" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3"/></svg>';
  const PLANS = {
    1: { name: 'Grupo', price: 'US$8 por mes', gets: ['Mensajes propios y resumen semanal', 'Moneda y nombres a tu gusto', 'Paneles de trabajar y buscar partida', 'Bóveda, 3 cofres y 100 objetos'] },
    2: { name: 'Comunidad', price: 'US$12 por mes', gets: ['Todo lo de Grupo', 'Ficha a medida: campos, color y privacidad', 'Tienda dentro de Discord', 'Aprobación y puntaje de DMs', '6 cofres y 500 objetos'] }
  };
  const PAY = 'https://www.patreon.com/c/Santhiago/membership';

  /** La marca junto al nombre de una función paga; apagada si hoy no está disponible. */
  const tag = (min, off) => ` <em class="com-tag com-paid ${off ? 'is-off' : ''}">${LOCK}Plan ${PLANS[min].name}</em>`;
  /** Si está bloqueado se ve apagado y al tocarlo abre la ventana (los campos deshabilitados no dan clics). */
  const lock = (html, min, off) => (off
    ? `<div class="com-locked">${html}<button type="button" class="com-locked__hit" data-plan="${min}" aria-label="Disponible con el plan ${PLANS[min].name}. Ver cómo tenerlo"></button></div>`
    : html);

  function open(min) {
    const p = PLANS[min] || PLANS[1];
    let d = document.getElementById('planModal');
    if (!d) {
      d = document.body.appendChild(document.createElement('dialog'));
      d.id = 'planModal';
      d.className = 'com-modal';
      d.setAttribute('aria-labelledby', 'planTitle');
      d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    }
    d.innerHTML = `<div class="com-modal__body">
      <button type="button" class="com-modal__close" data-close aria-label="Cerrar">×</button>
      <h2 id="planTitle">${LOCK} Es del plan ${p.name}</h2>
      <p>${p.price}. Lo paga la comunidad, no cada jugador.</p>
      <ul class="com-modal__gets">${p.gets.map((g) => `<li>${g}</li>`).join('')}</ul>
      <p>Después de suscribirte, entrá a la sección <b>Plan</b> de tu comunidad y conectá tu Patreon.</p>
      <div class="com-row"><a class="btn-primary" href="${PAY}" target="_blank" rel="noopener">Suscribirme en Patreon</a><a class="btn-secondary" href="para-tu-servidor.html#planes">Comparar planes</a></div>
    </div>`;
    d.showModal();
  }

  document.addEventListener('click', (e) => {
    const hit = e.target.closest('[data-plan]');
    if (hit) open(Number(hit.dataset.plan));
  });

  window.CriptaPlans = { tag, lock, open };
})();
