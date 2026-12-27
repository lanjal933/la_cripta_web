/**
 * Motor de las salas de juego. No toca la pantalla ni la red: recibe el registro de jugadas
 * de la sala, en orden, y arma la partida. Con el mismo registro, todos ven lo mismo.
 *
 *   historia      votos o turnos, tiradas compartidas y combates dentro de la historia
 *   combate       una cámara de combate: cooperativo, o una persona lleva a los enemigos
 *   contrahechizo dos equipos
 *
 * Sirve en el navegador (window.CriptaSalas) y en Node (require) para los tests.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CriptaSalas = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VALIOSOS = /orb|key|document/;
  function d20(r, mode) {
    var a = (r % 20) + 1, b = (Math.floor(r / 20) % 20) + 1;
    if (mode === 'ventaja') return { usado: Math.max(a, b), dados: [a, b] };
    if (mode === 'desventaja') return { usado: Math.min(a, b), dados: [a, b] };
    return { usado: a, dados: [a] };
  }
  function clampMod(m) { m = Math.round(Number(m) || 0); return Math.max(-3, Math.min(12, m)); }

  // ───────────────────────── Combate ─────────────────────────

  /**
   * cfg: { scenarioId, seed, players: [{id,name}], versus }
   * deps: { C, AI, SC } (motor, IA y escenarios de js/combat)
   */
  function combatSession(cfg, deps) {
    var C = deps.C, AI = deps.AI, SC = deps.SC, players = cfg.players;
    var sc = SC.SCENARIOS[cfg.scenarioId];
    if (!sc) throw new Error('Escenario desconocido: ' + cfg.scenarioId);
    var versus = !!cfg.versus && players.length > 1;
    var heroPlayers = versus ? players.slice(0, -1) : players;
    var rival = versus ? players[players.length - 1] : null;

    if (sc.group) {
      var size = Math.max(3, Math.min(5, heroPlayers.length));
      SC.setParty({ size: size, names: heroPlayers.slice(0, size).map(function (p) { return p.name; }) });
    }
    var heroes = sc.heroes(), foes = sc.enemies();
    if (SC.setParty) SC.setParty(null);
    var heroIds = [];
    heroes.forEach(function (d, i) {
      d.id = d.id || 'h' + i;
      d.controller = 'human';
      d.player = heroPlayers[i % heroPlayers.length].name;
      heroIds.push(d.id);
    });
    foes.forEach(function (d) { d.controller = rival ? 'human' : 'ai'; if (rival) d.player = rival.name; });

    var g = C.createCombat({ map: sc.map, combatants: heroes.concat(foes), seed: cfg.seed });

    /** Quién maneja a una criatura (null = la Cripta). Si sobran jugadores, los héroes rotan por ronda. */
    function ownerOf(id) {
      var c = g.get(id);
      if (!c || c.controller !== 'human') return null;
      if (rival && c.side !== 'heroes') return rival;
      var i = heroIds.indexOf(id);
      if (i < 0) i = 0; // invocaciones aliadas: las lleva el primero
      var turn = heroPlayers.length > heroIds.length ? i + Math.max(0, g.state.round - 1) : i;
      return heroPlayers[turn % heroPlayers.length];
    }

    function settle() {
      var guard = 0;
      while (!g.state.over && !g.state.pending && guard++ < 2000) {
        var c = g.current();
        if (!c || c.controller === 'human') break;
        if (AI.step(g) === 'wait') break;
      }
    }

    /** Jugada de una persona. `hostId` puede pedir que la Cripta juegue por alguien ausente. */
    function apply(userId, cmd, hostId) {
      if (g.state.over || !cmd) return { error: 'El combate terminó' };
      var pending = g.state.pending;
      var actor = pending ? pending.who : (g.current() || {}).id;
      var owner = ownerOf(actor);
      if (cmd.c === 'auto') {
        if (userId !== hostId) return { error: 'Solo quien creó la sala' };
        if (pending) g.answer(pending.options[pending.options.length - 1].id);
        else {
          var before = g.current().id, n = 0;
          while (!g.state.over && !g.state.pending && g.current().id === before && n++ < 60) AI.step(g);
        }
        settle();
        return { ok: true };
      }
      if (!owner || owner.id !== userId) return { error: 'No es tu turno' };
      var res;
      try {
        if (cmd.c === 'ans') res = g.answer(cmd.id);
        else if (pending) res = { error: 'Hay una decisión pendiente' };
        else if (cmd.c === 'move') res = g.moveTo(actor, cmd.x | 0, cmd.y | 0);
        else if (cmd.c === 'act') res = g.act(actor, String(cmd.a), cmd.o || {});
        else if (cmd.c === 'up') res = g.standUp(actor);
        else if (cmd.c === 'end') res = g.endTurn(actor);
        else res = { error: 'Jugada desconocida' };
      } catch (e) {
        res = { error: e.message };
      }
      settle();
      return res || { ok: true };
    }

    g.start();
    settle();
    return { g: g, sc: sc, ownerOf: ownerOf, apply: apply, versus: versus };
  }

  // ───────────────────────── Contrahechizo ─────────────────────────

  /** Equipos alternados: 1.º y 3.º contra 2.º y 4.º… Con una sola persona, juega contra la Cripta. */
  function chSession(cfg, deps) {
    var CH = deps.CH, players = cfg.players;
    var teams = { A: players.filter(function (_, i) { return i % 2 === 0; }), B: players.filter(function (_, i) { return i % 2 === 1; }) };
    var perTeam = Math.max(2, Math.min(4, teams.A.length));
    var names = {}, owners = {};
    ['A', 'B'].forEach(function (t) {
      for (var i = 0; i < perTeam; i++) {
        var who = teams[t].length ? teams[t][i % teams[t].length] : null;
        var id = t + (i + 1);
        owners[id] = who;
        names[id] = who ? who.name + (teams[t].length < perTeam ? ' ' + (Math.floor(i / teams[t].length) + 1) : '') : 'Cripta ' + (i + 1);
      }
    });
    var m = CH.createMatch({ perTeam: perTeam, target: cfg.target || 5, seed: cfg.seed, firstServe: cfg.seed % 2 ? 'A' : 'B', names: names, teamNames: { A: 'Equipo Hueso', B: 'Equipo Lacre' } });
    var events = [];
    m.on(function (e) { events.push(e); });

    function isAI(team) { return !teams[team].length; }
    function teamNow() { var s = m.state; return s.pending ? s.pending.team : s.turn && s.turn.team; }
    function settle() {
      var guard = 0;
      while (!m.state.over && isAI(teamNow()) && guard++ < 2000) CH.aiStep(m);
    }
    function onTeam(userId, team) { return (teams[team] || []).some(function (p) { return p.id === userId; }); }

    function apply(userId, cmd, hostId) {
      var s = m.state, team = teamNow();
      if (s.over || !cmd) return { error: 'El partido terminó' };
      if (cmd.c === 'auto') {
        if (userId !== hostId) return { error: 'Solo quien creó la sala' };
        var g2 = 0;
        do { CH.aiStep(m); } while (!m.state.over && teamNow() === team && g2++ < 60);
        settle();
        return { ok: true };
      }
      if (!onTeam(userId, team)) return { error: 'No es el turno de tu equipo' };
      var res = { ok: true };
      if (cmd.c === 'ans') res = m.answer(cmd.v) ? { ok: true } : { error: 'No se puede' };
      else if (cmd.c === 'end') m.endTurn();
      else if (cmd.c === 'move' || cmd.c === 'act') {
        var owner = owners[cmd.id];
        // Cada quien mueve sus fichas; las de la Cripta o sin dueño, nadie
        if (!owner || owner.id !== userId) return { error: 'Esa ficha la maneja otra persona' };
        var r = cmd.c === 'move' ? m.move(cmd.id, cmd.x | 0, cmd.y | 0) : m.act(cmd.id, String(cmd.a), cmd.o || {});
        if (!r.ok) res = { error: r.why };
      } else res = { error: 'Jugada desconocida' };
      settle();
      return res;
    }

    m.start();
    settle();
    return { m: m, events: events, owners: owners, teams: teams, apply: apply, teamNow: teamNow };
  }

  // ───────────────────────── Historia ─────────────────────────

  /**
   * cfg: { story, players, hostId, seed }
   * deps: los del combate (para las historias que lo tienen)
   */
  function storySession(cfg, deps) {
    var story = cfg.story, players = cfg.players, hostId = cfg.hostId;
    var s = {
      modo: null, fase: 'modo', escena: null, turno: 0, votos: {}, tiro: null, elegida: null, resultado: null,
      sospecha: 0, inventario: [], secretos: [], flags: [], diario: [], combate: null, va: null
    };

    function scene() { return story.escenas[s.escena]; }
    function nameOf(id) { var p = players.find(function (x) { return x.id === id; }); return p ? p.name : 'Alguien'; }
    function turnPlayer() { return players[s.turno % players.length]; }
    function note(text, tone) { s.diario.push({ text: text, tone: tone || '' }); if (s.diario.length > 80) s.diario.shift(); }

    function effects(e) {
      if (!e) return;
      if (e.sospecha) s.sospecha = Math.max(0, Math.min(100, s.sospecha + e.sospecha));
      if (e.quitaValioso) { var i = s.inventario.findIndex(function (x) { return VALIOSOS.test(x); }); if (i >= 0) s.inventario.splice(i, 1); }
      if (e.quita) s.inventario = s.inventario.filter(function (x) { return e.quita.indexOf(x) < 0; });
      ['agrega', 'secretos', 'flags'].forEach(function (k) {
        var into = k === 'agrega' ? s.inventario : s[k];
        (e[k] || []).forEach(function (v) { if (into.indexOf(v) < 0) into.push(v); });
      });
    }

    function goTo(id) {
      s.escena = id;
      s.votos = {}; s.tiro = null; s.elegida = null; s.resultado = null; s.combate = null; s.va = null;
      var sc = scene();
      effects(sc.alEntrar);
      s.fase = sc.final ? 'fin' : sc.tirada ? 'tirada' : 'eligiendo';
      note(sc.titulo, 'escena');
    }

    function locked(o) { return o.requiere === 'valuable_item' && !s.inventario.some(function (x) { return VALIOSOS.test(x); }); }

    function go(target, seed) {
      if (target.indexOf('combate:') !== 0) return goTo(target);
      s.va = target;
      s.fase = 'combate';
      s.combate = combatSession({ scenarioId: target.slice(8), seed: seed, players: players }, deps);
      note('Combate: ' + s.combate.sc.title, 'combate');
    }

    function choose(i, seed) {
      var o = scene().opciones[i];
      s.elegida = i;
      s.turno++;
      note('Decidieron: ' + o.texto, 'decision');
      if (o.tirada) { s.fase = 'tirada'; return; }
      if (o.si) { s.resultado = { texto: o.si }; s.fase = 'resultado'; return; }
      go(o.va, seed);
    }

    /** Recuento de votos; el empate lo define el azar del servidor. */
    function decide(r) {
      var count = {};
      Object.keys(s.votos).forEach(function (u) { count[s.votos[u]] = (count[s.votos[u]] || 0) + 1; });
      var max = Math.max.apply(null, Object.keys(count).map(function (k) { return count[k]; }));
      var tied = Object.keys(count).filter(function (k) { return count[k] === max; }).map(Number);
      if (tied.length > 1) note('Empate: decide el azar.', '');
      choose(tied[r % tied.length], r);
    }

    function roll(userId, mod, r) {
      var sc = scene(), o = s.elegida == null ? null : sc.opciones[s.elegida];
      var spec = o ? o.tirada : sc.tirada;
      var mode = spec.ventaja && !spec.desventaja ? 'ventaja' : spec.desventaja && !spec.ventaja ? 'desventaja' : 'normal';
      var die = d20(r, mode), total = die.usado + mod, ok = total >= spec.cd;
      s.tiro = { quien: nameOf(userId), habilidad: spec.habilidad, cd: spec.cd, dados: die.dados, usado: die.usado, mod: mod, total: total, ok: ok, modo: mode };
      note(s.tiro.quien + ' tiró ' + spec.habilidad + ': ' + total + ' contra CD ' + spec.cd + (ok ? ' · éxito' : ' · fallo'), ok ? 'ok' : 'mal');
      s.turno++;
      if (o) {
        s.resultado = { texto: ok ? o.si : o.no };
        s.fase = 'resultado';
      } else {
        var branch = ok ? spec.si : spec.no;
        effects(branch.efectos);
        s.resultado = { texto: branch.texto, deEscena: true };
        s.fase = 'eligiendo';
      }
    }

    /** Aplica una jugada del registro. Lo que no corresponde al momento se ignora. */
    function apply(entry) {
      var u = entry.u, a = entry.a, r = entry.r, host = u === hostId;
      var inRoom = players.some(function (p) { return p.id === u; });
      if (!inRoom) return false;
      if (a.t === 'modo' && s.fase === 'modo' && host) {
        s.modo = a.modo === 'turnos' ? 'turnos' : 'votos';
        goTo(story.inicio);
        return true;
      }
      if (a.t === 'voto' && s.fase === 'eligiendo') {
        var o = scene().opciones[a.i];
        if (!o || locked(o) || a.escena !== s.escena) return false;
        if (s.modo === 'turnos') {
          if (u !== turnPlayer().id) return false;
          choose(a.i, r);
        } else {
          s.votos[u] = a.i;
          if (Object.keys(s.votos).length >= players.length) decide(r);
        }
        return true;
      }
      if (a.t === 'cerrar' && s.fase === 'eligiendo') {
        var voted = Object.keys(s.votos).length;
        if (s.modo === 'votos' && voted && (host || voted * 2 > players.length)) { decide(r); return true; }
        if (s.modo === 'turnos' && host) { s.turno++; return true; }
        return false;
      }
      if (a.t === 'tirar' && s.fase === 'tirada') {
        if (u !== turnPlayer().id) return false;
        roll(u, clampMod(a.mod), r);
        return true;
      }
      if (a.t === 'saltar' && s.fase === 'tirada' && host) { s.turno++; return true; }
      if (a.t === 'seguir' && s.fase === 'resultado') {
        var op = scene().opciones[s.elegida];
        if (a.escena !== s.escena) return false;
        go(op.va, r);
        return true;
      }
      if (a.t === 'cmd' && s.fase === 'combate') {
        var res = s.combate.apply(u, a.cmd, hostId);
        return !res.error;
      }
      if (a.t === 'post' && s.fase === 'combate' && s.combate.g.state.over) {
        var won = s.combate.g.state.over.winner === 'heroes';
        if (!won) {
          s.combate = combatSession({ scenarioId: s.va.slice(8), seed: r, players: players }, deps);
          note('Vuelven a intentar el combate.', 'combate');
        } else {
          var next = /(escenario-\d+|final-[a-z]+)\.html/.exec(s.combate.sc.next || '');
          note('Ganaron el combate.', 'ok');
          goTo(next[1]);
        }
        return true;
      }
      return false;
    }

    return { s: s, story: story, players: players, hostId: hostId, apply: apply, scene: scene, turnPlayer: turnPlayer, locked: locked };
  }

  return { combatSession: combatSession, chSession: chSession, storySession: storySession, d20: d20 };
}));
