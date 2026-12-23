// Markdown seguro para la ficha (historia, notas, rasgos, descripciones de objetos).
// Todo el texto se escapa primero; solo se generan etiquetas conocidas y enlaces/imágenes
// con URL http(s), relativas o ancla. Sin HTML crudo.
// Soporta: títulos, párrafos con saltos de línea, **negrita**, *cursiva*, ~~tachado~~, `código`,
// bloques ``` ```, citas >, listas anidadas (-, *, +, 1.), listas de tareas [ ] / [x],
// enlaces, imágenes, separador --- y tablas | a | b |.
(function () {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  /** URL permitida (ya escapada para atributo) o null. */
  function safeUrl(raw) {
    const url = String(raw || '').trim().replace(/^<|>$/g, '');
    if (!url) return null;
    if (/^(https?:|mailto:)/i.test(url) || /^(\/|\.{1,2}\/|#|[\w-]+(\/|\.|$))/.test(url) && !/^[\w+.-]+:/.test(url)) return esc(url);
    return null;
  }

  // ─── En línea ───
  function inline(src) {
    const codes = [];
    // 1) código en línea: se aparta antes de cualquier otro formato
    let s = String(src).replace(/`([^`\n]+)`/g, (_, c) => { codes.push(`<code>${esc(c)}</code>`); return `\u0000${codes.length - 1}\u0000`; });
    // 2) imágenes y enlaces (sobre el texto crudo, escapando cada parte)
    const out = [];
    const re = /(!?)\[([^\]\n]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g;
    let last = 0, m;
    while ((m = re.exec(s))) {
      out.push(fmt(esc(s.slice(last, m.index))));
      const url = safeUrl(m[3]);
      const title = m[4] ? ` title="${esc(m[4])}"` : '';
      if (!url) out.push(fmt(esc(m[0])));
      else if (m[1]) out.push(`<img src="${url}" alt="${esc(m[2])}"${title} loading="lazy" decoding="async">`);
      else out.push(`<a href="${url}"${title}${/^https?:/i.test(m[3]) ? ' target="_blank" rel="noopener noreferrer nofollow"' : ''}>${fmt(esc(m[2]))}</a>`);
      last = re.lastIndex;
    }
    out.push(fmt(esc(s.slice(last))));
    return out.join('').replace(/\u0000(\d+)\u0000/g, (_, i) => codes[Number(i)]);
  }
  /** Énfasis sobre texto ya escapado. */
  function fmt(s) {
    return s
      .replace(/\*\*\*(?=\S)([\s\S]*?\S)\*\*\*/g, '<strong><em>$1</em></strong>')
      .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
      .replace(/__(?=\S)([\s\S]*?\S)__/g, '<strong>$1</strong>')
      .replace(/(^|[^\w*])\*(?=\S)([^*\n]*?\S)\*(?!\w)/g, '$1<em>$2</em>')
      .replace(/(^|[^\w])_(?=\S)([^_\n]*?\S)_(?!\w)/g, '$1<em>$2</em>')
      .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>')
      .replace(/ {2,}\n|\\\n/g, '<br>');
  }

  // ─── Bloques ───
  const isFence = (l) => /^\s*(```|~~~)/.test(l);
  const isHr = (l) => /^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(l);
  const isHeading = (l) => /^\s{0,3}#{1,6}\s/.test(l);
  const isQuote = (l) => /^\s{0,3}>/.test(l);
  const listItem = (l) => l.match(/^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/);
  const isTableSep = (l) => /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(l) && l.includes('-');
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));

  let headingBase = 2;
  function blocks(lines) {
    const html = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i++; continue; }

      if (isFence(line)) {
        const fence = line.trim().slice(0, 3);
        const body = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith(fence)) body.push(lines[i++]);
        i++;
        html.push(`<pre><code>${esc(body.join('\n'))}</code></pre>`);
        continue;
      }
      if (isHeading(line)) {
        const m = line.trim().match(/^(#{1,6})\s+(.*?)\s*#*$/);
        const lvl = Math.min(6, m[1].length + headingBase); // ficha: # → h3 (ya hay h1 y h2); blog: # → h2
        html.push(`<h${lvl}>${inline(m[2])}</h${lvl}>`);
        i++;
        continue;
      }
      if (isHr(line)) { html.push('<hr>'); i++; continue; }
      if (isQuote(line)) {
        const body = [];
        while (i < lines.length && lines[i].trim() && (isQuote(lines[i]) || !isHeading(lines[i]) && body.length)) {
          body.push(lines[i].replace(/^\s{0,3}>\s?/, ''));
          i++;
        }
        html.push(`<blockquote>${blocks(body)}</blockquote>`);
        continue;
      }
      if (line.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        const head = cells(line);
        const align = cells(lines[i + 1]).map((c) => (/^:-+:$/.test(c) ? 'center' : /-+:$/.test(c) ? 'right' : ''));
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim() && lines[i].includes('|')) rows.push(cells(lines[i++]));
        const td = (tag, c, j) => `<${tag}${align[j] ? ` style="text-align:${align[j]}"` : ''}>${inline(c)}</${tag}>`;
        html.push(`<div class="md-table"><table><thead><tr>${head.map((c, j) => td('th', c, j)).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${head.map((_, j) => td('td', r[j] || '', j)).join('')}</tr>`).join('')}</tbody></table></div>`);
        continue;
      }
      const li = listItem(line);
      if (li) {
        const consumed = list(lines, i, li[1].length);
        html.push(consumed.html);
        i = consumed.next;
        continue;
      }
      // Párrafo: hasta línea vacía o comienzo de otro bloque
      const para = [];
      while (i < lines.length && lines[i].trim() && !isFence(lines[i]) && !isHeading(lines[i]) && !isQuote(lines[i]) && !isHr(lines[i]) && !(para.length && listItem(lines[i]))) {
        para.push(lines[i].trim());
        i++;
      }
      html.push(`<p>${inline(para.join('\n')).replace(/\n/g, '<br>')}</p>`);
    }
    return html.join('');
  }

  /** Lista (con sublistas por sangría) que empieza en lines[start]. */
  function list(lines, start, indent) {
    const first = listItem(lines[start]);
    const ordered = /\d/.test(first[2]);
    const items = [];
    let i = start;
    while (i < lines.length) {
      const m = listItem(lines[i]);
      if (!m || m[1].length < indent || /\d/.test(m[2]) !== ordered && m[1].length === indent) break;
      if (m[1].length > indent) break;
      const body = [m[3]];
      i++;
      // continuación: líneas más sangradas (incluye sublistas) o texto pegado sin marcador
      while (i < lines.length) {
        const l = lines[i];
        if (!l.trim()) {
          const nxt = lines[i + 1];
          if (nxt && (nxt.match(/^\s*/)[0].length > indent) && nxt.trim()) { body.push(''); i++; continue; }
          break;
        }
        const sub = listItem(l);
        if (sub && sub[1].length <= indent) break;
        if (!sub && !/^\s/.test(l) && (isHeading(l) || isFence(l) || isQuote(l) || isHr(l))) break;
        body.push(l.replace(new RegExp(`^\\s{0,${indent + 4}}`), ''));
        i++;
      }
      let text = body[0];
      let task = '';
      const t = text.match(/^\[([ xX])\]\s+(.*)$/);
      if (t) { task = `<input type="checkbox" disabled${t[1] !== ' ' ? ' checked' : ''}> `; text = t[2]; }
      const rest = body.slice(1);
      const inner = rest.length ? blocks(rest) : '';
      items.push(`<li${task ? ' class="md-task"' : ''}>${task}${inline(text)}${inner}</li>`);
    }
    const startAttr = ordered && parseInt(first[2], 10) !== 1 ? ` start="${parseInt(first[2], 10)}"` : '';
    return { html: ordered ? `<ol${startAttr}>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`, next: i };
  }

  /** HTML seguro a partir de Markdown. */
  function render(text, top = 3) {
    headingBase = top - 1;
    const src = String(text || '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
    return src.trim() ? blocks(src.split('\n')) : '';
  }

  window.CriptaMarkdown = { render, inline, safeUrl };
})();
