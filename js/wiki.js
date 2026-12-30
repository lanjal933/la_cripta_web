// Lo que comparten la enciclopedia y su editor: tipos de artículo y enlaces [[así]].
(function () {
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // [clave, singular, plural, datos sugeridos para la ficha]
  const KINDS = [
    ['CRONICA', 'Crónica', 'Crónicas', []],
    ['LUGAR', 'Lugar', 'Lugares', ['Tipo', 'Gobierno', 'Población', 'Clima']],
    ['PERSONAJE', 'Personaje', 'Personajes', ['Raza', 'Ocupación', 'Alineamiento', 'Estado']],
    ['FACCION', 'Facción', 'Facciones', ['Líder', 'Sede', 'Objetivo', 'Alineamiento']],
    ['CRIATURA', 'Criatura', 'Criaturas', ['Hábitat', 'Peligro', 'Comportamiento']],
    ['OBJETO', 'Objeto', 'Objetos', ['Tipo', 'Rareza', 'Dueño actual']],
    ['DEIDAD', 'Deidad', 'Deidades', ['Dominios', 'Símbolo', 'Alineamiento']],
    ['EVENTO', 'Evento', 'Eventos', ['Era', 'Lugar', 'Bandos']],
    ['HISTORIA', 'Historia', 'Historias', []],
    ['OTRO', 'Otro', 'Otros', []]
  ];
  const kind = (k) => KINDS.find((x) => x[0] === k) || KINDS[KINDS.length - 1];
  // Secciones sugeridas al escribir cada tipo de artículo
  const SECTIONS = {
    CRONICA: ['Lo que pasó', 'Quiénes participaron', 'Consecuencias'],
    LUGAR: ['Descripción', 'Geografía', 'Habitantes', 'Puntos de interés', 'Historia'],
    PERSONAJE: ['Apariencia', 'Personalidad', 'Historia', 'Relaciones', 'Motivaciones'],
    FACCION: ['Propósito', 'Estructura', 'Aliados y enemigos', 'Historia'],
    CRIATURA: ['Apariencia', 'Comportamiento', 'Hábitat', 'En combate'],
    OBJETO: ['Descripción', 'Poderes', 'Historia', 'Paradero'],
    DEIDAD: ['Dominios', 'Mandamientos', 'Culto', 'Mitos'],
    EVENTO: ['Antecedentes', 'Desarrollo', 'Consecuencias'],
    HISTORIA: ['Comienzo', 'Desarrollo', 'Final'],
    OTRO: ['Descripción', 'Historia']
  };
  const template = (k) => (SECTIONS[k] || SECTIONS.OTRO).map((t) => `## ${t}\n\n`).join('');
  const norm = (t) => String(t).trim().toLocaleLowerCase('es');

  const com = new URLSearchParams(location.search).get('c') || '';
  /** Dirección dentro del mundo actual. */
  const url = (page, params = {}) => {
    const q = new URLSearchParams({ ...(com ? { c: com } : {}), ...params }).toString();
    return page + (q ? `?${q}` : '');
  };

  const encode = (s) => encodeURIComponent(s).replace(/\(/g, '%28').replace(/\)/g, '%29');

  /** Markdown con [[Título]] y [[Título|texto]]. `writer`: los que faltan llevan a crearlos. */
  function render(text, articles, writer) {
    const byTitle = new Map(articles.map((a) => [norm(a.title), a]));
    const md = String(text || '').replace(/\[\[([^\[\]|\n]+?)(?:\|([^\[\]\n]+?))?\]\]/g, (_, title, label) => {
      const hit = byTitle.get(norm(title));
      const shown = (label || title).trim();
      return `[${shown}](${hit ? url('blog.html', { p: hit.slug }) : `#falta:${encode(title.trim())}`})`;
    });
    const box = document.createElement('div');
    box.innerHTML = CriptaMarkdown.render(md, 2);
    box.querySelectorAll('a[href^="#falta:"]').forEach((a) => {
      const title = decodeURIComponent(a.getAttribute('href').slice(7));
      a.className = 'wiki-missing';
      a.title = `«${title}» todavía no está escrito`;
      if (writer) a.href = url('blog-editor.html', { nuevo: title });
      else a.removeAttribute('href');
    });
    return box.innerHTML;
  }

  window.CriptaWiki = { KINDS, kind, com, url, render, template, esc };
})();
