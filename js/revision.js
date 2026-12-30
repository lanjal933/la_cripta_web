/* Página de la revisión automática: muestra los puntos que el bot de Discord encontró en la ficha. */
(function () {
  'use strict';
  var host = location.hostname;
  var API = window.API_BASE_URL || (host === 'localhost' || host === '127.0.0.1' ? 'http://localhost:3000/api' : 'https://api-nvwk.onrender.com/api');
  var token = new URLSearchParams(location.search).get('r') || '';
  var root = document.getElementById('rv-root');
  // Iconos de línea, como los del resto de la web. Los únicos emojis son ❌ ✅ ⚠️
  var PATHS = {
    inicio: '<path d="M6 3h9l4 4v14H6zM15 3v4h4M9 12h6M9 16h6"/>',
    caracteristicas: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    equipo: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
    trasfondo: '<path d="M5 4h13a1 1 0 0 1 1 1v15H6a1 1 0 0 1-1-1zM5 19a1 1 0 0 1 1-1h13"/>',
    conjuros: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
    nivel: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
    recomendaciones: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    pin: '<path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    tap: '<path d="M5 3l14 7-6 2-2 6z"/>',
    note: '<path d="M4 5h16v11H9l-5 4z"/>',
    out: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
    copy: '<path d="M9 9h11v11H9zM5 15H4V4h11v1"/>'
  };
  function ico(name) {
    return '<svg class="rv-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (PATHS[name] || '') + '</svg>';
  }
  var STATUS = {
    bad: ['\u274C Obligatorio', 'bad'], warn: ['\u26A0\uFE0F A revisar', 'warn'],
    rec: [ico('recomendaciones') + ' Recomendación', 'rec'], info: [ico('info') + ' Información', 'info']
  };
  var KEEP = { '\u274C': 1, '\u2705': 1, '\u26A0': 1 };
  // Los textos del bot traen emojis de Discord: se quitan, menos ❌ ✅ ⚠️
  function clean(s) {
    return String(s == null ? '' : s).replace(/(\p{Extended_Pictographic})(\uFE0F?)/gu, function (m, c, v) { return KEEP[c] ? c + v : ''; })
      .replace(/\u20E3/g, '').replace(/ {2,}/g, ' ').replace(/\( /g, '(').replace(/ ([).,;:])/g, '$1');
  }
  var lastStamp = null;

  function esc(s) {
    return clean(s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; });
  }
  // Solo **negrita** y *cursiva*, sobre texto ya escapado
  function md(s) {
    return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
  }
  function safeUrl(u) { return /^https:\/\//.test(u || '') ? esc(u) : ''; }

  function steps(w) {
    if (!w) return '';
    var out = '';
    if (w.place) out += '<div class="rv-place"><span class="rv-label">' + ico('pin') + ' Dónde</span><p>' + md(w.place) + '</p></div>';
    if (w.steps && w.steps.length) {
      out += '<div class="rv-taps"><span class="rv-label">' + ico('tap') + ' Qué tocar</span><ol>' + w.steps.map(function (s) { return '<li>' + md(s) + '</li>'; }).join('') + '</ol></div>';
    }
    if (w.note) out += '<div class="rv-note"><span class="rv-label">' + ico('note') + ' Ojo</span><p>' + md(w.note) + '</p></div>';
    return out;
  }
  // Capturas de la pantalla de Nivel20, según el tipo de punto
  var SHOTS = {
    conjuros: ['pestana-conjuros.png', 'La pestaña Conjuros: Favoritos, Mi lista, Disponibles y Todos'],
    equipo: ['pestana-equipo.png', 'La pestaña Equipo, con Añadir y Editar'],
    trasfondo: ['pestana-trasfondo.png', 'Las pestañas de la ficha; acá está Trasfondo'],
    nivel: ['encabezado.png', 'El encabezado: el botón Editar y, junto a Nivel, la flecha y el lápiz']
  };
  var SHOT_OF = { conjuros: 'conjuros', preparados: 'conjuros', equipo: 'equipo', posesiones: 'equipo', foco: 'equipo', ca: 'equipo', herramientas: 'equipo',
    trasfondo: 'trasfondo', habilidades: 'trasfondo', nivel: 'nivel', atributos: 'nivel', idiomas: 'nivel', notas: 'nivel' };
  var IMG_BASE = location.pathname.replace(/[^/]*$/, '') + '../images/nivel20/';
  function shot(place) {
    var s = SHOTS[SHOT_OF[place]];
    if (!s) return '';
    return '<figure class="rv-shot"><a href="' + IMG_BASE + s[0] + '" target="_blank" rel="noopener"><img loading="lazy" src="' + IMG_BASE + s[0] + '" alt="' + esc(s[1]) + '"></a><figcaption>' + esc(s[1]) + '</figcaption></figure>';
  }
  function panel(app, title, w, accent, extra) {
    return '<div class="rv-panel ' + accent + '"><h4>' + title + '</h4>' + (steps(w) || '<p class="rv-muted">Abrí la ficha y buscá esta parte.</p>') + (extra || '') + '</div>';
  }
  // Texto listo para pegar en Nivel20: dónde va, clic por clic, y el botón que lo copia
  function paste(list) {
    if (!list || !list.length) return '';
    var groups = [];
    list.forEach(function (c) {
      var path = [c.place].concat(c.steps || []).filter(Boolean).join(' \u2192 ');
      var g = groups.filter(function (x) { return x.path === path; })[0];
      if (!g) groups.push(g = { path: path, items: [] });
      g.items.push(c);
    });
    return '<div class="rv-paste"><h4>' + ico('copy') + ' Copiá y pegá en Nivel20</h4>' + groups.map(function (g) {
      return '<p class="rv-paste-where">' + md(g.path) + '</p>' + g.items.map(function (c) {
        return '<div class="rv-copy"><code>' + esc(c.text) + '</code><button type="button" class="btn-secondary" data-copy="' + esc(c.text) + '">Copiar</button></div>' +
          (c.hint ? '<p class="rv-muted">' + md(c.hint) + '</p>' : '');
      }).join('');
    }).join('') + '</div>';
  }
  // Sin permiso de portapapeles queda el texto seleccionado para copiarlo a mano
  function copyText(btn) {
    var code = btn.previousElementSibling;
    function manual() {
      var range = document.createRange(), sel = getSelection();
      range.selectNodeContents(code); sel.removeAllRanges(); sel.addRange(range);
      btn.textContent = 'Seleccionado: copialo';
    }
    if (!navigator.clipboard) return manual();
    navigator.clipboard.writeText(btn.dataset.copy).then(function () {
      btn.textContent = 'Copiado';
      setTimeout(function () { btn.textContent = 'Copiar'; }, 2000);
    }, manual);
  }

  function fix(it) {
    if (it.status === 'info' || !it.where) return '';
    if (it.where === 'n20' && it.copy && it.copy.length) return shot(it.place);
    var n20 = panel('Nivel20', 'En Nivel20', it.n20, 'n20', shot(it.place));
    var c20 = panel('Cripta20', 'En Cripta20', it.c20, 'c20');
    if (it.where === 'n20') return '<div class="rv-fix one">' + n20 + '</div>';
    if (it.where === 'c20') return '<div class="rv-fix one">' + c20 + '</div>';
    if (it.where === 'c20n20') {
      return '<div class="rv-fix"><div class="rv-order">1.º en Cripta20</div>' + c20 + '<p class="rv-order">2.º igualalo en Nivel20</p>' + n20 + '</div>';
    }
    return '<div class="rv-fix"><div class="rv-order">Según dónde esté el error</div>' +
      '<div class="rv-two"><div><span class="rv-lead">Si el mal es el PDF…</span>' + n20 + '</div><div><span class="rv-lead">…y si es tu personaje</span>' + c20 + '</div></div>' +
      '<p class="rv-muted">Después igualá Nivel20 con Cripta20.</p></div>';
  }

  // Las dos fichas una debajo de la otra: lo que difiere viene marcado en negrita
  function versus(c) {
    if (!c) return '';
    return '<dl class="rv-vs"><div><dt>En Nivel20</dt><dd>' + md(c.n20) + '</dd></div><div><dt>En Cripta20</dt><dd>' + md(c.c20) + '</dd></div></dl>';
  }

  // Fases: en cuál está, qué viene después y la diapositiva con el pato
  var SLIDES = location.pathname.replace(/[^/]*$/, '') + '../images/revision/';
  var BOOKS = 'https://discord.com/channels/1467738240567083133/1467936484123349115';
  var STATE = { done: ['\u2705', 'completa'], now: ['', 'estás acá'], locked: ['', 'bloqueada'] };
  function phases(d) {
    if (!d.phases) return '';
    var file = d.phase.number ? 'fase-' + d.phase.number + '.png' : 'fase-lista.png';
    var list = d.phases.map(function (p, i) {
      return '<li class="' + esc(p.state) + '"><span class="rv-step">' + (STATE[p.state][0] || (i + 1)) + '</span><span>' + esc(p.title) +
        '<small>' + STATE[p.state][1] + '</small></span></li>';
    }).join('');
    var tips = d.phase.tips && d.phase.tips.length ? '<ul class="rv-tips">' + d.phase.tips.map(function (t) { return '<li>' + md(t) + '</li>'; }).join('') + '</ul>' : '';
    var books = d.phase.key === 'inicio' ? '<p><a class="btn-secondary" target="_blank" rel="noopener" href="' + BOOKS + '">Abrir los links de los libros ' + ico('out') + '</a></p>' : '';
    return '<section class="rv-phases"><h2>' + esc(d.phase.title) + '</h2><ol class="rv-path">' + list + '</ol>' +
      '<img class="rv-slide" src="' + SLIDES + file + '?v=1" width="1200" height="630" alt="Diapositiva de ' + esc(d.phase.title) + '">' + tips + books + '</section>';
  }
  function howTo(d) {
    var steps = d.next ? d.next.map(function (s) { return '<li>' + md(s) + '</li>'; }).join('')
      : '<li>Corregí lo de arriba.</li><li>En Nivel20 tocá <b>Imprimir en PDF</b>, hoja <b>Clásica</b>.</li><li>Volvé a tu hilo de Discord y tocá <b>Subir PJ arreglado</b>.</li>';
    return '<aside class="rv-how"><h3>' + ico('upload') + 'Cómo seguir</h3><ol>' + steps + '</ol><p class="rv-muted">Esta página se actualiza sola.</p></aside>';
  }

  function doneSet() { try { return JSON.parse(localStorage.getItem('rv-done-' + token) || '{}'); } catch (e) { return {}; } }
  function saveDone(set) { try { localStorage.setItem('rv-done-' + token, JSON.stringify(set)); } catch (e) { /* sin almacenamiento */ } }

  function item(it, key, done) {
    var st = STATUS[it.status] || STATUS.info;
    var actionable = it.status === 'bad' || it.status === 'warn';
    return '<article class="rv-item ' + st[1] + (done[key] ? ' is-done' : '') + '" id="' + key + '">' +
      '<div class="rv-item-top"><span class="rv-tag ' + st[1] + '">' + st[0] + '</span>' +
      (actionable ? '<label class="rv-check"><input type="checkbox" data-k="' + key + '"' + (done[key] ? ' checked' : '') + '> Ya lo corregí</label>' : '') + '</div>' +
      '<p class="rv-text">' + md(it.text) + '</p>' + versus(it.compare) +
      (it.note ? '<p class="rv-chain">' + md(it.note) + '</p>' : '') +
      (it.why ? '<p class="rv-why"><b>Por qué:</b> ' + md(it.why) + '</p>' : '') + paste(it.copy) + fix(it) + '</article>';
  }

  var HOLD_MS = 5000;

  function closeBlock(d) {
    if (d.closedAt) {
      return '<aside class="rv-close is-closed" role="status"><h3>\u2705 Revisión cerrada</h3><p>Ya podés mandar otro personaje: andá al canal de revisión en Discord y tocá <b>Iniciar revisión automática</b>.</p></aside>';
    }
    return '<aside class="rv-close"><h3>¿Querés revisar otro personaje?</h3><p class="rv-muted">Solo se puede tener una revisión abierta por vez. Cerrá esta para mandar otra.</p>' +
      '<button type="button" class="btn-secondary" id="rv-close-open">Cerrar esta revisión</button></aside>' +
      '<dialog class="rv-dialog" id="rv-dialog" aria-labelledby="rv-dialog-title"><h3 id="rv-dialog-title">\u26A0\uFE0F ¿Cerrar la revisión de ' + esc(d.name) + '?</h3>' +
      '<p>El bot deja de revisar este hilo y los guías no la van a mirar. No se puede deshacer, pero tu personaje <b>no se borra</b>.</p>' +
      '<button type="button" class="rv-hold" id="rv-hold"><span>Mantené apretado 5 s para cerrar</span></button>' +
      '<p class="rv-muted" id="rv-close-msg" aria-live="polite"></p>' +
      '<button type="button" class="btn-secondary" id="rv-close-cancel">Cancelar</button></dialog>';
  }

  // Confirmar y mantener apretado 5 segundos: soltar antes lo cancela
  function bindClose() {
    var open = document.getElementById('rv-close-open');
    if (!open) return;
    var dlg = document.getElementById('rv-dialog'), hold = document.getElementById('rv-hold'), msg = document.getElementById('rv-close-msg');
    var label = hold.firstChild, idle = label.textContent, timer = null, tick = null, busy = false;
    function reset() {
      clearTimeout(timer); clearInterval(tick); timer = null;
      hold.classList.remove('holding'); label.textContent = idle;
    }
    function start() {
      if (timer || busy) return;
      var left = HOLD_MS / 1000;
      msg.textContent = '';
      hold.classList.add('holding');
      label.textContent = 'Seguí apretando… ' + left;
      tick = setInterval(function () { left -= 1; if (left > 0) label.textContent = 'Seguí apretando… ' + left; }, 1000);
      timer = setTimeout(send, HOLD_MS);
    }
    function send() {
      reset(); busy = true; hold.disabled = true; label.textContent = 'Cerrando…';
      fetch(API + '/public/reviews/' + encodeURIComponent(token) + '/close', { method: 'POST' })
        .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
        .then(function () { dlg.close(); lastStamp = null; load(true); })
        .catch(function () { busy = false; hold.disabled = false; label.textContent = idle; msg.textContent = '\u274C No pude cerrarla. Probá de nuevo en un rato.'; });
    }
    open.addEventListener('click', function () { msg.textContent = ''; dlg.showModal(); });
    document.getElementById('rv-close-cancel').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('close', reset);
    hold.addEventListener('pointerdown', function (e) { if (e.button === 0) start(); });
    ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach(function (n) { hold.addEventListener(n, reset); });
    hold.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) start(); } });
    hold.addEventListener('keyup', reset);
    hold.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  function render(d) {
    var done = doneSet();
    document.title = 'Revisión de ' + clean(d.name) + ' · La Cripta';
    var delta = d.delta ? '<ul class="rv-facts"><li>Corregidos: <b>' + d.delta.fixed + '</b></li><li>Pendientes: <b>' + d.delta.pending + '</b></li></ul>' : '';
    var links = '';
    if (safeUrl(d.links && d.links.nivel20)) links += '<a class="btn-primary" target="_blank" rel="noopener" href="' + safeUrl(d.links.nivel20) + '">Abrir mi ficha en Nivel20 ' + ico('out') + '</a>';
    if (safeUrl(d.links && d.links.cripta20)) links += '<a class="btn-secondary" target="_blank" rel="noopener" href="' + safeUrl(d.links.cripta20) + '">Abrir mi personaje en Cripta20 ' + ico('out') + '</a>';

    var segs = '';
    for (var k = 0; k < d.progress.total; k++) segs += '<i class="' + (k < d.progress.ok ? 'on' : '') + '"></i>';

    var nav = d.sections.map(function (s) {
      var c = [];
      if (s.counts.bad) c.push(s.counts.bad + ' \u274C');
      if (s.counts.warn) c.push(s.counts.warn + ' \u26A0\uFE0F');
      return '<a href="#sec-' + s.key + '">' + ico(s.key) + esc(s.title) + (c.length ? '<small>' + c.join(' ') + '</small>' : '') + '</a>';
    }).join('');

    var sections = d.sections.map(function (s) {
      var body = s.items.map(function (it, i) { return item(it, s.key + '-' + i, done); }).join('');
      var c = [];
      if (s.counts.bad) c.push(s.counts.bad + ' obligatorio(s) \u274C');
      if (s.counts.warn) c.push(s.counts.warn + ' a revisar \u26A0\uFE0F');
      return '<section class="rv-section" id="sec-' + s.key + '"><header><h2>' + ico(s.key) + esc(s.title) + '</h2><span>' + c.join(' · ') + '</span></header>' + body + '</section>';
    }).join('');

    root.innerHTML =
      '<header class="rv-hero ruled' + (d.bad ? ' no-seal' : '') + '">' + (d.bad ? '' : '<span class="seal stamp" data-state="approved" role="img" aria-label="Sin errores"></span>') + '<div>' +
      '<p class="rv-kicker">Revisión n.º ' + d.number + ' · reglas D&amp;D ' + esc(d.edition) + '</p>' +
      '<h1>' + esc(d.name) + '</h1><p class="rv-verdict">' + md(d.verdict) + '</p>' + delta +
      '<div class="rv-links">' + links + '</div>' +
      '<div class="rv-progress"><p>' + d.progress.ok + ' de ' + d.progress.total + ' ' + (d.phases ? 'fases completas' : 'secciones bien') + ' \u2705</p><div aria-hidden="true">' + segs + '</div></div></div></header>' +
      '<div class="rv-counts"><div class="bad"><strong>' + d.bad + '</strong>obligatorios \u274C</div><div class="warn"><strong>' + d.warn + '</strong>a revisar \u26A0\uFE0F</div>' +
      '<div class="ok"><strong>' + d.progress.okSections.length + '</strong>' + (d.phases ? 'fases completas' : 'secciones bien') + ' \u2705</div></div>' +
      phases(d) +
      (d.first ? '<p class="rv-first">' + md(d.first) + '</p>' : '') +
      (d.sections.length ? '<nav class="rv-nav" aria-label="Secciones">' + nav + '</nav>' : '<p class="rv-empty">\u2705 No encontré nada para corregir.</p>') +
      sections +
      howTo(d) +
      closeBlock(d) +
      '<p class="rv-foot">Cripta20 es la ficha oficial: Nivel20 tiene que quedar igual a ella. La revisión del bot no reemplaza al revisor oficial.</p>';
    bindClose();
    root.querySelectorAll('[data-copy]').forEach(function (b) {
      b.addEventListener('click', function () { copyText(b); });
    });

    root.querySelectorAll('input[data-k]').forEach(function (cb) {
      cb.addEventListener('change', function () {
        var set = doneSet();
        if (cb.checked) set[cb.dataset.k] = 1; else delete set[cb.dataset.k];
        saveDone(set);
        cb.closest('.rv-item').classList.toggle('is-done', cb.checked);
      });
    });
  }

  function fail(msg) { root.innerHTML = '<div class="rv-error"><h1>No encontré esa revisión</h1><p>' + esc(msg) + '</p><p>Abrí el link desde el botón <b>Ver mis errores en la web</b> de tu hilo de Discord.</p></div>'; }

  function load(first) {
    if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return first && fail('El link está incompleto.');
    fetch(API + '/public/reviews/' + encodeURIComponent(token), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
      .then(function (d) {
        if (d.updatedAt === lastStamp) return;
        var dlg = document.getElementById('rv-dialog');
        if (dlg && dlg.open && !first) return; // no redibujar mientras está confirmando
        var updated = lastStamp !== null;
        lastStamp = d.updatedAt;
        render(d);
        if (updated) toast('Se actualizó con tu última revisión');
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
