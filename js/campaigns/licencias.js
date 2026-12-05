// pages/licencias.html — Registro público de fuentes y licencias (Etapa 7 · 16).
// Muestra las fuentes aprobadas con su licencia y la atribución que exigen (CC BY 4.0 para los SRD).
(function () {
  const { esc } = window.CriptaUI;
  const root = () => document.getElementById('licRoot');
  async function init() {
    try {
      const list = await apiClient.contentSources();
      root().innerHTML = list.map((s) => `
        <article class="camp-section lic-item" aria-labelledby="lic-${esc(s.key)}">
          <h2 id="lic-${esc(s.key)}">${esc(s.name)}</h2>
          <span class="adm-label adm-label--${esc(s.kind)}">${esc(s.kindLabel)}</span>
          <dl>
            <dt>Licencia</dt><dd>${esc(s.license)}</dd>
            ${s.author ? `<dt>Autor</dt><dd>${esc(s.author)}</dd>` : ''}
            ${s.version ? `<dt>Versión</dt><dd>${esc(s.version)}</dd>` : ''}
            ${s.url ? `<dt>Enlace</dt><dd><a class="camp-link" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.url)}</a></dd>` : ''}
          </dl>
          ${s.attribution ? `<p class="lic-attr">${esc(s.attribution)}</p>` : ''}
        </article>`).join('') || '<p class="camp-empty">Todavía no hay fuentes registradas.</p>';
    } catch (e) {
      root().innerHTML = `<p class="camp-empty camp-empty--error" role="alert">${esc(e?.message || 'No se pudo cargar el registro.')}</p>`;
    }
  }
  document.addEventListener('DOMContentLoaded', init);
})();
