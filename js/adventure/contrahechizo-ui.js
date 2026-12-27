/**
 * Interfaz del Contrahechizo (pages/contrahechizo.html).
 * Las reglas salen de extras/Contraechizo_minijuego.txt y las aplica js/adventure/contrahechizo-minigame.js.
 */
(function () {
  'use strict';
  var CH = window.CriptaContrahechizo;
  var $app, m, opts = { mode: 'duel', target: 5 }, ui = {}, aiTimer = null;
  // En una sala las jugadas se mandan y vuelven en orden para todos
  var online = null;
  // El lienzo de los dados 3D (js/campaigns/mesa-dados.js) se muda al medio del tablero en cada tirada
  var lienzo = document.getElementById('mesaCanvas');
  // En pantallas anchas la cancha se acuesta: así las casillas quedan bastante más grandes
  var ancho = window.matchMedia('(min-width: 56rem)');
  /** Casilla de la cancha → columna y fila en pantalla. */
  function pos(x, y) { return ancho.matches ? [m.state.h - 1 - y, x] : [x, y]; }
  function cols() { return ancho.matches ? m.state.h : m.state.w; }
  function rows() { return ancho.matches ? m.state.w : m.state.h; }
  function run(cmd) {
    if (online) { online.send(cmd); return { ok: true, sent: true }; }
    if (cmd.c === 'move') return m.move(cmd.id, cmd.x, cmd.y);
    if (cmd.c === 'act') return m.act(cmd.id, cmd.a, cmd.o);
    if (cmd.c === 'ans') return { ok: m.answer(cmd.v) };
    m.endTurn(); return { ok: true };
  }
  /** ¿Puedo jugar por este equipo desde este dispositivo? */
  function myTeam(team) { return !online || (online.session.teams[team] || []).some(function (p) { return p.id === online.me; }); }
  function myToken(id) { return !online || (online.session.owners[id] || {}).id === online.me; }
  var TEAM = { A: 'Equipo Hueso', B: 'Equipo Lacre' };
  var RULES_URL = '../extras/Contraechizo_minijuego.txt';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function isAI(team) { return online ? !online.session.teams[team].length : opts.mode === 'ai' && team === 'B'; }

  // ───────────── Reglas (del .txt) ─────────────

  function inline(s) {
    return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
  }
  function renderRules(txt) {
    var out = [], lines = txt.replace(/\r/g, '').split('\n'), list = null, table = null;
    function close() {
      if (list) { out.push('</ul>'); list = null; }
      if (table) { out.push('</tbody></table>'); table = null; }
    }
    lines.forEach(function (l) {
      var t = l.trim();
      if (/^\|/.test(t)) {
        var cells = t.replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); });
        if (cells.every(function (c) { return /^-+$/.test(c); })) return;
        if (!table) { if (list) { out.push('</ul>'); list = null; } out.push('<table class="ch-table"><thead><tr>' + cells.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead><tbody>'); table = true; return; }
        out.push('<tr>' + cells.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>');
        return;
      }
      if (/^[*-] /.test(t)) { if (table) { out.push('</tbody></table>'); table = null; } if (!list) { out.push('<ul>'); list = true; } out.push('<li>' + inline(t.slice(2)) + '</li>'); return; }
      close();
      if (!t || t === '---') return;
      var h = /^(#{1,3}) (.*)$/.exec(t);
      if (h) { var lvl = h[1].length; if (lvl === 1 && /^CONTRAHECHIZO$/.test(h[2])) return; out.push('<h' + (lvl + 1) + ' class="ch-rules__h' + lvl + '">' + inline(h[2]) + '</h' + (lvl + 1) + '>'); return; }
      out.push('<p>' + inline(t) + '</p>');
    });
    close();
    return out.join('');
  }
  function loadRules(into) {
    fetch(RULES_URL, { cache: 'no-cache' }).then(function (r) { return r.text(); })
      .then(function (t) { into.innerHTML = renderRules(t); })
      .catch(function () { into.innerHTML = '<p>No se pudieron cargar las reglas.</p>'; });
  }

  // ───────────── Inicio ─────────────

  function renderStart() {
    stopAI();
    $app.innerHTML =
      '<header class="cx-top"><a class="cx-back" href="aventuras.html">← Volver a Juegos</a></header>' +
      '<main class="cx-start ruled">' +
        '<p class="col-label">Minijuego · el deporte de los magos</p>' +
        '<h1 class="cx-title">Contrahechizo</h1>' +
        '<p class="cx-lede">Dos equipos, una esfera de energía arcana y una red. Con la varita la empujás, la golpeás, la hacés subir o la deshacés y la rehacés en otro lugar. Gana quien la haga caer en el campo rival.</p>' +
        '<p class="cx-lede">Dos contra dos en el mismo dispositivo, en modo simple: solo se tira el d20, sin personajes.</p>' +
        '<fieldset class="cx-mode"><legend class="cx-h2">¿Contra quién?</legend>' +
          '<label class="cx-radio"><input type="radio" name="ch-mode" value="duel" checked> <span><strong>Otra persona</strong> — se pasan el dispositivo cuando cambia el turno.</span></label>' +
          '<label class="cx-radio"><input type="radio" name="ch-mode" value="ai"> <span><strong>La Cripta</strong> — vos llevás al ' + TEAM.A + ' y la IA al ' + TEAM.B + '.</span></label>' +
        '</fieldset>' +
        '<fieldset class="cx-mode"><legend class="cx-h2">¿Hasta cuántos puntos?</legend>' +
          [3, 5, 7].map(function (n) { return '<label class="cx-radio ch-inline"><input type="radio" name="ch-target" value="' + n + '"' + (n === 5 ? ' checked' : '') + '> <span><strong>' + n + '</strong></span></label>'; }).join('') +
        '</fieldset>' +
        '<details class="cx-howto"><summary>Reglas completas</summary><div class="ch-rules" id="ch-rules"><p class="cx-muted">Cargando reglas…</p></div></details>' +
        '<div class="cx-start__actions"><button class="btn-primary cx-btn-lg" id="ch-go">Empezar el partido</button></div>' +
      '</main>' + credits();
    loadRules($('ch-rules'));
    $('ch-go').addEventListener('click', function () {
      opts.mode = (document.querySelector('input[name="ch-mode"]:checked') || {}).value || 'duel';
      opts.target = +((document.querySelector('input[name="ch-target"]:checked') || {}).value || 5);
      startMatch();
    });
  }

  function credits() {
    return '<footer class="cx-credits"><p>Contrahechizo es un juego original de la comunidad de La Cripta. Las reglas completas están en <a class="cx-link" href="' + RULES_URL + '">el reglamento</a>.</p></footer>';
  }

  // ───────────── Partido ─────────────

  function startMatch() {
    var first = Math.random() < 0.5 ? 'A' : 'B';
    var names = { A1: 'Hueso 1', A2: 'Hueso 2', B1: 'Lacre 1', B2: 'Lacre 2' };
    m = CH.createMatch({ perTeam: 2, target: opts.target, firstServe: first, names: names, teamNames: { A: TEAM.A, B: TEAM.B } });
    ui = { selected: null, mode: null, log: [], seenRoll: 0, batch: [] };
    m.on(function (e) { ui.log.push(e); });
    mountCourt();
    info('Sorteo: saca el ' + TEAM[first] + '.');
    m.start();
    refresh();
  }

  /** Modo sala. o: { el, session (CriptaSalas.chSession), me, send(cmd), endButtons(), bindEnd(modal) } */
  function mountOnline(o) {
    stopAI();
    online = o; $app = o.el; m = o.session.m;
    var n = o.session.events.length; // al entrar o recargar no se repiten las tiradas viejas
    ui = { selected: null, mode: null, log: o.session.events, seenRoll: n, seenBall: n, batch: [] };
    mountCourt();
    refresh();
    return { update: function () { if (!m.state.turn || !myTeam(m.state.turn.team)) ui.mode = null; refresh(); } };
  }

  function mountCourt() {
    $app.innerHTML =
      '<header class="cx-top cx-top--game">' + (online ? '<span></span>' : '<a class="cx-back" href="aventuras.html">← Salir</a>') +
        '<div class="cx-top__title"><span class="col-label">Minijuego</span><span class="cx-top__name">Contrahechizo</span></div>' +
        (online ? '<span></span>' : '<button class="cx-link" id="ch-restart">Reiniciar</button>') + '</header>' +
      '<div class="ch-score" id="ch-score"></div>' +
      '<div class="cx-layout">' +
        '<section class="cx-boardwrap"><div class="ch-relato" id="ch-relato" aria-live="polite"></div>' +
          '<div class="ch-pista' + (ancho.matches ? ' is-wide' : '') + '"><div class="cx-board ch-court' + (ancho.matches ? ' is-wide' : '') + '" id="ch-board" style="--w:' + cols() + ';--h:' + rows() + '"></div>' +
          '<div class="ch-dados" id="ch-dados" role="dialog" aria-label="Tirada de dados" hidden><div class="ch-dados__mesa" id="ch-dados-mesa"></div>' +
          '<div class="ch-dados__texto" id="ch-dados-texto" aria-live="assertive"></div><button type="button" class="btn-primary" id="ch-dados-ok">Seguir</button></div></div>' +
          '<button type="button" class="btn-secondary ch-ver" id="ch-ver" hidden>🎲 Ver la última tirada</button><p class="cx-status" id="ch-status" aria-live="polite"></p></section>' +
        '<aside class="cx-side"><div class="cx-controls" id="ch-controls"></div></aside>' +
        '<section class="cx-logwrap"><h2 class="cx-h2">Registro</h2><ol class="cx-log" id="ch-log"></ol></section>' +
      '</div>' +
      '<div class="cx-modal" id="ch-modal" hidden></div>' + credits();
    if (!online) $('ch-restart').addEventListener('click', renderStart);
    $('ch-board').addEventListener('click', onBoard);
    $('ch-dados-ok').addEventListener('click', closeDice);
    $('ch-ver').addEventListener('click', function () { showDice(ui.batch); });
    ui.abierto = false;
  }

  function info(text) { ui.log.push({ type: 'info', text: text }); }

  function pickDefault() {
    var s = m.state;
    if (!s.turn || isAI(s.turn.team) || !myTeam(s.turn.team)) { ui.selected = null; return; }
    var mine = m.alive(s.turn.team).filter(function (p) { return myToken(p.id); });
    var cur = mine.find(function (p) { return p.id === ui.selected; });
    if (!cur || (cur.acted && cur.moved >= 3)) {
      ui.selected = (mine.find(function (p) { return !p.acted; }) || cur || mine[0] || {}).id || null;
    }
  }

  function refresh() {
    pickDefault();
    var fresh = newRolls();
    if (fresh.length) ui.abierto = true;
    renderScore(); renderBoard(); renderControls(); renderLog(); renderPending();
    if (fresh.length) showDice(fresh);
    scheduleAI();
  }

  // ───────────── Dados ─────────────

  /** Tiradas que todavía no se mostraron, cada una con lo que provocó. */
  function newRolls() {
    var out = [];
    ui.log.slice(ui.seenRoll).forEach(function (e) {
      if (e.type === 'roll') out.push({ e: e, despues: [] });
      else if (out.length && (e.type === 'info' || e.type === 'point')) out[out.length - 1].despues.push(e);
    });
    ui.seenRoll = ui.log.length;
    return out;
  }

  function verdict(r) {
    var ok = r.ok != null ? r.ok : r.dc ? r.total >= r.dc : null;
    if (ok === null) return { clase: 'is-neutro', texto: r.text ? r.text.charAt(0).toUpperCase() + r.text.slice(1) : 'Salió ' + r.natural };
    if (r.medias) return { clase: 'is-medias', texto: 'Éxito a medias' };
    return ok ? { clase: 'is-ok', texto: '¡Éxito!' } : { clase: 'is-mal', texto: 'Fallo' };
  }
  function rollHtml(it) {
    var r = it.e, who = r.actor && m.get(r.actor), v = verdict(r);
    var mods = (r.mods || []).map(function (x) { return (x.value >= 0 ? ' + ' : ' − ') + Math.abs(x.value) + ' <small>(' + esc(x.label) + ')</small>'; }).join('');
    return '<p class="ch-dados__quien">' + esc(r.label) + (who ? ' · ' + esc(who.name) : '') + '</p>' +
      '<p class="ch-dados__cuenta">d' + (r.die || 20) + ': <b>' + r.natural + '</b>' + mods + (mods ? ' = <b>' + r.total + '</b>' : '') + (r.dc ? ' · necesita ' + r.dc : '') + '</p>' +
      '<p class="ch-dados__fallo ' + v.clase + '">' + esc(v.texto) + '</p>' +
      it.despues.map(function (e) { return '<p class="ch-dados__efecto">' + (e.type === 'point' ? '🏆 Punto para el ' + TEAM[e.team] : esc(e.text)) + '</p>'; }).join('');
  }

  /** Muestra las tiradas una por una, con los dados cayendo sobre la cancha. */
  async function showDice(batch) {
    var box = $('ch-dados');
    if (!box || !batch.length) return;
    var turno = ui.turnoDados = (ui.turnoDados || 0) + 1, mine = ui;
    function current() { return mine === ui && turno === ui.turnoDados && box.isConnected; }
    function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
    clearTimeout(ui.cierre);
    ui.batch = batch; ui.abierto = true;
    box.hidden = false;
    $('ch-ver').hidden = true;
    stopAI();
    var mesa = $('ch-dados-mesa'), texto = $('ch-dados-texto');
    if (lienzo) mesa.appendChild(lienzo);
    mesa.hidden = !lienzo;
    var rect = box.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > innerHeight) box.scrollIntoView({ block: 'center' });
    for (var i = 0; i < batch.length; i++) {
      var r = batch[i].e;
      hideStory(true); // el relato no adelanta el resultado
      texto.innerHTML = '<p class="ch-dados__quien">' + esc(r.label) + (r.actor ? ' · ' + esc(m.get(r.actor).name) : '') + '</p><p class="ch-dados__cuenta">Tirando d' + (r.die || 20) + '…</p>';
      if (lienzo && window.MesaDados) {
        // Con la pestaña en segundo plano la animación no avanza: no hay que quedarse esperándola
        await Promise.race([window.MesaDados.roll([{ sides: r.die || 20, value: r.natural }]), wait(3000)]);
        if (!current()) return;
      }
      texto.innerHTML = rollHtml(batch[i]);
      hideStory(false);
      if (i < batch.length - 1) { await wait(1700); if (!current()) return; }
    }
    ui.cierre = setTimeout(closeDice, 4500);
  }

  function hideStory(si) { var el = $('ch-relato'); if (el) el.style.visibility = si ? 'hidden' : ''; }

  function closeDice() {
    var box = $('ch-dados');
    if (!box || box.hidden) return;
    clearTimeout(ui.cierre);
    ui.turnoDados++;
    box.hidden = true;
    hideStory(false);
    ui.abierto = false;
    $('ch-ver').hidden = false;
    // La pelota vuela recién ahora, cuando ya se vio por qué
    if (ui.legs) ui.legs.at = Date.now();
    var ball = document.querySelector('#ch-board .ch-ball');
    if (ball) fly(ball);
    renderPending();
    scheduleAI();
  }

  function setStatus(t, tone) { var s = $('ch-status'); if (s) { s.textContent = t || ''; s.dataset.tone = tone || ''; } }

  function renderScore() {
    var s = m.state, t = s.turn ? s.turn.team : (s.pending && s.pending.team);
    $('ch-score').innerHTML =
      '<div class="ch-score__team' + (t === 'B' ? ' is-turn' : '') + '"><span class="cx-seal cx-seal--foe cx-seal--sm" aria-hidden="true">L</span><span>' + TEAM.B + (isAI('B') ? ' <span class="cx-muted">· la Cripta</span>' : '') + '</span><strong class="ch-score__n">' + s.score.B + '</strong></div>' +
      '<div class="ch-score__mid"><span class="col-label">a ' + s.target + ' puntos</span>' + (s.turn ? '<span>Turno del ' + TEAM[s.turn.team] + '</span>' : '') + '</div>' +
      '<div class="ch-score__team' + (t === 'A' ? ' is-turn' : '') + '"><span class="cx-seal cx-seal--hero cx-seal--sm" aria-hidden="true">H</span><span>' + TEAM.A + '</span><strong class="ch-score__n">' + s.score.A + '</strong></div>';
  }

  /** En una sala, cada ficha muestra al personaje de quien la maneja; la Cripta, sus criaturas. */
  function face(p) {
    var owner = online && online.session.owners[p.id], pj = owner && owner.pj, src = '';
    if (pj) {
      var r = String(pj.race || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      var raza = ['aasimar', 'draconido', 'semielfo', 'semiorco', 'elfo', 'enano', 'gnomo', 'mediano', 'tiefling', 'humano'].find(function (x) { return r.indexOf(x) >= 0; }) || 'humano';
      src = pj.portrait || (pj.classKey ? '../images/vtt/tokens/cenital/raza-clase/' + raza + '_' + pj.classKey + '.svg' : '');
    }
    if (!src) src = '../images/vtt/tokens/cenital/' + (p.team === 'A' ? 'raza-clase/humano_mago' : 'monstruos/diablillo') + '.svg';
    return '<img class="cx-face" src="' + esc(src) + '" alt="" onerror="this.remove()">';
  }

  function cellsHighlight() {
    var s = m.state, hl = {};
    if (s.pending && s.pending.type === 'saque' && !isAI(s.pending.team) && myTeam(s.pending.team)) {
      var row = s.pending.team === 'A' ? s.h - 1 : 0;
      s.pending.columns.forEach(function (x) { hl[x + ',' + row] = 'valid'; });
      return hl;
    }
    if (!ui.selected || s.pending) return hl;
    if (ui.mode === 'reinvocar') {
      var p = m.get(ui.selected);
      for (var x = 0; x < s.w; x++) for (var y = 0; y < s.h; y++) if (!m.whyNot(p.id, 'reinvocar', { target: { x: x, y: y } })) hl[x + ',' + y] = 'valid';
      return hl;
    }
    var r = m.reachable(ui.selected);
    Object.keys(r).forEach(function (k) { hl[k] = 'reach'; });
    return hl;
  }

  function renderBoard() {
    var s = m.state, $b = $('ch-board'), hl = cellsHighlight(), html = '';
    for (var row = 0; row < rows(); row++) for (var col = 0; col < cols(); col++) {
      var x = ancho.matches ? row : col, y = ancho.matches ? s.h - 1 - col : row;
      var cls = 'cx-cell';
      if (y === s.half - 1) cls += ' ch-cell--net-above';
      if (y === s.half) cls += ' ch-cell--net-below';
      if (y < s.half) cls += ' ch-cell--b';
      if (hl[x + ',' + y]) cls += ' cx-cell--' + hl[x + ',' + y];
      html += '<div class="' + cls + '" data-x="' + x + '" data-y="' + y + '"></div>';
    }
    s.players.forEach(function (p) {
      if (p.out) return;
      var cls = 'cx-token ' + (p.team === 'A' ? 'cx-token--hero' : 'cx-token--foe');
      if (ui.selected === p.id) cls += ' is-selected';
      if (s.turn && s.turn.team === p.team && !p.acted) cls += ' is-active';
      html += '<div class="' + cls + '" style="--x:' + pos(p.x, p.y)[0] + ';--y:' + pos(p.x, p.y)[1] + ';--s:1" title="' + esc(p.name) + '">' +
        '<span class="cx-token__seal">' + (p.team === 'A' ? 'H' : 'L') + p.id.slice(1) + face(p) + '</span>' +
        '<span class="ch-lives" aria-label="' + p.lives + ' vidas">' + '<i></i>'.repeat(p.lives) + '</span></div>';
    });
    var alive = !(s.pending && s.pending.type === 'saque');
    if (alive) {
      var k = Math.max(0, Math.min(1, s.ball.h / 30));
      html += '<div class="ch-ball' + (s.ball.h <= 5 ? ' is-low' : '') + '" style="--x:' + pos(s.ball.x, s.ball.y)[0] + ';--y:' + pos(s.ball.x, s.ball.y)[1] + ';--k:' + k + '" title="Pelota a ' + s.ball.h + ' pies">' +
        '<i class="ch-ball__sombra"></i><b class="ch-ball__bola"></b><span>' + s.ball.h + ' pies</span></div>';
    }
    $b.innerHTML = html;
    if (alive) fly($b.querySelector('.ch-ball'));
    narrate();
    $b.classList.toggle('is-targeting', ui.mode === 'reinvocar' || !!(s.pending && s.pending.type === 'saque'));
  }

  /** La pelota recorre en arco cada tramo que voló desde el último dibujo. */
  function fly(ball) {
    var s = m.state;
    var legs = ui.log.slice(ui.seenBall == null ? ui.log.length : ui.seenBall).filter(function (e) { return e.type === 'ball'; });
    ui.seenBall = ui.log.length;
    var now = { x: s.ball.x, y: s.ball.y };
    if (legs.length) ui.legs = { points: [legs[0].from].concat(legs.map(function (e) { return e.to; })), at: Date.now() };
    if (ui.abierto) { // mientras se ven los dados, la pelota espera donde estaba
      if (ui.legs) { var from = pos(ui.legs.points[0].x, ui.legs.points[0].y); ball.style.setProperty('--x', from[0]); ball.style.setProperty('--y', from[1]); }
      return;
    }
    ball.style.setProperty('--x', pos(s.ball.x, s.ball.y)[0]); ball.style.setProperty('--y', pos(s.ball.x, s.ball.y)[1]);
    ui.ball = now;
    var f = ui.legs;
    if (!f || !ball.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var total = Math.min(2400, 750 * (f.points.length - 1)), gone = Date.now() - f.at;
    if (gone >= total) { ui.legs = null; return; }
    var frames = [], bola = [], place = function (p) { var q = pos(p.x, p.y); return { left: (q[0] / cols() * 100) + '%', top: (q[1] / rows() * 100) + '%' }; };
    var n = f.points.length - 1;
    f.points.forEach(function (p, i) {
      frames.push(Object.assign({ offset: i / n }, place(p)));
      bola.push({ offset: i / n, transform: 'translateY(0) scale(1) rotate(' + i * 360 + 'deg)' });
      if (i < n) bola.push({ offset: (i + .5) / n, transform: 'translateY(-130%) scale(1.45) rotate(' + (i * 360 + 180) + 'deg)' });
    });
    // Si el tablero se vuelve a dibujar en pleno vuelo, la animación sigue donde iba
    ball.animate(frames, { duration: total, easing: 'linear' }).currentTime = gone;
    ball.querySelector('.ch-ball__bola').animate(bola, { duration: total, easing: 'ease-in-out' }).currentTime = gone;
  }

  /** En palabras, qué acaba de pasar. */
  function sentence(e) {
    var who = e.actor && m.get(e.actor), name = who ? esc(who.name) : '';
    switch (e.type) {
      case 'turn': return ['ch-n--turno', (e.serve ? 'Saque: juega' : 'Ahora juega') + ' el ' + TEAM[e.team] + '.'];
      case 'serve': return ['ch-n--turno', 'El ' + TEAM[e.team] + ' prepara el saque.'];
      case 'action': return ['', '✨ ' + name + ' usa <strong>' + esc(e.name) + '</strong>.'];
      case 'roll':
        if (e.die) return ['', '🎲 ' + esc(e.label) + ': ' + (e.text ? esc(e.text) : e.natural) + '.'];
        if (!e.dc) return ['', '🎲 ' + name + ' · ' + esc(e.label) + ': ' + e.total + '.'];
        return [e.total >= e.dc ? 'ch-n--ok' : 'ch-n--mal', '🎲 ' + name + ' · ' + esc(e.label) + ': ' + e.total + ' contra ' + e.dc + (e.total >= e.dc ? ' — ¡lo logra!' : ' — falla.')];
      case 'ball': {
        var d = Math.max(Math.abs(e.to.x - e.from.x), Math.abs(e.to.y - e.from.y));
        var cross = (e.from.y < m.state.half) !== (e.to.y < m.state.half);
        return ['ch-n--pelota', '🔵 La pelota vuela ' + d + (d === 1 ? ' casilla' : ' casillas') + (cross ? ', cruza la red' : '') + ' y queda a ' + e.h + ' pies' + (e.h <= 5 ? ': ¡casi toca el suelo!' : '.')];
      }
      case 'point': return ['ch-n--punto', '🏆 ¡Punto para el ' + TEAM[e.team] + '! ' + esc(e.reason)];
      case 'over': return ['ch-n--punto', 'Gana el ' + TEAM[e.winner] + '. ' + esc(e.reason)];
      case 'info': return ['', esc(e.text)];
      default: return null;
    }
  }
  function narrate() {
    var box = $('ch-relato');
    if (!box) return;
    var lines = ui.log.map(sentence).filter(Boolean).slice(-3);
    var html = lines.map(function (l, i) { return '<p class="ch-n ' + l[0] + (i === lines.length - 1 ? ' is-new' : '') + '">' + l[1] + '</p>'; }).join('');
    if (box.dataset.html !== html) { box.dataset.html = html; box.innerHTML = html; }
  }

  function onBoard(ev) {
    var c = ev.target.closest('.cx-cell');
    if (!c || m.state.over) return;
    var x = +c.dataset.x, y = +c.dataset.y, s = m.state;
    if (s.pending && s.pending.type === 'saque') {
      if (isAI(s.pending.team) || !myTeam(s.pending.team)) return;
      if (y === (s.pending.team === 'A' ? s.h - 1 : 0) && s.pending.columns.indexOf(x) !== -1 && run({ c: 'ans', v: x }).ok) { ui.selected = null; refresh(); }
      return;
    }
    if (s.pending || !s.turn || isAI(s.turn.team) || !myTeam(s.turn.team)) return;
    var who = m.occupant(x, y);
    if (ui.mode === 'reinvocar') {
      var r = run({ c: 'act', id: ui.selected, a: 'reinvocar', o: { target: { x: x, y: y } } });
      if (!r.ok) { setStatus(r.why, 'error'); return; }
      ui.mode = null; setStatus(''); refresh(); return;
    }
    if (who && who.team === s.turn.team && myToken(who.id)) { ui.selected = who.id; setStatus(''); refresh(); return; }
    if (ui.selected) {
      var mv = run({ c: 'move', id: ui.selected, x: x, y: y });
      if (!mv.ok) setStatus(mv.why, 'error'); else setStatus('');
      refresh();
    }
  }

  function renderControls() {
    var s = m.state, $c = $('ch-controls');
    if (s.over) { $c.innerHTML = '<p class="cx-note">Terminó el partido.</p>'; return; }
    if (!s.turn) { $c.innerHTML = '<p class="cx-wait">' + (s.pending && s.pending.type === 'saque' ? (isAI(s.pending.team) ? 'La Cripta elige dónde sacar…' : !myTeam(s.pending.team) ? 'Saca el ' + TEAM[s.pending.team] + ': esperá su saque…' : 'Saca el ' + TEAM[s.pending.team] + ': tocá una casilla marcada, al fondo de tu campo.') : '') + '</p>'; return; }
    if (isAI(s.turn.team)) { $c.innerHTML = '<p class="cx-wait">Juega la Cripta…</p>'; return; }
    if (!myTeam(s.turn.team)) { $c.innerHTML = '<p class="cx-wait">Juega el ' + TEAM[s.turn.team] + '…</p>'; return; }
    var mine = m.alive(s.turn.team).filter(function (p) { return myToken(p.id); });
    var p = m.get(ui.selected);
    var html = '<p class="col-label">Turno del ' + TEAM[s.turn.team] + (s.turn.serve ? ' · saque' : '') + '</p>' +
      '<div class="ch-pick">' + mine.map(function (q) {
        return '<button class="cx-group' + (q.id === ui.selected ? ' is-open' : '') + '" data-pick="' + q.id + '">' + esc(q.name) + (q.acted ? ' · ya actuó' : '') + '</button>';
      }).join('') + '</div>';
    if (p) {
      html += '<ul class="cx-econ ch-econ">' +
        '<li class="cx-econ__item' + (!p.acted ? ' is-on' : '') + '"><span class="cx-econ__dot"></span><span class="cx-econ__label">acción</span></li>' +
        '<li class="cx-econ__item cx-econ__item--move' + (3 - p.moved > 0 ? ' is-on' : '') + '"><span class="cx-econ__label">movimiento</span><span class="cx-num">' + Math.max(0, 3 - p.moved) + ' casillas</span></li>' +
        '<li class="cx-econ__item"><span class="cx-econ__label">vidas</span><span class="cx-num">' + p.lives + '</span></li>' +
        '<li class="cx-econ__item"><span class="cx-econ__label">a la pelota</span><span class="cx-num">' + m.distance(p.id) * 5 + ' pies</span></li>' +
        '</ul>';
      if (p.prone) html += '<p class="cx-note">Está derribado: este turno no se mueve.</p>';
      if (ui.mode === 'reinvocar') {
        html += '<div class="cx-targeting"><p><strong>Reinvocar:</strong> tocá una casilla de tu campo a 3 o menos de la pelota.</p><button class="btn-secondary" id="ch-cancel">Cancelar</button></div>';
      } else {
        html += '<ul class="cx-options">' + Object.keys(CH.ACTIONS).map(function (k) {
          var a = CH.ACTIONS[k], why = m.whyNot(p.id, k);
          return '<li><button class="cx-opt" data-act="' + k + '"' + (why ? ' disabled' : '') + '><span class="cx-opt__top"><span class="cx-opt__name">' + a.name + '</span><span class="cx-opt__cost">acción</span></span>' +
            '<span class="cx-opt__desc">' + esc(a.hint) + '</span>' + (why ? '<span class="cx-opt__why">' + esc(why) + '</span>' : '') + '</button></li>';
        }).join('') + '</ul>';
      }
    }
    html += '<button class="btn-primary cx-end" id="ch-end">Terminar turno</button>' +
      '<p class="cx-hint">Tocá a un jugador de tu equipo para elegirlo y una casilla marcada para moverlo. Si terminás el turno con la pelota en tu campo, vuelve a jugar tu equipo y la pelota baja 5 pies.</p>';
    $c.innerHTML = html;
    $c.querySelectorAll('[data-pick]').forEach(function (b) { b.addEventListener('click', function () { ui.selected = b.dataset.pick; ui.mode = null; refresh(); }); });
    $c.querySelectorAll('[data-act]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.dataset.act;
        if (k === 'reinvocar') { ui.mode = 'reinvocar'; setStatus('Elegí dónde rehacer la pelota.'); refresh(); return; }
        var r = run({ c: 'act', id: ui.selected, a: k });
        if (!r.ok) setStatus(r.why, 'error'); else setStatus('');
        refresh();
      });
    });
    var cancel = $('ch-cancel'); if (cancel) cancel.addEventListener('click', function () { ui.mode = null; setStatus(''); refresh(); });
    $('ch-end').addEventListener('click', function () { ui.mode = null; ui.selected = null; run({ c: 'end' }); setStatus(''); refresh(); });
  }

  // ───────────── Decisiones y final ─────────────

  function renderPending() {
    if (ui.abierto) { $('ch-modal').hidden = true; return; }
    var s = m.state, $m = $('ch-modal'), pd = s.pending;
    if (s.over) return renderEnd();
    if (!pd || pd.type === 'saque' || isAI(pd.team) || !myTeam(pd.team)) { $m.hidden = true; $m.innerHTML = ''; return; }
    var title, text, buttons;
    if (pd.type === 'lanzarse') {
      title = '¡La pelota está por tocar el suelo!';
      text = 'Un jugador del ' + TEAM[pd.team] + ' que está junto a la pelota puede lanzarse: d20 contra CD 12. Si sale bien, la pelota queda a 5 pies y ese jugador no se mueve este turno.';
      buttons = pd.candidates.map(function (id) { return '<button class="btn-primary" data-ans="' + id + '">Se lanza ' + esc(m.get(id).name) + '</button>'; }).join('') +
        '<button class="btn-secondary" data-ans="">Nadie se lanza</button>';
    } else if (pd.type === 'lateral') {
      title = '¡20 o más!';
      text = esc(m.get(pd.actor).name) + ' manda la pelota ' + pd.squares + ' casillas adelante y elige hacia dónde se desvía (visto desde su campo).';
      buttons = '<button class="btn-primary" data-ans="0">Recta</button><button class="btn-secondary" data-ans="-1">Una casilla a la izquierda</button><button class="btn-secondary" data-ans="1">Una casilla a la derecha</button>';
    } else return;
    $m.innerHTML = '<div class="cx-dialog ruled" role="dialog" aria-modal="true" aria-labelledby="ch-dlg-t"><p class="col-label">Decisión · ' + TEAM[pd.team] + '</p><h2 class="cx-dialog__title" id="ch-dlg-t">' + title + '</h2><p class="cx-dialog__text">' + text + '</p><div class="cx-dialog__actions">' + buttons + '</div></div>';
    $m.hidden = false;
    $m.querySelectorAll('[data-ans]').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.dataset.ans;
        $m.hidden = true;
        run({ c: 'ans', v: pd.type === 'lateral' ? +v : (v || null) });
        refresh();
      });
    });
    var first = $m.querySelector('button'); if (first) first.focus();
  }

  function renderEnd() {
    var s = m.state, $m = $('ch-modal');
    var humanWon = opts.mode === 'ai' ? s.winner === 'A' : true;
    $m.innerHTML = '<div class="cx-dialog cx-dialog--end ruled" role="dialog" aria-modal="true" aria-labelledby="ch-end-t">' +
      '<span class="seal stamp" aria-hidden="true"></span>' +
      '<p class="col-label">Fin del partido</p><h2 class="cx-dialog__title" id="ch-end-t">Gana el ' + TEAM[s.winner] + '</h2>' +
      '<p class="cx-dialog__text">' + s.score.A + ' a ' + s.score.B + '. ' + (opts.mode === 'ai' ? (humanWon ? 'Le ganaste a la Cripta.' : 'Esta vez ganó la Cripta.') : '') + '</p>' +
      '<div class="cx-dialog__actions">' + (online ? online.endButtons() : '<button class="btn-primary" id="ch-again">Jugar de nuevo</button><a class="btn-secondary" href="aventuras.html">Volver a Juegos</a>') + '</div></div>';
    $m.hidden = false;
    if (online) return online.bindEnd($m);
    $('ch-again').addEventListener('click', function () { $m.hidden = true; startMatch(); });
  }

  // ───────────── Registro ─────────────

  function logLine(e) {
    var who = e.actor && m.get(e.actor);
    switch (e.type) {
      case 'turn': return '<li class="cx-log__e cx-log__e--round"><span class="cx-log__turn">turno del ' + TEAM[e.team].toLowerCase() + (e.serve ? ' · saque' : '') + '</span></li>';
      case 'action': return '<li class="cx-log__e"><span class="cx-log__what">' + esc(who.name) + ' usa ' + esc(e.name) + '.</span></li>';
      case 'roll':
        var mods = (e.mods || []).map(function (x) { return '<span class="cx-mod">' + (x.value >= 0 ? '+' : '−') + Math.abs(x.value) + '</span> <span class="cx-tag">' + esc(x.label) + '</span>'; }).join(' ');
        return '<li class="cx-log__e"><span class="cx-log__what">' + esc(e.label) + (who ? ' · ' + esc(who.name) : '') + '</span><span class="cx-roll"><span class="cx-die' + (e.die ? '' : ' cx-die--d20') + '">' + e.natural + '</span> ' + mods +
          (e.die ? ' <span class="cx-tag">d' + e.die + '</span>' + (e.text ? ' <span class="cx-out">' + esc(e.text) + '</span>' : '') : ' = <span class="cx-total">' + e.total + '</span>' + (e.dc ? ' <span class="cx-mod">contra CD ' + e.dc + '</span> <span class="cx-out ' + (e.total >= e.dc ? 'cx-out--ok">supera' : 'cx-out--ko">falla') + '</span>' : '')) + '</span></li>';
      case 'point': return '<li class="cx-log__e cx-log__e--narrative"><strong>Punto para el ' + TEAM[e.team] + '.</strong> ' + esc(e.reason) + ' <span class="cx-num">' + e.score.A + ' – ' + e.score.B + '</span></li>';
      case 'over': return '<li class="cx-log__e cx-log__e--grave">Gana el ' + TEAM[e.winner] + '. ' + esc(e.reason) + '</li>';
      case 'info': return '<li class="cx-log__e">' + esc(e.text) + '</li>';
      case 'serve': return '<li class="cx-log__e cx-log__e--reaction">Saca el ' + TEAM[e.team] + '.</li>';
      default: return '';
    }
  }
  function renderLog() {
    var $l = $('ch-log');
    $l.innerHTML = ui.log.map(logLine).join('');
    $l.scrollTop = $l.scrollHeight;
  }

  // ───────────── IA ─────────────

  function stopAI() { if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; } }
  function scheduleAI() {
    if (ui.abierto) return; // la máquina espera a que se vean los dados
    stopAI();
    if (online) return; // en sala, la Cripta juega dentro de la sesión
    var s = m.state;
    if (s.over || ui.abierto) return;
    var team = s.pending ? s.pending.team : s.turn && s.turn.team;
    if (!isAI(team)) return;
    aiTimer = setTimeout(function () { aiTimer = null; CH.aiStep(m); refresh(); }, 700);
  }

  // Al cambiar de ancho (girar el celular) se rearma la cancha
  function turnCourt() { if ($('ch-board') && m) { closeDice(); mountCourt(); refresh(); } }
  if (ancho.addEventListener) ancho.addEventListener('change', turnCourt);

  window.CriptaContrahechizoUI = { mount: mountOnline };

  function init() {
    $app = $('contrahechizo-app');
    if (!$app) return; // la sala lo monta por su cuenta
    renderStart();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
