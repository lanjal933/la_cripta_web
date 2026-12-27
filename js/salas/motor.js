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
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./reglas.js'));
  else root.CriptaSalas = factory(root.CriptaReglas);
}(typeof self !== 'undefined' ? self : this, function (R) {
  'use strict';

  var VALIOSOS = /orb|key|document/;
  function d20(r, mode) {
    var a = (r % 20) + 1, b = (Math.floor(r / 20) % 20) + 1;
    if (mode === 'ventaja') return { usado: Math.max(a, b), dados: [a, b] };
    if (mode === 'desventaja') return { usado: Math.min(a, b), dados: [a, b] };
    return { usado: a, dados: [a] };
  }
  function clampMod(m) { m = Math.round(Number(m) || 0); return Math.max(-3, Math.min(12, m)); }

  // ───────────────────────── Personajes de Cripta20 ─────────────────────────

  // Calibrado simulando: un PJ no usa rasgos de clase, así que los enemigos se ajustan un poco a la baja
  var AJUSTE = {
    'ecos-devorador': 0.7, 'caza-alfa-gris': 0.59, 'trono-malefico': 0.73, 'catedral-cenizas': 0.6, 'sombras-disonantes': 0.54,
    'cetro-mimico': 1.29, 'cetro-armaduras': 0.73, 'cetro-gargolas': 1.29, 'cetro-centinela': 0.77, 'cetro-elemental': 0.26,
    'cetro-espectros': 0.88, 'cetro-aparicion': 0.9, 'cetro-guardian': 0.66
  };
  // Acá el jefe no perdona: el héroe del combate se queda a pelear junto a los personajes
  var CON_CAMPEON = { 'trono-malefico': true, 'catedral-cenizas': true, 'sombras-disonantes': true };

  /** Ficha de combate a partir del resumen que arma el servidor. */
  function heroFromPj(pj, i) {
    var ab = Object.assign({ fue: 10, des: 10, con: 10, int: 10, sab: 10, car: 10 }, pj.abilities);
    var attacks = (pj.attacks || []).map(function (a, n) {
      var atk = { id: 'a' + n, name: a.name, bonus: a.bonus, weapon: !a.ranged, damage: [{ dice: a.dice, type: a.type }] };
      if (a.ranged) atk.range = [60, 120];
      return atk;
    });
    if (!attacks.length) attacks = [{ id: 'a0', name: 'Arma', bonus: 4, weapon: true, damage: [{ dice: '1d8+2', type: 'cortante' }] }];
    return {
      id: 'pj-' + i, name: pj.name, className: pj.class + ' nivel ' + pj.level, ancestry: pj.race, token: pj.name.slice(0, 2), pc: true,
      side: 'heroes', controller: 'human', kind: 'pj', raceName: pj.race, classKey: pj.classKey, portrait: pj.portrait,
      hp: pj.hp, ac: pj.ac, speed: pj.speed, abilities: ab, saves: pj.saves || {}, skills: pj.skills || {},
      attacksPerAction: pj.attacksPerAction || 1, attacks: attacks,
      actions: [{ id: 'pocion', name: 'Poción de curación', cost: 'action', kind: 'heal', target: 'self', heal: '2d4+2', resource: 'pociones', resourceName: 'pociones', desc: 'Beberla es una acción: 2d4 + 2 PG.' }],
      resources: { pociones: 2 }, features: ['2 pociones de curación'], level: pj.level
    };
  }
  function avgDice(expr) {
    var m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(expr || '');
    return m ? m[1] * (+m[2] + 1) / 2 + (+m[3] || 0) : +expr || 0;
  }
  /** Aguante y daño por turno de un bando: cada quien con su mejor golpe o conjuro. */
  function power(list) {
    return list.reduce(function (t, d) {
      var best = 0;
      (d.attacks || []).forEach(function (a) {
        best = Math.max(best, (a.damage || []).reduce(function (n, x) { return n + avgDice(x.dice); }, 0) * (d.attacksPerAction || 1));
      });
      (d.actions || []).forEach(function (a) {
        var dmg = a.damage && a.damage.dice ? a.damage.dice : null;
        if (dmg) best = Math.max(best, avgDice(dmg) * (a.count || 1));
      });
      return { hp: t.hp + d.hp, dmg: t.dmg + best };
    }, { hp: 0, dmg: 0 });
  }
  function scaleDice(expr, f) {
    var m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(expr);
    if (!m) return expr;
    var target = avgDice(expr) * f, die = (+m[2] + 1) / 2;
    var n = Math.max(1, Math.min(Math.round(m[1] * f), Math.floor(target / die))), mod = Math.max(0, Math.round(target - n * die));
    return n + 'd' + m[2] + (mod ? '+' + mod : '');
  }
  /**
   * Ajusta a los enemigos al grupo que de verdad juega: su vida según cuánto daño hace el grupo
   * y su daño según cuánto aguanta, comparado con los héroes para los que se armó el combate.
   */
  function scaleFoe(d, life, hit) {
    d.hp = Math.max(1, Math.round(d.hp * life));
    if (d.maxHp) d.maxHp = d.hp;
    function scale(x) { if (x && x.dice) x.dice = scaleDice(x.dice, hit); }
    (d.attacks || []).forEach(function (a) {
      (a.damage || []).forEach(scale);
      if (hit < 1) a.bonus -= Math.round((1 - hit) * 3);
    });
    (d.actions || []).forEach(function (a) { scale(a.damage); });
  }
  /** Lugar libre para un héroe de más, cerca de los que ya están. */
  function freeSpot(map, list, near) {
    var taken = {};
    (map.blocked || []).forEach(function (c) { taken[c[0] + ',' + c[1]] = true; });
    list.forEach(function (d) { for (var x = 0; x < (d.size || 1); x++) for (var y = 0; y < (d.size || 1); y++) taken[(d.pos.x + x) + ',' + (d.pos.y + y)] = true; });
    for (var r = 1; r < Math.max(map.w, map.h); r++)
      for (var dx = -r; dx <= r; dx++) for (var dy = -r; dy <= r; dy++) {
        var px = near.x + dx, py = near.y + dy;
        if (px >= 0 && py >= 0 && px < map.w && py < map.h && !taken[px + ',' + py]) return { x: px, y: py };
      }
    return { x: near.x, y: near.y };
  }
  /**
   * Los personajes elegidos entran en lugar de los pregenerados (y suman lugares si sobran).
   * Devuelve a quién maneja cada ficha.
   */
  function withPjs(sc, heroes, foes, heroPlayers) {
    var withPj = heroPlayers.filter(function (p) { return p.pj; });
    if (!withPj.length) return heroes.map(function (_, i) { return heroPlayers[i % heroPlayers.length]; });
    var without = heroPlayers.filter(function (p) { return !p.pj; });
    var before = power(heroes);
    var pool = heroes.slice(), owners = [], out = [];
    withPj.forEach(function (p, i) {
      var d = heroFromPj(p.pj, i), old = CON_CAMPEON[sc.id] ? null : pool.shift();
      d.pos = old ? old.pos : freeSpot(sc.map, out.concat(pool, foes), (out[0] || pool[0]).pos);
      out.push(d); owners.push(p);
    });
    // Los pregenerados que quedan completan el grupo: los lleva quien vino sin personaje o, si no, se reparten
    var rest = without.length ? without : withPj;
    pool.forEach(function (d, i) { out.push(d); owners.push(rest[i % rest.length]); });
    if (without.length && !pool.length) without.forEach(function (p) {
      var d = JSON.parse(JSON.stringify(heroes[0]));
      d.id = 'extra-' + out.length; d.name = p.name; d.pos = freeSpot(sc.map, out.concat(foes), out[0].pos);
      out.push(d); owners.push(p);
    });
    var after = power(out), k = AJUSTE[sc.id] || 0.7;
    var life = Math.max(0.15, Math.min(2, after.dmg / before.dmg * k));
    var hit = Math.max(0.2, Math.min(1.5, after.hp / before.hp * k));
    // Las fichas se copian: algunas acciones se comparten entre combates
    foes.forEach(function (d, i) { foes[i] = JSON.parse(JSON.stringify(d)); scaleFoe(foes[i], life, hit); });
    heroes.length = 0;
    out.forEach(function (d) { heroes.push(d); });
    return owners;
  }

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
    var heroOwners = withPjs(sc, heroes, foes, heroPlayers);
    var heroIds = [];
    heroes.forEach(function (d, i) {
      d.id = d.id || 'h' + i;
      d.controller = 'human';
      d.player = heroOwners[i].name;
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
      if (heroPlayers.length > heroIds.length) return heroPlayers[(i + Math.max(0, g.state.round - 1)) % heroPlayers.length];
      return heroOwners[i] || heroPlayers[0];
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

  var PIERDE = { break_orb: ['mysterious_orb'], leave_orb: ['mysterious_orb'] };
  var HUIDA = [
    { titulo: 'La huida · el último pasillo', motivo: 'Una ronda de guardias cruza el paso. Tienen que pasar sin ser vistos.', habilidad: 'Sigilo', cd: 13 },
    { titulo: 'La huida · la reja exterior', motivo: 'La reja está atrancada y suena la campana.', habilidad: 'Atletismo', cd: 13 },
    { titulo: 'La huida · el puesto de guardia', motivo: 'Un guardia les corta el camino y pide explicaciones.', habilidad: 'Engaño', cd: 13 }
  ];
  var RONDAS = [['Ronda de guardias', 'Se oyen botas. Todos tienen que esconderse a la vez.', 'Sigilo'], ['Algo no está bien', 'El grupo tiene que notar el peligro antes de que sea tarde.', 'Percepción'], ['El piso cede', 'Un tramo se derrumba bajo sus pies.', 'Acrobacias'], ['Preguntas incómodas', 'Alguien los detiene y quiere saber quiénes son.', 'Engaño']];

  /**
   * cfg: { story, players, hostId, seed }
   * deps: los del combate (para las historias que lo tienen)
   */
  function storySession(cfg, deps) {
    var story = cfg.story, players = cfg.players, hostId = cfg.hostId;
    var s = {
      modo: null, fase: 'modo', escena: null, turno: 0, votos: {}, tiro: null, elegida: null, resultado: null,
      sospecha: 0, inventario: [], secretos: [], flags: [], diario: [], combate: null, va: null,
      minutos: 0, decisiones: 0, capturas: 0, descansos: {}, vida: {}, pide: null, grupo: null, relato: [], usados: []
    };
    players.forEach(function (p) {
      var max = (p.pj && p.pj.hp) || 12;
      s.vida[p.id] = { hp: max, max: max };
    });

    function scene() { return story.escenas[s.escena]; }
    function player(id) { return players.find(function (x) { return x.id === id; }); }
    function nameOf(id) { var p = player(id); return p ? (p.pj ? p.pj.name : p.name) : 'Alguien'; }
    function turnPlayer() { return players[s.turno % players.length]; }
    function conscious(id) { return s.vida[id] && s.vida[id].hp > 0; }
    function note(text, tone) { s.diario.push({ text: text, tone: tone || '' }); if (s.diario.length > 120) s.diario.shift(); }
    /** Lo que se cuenta en pantalla y queda en el diario. */
    function tell(text, tone) { s.relato.push({ text: text, tone: tone || '' }); note(text, tone); }

    function add(list, v) { if (list.indexOf(v) < 0) list.push(v); }
    function lose(id) { var i = s.inventario.indexOf(id); if (i >= 0) s.inventario.splice(i, 1); }
    function effects(e) {
      if (!e) return;
      if (e.sospecha) alarm(e.sospecha);
      if (e.quitaValioso) {
        var i = s.inventario.findIndex(function (x) { return VALIOSOS.test(x); });
        if (i >= 0) { tell('Pierden: ' + R.objeto(s.inventario[i]).nombre + '.', 'mal'); s.inventario.splice(i, 1); }
      }
      (e.quita || []).forEach(lose);
      (e.agrega || []).forEach(function (v) {
        if (s.inventario.indexOf(v) < 0) { s.inventario.push(v); var o = R.objeto(v); tell('Va a la mochila del grupo: ' + o.icono + ' ' + o.nombre + '.', 'ok'); }
      });
      (e.secretos || []).forEach(function (v) { add(s.secretos, v); });
      (e.flags || []).forEach(function (v) { add(s.flags, v); });
    }
    function alarm(n) {
      var before = s.sospecha;
      s.sospecha = Math.max(0, Math.min(100, s.sospecha + n));
      // Las buenas tiradas también calman a la guardia
      if (before !== s.sospecha) tell('Sospecha ' + (n > 0 ? '+' : '−') + Math.abs(s.sospecha - before) + ' (' + s.sospecha + '/100).', n > 0 ? 'mal' : 'ok');
    }
    function hurt(id, dmg) {
      var v = s.vida[id];
      if (!v || v.hp <= 0) return;
      if (s.inventario.indexOf('protection_amulet') >= 0) dmg = Math.ceil(dmg / 2);
      v.hp = Math.max(0, v.hp - dmg);
      tell(nameOf(id) + ' recibe ' + dmg + ' de daño (' + v.hp + '/' + v.max + ' PG)' + (v.hp ? '.' : ' y queda fuera de combate.'), 'mal');
    }
    function time(min) {
      var before = R.recuentos(s.minutos), momento = R.hora(s.minutos).momento;
      s.minutos += min;
      var h = R.hora(s.minutos);
      if (h.momento !== momento) tell({ amanecer: 'Amanece: la prisión se despierta.', dia: 'Es de día: hay más guardias en los pasillos.', tarde: 'Cae la tarde.', noche: 'Cae la noche: el Sigilo es más fácil.' }[h.momento], 'hora');
      if (story.sospecha && R.recuentos(s.minutos) > before) { tell('Suena el recuento de las ' + (h.momento === 'tarde' ? '18:00' : '06:00') + ' y no están en su celda.', 'mal'); alarm(6); }
    }

    /** Atrapados: con la sospecha al tope o todo el grupo caído. A la tercera, se terminó. */
    function captured() {
      var down = players.every(function (p) { return !conscious(p.id); });
      if (s.sospecha < 100 && !down) return false;
      s.capturas++;
      if (s.capturas >= 3) {
        tell('Los atrapan por tercera vez. Esta vez no hay vuelta atrás.', 'mal');
        s.fase = 'fin'; s.grupo = null; s.pide = null; s.combate = null; s.derrota = true;
        return true;
      }
      tell('¡Los atraparon! Pasan la noche en el calabozo (' + s.capturas + ' de 3 capturas).', 'mal');
      var losable = s.inventario.filter(function (x) { return x !== 'mysterious_orb'; });
      if (losable.length) { var lost = losable[s.minutos % losable.length]; lose(lost); tell('Les confiscan: ' + R.objeto(lost).nombre + '.', 'mal'); }
      players.forEach(function (p) { var v = s.vida[p.id]; v.hp = Math.max(1, Math.ceil(v.max / 2)); });
      s.sospecha = 40;
      time(12 * 60);
      return false;
    }

    /** Pasa la tirada a quien sigue y sigue en pie. */
    function standing() {
      for (var i = 0; i < players.length && !conscious(turnPlayer().id); i++) s.turno++;
      return turnPlayer().id;
    }

    function difficulty(base, k) {
      var cd = base;
      if (story.sospecha && s.sospecha >= 60) cd += 2;
      if (k.skill === 'sigilo') cd += R.hora(s.minutos).momento === 'noche' ? -2 : R.hora(s.minutos).momento === 'dia' ? 1 : 0;
      return cd;
    }

    /** Arma la tirada que hay que hacer: quién, qué, contra cuánto y con qué ayudas. */
    function ask(spec, extra) {
      var k = R.clave(spec.habilidad);
      s.pide = Object.assign({
        quien: standing(), k: k, habilidad: R.nombreDe(k), cd: difficulty(spec.cd, k), base: spec.cd, motivo: spec.motivo || '',
        ventaja: !!spec.ventaja, desventaja: !!spec.desventaja, ayuda: null
      }, extra || {});
      s.fase = 'tirada';
    }

    function goTo(id) {
      s.escena = id;
      s.votos = {}; s.tiro = null; s.elegida = null; s.resultado = null; s.combate = null; s.va = null; s.pide = null; s.grupo = null;
      var sc = scene();
      note(sc.titulo, 'escena');
      (PIERDE[id] || []).forEach(lose);
      effects(sc.alEntrar);
      if (sc.final) { s.fase = 'fin'; return; }
      if (captured()) return;
      if (sc.tirada) return ask(sc.tirada);
      s.fase = 'eligiendo';
    }

    function locked(o) { return o.requiere === 'valuable_item' && !s.inventario.some(function (x) { return VALIOSOS.test(x); }); }

    /** La tirada que pide una opción: la suya, o la que corresponde a lo que van a hacer. */
    function checkOf(o) {
      if (o.tirada) return o.tirada;
      return { habilidad: R.HABILIDADES[R.deducir(o.texto + ' ' + (o.detalle || ''))][0], cd: o.tipo === 'dangerous' ? 14 : 11 };
    }

    function choose(i, seed) {
      var o = scene().opciones[i];
      s.elegida = i;
      s.turno++;
      s.decisiones++;
      s.relato = []; s.tiro = null; s.votos = s.votos || {};
      tell('Deciden: ' + o.texto, 'decision');
      ask(checkOf(o), { motivo: (o.tirada && o.tirada.motivo) || 'Para hacerlo bien hay que tirar. Si sale mal, sigue la historia pero tiene un precio.' });
    }

    /** Recuento de votos; el empate lo define el azar del servidor. */
    function decide(r) {
      var count = {};
      Object.keys(s.votos).forEach(function (u) { count[s.votos[u]] = (count[s.votos[u]] || 0) + 1; });
      var max = Math.max.apply(null, Object.keys(count).map(function (k) { return count[k]; }));
      var tied = Object.keys(count).filter(function (k) { return count[k] === max; }).map(Number);
      choose(tied[r % tied.length], r);
      if (tied.length > 1) tell('Hubo empate: decidió el azar.', '');
    }

    /** Tira un d20 para una persona, con su personaje, los objetos del grupo y la ayuda. */
    function d20For(userId, spec, mod, r, extraVentaja) {
      var p = player(userId), own = R.modDe(p.pj, spec.k), help = R.ayudaDe(s.inventario, spec.k);
      var base = own == null ? clampMod(mod) : own;
      var adv = spec.ventaja || help.ventaja || extraVentaja, dis = spec.desventaja || s.vida[userId].hp <= Math.floor(s.vida[userId].max / 4);
      var mode = adv && !dis ? 'ventaja' : dis && !adv ? 'desventaja' : 'normal';
      var die = d20(r, mode), total = die.usado + base + help.mas, ok = die.usado === 20 || (die.usado !== 1 && total >= spec.cd);
      return { id: userId, quien: nameOf(userId), habilidad: spec.habilidad, cd: spec.cd, dados: die.dados, usado: die.usado, mod: base + help.mas, base: base, objetos: help.por, total: total, ok: ok, modo: mode };
    }

    function roll(userId, mod, r) {
      var spec = s.pide, sc = scene(), o = s.elegida == null ? null : sc.opciones[s.elegida];
      var t = s.tiro = d20For(userId, spec, mod, r, !!spec.ayuda);
      tell(t.quien + ' tira ' + t.habilidad + ': ' + t.total + ' contra CD ' + t.cd + (t.ok ? ' · éxito' : ' · fallo') + (t.usado === 20 ? ' (¡20 natural!)' : t.usado === 1 ? ' (pifia)' : ''), t.ok ? 'ok' : 'mal');
      s.pide = null;
      var peligro = o && o.tipo === 'dangerous';
      if (t.ok) {
        time(20);
        if (story.sospecha && s.sospecha) alarm(t.usado === 20 ? -10 : -3);
      } else {
        time(peligro ? 60 : 45);
        if (story.sospecha) alarm((peligro ? 10 : 5) * (t.usado === 1 ? 2 : 1));
        if (peligro || /atletismo|acrobacias|sigilo/.test(spec.k.skill || '') || t.usado === 1) hurt(userId, 2 + (r % 5) + (peligro ? 2 : 0));
      }
      if (o) {
        var text = t.ok ? o.si : o.no || o.si;
        s.resultado = { texto: text || '' };
        s.fase = 'resultado';
      } else {
        var branch = t.ok ? sc.tirada.si : sc.tirada.no;
        effects(branch.efectos);
        s.resultado = { texto: branch.texto, deEscena: true };
        s.fase = 'eligiendo';
      }
      captured();
    }

    // ── Tiradas de grupo: tira cada persona en pie y alcanza con la mitad ──
    function groupStart(spec, after) {
      var k = R.clave(spec.habilidad);
      s.grupo = { titulo: spec.titulo, motivo: spec.motivo, k: k, habilidad: R.nombreDe(k), cd: difficulty(spec.cd, k), tiros: {}, ventaja: false, desventaja: false, despues: after };
      s.tiro = null; s.resultado = null; s.fase = 'grupo';
      tell(spec.titulo + ': ' + spec.motivo, 'combate');
    }
    function pending() { return players.filter(function (p) { return conscious(p.id) && !s.grupo.tiros[p.id]; }); }
    function groupRoll(userId, mod, r) {
      var g = s.grupo, t = g.tiros[userId] = d20For(userId, g, mod, r);
      s.tiro = t;
      tell(t.quien + ': ' + t.total + (t.ok ? ' · pasa' : ' · falla'), t.ok ? 'ok' : 'mal');
      if (!pending().length) groupEnd(r);
    }
    function groupEnd(r) {
      var g = s.grupo, all = Object.keys(g.tiros).map(function (u) { return g.tiros[u]; });
      var passed = all.filter(function (t) { return t.ok; }).length, ok = passed * 2 >= all.length;
      tell(g.titulo + ': ' + (ok ? 'lo logran' : 'fracasan') + ' (' + passed + ' de ' + all.length + ').', ok ? 'ok' : 'mal');
      if (!ok) {
        if (story.sospecha) alarm(12);
        all.forEach(function (t, i) { if (!t.ok) hurt(t.id, 2 + ((r >>> i) % 4)); });
      }
      time(30);
      var after = g.despues;
      s.ultimoGrupo = g; s.grupo = null;
      if (captured()) return;
      if (after.huida != null) return escapeStep(after.va, after.huida + 1, after.fallos + (ok ? 0 : 1), r);
      go(after.va, r);
    }
    /** Antes de un final de escape hay que pasar tres pruebas; fallar dos es volver atrapados. */
    function escapeStep(va, step, fails, r) {
      if (fails >= 2) {
        s.sospecha = 100;
        s.fase = 'eligiendo'; s.votos = {}; s.elegida = null; s.resultado = null;
        tell('La huida falla.', 'mal');
        captured();
        return;
      }
      if (step >= HUIDA.length) return goTo(va);
      groupStart(HUIDA[step], { va: va, huida: step, fallos: fails });
    }

    function go(target, seed) {
      if (target.indexOf('combate:') !== 0) return goTo(target);
      s.va = target;
      s.fase = 'combate';
      s.combate = combatSession({ scenarioId: target.slice(8), seed: seed, players: players }, deps);
      note('Combate: ' + s.combate.sc.title, 'combate');
    }

    /** Sigue la historia después de una tirada: puede haber ronda o huida de por medio. */
    function advance(target, r) {
      var sc = story.escenas[target];
      s.relato = [];
      if (sc && sc.final && /^escape/.test(sc.final.clave || '') && story.sospecha) return escapeStep(target, 0, 0, r);
      if (s.decisiones % 4 === 0 && !(sc && sc.final)) {
        var ronda = RONDAS[(s.decisiones / 4 - 1) % (story.sospecha ? 2 : RONDAS.length)];
        return groupStart({ titulo: ronda[0], motivo: ronda[1], habilidad: ronda[2], cd: 12 }, { va: target });
      }
      go(target, r);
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
      if (a.t === 'descansar' && s.fase === 'eligiendo') {
        var day = R.hora(s.minutos).dia;
        if (s.descansos[day] || !(host || s.modo === 'votos')) return false;
        s.descansos[day] = true;
        s.relato = []; s.votos = {}; s.tiro = null; s.resultado = null;
        tell('El grupo descansa ocho horas.', 'hora');
        players.forEach(function (p) { var v = s.vida[p.id]; v.hp = Math.min(v.max, v.hp + Math.ceil(v.max / 2)); });
        tell('Recuperan la mitad de la vida.', 'ok');
        if (story.sospecha) alarm(10);
        time(8 * 60);
        captured();
        return true;
      }
      if (a.t === 'tirar' && s.fase === 'tirada') {
        if (u !== s.pide.quien) return false;
        roll(u, a.mod, r);
        return true;
      }
      if (a.t === 'tirar' && s.fase === 'grupo') {
        if (!conscious(u) || s.grupo.tiros[u]) return false;
        groupRoll(u, a.mod, r);
        return true;
      }
      // Quien tiene que tirar le pasa la tirada a alguien mejor preparado
      if (a.t === 'pasar' && s.fase === 'tirada' && (u === s.pide.quien || host)) {
        if (!player(a.a) || !conscious(a.a) || a.a === s.pide.quien) return false;
        s.pide.quien = a.a;
        if (s.pide.ayuda === a.a) s.pide.ayuda = null;
        return true;
      }
      if (a.t === 'ayudar' && s.fase === 'tirada') {
        if (u === s.pide.quien || !conscious(u) || s.pide.ayuda) return false;
        s.pide.ayuda = u;
        tell(nameOf(u) + ' ayuda: se tira con ventaja.', 'ok');
        return true;
      }
      if (a.t === 'saltar' && host) {
        if (s.fase === 'tirada') { s.turno++; var next = standing(); if (next === s.pide.quien) return false; s.pide.quien = next; return true; }
        if (s.fase === 'grupo') {
          pending().forEach(function (p, i) { if (s.grupo) groupRoll(p.id, 0, (r + i * 7919) % 2147483647); });
          return true;
        }
        return false;
      }
      if (a.t === 'seguir' && s.fase === 'resultado') {
        var op = scene().opciones[s.elegida];
        if (a.escena !== s.escena) return false;
        advance(op.va, r);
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
          var found = /(escenario-\d+|final-[a-z]+)\.html/.exec(s.combate.sc.next || '');
          time(30);
          note('Ganaron el combate.', 'ok');
          goTo(found[1]);
        }
        return true;
      }
      return false;
    }

    return { s: s, story: story, players: players, hostId: hostId, apply: apply, scene: scene, turnPlayer: turnPlayer, locked: locked, nameOf: nameOf, checkOf: checkOf, conscious: conscious, pending: pending };
  }

  return { combatSession: combatSession, chSession: chSession, storySession: storySession, d20: d20 };
}));
