// Avisos propios del registro de tiradas (Mesa y tablero): uno cada 12 tiradas con dados.
(function () {
  const ADS = [
    ['Plateado, Dorado y Esmeralda', 'Dados, efectos y marcos para lucir en la mesa.', '<a class="mesa-link" href="estudio.html" target="_blank" rel="noopener">Ver planes</a>'],
    ['¿Jugás con amigos?', 'Pasales La Cripta y sumalos a la mesa.', '<button class="mesa-link" type="button" data-share>Compartir</button>'],
    ['¿Tenés tu propia comunidad?', 'Usá La Cripta en tu servidor de Discord.', '<a class="mesa-link" href="comunidades.html" target="_blank" rel="noopener">Conocer más</a>']
  ];

  /**
   * `rolls` viene de lo nuevo a lo viejo; se cuenta desde la tirada más vieja para que el aviso no se corra con cada tirada.
   * Con que una persona de la mesa tenga un plan, nadie ve avisos. Sin saber aún quién es quién, tampoco se muestran.
   */
  function html(rolls, line, styles) {
    // Solo cuenta quien tiene un plan de verdad: la cuenta administradora figura como Esmeralda y los apagaba en todas sus mesas
    const on = styles && !Object.values(styles).some((u) => u.supporter ?? u.tier > 0);
    let n = 0;
    return rolls.slice().reverse().map((r) => {
      const row = line(r);
      if (!on || !(r.terms || []).some((t) => t.kind === 'dice') || ++n % 12) return row;
      const [title, text, action] = ADS[(n / 12 - 1) % ADS.length];
      // La clase no lleva "ad": los bloqueadores ocultarían el aviso propio
      return `<li class="roll-aviso"><small>Publicidad</small><p><strong>${title}</strong> ${text}</p>${action}</li>${row}`;
    }).reverse().join('');
  }

  async function share(toast) {
    const data = { title: 'La Cripta', text: 'Jugamos D&D en La Cripta', url: 'https://cripta20.lat/' };
    try {
      if (navigator.share) return await navigator.share(data);
      await navigator.clipboard.writeText(data.url);
      toast('Enlace copiado: pegáselo a tus amigos.');
    } catch (e) { if (e?.name !== 'AbortError') toast(`Pasales este enlace: ${data.url}`); }
  }

  window.MesaAvisos = { html, share };
})();
