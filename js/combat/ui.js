/**
 * Interfaz común de las cámaras de combate de La Cripta.
 * Misma pantalla, mismos botones y mismo comportamiento para todos los combates:
 * es la maqueta de cómo se va a jugar en el VTT.
 */
(function () {
  'use strict';
  var C = window.CriptaCombat, AI = window.CriptaCombatAI, SRD = window.CriptaSRD, SC = window.CriptaScenarios;
  var $app, sc, g, mode = 'ai', ui = {}, aiTimer = null, pace = 650;
  // En una sala (pages/sala.html) las jugadas no se aplican acá: se mandan y vuelven en orden para todos
  var online = null;

  var GROUPS = [
    { id: 'atacar', label: 'Atacar', hint: 'Acción · tus armas y ataques' },
    { id: 'rasgos', label: 'Conjuros y rasgos', hint: 'Acción · conjuros y rasgos de clase' },
    { id: 'adicional', label: 'Acción adicional', hint: 'Lo que hacés con tu acción adicional' },
    { id: 'basicas', label: 'Otras acciones', hint: 'Correr, Destrabarse, Esquivar, levantarse…' }
  ];
  var COST = { action: 'Acción', bonus: 'Adicional', free: 'Gratis' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function el(html) { var d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
  function signed(n) { return (n >= 0 ? '+' : '−') + Math.abs(n); }

  // ── Fichas con dibujo y fondos del tablero virtual ──
  var ARTE = '../images/vtt/';
  var BICHOS = { osoLechuza: 'oso-lechuza', loboTerrible: 'lobo', lobo: 'lobo', aparicion: 'fantasma', armaduraAnimada: 'golem-hierro', guardianEscudo: 'golem-hierro',
    centinelaRunico: 'golem', elementalFuego: 'elemental-fuego', gargola: 'demonio-alado', fragmentoSombra: 'fantasma', obispoCeniza: 'liche', thir: 'diablo-cornudo', mimico: 'mimico', espectro: 'espectro' };
  var RAZAS = ['aasimar', 'draconido', 'semielfo', 'semiorco', 'elfo', 'enano', 'gnomo', 'mediano', 'tiefling', 'humano'];
  var PREGEN = { guerrero5: 'humano_guerrero', guerrero7: 'humano_guerrero', paladin4: 'humano_paladin', explorador7: 'semielfo_explorador', clerigo7: 'enano_clerigo', monje7: 'humano_monje', picaro7: 'mediano_picaro', maga7: 'elfo_mago' };
  var CLASES = ['barbaro', 'bardo', 'brujo', 'clerigo', 'druida', 'explorador', 'guerrero', 'hechicero', 'mago', 'monje', 'paladin', 'picaro'];
  var FONDOS = { 'ecos-devorador': 'cueva', 'caza-alfa-gris': 'bosque', 'trono-malefico': 'castillo', 'catedral-cenizas': 'cementerio', 'sombras-disonantes': 'mazmorra',
    'cetro-mimico': 'mansion', 'cetro-armaduras': 'castillo', 'cetro-gargolas': 'circulo-de-piedras', 'cetro-centinela': 'mazmorra', 'cetro-elemental': 'cueva',
    'cetro-espectros': 'cementerio', 'cetro-aparicion': 'cementerio', 'cetro-guardian': 'castillo' };
  function art(c) {
    if (c.portrait && /^https:\/\//.test(c.portrait)) return c.portrait;
    if (c.kind === 'pj') {
      var r = String(c.raceName || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      var raza = RAZAS.find(function (x) { return r.indexOf(x) >= 0; }) || (r.indexOf('elf') >= 0 ? 'elfo' : 'humano');
      return ARTE + 'tokens/cenital/raza-clase/' + raza + '_' + (CLASES.indexOf(c.classKey) >= 0 ? c.classKey : 'guerrero') + '.svg';
    }
    if (PREGEN[c.kind]) return ARTE + 'tokens/cenital/raza-clase/' + PREGEN[c.kind] + '.svg';
    return BICHOS[c.kind] ? ARTE + 'tokens/cenital/monstruos/' + BICHOS[c.kind] + '.svg' : '';
  }
  /** Las letras quedan debajo: si el dibujo no carga, la ficha se sigue leyendo. */
  function face(c) {
    var src = art(c);
    return '<span class="noart"></span>' + (src ? '<img class="cx-face" src="' + esc(src) + '" alt="" draggable="false" onerror="this.remove()">' : '');
  }

  // ───────────────────────── Pantalla de inicio ─────────────────────────

  function statLine(d) {
    var parts = ['CA ' + d.ac, d.hp + ' PG', (d.speed || 30) + ' pies'];
    if (d.traits && d.traits.flies) parts.push('vuela');
    return parts.join(' · ');
  }

  function rosterCard(d) {
    var foe = d.side !== 'heroes';
    var sub = foe ? (d.srd ? 'SRD 5.1 · ' + d.srd + (d.cr ? ' · VD ' + d.cr : '') : 'Criatura propia' + (d.cr ? ' · VD ' + d.cr : '')) : (d.className || '') + (d.ancestry ? ' · ' + d.ancestry : '');
    var details = foe ? (d.notes || '') : (d.features || []).join(' · ');
    return '<li class="cx-roster__item">' +
      '<span class="cx-seal ' + (foe ? 'cx-seal--foe' : 'cx-seal--hero') + '" aria-hidden="true">' + face(d) + '</span>' +
      '<div><p class="cx-roster__name">' + esc(d.name) + (d.player ? ' <span class="cx-muted">· ' + esc(d.player) + '</span>' : '') + '</p>' +
      '<p class="cx-roster__sub">' + esc(sub) + '</p>' +
      '<p class="cx-roster__stats">' + esc(statLine(d)) + '</p>' +
      (details ? '<p class="cx-roster__notes">' + esc(details) + '</p>' : '') + '</div></li>';
  }

  function renderStart() {
    stopAI();
    var heroes = sc.heroes(), foes = sc.enemies();
    $app.innerHTML =
      '<header class="cx-top"><a class="cx-back" href="' + esc(sc.back || sc.home) + '">← ' + (sc.back ? 'Volver al escenario' : 'Volver a Juegos') + '</a></header>' +
      '<main class="cx-start ruled">' +
        '<p class="col-label">' + esc(sc.kicker) + '</p>' +
        '<h1 class="cx-title">' + esc(sc.title) + '</h1>' +
        sc.intro.map(function (p) { return '<p class="cx-lede">' + esc(p) + '</p>'; }).join('') +
        '<div class="cx-sides">' +
          '<section><h2 class="cx-h2">' + (sc.group ? 'El grupo' : 'Tu personaje') + '</h2><ul class="cx-roster">' + heroes.map(rosterCard).join('') + '</ul></section>' +
          '<section><h2 class="cx-h2">Enemigos</h2><ul class="cx-roster">' + foes.map(rosterCard).join('') + '</ul></section>' +
        '</div>' +
        '<fieldset class="cx-mode"><legend class="cx-h2">¿Quién lleva a los enemigos?</legend>' +
          '<label class="cx-radio"><input type="radio" name="cx-mode" value="ai" checked> <span><strong>La Cripta</strong> — la IA juega los turnos enemigos con las mismas reglas.</span></label>' +
          '<label class="cx-radio"><input type="radio" name="cx-mode" value="duel"> <span><strong>Otra persona</strong> — duelo en el mismo dispositivo: ' + (sc.group ? 'el DM' : 'un segundo jugador') + ' mueve a los enemigos y decide sus reacciones.</span></label>' +
        '</fieldset>' +
        '<details class="cx-howto"><summary>Cómo se juega (reglas de 5e)</summary>' + howTo() + '</details>' +
        '<div class="cx-start__actions"><button class="btn-primary cx-btn-lg" id="cx-go">Tirar iniciativa</button></div>' +
      '</main>' + credits();
    document.getElementById('cx-go').addEventListener('click', function () {
      mode = (document.querySelector('input[name="cx-mode"]:checked') || {}).value || 'ai';
      startGame();
    });
  }

  function howTo() {
    return '<ul class="cx-rules">' +
      '<li><strong>Iniciativa.</strong> Todos tiran 1d20 + Destreza al empezar; se actúa de mayor a menor. Las tiradas quedan a la vista en el registro.</li>' +
      '<li><strong>Tu turno.</strong> Tenés una <em>acción</em>, una <em>acción adicional</em> (si algo tuyo la usa) y tu <em>movimiento</em>, que podés repartir antes, entre y después de tus ataques.</li>' +
      '<li><strong>Moverte.</strong> Tocá una casilla marcada. Cada casilla son 5 pies, también en diagonal. Los escombros y la maleza cuestan el doble.</li>' +
      '<li><strong>Una reacción por ronda.</strong> Se recupera al empezar tu turno. Sirve para el ataque de oportunidad y para rasgos como Escudo o Esquiva asombrosa.</li>' +
      '<li><strong>Ataque de oportunidad.</strong> Solo cuando una criatura <em>sale</em> de tu alcance. Moverse alrededor de un enemigo sin alejarse no lo provoca; Destrabarse, teletransportarse o ser empujado tampoco.</li>' +
      '<li><strong>Ventaja y desventaja.</strong> Se tiran dos d20 y se usa el mayor o el menor; si hay de las dos, se anulan.</li>' +
      '<li><strong>A 0 PG</strong> un personaje cae inconsciente y hace salvaciones contra la muerte; los monstruos mueren.</li>' +
      '</ul>';
  }

  function credits() {
    return '<footer class="cx-credits"><p>Reglas y criaturas del SRD 5.1 (CC-BY-4.0), en traducción propia; los escenarios, textos y criaturas propias son de La Cripta.</p>' +
      '<p class="cx-credits__legal">' + esc(SRD.ATTRIBUTION.es) + '</p></footer>';
  }

  // ───────────────────────── Partida ─────────────────────────

  function startGame() {
    var defs = sc.heroes().concat(sc.enemies().map(function (d) { d.controller = mode === 'duel' ? 'human' : 'ai'; if (mode === 'duel') d.player = sc.group ? 'DM' : 'Jugador 2'; return d; }));
    if (!sc.group) defs.forEach(function (d) { if (d.side === 'heroes') d.player = mode === 'duel' ? 'Jugador 1' : 'Vos'; });
    g = C.createCombat({ map: sc.map, combatants: defs });
    mountBoard();
    g.on(onLog);
    g.start();
    render();
    loop();
  }

  function mountBoard() {
    ui = { open: null, targeting: null, selected: null, confirmMove: null, status: '', stats: { dealt: 0, taken: 0 } };
    $app.innerHTML =
      '<header class="cx-top cx-top--game">' +
        (online ? '<span></span>' : '<a class="cx-back" href="' + esc(sc.back || sc.home) + '">← Salir</a>') +
        '<div class="cx-top__title"><span class="col-label">' + esc(sc.kicker) + '</span><span class="cx-top__name">' + esc(sc.title) + '</span></div>' +
        (online ? '<span></span>' : '<button class="cx-link" id="cx-pace" type="button">Ritmo: normal</button>') +
      '</header>' +
      '<div class="cx-turnbar" id="cx-turnbar" aria-live="polite"></div>' +
      '<ol class="cx-order" id="cx-order" aria-label="Orden de iniciativa"></ol>' +
      '<div class="cx-layout">' +
        '<section class="cx-boardwrap" aria-label="Tablero"><div class="cx-board" id="cx-board"></div><p class="cx-status" id="cx-status" role="status"></p></section>' +
        '<aside class="cx-side">' +
          '<div class="cx-sheet" id="cx-sheet"></div>' +
          '<div class="cx-controls" id="cx-controls"></div>' +
        '</aside>' +
        '<section class="cx-logwrap" aria-label="Registro de combate"><h2 class="cx-h2">Registro</h2><ol class="cx-log" id="cx-log"></ol></section>' +
      '</div>' +
      '<div class="cx-modal" id="cx-modal" hidden></div>' + credits();
    if (!online) document.getElementById('cx-pace').addEventListener('click', function () {
      pace = pace === 650 ? 220 : 650;
      this.textContent = 'Ritmo: ' + (pace === 650 ? 'normal' : 'rápido');
    });
    document.getElementById('cx-board').addEventListener('click', onBoardClick);
    document.getElementById('cx-board').addEventListener('mousemove', onBoardHover);
    document.getElementById('cx-board').addEventListener('mouseleave', function () { ui.hover = null; renderBoard(); });
  }

  /**
   * Modo sala. o: { el, session (CriptaSalas.combatSession), me, send(cmd), endButtons(won), bindEnd(modal) }.
   * Devuelve { update() } para redibujar cuando llegan jugadas.
   */
  function mountOnline(o) {
    stopAI();
    online = o; $app = o.el; g = o.session.g; sc = o.session.sc; mode = o.session.versus ? 'duel' : 'ai';
    mountBoard();
    g.state.log.forEach(onLog);
    g.on(onLog);
    loop();
    return {
      update: function () {
        var p = g.state.pending;
        if (!myTurnHuman()) { ui.open = null; ui.targeting = null; ui.confirmMove = null; ui.status = ''; }
        else if (ui.targeting && ui.targeting.action.kind !== 'attack') ui.targeting = null;
        loop();
      }
    };
  }

  function human(c) { return c && c.controller === 'human'; }
  /** ¿Lo manejo yo en este dispositivo? */
  function mineToPlay(c) {
    if (!human(c)) return false;
    if (!online) return true;
    var o = online.session.ownerOf(c.id);
    return !!o && o.id === online.me;
  }
  function run(cmd) {
    if (online) { ui.open = null; online.send(cmd); render(); return { sent: true }; }
    var id = g.current() && g.current().id;
    if (cmd.c === 'move') return g.moveTo(id, cmd.x, cmd.y);
    if (cmd.c === 'act') return g.act(id, cmd.a, cmd.o);
    if (cmd.c === 'up') return g.standUp(id);
    if (cmd.c === 'ans') return g.answer(cmd.id);
    return g.endTurn(id);
  }

  function loop() {
    stopAI();
    render();
    if (online) {
      if (g.state.over) { renderEnd(); return; }
      var p = g.state.pending;
      if (p && mineToPlay(g.get(p.who))) showPending(); else hideModal();
      return;
    }
    if (g.state.over) { setTimeout(renderEnd, 700); return; }
    if (g.state.pending) { showPending(); return; }
    hideModal();
    var c = g.current();
    if (!c) return;
    if (!human(c)) {
      aiTimer = setTimeout(function () {
        var r = AI.step(g);
        if (r === 'wait') { loop(); return; }
        loop();
      }, pace);
    }
  }
  function stopAI() { if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; } }

  function setStatus(msg, tone) {
    ui.status = msg || '';
    var s = document.getElementById('cx-status');
    if (s) { s.textContent = ui.status; s.dataset.tone = tone || ''; }
  }

  function afterCommand(res) {
    if (res && res.error) setStatus(res.error, 'error');
    else setStatus('');
    ui.targeting = null;
    ui.confirmMove = null;
    loop();
  }

  // ───────────────────────── Registro ─────────────────────────

  function diceHtml(r) {
    if (!r) return '';
    return r.dice.map(function (d) {
      return d.rolls.map(function (v) { return '<span class="cx-die" title="d' + d.sides + '">' + v + '</span>'; }).join('');
    }).join('') + (r.mod ? ' <span class="cx-mod">' + signed(r.mod) + '</span>' : '');
  }

  function d20Html(d20) {
    if (!d20) return '';
    if (d20.rolls.length === 1) return '<span class="cx-die cx-die--d20" title="d20">' + d20.rolls[0] + '</span>';
    var keep = d20.natural, used = false;
    return d20.rolls.map(function (v) {
      var k = !used && v === keep; if (k) used = true;
      return '<span class="cx-die cx-die--d20' + (k ? '' : ' cx-die--off') + '" title="d20">' + v + '</span>';
    }).join('') + ' <span class="cx-tag">' + d20.mode + '</span>';
  }

  function onLog(e) {
    if (e.type === 'damage') {
      var src = e.source && g.get(e.source), tgt = g.get(e.actor);
      if (tgt && tgt.side === 'heroes') ui.stats.taken += e.amount;
      else if (src && src.side === 'heroes') ui.stats.dealt += e.amount;
    }
    if (e.type === 'update' || e.type === 'pending') return;
    var $log = document.getElementById('cx-log');
    if (!$log) return;
    var li = document.createElement('li');
    li.className = 'cx-log__e cx-log__e--' + e.type + (e.kind ? ' cx-log__e--' + e.kind : '') + (e.tone ? ' cx-log__e--' + e.tone : '');
    var html = '';
    if (e.type === 'round') html = '<span class="cx-log__round">' + esc(e.text) + '</span>';
    else if (e.type === 'turn') html = '<span class="cx-log__turn">' + esc(e.text) + '</span>';
    else if (e.type === 'roll' && e.d20) {
      var extras = (e.extra || []).map(function (x) { return ' <span class="cx-mod">+' + x.value + '</span> <span class="cx-muted">(' + esc(x.label) + ')</span>'; }).join('');
      var reasons = e.reasons ? [].concat(e.reasons.adv.map(function (r) { return 'ventaja: ' + r; }), e.reasons.dis.map(function (r) { return 'desventaja: ' + r; })) : [];
      html = '<span class="cx-log__what">' + esc(e.text) + '</span>' +
        '<span class="cx-roll">' + d20Html(e.d20) + (e.bonus ? ' <span class="cx-mod">' + signed(e.bonus) + '</span>' : '') + extras +
        ' = <strong class="cx-total">' + e.total + '</strong>' + (e.vs ? ' <span class="cx-muted">contra ' + esc(e.vs) + '</span>' : '') +
        (e.outcome ? ' <span class="cx-out ' + (e.success === true ? 'cx-out--ok' : e.success === false ? 'cx-out--ko' : '') + '">' + esc(e.outcome) + '</span>' : '') + '</span>' +
        (reasons.length ? '<span class="cx-log__why">' + esc(reasons.join(' · ')) + '</span>' : '');
    } else if (e.type === 'roll' && e.parts) {
      html = '<span class="cx-log__what">' + esc(e.text) + '</span><span class="cx-roll">' +
        e.parts.map(function (p) { return '<span class="cx-part">' + diceHtml(p.roll) + ' <span class="cx-muted">' + esc(p.type) + (p.label && p.label !== e.text.replace(/^(Daño|Curación) de /, '') ? ' · ' + esc(p.label) : '') + '</span></span>'; }).join(' + ') +
        ' = <strong class="cx-total">' + e.total + '</strong></span>';
    } else if (e.type === 'roll' && e.kind === 'recharge') {
      html = '<span class="cx-log__what">' + esc(e.text) + '</span><span class="cx-roll"><span class="cx-die" title="d6">' + e.d6 + '</span> <span class="cx-out">' + esc(e.outcome) + '</span></span>';
    } else html = esc(e.text);
    li.innerHTML = html;
    $log.appendChild(li);
    while ($log.children.length > 300) $log.removeChild($log.firstChild);
    $log.scrollTop = $log.scrollHeight;
  }

  // ───────────────────────── Render ─────────────────────────

  function render() {
    renderTurnbar();
    renderOrder();
    renderBoard();
    renderSheet();
    renderControls();
    setStatus(ui.status, document.getElementById('cx-status') && document.getElementById('cx-status').dataset.tone);
  }

  function renderTurnbar() {
    var c = g.current(), t = g.state.turn, $t = document.getElementById('cx-turnbar');
    if (!c) { $t.innerHTML = ''; return; }
    var who = human(c) ? (c.player ? 'lo juega ' + esc(c.player) : 'te toca') : 'juega la Cripta';
    if (online && human(c)) who = mineToPlay(c) ? '<strong>te toca</strong>' : 'juega ' + esc((online.session.ownerOf(c.id) || {}).name || '');
    // En una sala, los demás saben a quién se espera mientras decide una reacción
    var decide = online && g.state.pending && online.session.ownerOf(g.state.pending.who);
    if (decide && decide.id !== online.me) who = 'esperando que decida ' + esc(decide.name);
    $t.innerHTML = '<span class="cx-turnbar__round">Ronda ' + g.state.round + '</span>' +
      '<span class="cx-turnbar__who"><span class="cx-seal cx-seal--sm ' + (c.side === 'heroes' ? 'cx-seal--hero' : 'cx-seal--foe') + '" aria-hidden="true">' + face(c) + '</span> Turno de <strong>' + esc(c.name) + '</strong> · ' + who + '</span>';
    $t.dataset.side = c.side;
  }

  function renderOrder() {
    var $o = document.getElementById('cx-order');
    var cur = g.current();
    $o.innerHTML = g.state.order.map(function (id) {
      var c = g.get(id);
      var down = c.dead || c.hp <= 0;
      return '<li class="cx-order__item' + (cur && cur.id === id ? ' is-active' : '') + (down ? ' is-down' : '') + '">' +
        '<button type="button" data-id="' + id + '" class="cx-order__btn" title="' + esc(c.name) + ' · iniciativa ' + c.initiative + '">' +
        '<span class="cx-seal cx-seal--sm ' + (c.side === 'heroes' ? 'cx-seal--hero' : 'cx-seal--foe') + '">' + face(c) + '</span>' +
        '<span class="cx-order__ini">' + c.initiative + '</span></button></li>';
    }).join('');
    Array.prototype.forEach.call($o.querySelectorAll('button'), function (b) {
      b.addEventListener('click', function () { ui.selected = b.dataset.id; renderSheet(); renderBoard(); });
    });
    var active = $o.querySelector('.is-active');
    if (active && active.scrollIntoView) { var r = active.getBoundingClientRect(), pr = $o.getBoundingClientRect(); if (r.left < pr.left || r.right > pr.right) $o.scrollLeft += r.left - pr.left - 40; }
  }

  function occupantAt(x, y) {
    var list = g.all().filter(function (c) { return !c.dead && !c.removed && g.cells(c.id).some(function (p) { return p.x === x && p.y === y; }); });
    return list.find(function (c) { return c.hp > 0; }) || list[0] || null;
  }

  function myTurnHuman() { var c = g.current(); return c && mineToPlay(c) && !g.state.pending && !g.state.over; }

  function renderBoard() {
    var $b = document.getElementById('cx-board');
    if (!$b) return;
    var map = g.map, c = g.current();
    $b.style.setProperty('--w', map.w);
    $b.style.setProperty('--h', map.h);
    var reach = {}, threat = {};
    var moving = myTurnHuman() && !ui.targeting && g.state.turn.movement >= 5 && !g.incapacitated(c.id);
    if (moving) reach = g.reachable(c.id);
    var valid = {}, area = {};
    if (ui.targeting) {
      var a = ui.targeting.action;
      if (a.target === 'point') {
        for (var x = 0; x < map.w; x++) for (var y = 0; y < map.h; y++) {
          var d = g.distToPoint(c.id, { x: x, y: y });
          if (d <= a.rangeFt && !g.blocked.has(x + ',' + y) && (a.kind !== 'teleport' || g.canStand(c.id, x, y))) valid[x + ',' + y] = true;
        }
        if (ui.hover && a.area && valid[ui.hover.x + ',' + ui.hover.y]) {
          for (var ax = 0; ax < map.w; ax++) for (var ay = 0; ay < map.h; ay++) {
            if (Math.max(Math.abs(ax - ui.hover.x), Math.abs(ay - ui.hover.y)) * 5 <= a.area.radius) area[ax + ',' + ay] = true;
          }
        }
      } else {
        g.all().forEach(function (o) {
          if (!g.validTarget(c.id, a, o.id)) g.cells(o.id).forEach(function (p) { valid[p.x + ',' + p.y] = true; });
        });
      }
    }
    var cells = '';
    for (var yy = 0; yy < map.h; yy++) for (var xx = 0; xx < map.w; xx++) {
      var k = xx + ',' + yy, cls = 'cx-cell';
      if (g.blocked.has(k)) cls += ' cx-cell--blocked';
      else if (g.difficult.has(k)) cls += ' cx-cell--difficult';
      if (reach[k]) cls += ' cx-cell--reach';
      if (valid[k]) cls += ' cx-cell--valid';
      if (area[k]) cls += ' cx-cell--area';
      if (ui.confirmMove && ui.confirmMove.x === xx && ui.confirmMove.y === yy) cls += ' cx-cell--pick';
      var label = g.blocked.has(k) ? (sc.terrain && sc.terrain.blocked) || 'obstáculo' : g.difficult.has(k) ? ((sc.terrain && sc.terrain.difficult) || 'terreno difícil') + ' (terreno difícil)' : '';
      cells += '<span class="' + cls + '" data-x="' + xx + '" data-y="' + yy + '"' + (label ? ' title="' + esc(label) + '"' : '') + '></span>';
    }
    var tokens = g.all().filter(function (o) { return !o.removed && !(o.dead && !o.pc); }).map(function (o) {
      var down = o.dead || o.hp <= 0;
      var pct = Math.max(0, Math.round(100 * o.hp / Math.max(1, o.maxHp)));
      var cls = 'cx-token ' + (o.side === 'heroes' ? 'cx-token--hero' : 'cx-token--foe');
      if (c && c.id === o.id) cls += ' is-active';
      if (ui.selected === o.id) cls += ' is-selected';
      if (down) cls += ' is-down';
      if (o.conditions.length) cls += ' has-cond';
      return '<span class="' + cls + '" style="--x:' + o.pos.x + ';--y:' + o.pos.y + ';--s:' + o.size + '" aria-label="' + esc(o.name) + ', ' + o.hp + ' de ' + o.maxHp + ' PG">' +
        '<span class="cx-token__seal">' + face(o) + '</span>' +
        '<span class="cx-token__hp"><span style="width:' + pct + '%"></span></span></span>';
    }).join('');
    var fondo = FONDOS[sc.id];
    $b.classList.toggle('has-art', !!fondo);
    if (fondo) $b.style.setProperty('--fondo', 'url("' + new URL(ARTE + 'mapas/' + fondo + '.webp', location.href).href + '")');
    $b.innerHTML = cells + tokens;
    $b.classList.toggle('is-targeting', !!ui.targeting);
  }

  function condList(o) {
    var out = o.conditions.filter(function (x) { return x.id !== 'destrabado'; }).map(function (x) { return C.CONDITION_NAMES[x.id] || x.id; });
    if (o.concentration) out.push('Concentrado: ' + o.concentration.name);
    if (o.effects.escudoDeFe) out.push('Escudo de fe');
    if (o.effects.marca) { var m = g.get(o.effects.marca); if (m) out.push('Marca sobre ' + m.name); }
    if (o.effects.aura) out.push(o.effects.aura.name);
    if (o.effects.armaEspiritual) out.push('Arma espiritual');
    if (o.effects.armaSagrada) out.push('Arma sagrada');
    if (o.pc && o.hp <= 0 && !o.dead) out.push('Salvaciones: ' + o.deathSaves.ok + ' éxitos, ' + o.deathSaves.fail + ' fallos');
    if (o.dead) out.push(o.pc ? 'Muerto' : 'Derrotado');
    return out;
  }

  function resourceList(o) {
    var names = { slot1: 'Espacios nv 1', slot2: 'Espacios nv 2', slot3: 'Espacios nv 3', ki: 'Ki', manos: 'Imposición de manos', canalizar: 'Canalizar divinidad', aliento: 'Tomar aliento', oleada: 'Oleada de acción', pociones: 'Pociones', integridad: 'Integridad corporal', hijos: 'Hijos de la noche' };
    return Object.keys(o.resources).filter(function (k) { return names[k]; }).map(function (k) { return '<li><span>' + names[k] + '</span><span class="cx-num">' + o.resources[k] + '</span></li>'; }).join('');
  }

  function renderSheet() {
    var $s = document.getElementById('cx-sheet');
    var o = g.get(ui.selected) || g.current();
    if (!o) { $s.innerHTML = ''; return; }
    var pct = Math.max(0, Math.round(100 * o.hp / Math.max(1, o.maxHp)));
    var conds = condList(o);
    var res = resourceList(o);
    $s.innerHTML =
      '<div class="cx-sheet__head"><span class="cx-seal ' + (o.side === 'heroes' ? 'cx-seal--hero' : 'cx-seal--foe') + '" aria-hidden="true">' + face(o) + '</span>' +
      '<div><p class="cx-sheet__name">' + esc(o.name) + '</p><p class="cx-sheet__sub">' + esc(o.className || (o.srd ? 'SRD 5.1 · ' + o.srd : o.own ? 'Criatura propia' : '') || '') + '</p></div></div>' +
      '<div class="cx-hp"><div class="cx-hp__bar"><span style="width:' + pct + '%"></span></div><p class="cx-hp__num"><strong>' + o.hp + '</strong> / ' + o.maxHp + ' PG</p></div>' +
      '<dl class="cx-stats"><div><dt>CA</dt><dd>' + g.effectiveAC(o.id) + '</dd></div><div><dt>Velocidad</dt><dd>' + o.speed + ' pies</dd></div><div><dt>Iniciativa</dt><dd>' + (o.initiative != null ? o.initiative : '—') + '</dd></div><div><dt>Reacción</dt><dd>' + (o.reaction && !o.dead && o.hp > 0 ? 'disponible' : 'usada') + '</dd></div></dl>' +
      (conds.length ? '<p class="cx-conds">' + conds.map(function (x) { return '<span class="cx-chip">' + esc(x) + '</span>'; }).join('') + '</p>' : '') +
      (res ? '<ul class="cx-res">' + res + '</ul>' : '') +
      (ui.selected && ui.selected !== (g.current() || {}).id ? '<button class="cx-link" id="cx-unselect" type="button">Volver a quien tiene el turno</button>' : '');
    var un = document.getElementById('cx-unselect');
    if (un) un.addEventListener('click', function () { ui.selected = null; renderSheet(); renderBoard(); });
  }

  function renderControls() {
    var $c = document.getElementById('cx-controls');
    var c = g.current();
    if (!c) { $c.innerHTML = ''; return; }
    var t = g.state.turn;
    var mine = myTurnHuman();
    var econ = '<ul class="cx-econ" aria-label="Economía del turno">' +
      pip('Acción', t.action > 0) + pip('Adicional', t.bonus > 0) +
      '<li class="cx-econ__item cx-econ__item--move"><span class="cx-econ__label">Movimiento</span><span class="cx-num">' + t.movement + ' pies</span></li>' +
      pip('Reacción', c.reaction) + '</ul>' +
      (t.attackBudget && t.attackBudget.length ? '<p class="cx-note">Te ' + (t.attackBudget.length === 1 ? 'queda 1 ataque' : 'quedan ' + t.attackBudget.length + ' ataques') + ' de esta acción de Atacar. Podés moverte entre ataques.</p>' : '');
    if (!mine) {
      $c.innerHTML = econ + '<p class="cx-wait">' + (g.state.pending ? 'Esperando una decisión…' : !human(c) ? esc(c.name) + ' está actuando…' : online ? 'Esperando a ' + esc((online.session.ownerOf(c.id) || {}).name || '') + '…' : '') + '</p>' + groupButtons(false) + '<button class="btn-secondary cx-end" disabled>Terminar turno</button>';
      return;
    }
    if (ui.targeting) {
      var a = ui.targeting.action;
      $c.innerHTML = econ + '<div class="cx-targeting"><p><strong>' + esc(a.name) + '</strong>: ' + (a.target === 'point' ? 'tocá una casilla marcada' + (a.area ? ' (el área se ve al pasar por encima)' : '') : 'tocá un objetivo marcado') + '.</p>' +
        '<button class="btn-secondary" id="cx-cancel" type="button">Cancelar</button></div>';
      document.getElementById('cx-cancel').addEventListener('click', function () { ui.targeting = null; setStatus(''); render(); });
      return;
    }
    if (ui.confirmMove) {
      var names = ui.confirmMove.threats.map(function (id) { return g.get(id).name; }).join(' y ');
      $c.innerHTML = econ + '<div class="cx-targeting cx-targeting--warn"><p>Ir ahí te hace salir del alcance de <strong>' + esc(names) + '</strong>: ' + (ui.confirmMove.threats.length > 1 ? 'pueden' : 'puede') + ' usar su reacción para un ataque de oportunidad.</p>' +
        '<div class="cx-row"><button class="btn-primary" id="cx-go-move" type="button">Moverme igual</button><button class="btn-secondary" id="cx-no-move" type="button">Cancelar</button></div></div>';
      document.getElementById('cx-go-move').addEventListener('click', function () { var m = ui.confirmMove; ui.confirmMove = null; afterCommand(run({ c: 'move', x: m.x, y: m.y })); });
      document.getElementById('cx-no-move').addEventListener('click', function () { ui.confirmMove = null; render(); });
      return;
    }
    var opts = g.options(c.id);
    var list = '';
    if (ui.open) {
      var items = opts.filter(function (o) { return o.action.group === ui.open; });
      if (ui.open === 'basicas' && g.has(c.id, 'derribado')) items.unshift({ action: { id: '__levantarse', name: 'Levantarse', cost: 'move', desc: 'Cuesta la mitad de tu velocidad (' + Math.ceil(c.speed / 2) + ' pies).' }, enabled: t.movement >= Math.ceil(c.speed / 2), reason: t.movement >= Math.ceil(c.speed / 2) ? '' : 'No te alcanza el movimiento' });
      list = '<ul class="cx-options">' + (items.length ? items.map(function (o) {
        var a = o.action;
        var cost = a.cost === 'move' ? 'Movimiento' : COST[a.cost] || 'Acción';
        if (a.group === 'atacar' && t.attackBudget && t.attackBudget.length) cost = 'Ataque';
        return '<li><button type="button" class="cx-opt" data-id="' + esc(a.id) + '"' + (o.enabled ? '' : ' disabled') + '>' +
          '<span class="cx-opt__top"><span class="cx-opt__name">' + esc(a.name) + '</span><span class="cx-opt__cost">' + cost + '</span></span>' +
          (a.desc ? '<span class="cx-opt__desc">' + esc(a.desc) + '</span>' : '') +
          (!o.enabled && o.reason ? '<span class="cx-opt__why">' + esc(o.reason) + '</span>' : '') + '</button></li>';
      }).join('') : '<li class="cx-muted cx-opt__none">Nada para hacer acá en este turno.</li>') + '</ul>';
    }
    $c.innerHTML = econ + groupButtons(true, opts) + list +
      '<button class="btn-primary cx-end" id="cx-end" type="button">Terminar turno</button>' +
      (t.movement >= 5 && !g.incapacitated(c.id) && !g.has(c.id, 'agarrado') ? '<p class="cx-hint">Para moverte, tocá una casilla marcada del tablero.</p>' : '');
    Array.prototype.forEach.call($c.querySelectorAll('.cx-group'), function (b) {
      b.addEventListener('click', function () { ui.open = ui.open === b.dataset.group ? null : b.dataset.group; renderControls(); });
    });
    Array.prototype.forEach.call($c.querySelectorAll('.cx-opt'), function (b) {
      b.addEventListener('click', function () { choose(b.dataset.id); });
    });
    document.getElementById('cx-end').addEventListener('click', function () { ui.open = null; afterCommand(run({ c: 'end' })); });
  }

  function pip(label, on) {
    return '<li class="cx-econ__item' + (on ? ' is-on' : '') + '"><span class="cx-econ__dot" aria-hidden="true"></span><span class="cx-econ__label">' + label + '</span><span class="cx-visually-hidden">' + (on ? 'disponible' : 'usada') + '</span></li>';
  }

  function groupButtons(enabled, opts) {
    return '<div class="cx-groups" role="group" aria-label="Acciones">' + GROUPS.map(function (gr) {
      var any = enabled && opts.some(function (o) { return o.action.group === gr.id && o.enabled; });
      if (enabled && gr.id === 'basicas' && g.has(g.current().id, 'derribado')) any = true;
      return '<button type="button" class="cx-group' + (ui.open === gr.id ? ' is-open' : '') + (any ? '' : ' is-empty') + '" data-group="' + gr.id + '"' + (enabled ? '' : ' disabled') + ' aria-expanded="' + (ui.open === gr.id) + '" title="' + esc(gr.hint) + '">' + gr.label + '</button>';
    }).join('') + '</div>';
  }

  function choose(actionId) {
    var c = g.current();
    if (actionId === '__levantarse') { afterCommand(run({ c: 'up' })); return; }
    var opt = g.options(c.id).find(function (o) { return o.action.id === actionId; });
    if (!opt || !opt.enabled) return;
    var a = opt.action;
    var needsTarget = a.kind === 'attack' || a.target === 'enemy' || a.target === 'ally' || a.target === 'point';
    if (!needsTarget) { ui.open = null; afterCommand(run({ c: 'act', a: a.id, o: {} })); return; }
    ui.targeting = { action: a };
    setStatus('Elegí ' + (a.target === 'point' ? 'una casilla' : 'un objetivo') + ' para ' + a.name + '.');
    render();
  }

  // ───────────────────────── Tablero: clicks ─────────────────────────

  function cellFromEvent(ev) {
    var t = ev.target.closest && ev.target.closest('.cx-cell');
    if (t) return { x: +t.dataset.x, y: +t.dataset.y };
    var $b = document.getElementById('cx-board'), r = $b.getBoundingClientRect();
    var x = Math.floor((ev.clientX - r.left) / r.width * g.map.w), y = Math.floor((ev.clientY - r.top) / r.height * g.map.h);
    if (x < 0 || y < 0 || x >= g.map.w || y >= g.map.h) return null;
    return { x: x, y: y };
  }

  function onBoardHover(ev) {
    if (!ui.targeting || ui.targeting.action.target !== 'point' || !ui.targeting.action.area) return;
    var cell = cellFromEvent(ev);
    if (!cell || (ui.hover && ui.hover.x === cell.x && ui.hover.y === cell.y)) return;
    ui.hover = cell;
    renderBoard();
  }

  function onBoardClick(ev) {
    var cell = cellFromEvent(ev);
    if (!cell || !g || g.state.over) return;
    var c = g.current();
    var occ = occupantAt(cell.x, cell.y);
    if (ui.targeting && myTurnHuman()) {
      var a = ui.targeting.action;
      if (a.target === 'point') {
        if (a.area && (!ui.hover || ui.hover.x !== cell.x || ui.hover.y !== cell.y) && window.matchMedia('(hover: none)').matches) {
          ui.hover = cell; renderBoard(); setStatus('Tocá de nuevo la misma casilla para confirmar ' + a.name + '.'); return;
        }
        var r = run({ c: 'act', a: a.id, o: { point: cell } });
        ui.open = null;
        afterCommand(r);
        return;
      }
      if (!occ) { setStatus('Ahí no hay nadie.', 'error'); return; }
      var bad = g.validTarget(c.id, a, occ.id);
      if (bad) { setStatus(bad, 'error'); return; }
      var res = run({ c: 'act', a: a.id, o: { targetId: occ.id } });
      // si quedan ataques, seguir en modo ataque con la misma arma
      if (!res.error && !res.sent && a.kind === 'attack' && g.state.turn && g.state.turn.attackBudget && g.state.turn.attackBudget.length && !g.state.pending && !g.state.over) {
        ui.open = 'atacar';
      } else if (!res.error) ui.open = null;
      afterCommand(res);
      return;
    }
    if (myTurnHuman() && !occ) {
      var reach = g.reachable(c.id);
      if (reach[cell.x + ',' + cell.y]) {
        var threats = g.provokesAlong(c.id, cell.x, cell.y);
        if (threats.length) { ui.confirmMove = { x: cell.x, y: cell.y, threats: threats }; render(); return; }
        afterCommand(run({ c: 'move', x: cell.x, y: cell.y }));
        return;
      }
    }
    if (occ) { ui.selected = occ.id; renderSheet(); renderBoard(); return; }
  }

  // ───────────────────────── Decisiones (reacciones) ─────────────────────────

  function showPending() {
    var p = g.state.pending, who = g.get(p.who);
    var $m = document.getElementById('cx-modal');
    $m.hidden = false;
    $m.innerHTML = '<div class="cx-dialog ruled" role="dialog" aria-modal="true" aria-labelledby="cx-dialog-title">' +
      '<p class="col-label">' + (p.type === 'reaction' ? 'Reacción · una por ronda' : 'Decisión') + (who && who.player ? ' · decide ' + esc(who.player) : '') + '</p>' +
      '<h2 class="cx-dialog__title" id="cx-dialog-title">' + esc(p.title) + '</h2>' +
      '<p class="cx-dialog__text">' + esc(p.text) + '</p>' +
      '<div class="cx-dialog__actions">' + p.options.map(function (o, i) {
        return '<button type="button" class="' + (i === 0 ? 'btn-primary' : 'btn-secondary') + '" data-id="' + esc(o.id) + '">' + esc(o.label) + '</button>';
      }).join('') + '</div></div>';
    Array.prototype.forEach.call($m.querySelectorAll('button'), function (b) {
      b.addEventListener('click', function () { hideModal(); run({ c: 'ans', id: b.dataset.id }); loop(); });
    });
    var first = $m.querySelector('button');
    if (first) first.focus();
  }
  function hideModal() { var $m = document.getElementById('cx-modal'); if ($m) { $m.hidden = true; $m.innerHTML = ''; } }

  // ───────────────────────── Final ─────────────────────────

  function renderEnd() {
    var won = g.state.over.winner === 'heroes';
    var $m = document.getElementById('cx-modal');
    var duel = mode === 'duel';
    var title = won ? 'Victoria' : 'Derrota';
    var text = won ? sc.victory : sc.defeat;
    if (duel) { title = won ? 'Ganan los héroes' : 'Ganan los enemigos'; }
    var next = sc.next && won && !online ? '<a class="btn-primary" href="' + esc(sc.next) + '">Continuar la aventura</a>' : '';
    var buttons = online
      ? online.endButtons(won)
      : next + '<button type="button" class="' + (next ? 'btn-secondary' : 'btn-primary') + '" id="cx-again">Jugar de nuevo</button>' +
        '<a class="btn-secondary" href="' + esc(sc.back || sc.home) + '">' + (sc.back ? 'Volver al escenario' : 'Volver a Juegos') + '</a>';
    $m.hidden = false;
    $m.innerHTML = '<div class="cx-dialog ruled cx-dialog--end" role="dialog" aria-modal="true" aria-labelledby="cx-end-title">' +
      '<span class="seal stamp" data-state="' + (won ? '' : 'struck') + '" aria-hidden="true"></span>' +
      '<h2 class="cx-dialog__title" id="cx-end-title">' + title + '</h2>' +
      '<p class="cx-dialog__text">' + esc(text) + '</p>' +
      '<dl class="cx-stats cx-stats--end"><div><dt>Rondas</dt><dd>' + g.state.over.round + '</dd></div><div><dt>Daño hecho</dt><dd>' + ui.stats.dealt + '</dd></div><div><dt>Daño recibido</dt><dd>' + ui.stats.taken + '</dd></div></dl>' +
      '<div class="cx-dialog__actions">' + buttons + '</div></div>';
    if (online) return online.bindEnd($m);
    document.getElementById('cx-again').addEventListener('click', function () { hideModal(); renderStart(); window.scrollTo(0, 0); });
  }

  // ───────────────────────── Arranque ─────────────────────────

  window.CriptaCombatUI = { mount: mountOnline };

  function init() {
    $app = document.getElementById('combat-app');
    if (!$app || !document.body.dataset.scenario) return; // la sala lo monta por su cuenta
    var id = document.body.dataset.scenario;
    sc = SC.SCENARIOS[id];
    if (!sc) { $app.innerHTML = '<p class="cx-start">No se encontró el escenario «' + esc(id) + '».</p>'; return; }
    document.title = sc.title + ' · Cámara de combate · La Cripta';
    renderStart();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
