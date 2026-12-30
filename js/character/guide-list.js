// Personajes de los jugadores, para quien tiene rol de guía en Discord (solo lectura; la API responde 403 al resto)
(async () => {
  const box = document.getElementById('guideBlock');
  if (!box || !apiClient.isLoggedIn()) return;
  const { esc } = CriptaUI;
  const list = document.getElementById('guideList');
  const input = document.getElementById('guideSearch');
  const STATUS = { BORRADOR: 'Borrador', PENDIENTE: 'En revisión', APROBADO: 'Aprobado', RECHAZADO: 'Rechazado', SUSPENDIDO: 'Suspendido' };
  let turn = 0;

  async function load() {
    const mine = ++turn;
    const q = input.value.trim();
    const characters = await apiClient.get(`/characters/guide/list${q ? `?q=${encodeURIComponent(q)}` : ''}`);
    if (mine !== turn) return; // llegó tarde: ya se escribió otra cosa
    box.hidden = false;
    list.innerHTML = characters.length ? characters.map((c) => `
      <li style="display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:baseline;justify-content:space-between;padding:.6rem 0;border-bottom:1px solid rgba(126,91,239,.25)">
        <span><strong>${esc(c.name)}</strong> · ${esc(c.class)} ${Number(c.level)} · ${esc(c.owner.username)} · ${STATUS[c.status] || esc(c.status)}</span>
        <a class="btn-secondary !py-1 !px-3 text-sm" href="ficha.html?pj=${encodeURIComponent(c.shortId)}">Ver ficha</a>
      </li>`).join('') : '<li>No hay personajes con esa búsqueda.</li>';
  }

  let timer;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => load().catch(() => {}), 300); });
  load().catch(() => {}); // no es guía o la API no responde: la sección queda oculta
})();
