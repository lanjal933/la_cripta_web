/* Página de la revisión automática: muestra los puntos que el bot de Discord encontró en la ficha. */
(function () {
  'use strict';
  var host = location.hostname;
  var API = window.API_BASE_URL || (host === 'localhost' || host === '127.0.0.1' ? 'http://localhost:3000/api' : 'https://api-nvwk.onrender.com/api');
  var token = new URLSearchParams(location.search).get('r') || '';
  var root = document.getElementById('rv-root');
  var ICONS = { caracteristicas: '🧬', equipo: '🎒', trasfondo: '📜', conjuros: '✨', nivel: '📈', recomendaciones: '💡' };
  var STATUS = { bad: ['Obligatorio', 'bad'], warn: ['A revisar', 'warn'], rec: ['Recomendación', 'rec'], info: ['Información', 'info'] };
  var lastStamp = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; });
  }
  // Solo **negrita** y *cursiva*, sobre texto ya escapado
  function md(s) {
    return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
  }
  function safeUrl(u) { return /^https:\/\//.test(u || '') ? esc(u) : ''; }

  function steps(w) {
    if (!w) return '';
    var out = '';
    if (w.place) out += '<div class="rv-place"><span>📍 Dónde</span><p>' + md(w.place) + '</p></div>';
    if (w.steps && w.steps.length) {
      out += '<div class="rv-taps"><span>👆 Qué tocar</span><ol>' + w.steps.map(function (s) { return '<li>' + md(s) + '</li>'; }).join('') + '</ol></div>';
    }
    if (w.note) out += '<div class="rv-note"><span>💬 Ojo</span><p>' + md(w.note) + '</p></div>';
    return out;
  }
  function panel(app, title, w, accent) {
    return '<div class="rv-panel ' + accent + '"><h4>' + title + '<small>' + app + '</small></h4>' + (steps(w) || '<p class="rv-muted">Abrí la ficha y buscá esta parte.</p>') + '</div>';
  }
  function fix(it) {
    if (it.status === 'info' || !it.where) return '';
    var n20 = panel('Nivel20', 'En Nivel20', it.n20, 'n20');
    var c20 = panel('Cripta20', 'En Cripta20', it.c20, 'c20');
    if (it.where === 'n20') return '<div class="rv-fix one">' + n20 + '</div>';
    if (it.where === 'c20') return '<div class="rv-fix one">' + c20 + '</div>';
    if (it.where === 'c20n20') {
      return '<div class="rv-fix"><div class="rv-order">1.º en Cripta20</div>' + c20 + '<div class="rv-order">2.º igualalo en Nivel20</div>' + n20 + '</div>';
    }
    return '<div class="rv-fix"><div class="rv-order">Según dónde esté el error</div>' +
      '<div class="rv-two"><div><span class="rv-lead">Si el mal es el PDF…</span>' + n20 + '</div><div><span class="rv-lead">…y si es tu personaje</span>' + c20 + '</div></div>' +
      '<p class="rv-muted">Después igualá Nivel20 con Cripta20.</p></div>';
  }

  function doneSet() { try { return JSON.parse(localStorage.getItem('rv-done-' + token) || '{}'); } catch (e) { return {}; } }
  function saveDone(set) { try { localStorage.setItem('rv-done-' + token, JSON.stringify(set)); } catch (e) { /* sin almacenamiento */ } }

  function item(it, key, done) {
    var st = STATUS[it.status] || STATUS.info;
    var actionable = it.status === 'bad' || it.status === 'warn';
    return '<article class="rv-item ' + st[1] + (done[key] ? ' is-done' : '') + '" id="' + key + '">' +
      '<div class="rv-item-top"><span class="rv-tag ' + st[1] + '">' + st[0] + '</span>' +
      (actionable ? '<label class="rv-check"><input type="checkbox" data-k="' + key + '"' + (done[key] ? ' checked' : '') + '> Ya lo corregí</label>' : '') + '</div>' +
      '<p class="rv-text">' + md(it.text) + '</p>' +
      (it.why ? '<p class="rv-why"><b>Por qué:</b> ' + md(it.why) + '</p>' : '') + fix(it) + '</article>';
  }

  function render(d) {
    var done = doneSet(), n = 0;
    document.title = 'Revisión de ' + d.name + ' · La Cripta';
    var pct = Math.round((d.progress.ok / d.progress.total) * 100);
    var tone = d.bad ? 'bad' : d.warn ? 'warn' : 'ok';
    var delta = d.delta ? '<div class="rv-delta"><span>✅ ' + d.delta.fixed + ' corregidos</span><span>⏳ ' + d.delta.pending + ' pendientes</span><span>🆕 ' + d.delta.new + ' nuevos</span></div>' : '';
    var links = '';
    if (safeUrl(d.links && d.links.nivel20)) links += '<a class="rv-btn" target="_blank" rel="noopener" href="' + safeUrl(d.links.nivel20) + '">Abrir mi ficha en Nivel20 ↗</a>';
    if (safeUrl(d.links && d.links.cripta20)) links += '<a class="rv-btn" target="_blank" rel="noopener" href="' + safeUrl(d.links.cripta20) + '">Abrir mi personaje en Cripta20 ↗</a>';

    var nav = d.sections.map(function (s) {
      var c = (s.counts.bad ? '<b class="bad">' + s.counts.bad + '</b>' : '') + (s.counts.warn ? '<b class="warn">' + s.counts.warn + '</b>' : '');
      return '<a href="#sec-' + s.key + '">' + (ICONS[s.key] || '•') + ' ' + esc(s.title) + c + '</a>';
    }).join('');

    var sections = d.sections.map(function (s) {
      var body = s.items.map(function (it, i) { n++; return item(it, s.key + '-' + i, done); }).join('');
      return '<section class="rv-section" id="sec-' + s.key + '"><header><h2>' + (ICONS[s.key] || '') + ' ' + esc(s.title) + '</h2>' +
        '<div>' + (s.counts.bad ? '<span class="rv-tag bad">' + s.counts.bad + ' obligatorio(s)</span>' : '') +
        (s.counts.warn ? '<span class="rv-tag warn">' + s.counts.warn + ' a revisar</span>' : '') + '</div></header>' + body + '</section>';
    }).join('');

    root.innerHTML =
      '<header class="rv-hero ' + tone + '"><div class="rv-hero-main"><p class="rv-eyebrow">Revisión n.º ' + d.number + ' · reglas D&amp;D ' + esc(d.edition) + '</p>' +
      '<h1>' + esc(d.name) + '</h1><p class="rv-verdict">' + md(d.verdict) + '</p>' + delta + '<div class="rv-links">' + links + '</div></div>' +
      '<div class="rv-ring" style="--p:' + pct + '"><div><strong>' + d.progress.ok + '/' + d.progress.total + '</strong><span>secciones OK</span></div></div></header>' +
      '<div class="rv-counts"><div class="bad"><strong>' + d.bad + '</strong> obligatorios ❌</div><div class="warn"><strong>' + d.warn + '</strong> a revisar ⚠️</div>' +
      '<div class="ok"><strong>' + d.progress.okSections.length + '</strong> secciones bien ✅</div></div>' +
      (d.sections.length ? '<nav class="rv-nav" aria-label="Secciones">' + nav + '</nav>' : '<p class="rv-empty">🎉 No encontré nada para corregir.</p>') +
      sections +
      '<aside class="rv-how"><h3>¿Ya corregiste?</h3><ol><li>Corregí lo de arriba (podés ir tildando <b>Ya lo corregí</b> para no perderte).</li>' +
      '<li>En Nivel20 tocá <b>Imprimir en PDF</b> (impresora 🖨️), hoja <b>Clásica</b>, y descargalo.</li>' +
      '<li>Volvé a tu hilo de Discord y tocá <b>📤 Subir PJ arreglado</b>. Esta página se actualiza sola.</li></ol></aside>' +
      '<p class="rv-foot">Cripta20 es la ficha oficial: Nivel20 tiene que quedar igual a ella. La revisión del bot no reemplaza al revisor oficial.</p>';

    root.querySelectorAll('input[data-k]').forEach(function (cb) {
      cb.addEventListener('change', function () {
        var set = doneSet();
        if (cb.checked) set[cb.dataset.k] = 1; else delete set[cb.dataset.k];
        saveDone(set);
        cb.closest('.rv-item').classList.toggle('is-done', cb.checked);
      });
    });
  }

  function fail(msg) { root.innerHTML = '<div class="rv-error"><h1>🔍 No encontré esa revisión</h1><p>' + esc(msg) + '</p><p>Abrí el link desde el botón <b>Ver mis errores en la web</b> de tu hilo de Discord.</p></div>'; }

  function load(first) {
    if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return first && fail('El link está incompleto.');
    fetch(API + '/public/reviews/' + encodeURIComponent(token), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
      .then(function (d) {
        if (d.updatedAt === lastStamp) return;
        var updated = lastStamp !== null;
        lastStamp = d.updatedAt;
        render(d);
        if (updated) toast('✨ Se actualizó con tu última revisión');
      })
      .catch(function (e) { if (first) fail(e === 404 ? 'Puede que el link esté mal copiado.' : 'No pude conectar con Cripta20. Probá de nuevo en un rato.'); });
  }
  function toast(t) {
    var el = document.createElement('div'); el.className = 'rv-toast'; el.textContent = t; document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 4000);
  }

  load(true);
  setInterval(function () { if (!document.hidden) load(false); }, 15000);
})();
