/**
 * CONTRAHECHIZO — motor de reglas (modo simple).
 * Las reglas están en extras/Contraechizo_minijuego.txt; este archivo las implementa tal cual.
 *
 * Cancha: 7 columnas × 16 filas. El equipo B defiende las filas 0–7 (arriba) y el equipo A las 8–15 (abajo).
 * La red está entre la fila 7 y la 8. "Adelante" es hacia el campo rival: −y para A, +y para B.
 *
 * Uso: var m = CriptaContrahechizo.createMatch({ seed, perTeam: 2, target: 5, firstServe: 'A' });
 *      m.move(id, x, y); m.act(id, 'contrahechizo' | 'golpe' | 'preparar' | 'reinvocar', { target, lateral });
 *      m.endTurn(); m.answer(valor) cuando m.state.pending pide una decisión.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CriptaContrahechizo = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = 7, HALF = 8, H = HALF * 2;
  var MOVE = 3, MAX_HEIGHT = 20, SERVE_HEIGHT = 15, NET_MIN = 10, DC = 12, LIVES = 3;
  var ACTIONS = {
    contrahechizo: { name: 'Contrahechizo', hint: 'Empuja la pelota desde cualquier distancia (−2 por cada 10 pies más allá de 10). No cambia su altura.' },
    golpe: { name: 'Golpe de varita', hint: 'Pelota en tu casilla o al lado y a 10 pies o menos. Más fuerte, pero con 4 o menos cae: punto rival.' },
    preparar: { name: 'Preparar', hint: 'Pelota a 2 casillas o menos. La hace subir 10 pies (15 con 20 o más).' },
    reinvocar: { name: 'Reinvocar', hint: 'Pelota a 2 casillas o menos. La rehace en otra casilla de tu campo a 3 o menos. Una vez por punto.' }
  };

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function other(team) { return team === 'A' ? 'B' : 'A'; }
  function forward(team) { return team === 'A' ? -1 : 1; }
  function sideOf(y) { return y >= HALF ? 'A' : 'B'; }
  function inCourt(x, y) { return x >= 0 && x < W && y >= 0 && y < H; }
  function cheb(a, b) { return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)); }
  /** Desvío lateral: −1 izquierda, +1 derecha, vistos desde el campo del equipo. */
  function lateralDx(team, lat) { return team === 'A' ? lat : -lat; }
  function startRow(team) { return team === 'A' ? HALF + 2 : HALF - 3; }
  function backRow(team) { return team === 'A' ? H - 1 : 0; }

  /** Casillas estrictamente entre a y b sobre la línea recta (Bresenham). */
  function between(a, b) {
    var out = [], x0 = a.x, y0 = a.y, x1 = b.x, y1 = b.y;
    var dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy;
    for (;;) {
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
      if (x0 === x1 && y0 === y1) break;
      out.push({ x: x0, y: y0 });
    }
    return out;
  }

  function startColumns(n) {
    if (n === 1) return [3];
    if (n === 2) return [2, 4];
    if (n === 3) return [1, 3, 5];
    return [0, 2, 4, 6];
  }

  function createMatch(opts) {
    opts = opts || {};
    var rng = opts.rng || mulberry32(opts.seed != null ? opts.seed : (Math.random() * 1e9) | 0);
    var perTeam = Math.max(1, Math.min(4, opts.perTeam || 2));
    var listeners = [];
    var names = opts.names || {};
    var TN = opts.teamNames || { A: 'equipo A', B: 'equipo B' };

    var state = {
      w: W, h: H, half: HALF,
      players: [],
      ball: { x: 3, y: backRow('A'), h: SERVE_HEIGHT, last: null },
      score: { A: 0, B: 0 },
      target: opts.target || 5,
      turn: null,
      serving: opts.firstServe || 'A',
      reinvocarUsed: { A: false, B: false },
      point: 1,
      pending: null,
      over: false,
      winner: null,
      log: []
    };

    ['A', 'B'].forEach(function (team) {
      for (var i = 0; i < perTeam; i++) {
        var id = team + (i + 1);
        state.players.push({ id: id, team: team, name: names[id] || ('Jugador ' + id), x: 0, y: 0, lives: LIVES, out: false, moved: 0, acted: false, prone: false });
      }
    });

    function emit(e) {
      state.log.push(e);
      listeners.forEach(function (fn) { fn(e); });
    }
    function info(text, extra) { var e = { type: 'info', text: text }; for (var k in extra || {}) e[k] = extra[k]; emit(e); }
    function d(n) { return 1 + Math.floor(rng() * n); }

    function get(id) { return state.players.find(function (p) { return p.id === id; }); }
    function alive(team) { return state.players.filter(function (p) { return p.team === team && !p.out; }); }
    function occupant(x, y) { return state.players.find(function (p) { return !p.out && p.x === x && p.y === y; }); }

    function chainPenalty() { return state.turn ? state.turn.chain : 0; }

    function roll(label, who, mods, extra) {
      var n = d(20), bonus = mods.reduce(function (s, m) { return s + m.value; }, 0);
      var r = { type: 'roll', label: label, actor: who, natural: n, mods: mods, total: n + bonus };
      for (var k in extra || {}) r[k] = extra[k];
      emit(r);
      return r;
    }

    function chainMods() {
      var c = chainPenalty();
      return c ? [{ label: 'acciones encadenadas', value: -c }] : [];
    }

    // ───────────── Puntos y saque ─────────────

    function resetPositions() {
      ['A', 'B'].forEach(function (team) {
        var cols = startColumns(perTeam), row = startRow(team), i = 0;
        state.players.filter(function (p) { return p.team === team; }).forEach(function (p) {
          p.x = cols[i++ % cols.length]; p.y = row; p.prone = false;
        });
      });
    }

    function scorePoint(team, reason) {
      state.score[team]++;
      emit({ type: 'point', team: team, reason: reason, score: { A: state.score.A, B: state.score.B } });
      state.turn = null;
      if (state.score[team] >= state.target) return finish(team, 'Llegó a ' + state.target + ' puntos.');
      state.point++;
      state.serving = other(team);
      startServe();
    }

    function finish(team, why) {
      state.over = true; state.winner = team; state.pending = null; state.turn = null;
      emit({ type: 'over', winner: team, reason: why });
    }

    function startServe() {
      resetPositions();
      state.reinvocarUsed = { A: false, B: false };
      state.pending = { type: 'saque', team: state.serving, columns: allColumns() };
      emit({ type: 'serve', team: state.serving });
    }
    function allColumns() { var c = []; for (var i = 0; i < W; i++) c.push(i); return c; }

    function serve(x) {
      var team = state.serving;
      state.ball = { x: x, y: backRow(team), h: SERVE_HEIGHT, last: team };
      state.pending = null;
      info('Saca el ' + TN[team] + ': la pelota aparece al fondo de su campo, a ' + SERVE_HEIGHT + ' pies.');
      beginTurn(team, true);
    }

    // ───────────── Turnos ─────────────

    function beginTurn(team, isServe) {
      state.turn = { team: team, chain: 0, serve: !!isServe, n: (state.turn && state.turn.team === team ? state.turn.n + 1 : 1) };
      state.players.forEach(function (p) { p.moved = 0; p.acted = false; p.prone = false; });
      emit({ type: 'turn', team: team, serve: !!isServe });
      if (isServe) return;
      state.ball.h -= 5;
      if (state.ball.h > 0) { info('Gravedad: la pelota baja a ' + state.ball.h + ' pies.'); return; }
      state.ball.h = 0;
      var cands = diveCandidates(team);
      if (!cands.length) { info('Gravedad: la pelota toca el suelo.'); return scorePoint(other(team), 'La pelota tocó el suelo en el campo del ' + TN[team] + '.'); }
      info('Gravedad: la pelota está por tocar el suelo.');
      state.pending = { type: 'lanzarse', team: team, candidates: cands.map(function (p) { return p.id; }) };
      emit({ type: 'pending', pending: state.pending });
    }

    function diveCandidates(team) {
      return alive(team).filter(function (p) { return cheb(p, state.ball) <= 1; });
    }

    function dive(id) {
      var team = state.pending.team;
      state.pending = null;
      if (!id) { info('Nadie se lanza.'); return scorePoint(other(team), 'La pelota tocó el suelo en el campo del ' + TN[team] + '.'); }
      var p = get(id);
      var r = roll('Lanzarse', p.id, [], { dc: DC });
      if (r.total >= DC) {
        state.ball.h = 5; p.prone = true; p.moved = MOVE;
        info(p.name + ' se lanza y salva la pelota: queda a 5 pies. Está derribado y no se mueve este turno.', { actor: p.id });
      } else {
        info(p.name + ' se lanza pero no llega.', { actor: p.id });
        scorePoint(other(team), 'La pelota tocó el suelo en el campo del ' + TN[team] + '.');
      }
    }

    function endTurn() {
      if (state.over || state.pending || !state.turn) return false;
      var team = state.turn.team;
      emit({ type: 'endTurn', team: team });
      beginTurn(sideOf(state.ball.y), false);
      return true;
    }

    // ───────────── Movimiento ─────────────

    /** Casillas a las que puede moverse un jugador ahora (BFS, 8 direcciones, sin cruzar la red ni pisar a otros). */
    function reachable(id) {
      var p = get(id), out = {};
      if (!p || p.out || !state.turn || state.turn.team !== p.team || state.pending || state.over) return out;
      var left = MOVE - p.moved;
      if (left <= 0) return out;
      var seen = {}, q = [{ x: p.x, y: p.y, c: 0 }];
      seen[p.x + ',' + p.y] = true;
      while (q.length) {
        var cur = q.shift();
        if (cur.c >= left) continue;
        for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) {
          if (!dx && !dy) continue;
          var nx = cur.x + dx, ny = cur.y + dy, k = nx + ',' + ny;
          if (seen[k] || !inCourt(nx, ny) || sideOf(ny) !== p.team || occupant(nx, ny)) continue;
          seen[k] = true;
          out[k] = { x: nx, y: ny, cost: cur.c + 1 };
          q.push({ x: nx, y: ny, c: cur.c + 1 });
        }
      }
      return out;
    }

    function move(id, x, y) {
      var r = reachable(id)[x + ',' + y];
      if (!r) return { ok: false, why: 'No podés llegar a esa casilla.' };
      var p = get(id);
      p.moved += r.cost; p.x = x; p.y = y;
      emit({ type: 'move', actor: id, x: x, y: y });
      return { ok: true };
    }

    // ───────────── Acciones ─────────────

    function whyNot(id, action, o) {
      var p = get(id);
      o = o || {};
      if (state.over) return 'El partido terminó.';
      if (state.pending) return 'Hay una decisión pendiente.';
      if (!p || p.out) return 'Ese jugador no está en juego.';
      if (!state.turn || state.turn.team !== p.team) return 'No es el turno de su equipo.';
      if (p.acted) return 'Ya usó su acción este turno.';
      if (sideOf(state.ball.y) !== p.team) return 'La pelota no está en su campo.';
      var dist = cheb(p, state.ball);
      if (action === 'contrahechizo') {
        var block = between(p, state.ball).find(function (c) { return occupant(c.x, c.y); });
        if (block) return 'Hay un jugador en la línea entre la varita y la pelota.';
        return null;
      }
      if (action === 'golpe') {
        if (dist > 1) return 'La pelota tiene que estar en tu casilla o al lado.';
        if (state.ball.h > 10) return 'La pelota está a más de 10 pies de altura.';
        return null;
      }
      if (action === 'preparar') return dist > 2 ? 'La pelota tiene que estar a 10 pies o menos.' : null;
      if (action === 'reinvocar') {
        if (dist > 2) return 'La pelota tiene que estar a 10 pies o menos.';
        if (state.reinvocarUsed[p.team]) return 'Tu equipo ya reinvocó en este punto.';
        if (o.target) {
          if (!inCourt(o.target.x, o.target.y) || sideOf(o.target.y) !== p.team) return 'La casilla tiene que estar en tu campo.';
          if (cheb(o.target, state.ball) > 3 || (o.target.x === state.ball.x && o.target.y === state.ball.y)) return 'Elegí una casilla a 3 o menos de la pelota.';
        }
        return null;
      }
      return 'Acción desconocida.';
    }

    function distanceMod(p) {
      var feet = cheb(p, state.ball) * 5;
      var steps = Math.max(0, Math.floor((feet - 10) / 10));
      return steps ? [{ label: 'distancia ' + feet + ' pies', value: -2 * steps }] : [];
    }

    function act(id, action, o) {
      o = o || {};
      var why = whyNot(id, action, o);
      if (why) return { ok: false, why: why };
      if (action === 'reinvocar' && !o.target) return { ok: false, why: 'Elegí la casilla donde la querés.' };
      var p = get(id);
      p.acted = true;
      emit({ type: 'action', actor: id, action: action, name: ACTIONS[action].name });
      var mods = chainMods();
      state.turn.chain++;
      if (action === 'contrahechizo') doPush(p, roll('Contrahechizo', id, distanceMod(p).concat(mods)), 'contrahechizo', o);
      else if (action === 'golpe') doGolpe(p, roll('Golpe de varita', id, mods), o);
      else if (action === 'preparar') doPreparar(p, roll('Preparar', id, mods));
      else if (action === 'reinvocar') doReinvocar(p, roll('Reinvocar', id, mods), o.target);
      return { ok: true };
    }

    function doGolpe(p, r, o) {
      r.ok = !(r.natural === 1 || r.total <= 4);
      if (!r.ok) {
        info('El golpe sale mal y la pelota cae.', { actor: p.id });
        return scorePoint(other(p.team), p.name + ' falló un Golpe de varita.');
      }
      if (state.ball.h < 10) { state.ball.h = 10; info('La pelota sube a 10 pies.'); }
      var t = r.total, n = t <= 10 ? 3 : t <= 15 ? 4 : t <= 19 ? 5 : 6;
      launch(p, n, t >= 20, o);
    }

    function doPush(p, r, kind, o) {
      var t = r.total;
      r.ok = t > 5;
      if (t <= 5) { info('La varita no alcanza a mover la pelota.', { actor: p.id }); return; }
      var n = t <= 10 ? 3 : t <= 19 ? 4 : 5;
      launch(p, n, t >= 20, o);
    }

    /** Pide el lado si hace falta y mueve la pelota. */
    function launch(p, n, choose, o) {
      if (choose) {
        if (o.lateral === -1 || o.lateral === 0 || o.lateral === 1) return travel(p, n, o.lateral, true);
        state.pending = { type: 'lateral', team: p.team, actor: p.id, squares: n };
        emit({ type: 'pending', pending: state.pending });
        return;
      }
      var r6 = d(6), lat = r6 <= 2 ? -1 : r6 <= 4 ? 0 : 1;
      emit({ type: 'roll', label: 'Desvío', actor: p.id, die: 6, natural: r6, total: r6, mods: [], text: lat === 0 ? 'recta' : lat < 0 ? 'una casilla a la izquierda' : 'una casilla a la derecha' });
      travel(p, n, lat, false);
    }

    function travel(p, n, lat, chosen) {
      var b = state.ball, fy = forward(p.team), from = { x: b.x, y: b.y };
      b.last = p.team;
      for (var i = 0; i < n; i++) {
        var ny = b.y + fy;
        if (sideOf(ny) !== sideOf(b.y) && inCourt(b.x, ny)) {
          if (b.h < NET_MIN) {
            info('La pelota cruza a ' + b.h + ' pies y choca contra la red.');
            return scorePoint(other(p.team), 'La pelota de ' + p.name + ' chocó contra la red.');
          }
        }
        b.y = ny;
        if (!inCourt(b.x, b.y)) {
          info('La pelota sale por el fondo.');
          return scorePoint(other(p.team), 'La pelota de ' + p.name + ' salió por el fondo.');
        }
      }
      if (lat) {
        b.x += lateralDx(p.team, lat);
        if (chosen) info('Se desvía una casilla hacia la ' + (lat < 0 ? 'izquierda' : 'derecha') + '.');
        if (!inCourt(b.x, b.y)) {
          info('La pelota sale por el costado.');
          return scorePoint(other(p.team), 'La pelota de ' + p.name + ' salió por el costado.');
        }
      }
      emit({ type: 'ball', from: from, to: { x: b.x, y: b.y }, h: b.h });
      info('La pelota avanza ' + n + ' casillas y queda a ' + b.h + ' pies' + (sideOf(b.y) !== p.team ? ', en el campo rival.' : ', todavía en su campo.'));
      var hit = occupant(b.x, b.y);
      if (hit && hit.team !== p.team) pelotazo(hit);
      if (state.over) return;
      if (!alive(other(p.team)).length) return finish(p.team, 'El equipo rival se quedó sin jugadores.');
      if (sideOf(b.y) !== p.team && !state.pending) {
        emit({ type: 'endTurn', team: p.team });
        beginTurn(sideOf(b.y), false);
      }
    }

    function pelotazo(target) {
      info('¡Pelotazo a ' + target.name + '!', { actor: target.id });
      var r = roll('Salvación por pelotazo', target.id, [], { dc: DC });
      if (r.total >= DC) { info(target.name + ' aguanta el golpe.', { actor: target.id }); return; }
      target.lives--;
      info(target.name + ' pierde una vida (le quedan ' + target.lives + ').', { actor: target.id });
      if (target.lives <= 0) {
        target.out = true;
        info(target.name + ' queda eliminado.', { actor: target.id });
      }
    }

    function doPreparar(p, r) {
      var b = state.ball;
      r.ok = r.total > 5;
      if (r.total <= 5) {
        b.h -= 5;
        if (b.h <= 0) { b.h = 0; info('La pelota se desarma y toca el suelo.'); return scorePoint(other(p.team), p.name + ' falló Preparar.'); }
        info('Falla: la pelota baja a ' + b.h + ' pies.');
        return;
      }
      var up = r.total >= 20 ? 15 : 10;
      b.h = Math.min(MAX_HEIGHT, b.h + up);
      b.last = p.team;
      info('La pelota sube a ' + b.h + ' pies.');
    }

    function doReinvocar(p, r, target) {
      state.reinvocarUsed[p.team] = true;
      var b = state.ball;
      r.ok = r.total > 5;
      r.medias = r.ok && r.total <= 14;
      if (r.total <= 5) { info('La pelota tiembla, pero no cambia de lugar.'); return; }
      var dest = { x: target.x, y: target.y };
      if (r.total <= 14) {
        var fy = forward(p.team);
        // 1 adelante y en sentido horario visto desde el propio campo
        var DIRS8 = [[0, fy], [lateralDx(p.team, 1), fy], [lateralDx(p.team, 1), 0], [lateralDx(p.team, 1), -fy], [0, -fy], [lateralDx(p.team, -1), -fy], [lateralDx(p.team, -1), 0], [lateralDx(p.team, -1), fy]];
        var r8 = d(8), dd = DIRS8[r8 - 1];
        var nx = dest.x + dd[0], ny = dest.y + dd[1];
        emit({ type: 'roll', label: 'Dirección del desvío', actor: p.id, die: 8, natural: r8, total: r8, mods: [] });
        if (inCourt(nx, ny) && sideOf(ny) === p.team) dest = { x: nx, y: ny };
        else info('El desvío la sacaría de su campo: queda en la casilla declarada.');
      }
      var from = { x: b.x, y: b.y };
      b.x = dest.x; b.y = dest.y; b.last = p.team;
      emit({ type: 'ball', from: from, to: dest, h: b.h });
      info('La pelota se rehace en otra casilla, a ' + b.h + ' pies.');
    }

    function answer(v) {
      var pd = state.pending;
      if (!pd) return false;
      if (pd.type === 'saque') { if (pd.columns.indexOf(v) === -1) return false; serve(v); return true; }
      if (pd.type === 'lanzarse') { if (v && pd.candidates.indexOf(v) === -1) return false; dive(v || null); return true; }
      if (pd.type === 'lateral') {
        if (v !== -1 && v !== 0 && v !== 1) return false;
        state.pending = null;
        travel(get(pd.actor), pd.squares, v, true);
        return true;
      }
      return false;
    }

    function start() {
      emit({ type: 'start', target: state.target });
      startServe();
    }

    return {
      state: state, start: start, on: function (fn) { listeners.push(fn); },
      get: get, alive: alive, occupant: occupant, reachable: reachable, move: move,
      act: act, whyNot: whyNot, endTurn: endTurn, answer: answer,
      distance: function (id) { var p = get(id); return p ? cheb(p, state.ball) : Infinity; },
      sideOf: sideOf, forward: forward, rng: rng
    };
  }

  /** IA sencilla para jugar contra la Cripta. Hace una cosa por llamada. */
  function aiStep(m) {
    var s = m.state;
    if (s.over) return 'ended';
    var pd = s.pending;
    if (pd) {
      if (pd.type === 'saque') { m.answer(1 + Math.floor(m.rng() * 5)); return 'acted'; }
      if (pd.type === 'lanzarse') { m.answer(pd.candidates[0]); return 'acted'; }
      if (pd.type === 'lateral') {
        var b0 = s.ball, dx = (pd.team === 'A' ? 1 : -1);
        // mandarla lejos del rival más cercano en x, sin salirse
        var foes = m.alive(pd.team === 'A' ? 'B' : 'A');
        var best = 0, bestScore = -Infinity;
        [-1, 0, 1].forEach(function (l) {
          var x = b0.x + l * dx;
          if (x < 0 || x >= s.w) return;
          var sc = Math.min.apply(null, foes.map(function (f) { return Math.abs(f.x - x); }).concat([9])) - (x === 0 || x === s.w - 1 ? 0.5 : 0);
          if (sc > bestScore) { bestScore = sc; best = l; }
        });
        m.answer(best);
        return 'acted';
      }
      return 'wait';
    }
    var team = s.turn && s.turn.team;
    if (!team) return 'ended';
    var ball = s.ball, mine = m.alive(team).filter(function (p) { return !p.acted; });
    for (var i = 0; i < mine.length; i++) {
      var p = mine[i];
      if (!m.whyNot(p.id, 'golpe')) { m.act(p.id, 'golpe', { lateral: 0 }); return 'acted'; }
      // acercarse a la pelota
      var reach = m.reachable(p.id), here = m.distance(p.id), bestCell = null, bestD = here;
      Object.keys(reach).forEach(function (k) {
        var c = reach[k], dd = Math.max(Math.abs(c.x - ball.x), Math.abs(c.y - ball.y));
        if (dd < bestD) { bestD = dd; bestCell = c; }
      });
      if (bestCell) { m.move(p.id, bestCell.x, bestCell.y); return 'acted'; }
      if (ball.h < 10 && !m.whyNot(p.id, 'preparar')) { m.act(p.id, 'preparar'); return 'acted'; }
      if (ball.h >= 10 && !m.whyNot(p.id, 'contrahechizo')) { m.act(p.id, 'contrahechizo', { lateral: 0 }); return 'acted'; }
    }
    m.endTurn();
    return 'acted';
  }

  return { createMatch: createMatch, aiStep: aiStep, ACTIONS: ACTIONS, between: between, W: W, H: H, HALF: HALF };
}));
