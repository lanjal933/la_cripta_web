/**
 * Motor de combate de La Cripta (reglas 5e, SRD 5.1).
 *
 * Una sola lógica para todas las cámaras de combate: iniciativa, acción, acción adicional,
 * movimiento y UNA reacción por ronda (se recupera al empezar el turno propio). El ataque de
 * oportunidad solo se dispara cuando una criatura sale del alcance de un enemigo sin Destrabarse;
 * moverse dentro del alcance, teletransportarse o ser empujado no lo provoca.
 *
 * Todo es síncrono. Cuando una decisión le toca a una persona (usar su reacción, castigar tras
 * un impacto...) el motor se detiene en `state.pending` y sigue con `answer(id)`. Las decisiones
 * de criaturas controladas por la IA se toman en el momento.
 *
 * Sirve en el navegador (window.CriptaCombat) y en Node (require) para los tests.
 *
 * Incluye material del System Reference Document 5.1 de Wizards of the Coast LLC,
 * bajo licencia CC-BY-4.0 (ver js/combat/srd.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CriptaCombat = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ───────────────────────── Dados ─────────────────────────

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function parseDice(expr) {
    var terms = [], mod = 0, m;
    var re = /([+-]?)\s*(?:(\d*)d(\d+)|(\d+))/g;
    var s = String(expr).replace(/\s+/g, '');
    while ((m = re.exec(s))) {
      var sign = m[1] === '-' ? -1 : 1;
      if (m[3]) terms.push({ count: (m[2] ? parseInt(m[2], 10) : 1) * sign, sides: parseInt(m[3], 10) });
      else mod += sign * parseInt(m[4], 10);
    }
    return { terms: terms, mod: mod };
  }

  function rollDice(expr, rng, opts) {
    opts = opts || {};
    var p = parseDice(expr), total = p.mod, dice = [];
    p.terms.forEach(function (t) {
      var n = Math.abs(t.count) * (opts.crit ? 2 : 1), rolls = [];
      for (var i = 0; i < n; i++) rolls.push(1 + Math.floor(rng() * t.sides));
      var sum = rolls.reduce(function (a, b) { return a + b; }, 0);
      total += t.count < 0 ? -sum : sum;
      dice.push({ sides: t.sides, rolls: rolls });
    });
    return { expr: String(expr), total: Math.max(0, total), dice: dice, mod: p.mod, crit: !!opts.crit };
  }

  function averageDice(expr) {
    var p = parseDice(expr);
    return p.mod + p.terms.reduce(function (a, t) { return a + t.count * (t.sides + 1) / 2; }, 0);
  }

  /** d20 con ventaja/desventaja: si hay de las dos se anulan (5e). */
  function rollD20(rng, adv, dis) {
    var a = 1 + Math.floor(rng() * 20);
    if (adv && !dis) { var b = 1 + Math.floor(rng() * 20); return { rolls: [a, b], natural: Math.max(a, b), mode: 'ventaja' }; }
    if (dis && !adv) { var c = 1 + Math.floor(rng() * 20); return { rolls: [a, c], natural: Math.min(a, c), mode: 'desventaja' }; }
    return { rolls: [a], natural: a, mode: adv && dis ? 'anuladas' : 'normal' };
  }

  // ───────────────────────── Utilidades ─────────────────────────

  var ABILITIES = ['fue', 'des', 'con', 'int', 'sab', 'car'];
  var ABILITY_NAMES = { fue: 'Fuerza', des: 'Destreza', con: 'Constitución', int: 'Inteligencia', sab: 'Sabiduría', car: 'Carisma' };
  var CONDITION_NAMES = {
    derribado: 'Derribado', agarrado: 'Agarrado', envenenado: 'Envenenado', aturdido: 'Aturdido',
    paralizado: 'Paralizado', inconsciente: 'Inconsciente', esquivando: 'Esquivando', bendecido: 'Bendecido',
    ardiendo: 'Ardiendo', iluminado: 'Marcado por la luz', sinReaccion: 'Sin reacciones', escudo: 'Escudo',
    asustado: 'Asustado', estable: 'Estable', destrabado: 'Destrabado'
  };
  function mod(score) { return Math.floor((score - 10) / 2); }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function key(x, y) { return x + ',' + y; }
  function signed(n) { return (n >= 0 ? '+' : '−') + Math.abs(n); }

  // ───────────────────────── Combate ─────────────────────────

  function createCombat(config) {
    var rng = config.rng || (config.seed != null ? mulberry32(config.seed) : Math.random);
    var map = config.map || { w: 12, h: 10 };
    var blocked = new Set((map.blocked || []).map(function (c) { return key(c[0], c[1]); }));
    var difficult = new Set((map.difficult || []).map(function (c) { return key(c[0], c[1]); }));
    var listeners = [];
    var uid = 0;

    var state = {
      round: 0, order: [], turnIndex: -1, combatants: {}, log: [], pending: null, over: null,
      turn: null, started: false
    };

    function emit(entry) {
      entry.round = state.round;
      state.log.push(entry);
      listeners.forEach(function (fn) { fn(entry, state); });
    }
    function info(text, extra) { var e = { type: 'info', text: text }; if (extra) Object.assign(e, extra); emit(e); }

    // ── Criaturas ──
    function addCombatant(def) {
      var c = clone(def);
      c.id = c.id || ('c' + (++uid));
      c.abilities = c.abilities || { fue: 10, des: 10, con: 10, int: 10, sab: 10, car: 10 };
      c.mods = {};
      ABILITIES.forEach(function (a) { c.mods[a] = mod(c.abilities[a] || 10); });
      c.saves = Object.assign({}, c.mods, c.saves || {});
      c.skills = c.skills || {};
      c.maxHp = c.maxHp || c.hp;
      c.hp = c.hp == null ? c.maxHp : c.hp;
      c.size = c.size || 1;
      c.speed = c.speed == null ? 30 : c.speed;
      c.initBonus = c.initBonus == null ? c.mods.des : c.initBonus;
      c.attacks = c.attacks || [];
      c.actions = c.actions || [];
      c.attacksPerAction = c.attacksPerAction || 1;
      c.resources = c.resources || {};
      c.traits = c.traits || {};
      c.resist = c.resist || []; c.immune = c.immune || []; c.vulnerable = c.vulnerable || [];
      c.conditionImmune = c.conditionImmune || [];
      c.conditions = [];
      c.reaction = true;
      c.effects = {};
      c.recharge = {};
      c.dead = false;
      c.deathSaves = { ok: 0, fail: 0 };
      c.controller = c.controller || 'ai';
      c.reach = c.attacks.filter(isMelee).reduce(function (r, a) { return Math.max(r, a.reach || 5); }, 5);
      c.phaseIndex = 0;
      state.combatants[c.id] = c;
      return c;
    }

    function isMelee(a) { return !a.range; }
    function get(id) { return state.combatants[id]; }
    function all() { return Object.keys(state.combatants).map(get); }
    function alive(c) { return !c.dead && c.hp > 0; }
    function onField(c) { return !c.dead && !c.removed; }
    function hostile(a, b) { return a.side !== b.side; }
    function has(c, cond) { return c.conditions.some(function (x) { return x.id === cond; }); }
    function incapacitated(c) { return !alive(c) || has(c, 'aturdido') || has(c, 'paralizado') || has(c, 'inconsciente'); }

    function cells(c, pos) {
      pos = pos || c.pos;
      var out = [];
      for (var dx = 0; dx < c.size; dx++) for (var dy = 0; dy < c.size; dy++) out.push({ x: pos.x + dx, y: pos.y + dy });
      return out;
    }
    /** Distancia en pies entre dos criaturas (casillas más cercanas, diagonal = 5 pies). */
    function distanceFt(a, b, posA, posB) {
      var ca = cells(a, posA), cb = cells(b, posB), best = Infinity;
      ca.forEach(function (p) { cb.forEach(function (q) { best = Math.min(best, Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y))); }); });
      return best * 5;
    }
    function distToPointFt(c, pt) {
      return cells(c).reduce(function (b, p) { return Math.min(b, Math.max(Math.abs(p.x - pt.x), Math.abs(p.y - pt.y))); }, Infinity) * 5;
    }
    function occupant(x, y, except) {
      return all().find(function (c) {
        return c !== except && onField(c) && c.hp > 0 && cells(c).some(function (p) { return p.x === x && p.y === y; });
      }) || all().find(function (c) {
        // los caídos también ocupan su casilla (se puede pasar, no terminar ahí)
        return c !== except && onField(c) && c.hp <= 0 && cells(c).some(function (p) { return p.x === x && p.y === y; });
      });
    }
    function inBounds(x, y) { return x >= 0 && y >= 0 && x < map.w && y < map.h; }

    /** Línea de visión: ninguna casilla bloqueada en la recta entre los centros. */
    function lineOfSight(a, b) {
      var p = cells(a)[0], q = cells(b)[0];
      return lineClear(p.x, p.y, q.x, q.y);
    }
    function lineClear(x0, y0, x1, y1) {
      var steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (var i = 1; i < steps; i++) {
        var x = Math.round(x0 + (x1 - x0) * i / steps), y = Math.round(y0 + (y1 - y0) * i / steps);
        if (blocked.has(key(x, y))) return false;
      }
      return true;
    }

    // ── Movimiento: casillas alcanzables (BFS con coste) ──
    function canStand(c, x, y) {
      var ok = true;
      cells(c, { x: x, y: y }).forEach(function (p) {
        if (!inBounds(p.x, p.y) || blocked.has(key(p.x, p.y))) ok = false;
        else if (occupant(p.x, p.y, c)) ok = false;
      });
      return ok;
    }
    function canPass(c, x, y) {
      var ok = true;
      cells(c, { x: x, y: y }).forEach(function (p) {
        if (!inBounds(p.x, p.y) || blocked.has(key(p.x, p.y))) { ok = false; return; }
        var o = occupant(p.x, p.y, c);
        if (o && o.hp > 0 && hostile(o, c)) ok = false; // no se atraviesa a un enemigo en pie
      });
      return ok;
    }
    function stepCost(c, x, y) {
      if (c.traits.flies) return 5;
      return cells(c, { x: x, y: y }).some(function (p) { return difficult.has(key(p.x, p.y)); }) ? 10 : 5;
    }
    function reachable(c, budget) {
      var start = c.pos, dist = {}, prev = {}, out = {};
      dist[key(start.x, start.y)] = 0;
      var frontier = [{ x: start.x, y: start.y, d: 0 }];
      while (frontier.length) {
        frontier.sort(function (a, b) { return a.d - b.d; });
        var cur = frontier.shift();
        if (cur.d > dist[key(cur.x, cur.y)]) continue;
        for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) {
          if (!dx && !dy) continue;
          var nx = cur.x + dx, ny = cur.y + dy, k = key(nx, ny);
          if (!canPass(c, nx, ny)) continue;
          var nd = cur.d + stepCost(c, nx, ny);
          if (nd > budget) continue;
          if (dist[k] == null || nd < dist[k]) { dist[k] = nd; prev[k] = key(cur.x, cur.y); frontier.push({ x: nx, y: ny, d: nd }); }
        }
      }
      Object.keys(dist).forEach(function (k) {
        var xy = k.split(',').map(Number);
        if (k !== key(start.x, start.y) && canStand(c, xy[0], xy[1])) out[k] = { x: xy[0], y: xy[1], cost: dist[k] };
      });
      return { cells: out, prev: prev, dist: dist };
    }
    function pathTo(c, x, y, budget) {
      var r = reachable(c, budget == null ? 9999 : budget), k = key(x, y);
      if (!r.cells[k]) return null;
      var path = [], cur = k, startK = key(c.pos.x, c.pos.y);
      while (cur !== startK) { var xy = cur.split(',').map(Number); path.unshift({ x: xy[0], y: xy[1] }); cur = r.prev[cur]; }
      return { path: path, cost: r.cells[k].cost };
    }

    // ── Condiciones ──
    function addCondition(c, cond) {
      if (c.conditionImmune.indexOf(cond.id) !== -1) { info(c.name + ' es inmune a ' + (CONDITION_NAMES[cond.id] || cond.id).toLowerCase() + '.'); return false; }
      removeCondition(c, cond.id, true);
      c.conditions.push(cond);
      return true;
    }
    function removeCondition(c, id, silent) {
      var before = c.conditions.length;
      c.conditions = c.conditions.filter(function (x) { return x.id !== id; });
      if (!silent && before !== c.conditions.length && id !== 'esquivando' && id !== 'escudo') info(c.name + ' ya no está ' + (CONDITION_NAMES[id] || id).toLowerCase() + '.');
    }
    function effectiveAC(c) {
      var ac = c.ac;
      if (has(c, 'escudo')) ac += 5;
      if (c.effects.escudoDeFe) ac += 2;
      return ac;
    }
    function speedOf(c) {
      if (has(c, 'agarrado') || incapacitated(c)) return 0;
      return c.speed;
    }

    // ── Concentración ──
    function startConcentration(c, name, end) {
      if (c.concentration) endConcentration(c, 'cambia de conjuro');
      c.concentration = { name: name, end: end };
    }
    function endConcentration(c, why) {
      if (!c.concentration) return;
      var conc = c.concentration;
      c.concentration = null;
      try { conc.end(); } catch (e) { /* nada */ }
      info(c.name + ' pierde la concentración en ' + conc.name + (why ? ' (' + why + ')' : '') + '.');
    }

    // ── Tiradas de salvación ──
    function savingThrow(c, ab, dc, label) {
      var adv = false, dis = false, autoFail = false;
      if ((ab === 'fue' || ab === 'des') && (has(c, 'aturdido') || has(c, 'paralizado') || has(c, 'inconsciente'))) autoFail = true;
      if (ab === 'des' && has(c, 'esquivando')) adv = true;
      if (c.traits.magicResistance && label && label.magic) adv = true;
      var r = rollD20(rng, adv, dis);
      var bonus = c.saves[ab] || 0;
      var bless = 0;
      if (has(c, 'bendecido')) bless = rollDice('1d4', rng).total;
      var total = r.natural + bonus + bless;
      var ok = !autoFail && total >= dc;
      emit({
        type: 'roll', kind: 'save', actor: c.id,
        text: c.name + ' — salvación de ' + ABILITY_NAMES[ab] + ' CD ' + dc + (label && label.name ? ' (' + label.name + ')' : ''),
        d20: r, bonus: bonus, extra: bless ? [{ label: 'bendición', value: bless }] : [], total: total,
        outcome: autoFail ? 'falla automáticamente' : ok ? 'supera' : 'falla', success: ok
      });
      return ok;
    }

    // ── Daño y curación ──
    function adjustDamage(target, amount, type, magical) {
      var phys = type === 'contundente' || type === 'perforante' || type === 'cortante';
      var tags = [type];
      if (phys && !magical) tags.push('no-magico');
      if (target.immune.some(function (t) { return tags.indexOf(t) !== -1 || (t === 'fisico-no-magico' && phys && !magical); })) return { amount: 0, note: 'inmune' };
      if (target.resist.some(function (t) { return tags.indexOf(t) !== -1 || (t === 'fisico-no-magico' && phys && !magical); })) return { amount: Math.floor(amount / 2), note: 'resistencia' };
      if (target.vulnerable.indexOf(type) !== -1) return { amount: amount * 2, note: 'vulnerable' };
      return { amount: amount, note: '' };
    }

    function* dealDamage(target, parts, source, opts) {
      opts = opts || {};
      var total = 0, notes = [];
      if (target.traits.radiantStopsRegen && parts.some(function (p) { return p.type === 'radiante'; })) target.effects.noRegen = true;
      parts.forEach(function (p) {
        var adj = adjustDamage(target, p.amount, p.type, p.magical);
        total += adj.amount;
        if (adj.note) notes.push(p.type + ': ' + adj.note);
      });
      if (opts.halve) total = Math.floor(total / 2);
      if (total <= 0) { info(target.name + ' no recibe daño' + (notes.length ? ' (' + notes.join(', ') + ')' : '') + '.'); return 0; }
      var wasDown = target.hp <= 0;
      if (wasDown) {
        if (target.pc && !target.dead) {
          if (total >= target.maxHp) { die(target, 'daño masivo'); }
          else {
            target.deathSaves.fail += opts.crit ? 2 : 1;
            removeCondition(target, 'estable', true);
            info(target.name + ' recibe daño estando inconsciente: ' + (opts.crit ? 'dos fallos' : 'un fallo') + ' de salvación contra la muerte.');
            if (target.deathSaves.fail >= 3) die(target, 'tres fallos');
          }
        }
        return total;
      }
      target.hp -= total;
      emit({ type: 'damage', actor: target.id, source: source && source.id, amount: total,
        text: target.name + ' recibe ' + total + ' de daño' + (parts.length ? ' (' + parts.map(function (p) { return p.type; }).join(' y ') + ')' : '') + (notes.length ? ' — ' + notes.join(', ') : '') + '.' });
      if (target.hp <= 0) {
        var overflow = -target.hp;
        target.hp = 0;
        if (target.pc) {
          if (overflow >= target.maxHp) die(target, 'daño masivo');
          else {
            addCondition(target, { id: 'inconsciente' });
            addCondition(target, { id: 'derribado' });
            target.deathSaves = { ok: 0, fail: 0 };
            dropGrapples(target);
            info(target.name + ' cae inconsciente.', { tone: 'grave' });
            if (target.concentration) endConcentration(target, 'cae inconsciente');
          }
        } else die(target, null);
      } else if (target.concentration) {
        var dc = Math.max(10, Math.floor(total / 2));
        if (!savingThrow(target, 'con', dc, { name: 'concentración' })) endConcentration(target, 'falla la salvación');
      }
      // Rasgo de fase (jefes)
      checkPhases(target);
      if (opts.lifeDrain && alive(target)) {
        if (!savingThrow(target, 'con', opts.lifeDrain, { name: 'drenar vida' })) {
          target.maxHp = Math.max(0, target.maxHp - total);
          info('El máximo de puntos de golpe de ' + target.name + ' baja a ' + target.maxHp + '.');
          if (target.maxHp <= 0) die(target, 'drenado');
        }
      }
      checkOver();
      return total;
    }

    function die(c, why) {
      c.hp = 0;
      c.dead = true;
      c.conditions = [];
      dropGrapples(c);
      if (c.concentration) endConcentration(c, null);
      info(c.name + (c.pc ? ' muere' : ' cae') + (why ? ' (' + why + ')' : '') + '.', { tone: 'grave' });
      checkOver();
    }

    function heal(target, amount, source) {
      if (target.dead) return 0;
      var before = target.hp;
      target.hp = Math.min(target.maxHp, target.hp + amount);
      if (before <= 0 && target.hp > 0) {
        removeCondition(target, 'inconsciente', true);
        removeCondition(target, 'estable', true);
        target.deathSaves = { ok: 0, fail: 0 };
        info(target.name + ' recupera la conciencia.');
      }
      emit({ type: 'heal', actor: target.id, amount: target.hp - before, text: target.name + ' recupera ' + (target.hp - before) + ' puntos de golpe.' });
      return target.hp - before;
    }

    function dropGrapples(c) {
      all().forEach(function (o) {
        o.conditions.filter(function (x) { return x.id === 'agarrado' && x.by === c.id; }).forEach(function () { removeCondition(o, 'agarrado'); });
      });
    }

    function checkPhases(c) {
      if (!c.phases || !alive(c)) return;
      while (c.phaseIndex < c.phases.length && c.hp <= c.phases[c.phaseIndex].at * c.maxHp) {
        var ph = c.phases[c.phaseIndex++];
        emit({ type: 'narrative', text: ph.text });
        if (ph.set) Object.keys(ph.set).forEach(function (k) { c[k] = ph.set[k]; });
        if (ph.addAttacks) ph.addAttacks.forEach(function (a) { c.attacks.push(a); });
        if (ph.addActions) ph.addActions.forEach(function (a) { c.actions.push(a); });
        if (ph.removeActions) c.actions = c.actions.filter(function (a) { return ph.removeActions.indexOf(a.id) === -1; });
        if (ph.summon) summon(c, ph.summon);
      }
    }

    function sideDown(side) {
      return all().filter(function (c) { return c.side === side && !c.removed; })
        .every(function (c) { return c.dead || c.hp <= 0; });
    }
    function checkOver() {
      if (state.over || !state.started) return;
      var sides = Array.from(new Set(all().map(function (c) { return c.side; })));
      var standing = sides.filter(function (s) { return !sideDown(s); });
      if (standing.length <= 1) {
        state.over = { winner: standing[0] || null, round: state.round };
        emit({ type: 'over', winner: state.over.winner, text: 'El combate termina.' });
      }
    }

    // ── Ataques ──
    function attackRoll(attacker, target, atk, ctx) {
      ctx = ctx || {};
      var d = distanceFt(attacker, target);
      var adv = [], dis = [];
      var melee = isMelee(atk);
      if (has(target, 'derribado')) { if (d <= 5 && melee) adv.push('objetivo derribado'); else dis.push('objetivo derribado a distancia'); }
      if (has(target, 'aturdido') || has(target, 'paralizado') || has(target, 'inconsciente')) adv.push('objetivo indefenso');
      if (has(target, 'iluminado')) adv.push('marcado por la luz');
      if (has(target, 'agarrado') && attacker.traits.grappler) adv.push('agarrado');
      if (attacker.traits.packTactics && all().some(function (o) {
        return o !== attacker && alive(o) && !hostile(o, attacker) && !incapacitated(o) && distanceFt(o, target) <= 5;
      })) adv.push('táctica de manada');
      if (has(attacker, 'derribado')) dis.push('atacante derribado');
      if (has(attacker, 'envenenado')) dis.push('envenenado');
      if (has(attacker, 'asustado')) dis.push('asustado');
      if (has(target, 'esquivando') && !incapacitated(target)) dis.push('el objetivo esquiva');
      if (!melee && !atk.noCloseDisadvantage) {
        if (all().some(function (o) { return alive(o) && hostile(o, attacker) && !incapacitated(o) && distanceFt(o, attacker) <= 5; })) dis.push('enemigo a 5 pies');
        if (atk.range && d > atk.range[0]) dis.push('alcance largo');
      }
      if (ctx.opportunity && target.traits.escapeHorde) dis.push('escapar de la horda');
      var r = rollD20(rng, adv.length > 0, dis.length > 0);
      var bless = has(attacker, 'bendecido') ? rollDice('1d4', rng).total : 0;
      var sacred = atk.weapon && attacker.effects.armaSagrada ? Math.max(1, attacker.mods.car) : 0;
      var total = r.natural + atk.bonus + bless + sacred;
      var critRange = atk.spell ? 20 : (attacker.critRange || 20);
      var crit = r.natural >= critRange;
      var autoCrit = (has(target, 'paralizado') || has(target, 'inconsciente')) && d <= 5;
      var hit = r.natural !== 1 && (crit || total >= effectiveAC(target));
      if (hit && autoCrit) crit = true;
      if (has(target, 'iluminado')) removeCondition(target, 'iluminado', true);
      return { d20: r, total: total, bonus: atk.bonus, bless: bless, sacred: sacred, crit: hit && crit, hit: hit, adv: adv, dis: dis };
    }

    function weaponDamageParts(attacker, target, atk, crit, ctx) {
      var parts = (atk.damage || []).map(function (d) {
        var r = rollDice(d.dice, rng, { crit: crit });
        return { amount: r.total, type: d.type, magical: !!(atk.magical || d.magical || atk.spell), roll: r, label: atk.name };
      });
      if (atk.weapon) {
        // Marca del cazador
        if (attacker.effects.marca && attacker.effects.marca === target.id) {
          var hm = rollDice('1d6', rng, { crit: crit });
          parts.push({ amount: hm.total, type: (atk.damage[0] || {}).type, magical: true, roll: hm, label: 'marca del cazador' });
        }
        // Asesino de colosos: una vez por turno si el objetivo está herido
        if (attacker.traits.colossusSlayer && target.hp < target.maxHp && ctx.ownTurn && !state.turn.colossus) {
          state.turn.colossus = true;
          var cs = rollDice('1d8', rng, { crit: crit });
          parts.push({ amount: cs.total, type: (atk.damage[0] || {}).type, magical: !!atk.magical, roll: cs, label: 'asesino de colosos' });
        }
        // Ataque furtivo: una vez por turno, con ventaja o con un aliado junto al objetivo
        if (attacker.traits.sneakAttack && (atk.finesse || atk.range) && !(state.turn && state.turn.sneakUsedBy === attacker.id && state.turn.sneakRound === state.round) && ctx.sneakOk) {
          if (state.turn) { state.turn.sneakUsedBy = attacker.id; state.turn.sneakRound = state.round; }
          var sa = rollDice(attacker.traits.sneakAttack, rng, { crit: crit });
          parts.push({ amount: sa.total, type: (atk.damage[0] || {}).type, magical: !!atk.magical, roll: sa, label: 'ataque furtivo' });
        }
      }
      return parts;
    }

    function describeParts(parts) {
      return parts.map(function (p) { return { label: p.label, type: p.type, roll: p.roll }; });
    }

    /**
     * Resuelve un ataque completo: tirada, reacciones del objetivo, daño, efectos al impactar
     * y opciones tras el impacto (castigo divino, golpe aturdidor...).
     */
    function* resolveAttack(attacker, target, atk, ctx) {
      ctx = ctx || {};
      if (!alive(target) && !(target.pc && !target.dead)) return { hit: false };
      var roll = attackRoll(attacker, target, atk, ctx);
      var entry = {
        type: 'roll', kind: 'attack', actor: attacker.id, target: target.id,
        text: attacker.name + ' — ' + atk.name + ' contra ' + target.name + (ctx.opportunity ? ' (ataque de oportunidad)' : ''),
        d20: roll.d20, bonus: roll.bonus, extra: [].concat(roll.bless ? [{ label: 'bendición', value: roll.bless }] : [], roll.sacred ? [{ label: 'arma sagrada', value: roll.sacred }] : []),
        total: roll.total, vs: 'CA ' + effectiveAC(target), reasons: { adv: roll.adv, dis: roll.dis },
        outcome: roll.d20.natural === 1 ? 'falla (1 natural)' : roll.crit ? '¡crítico!' : roll.hit ? 'impacta' : 'falla',
        success: roll.hit
      };
      emit(entry);

      // Reacciones del objetivo al ser impactado (Escudo, Esquiva asombrosa)
      var halve = false;
      if (roll.hit && target.reaction && !incapacitated(target) && target.reactions) {
        var options = [];
        if (target.reactions.indexOf('escudo') !== -1 && (target.resources.slot1 || 0) > 0 && !has(target, 'escudo') && !roll.crit && roll.total < effectiveAC(target) + 5)
          options.push({ id: 'escudo', label: 'Lanzar Escudo (espacio de nivel 1): +5 a la CA, el ataque falla' });
        if (target.reactions.indexOf('escudo') !== -1 && (target.resources.slot1 || 0) > 0 && !has(target, 'escudo') && (roll.crit || roll.total >= effectiveAC(target) + 5))
          options.push({ id: 'escudo', label: 'Lanzar Escudo (espacio de nivel 1): +5 a la CA hasta tu turno (este ataque igual impacta)' });
        if (target.reactions.indexOf('esquivaAsombrosa') !== -1 && lineOfSight(target, attacker))
          options.push({ id: 'esquiva', label: 'Esquiva asombrosa: recibís la mitad del daño' });
        if (options.length) {
          var choice = yield* decide(target, {
            type: 'reaction', title: 'Reacción de ' + target.name,
            text: atk.name + ' de ' + attacker.name + ' te impacta (' + roll.total + ' contra CA ' + effectiveAC(target) + '). ¿Usás tu reacción?',
            options: options.concat([{ id: 'no', label: 'No reaccionar' }])
          }, function () {
            if (options.some(function (o) { return o.id === 'escudo'; }) && !roll.crit && roll.total < effectiveAC(target) + 5) return 'escudo';
            if (options.some(function (o) { return o.id === 'esquiva'; })) return 'esquiva';
            return 'no';
          });
          if (choice === 'escudo') {
            target.reaction = false;
            target.resources.slot1--;
            addCondition(target, { id: 'escudo', ends: 'startOfTurn', of: target.id });
            emit({ type: 'reaction', actor: target.id, text: target.name + ' usa su reacción: Escudo. CA ' + effectiveAC(target) + ' hasta el inicio de su turno.' });
            if (!roll.crit && roll.total < effectiveAC(target)) { roll.hit = false; info('El ataque ya no alcanza: falla.'); }
          } else if (choice === 'esquiva') {
            target.reaction = false;
            halve = true;
            emit({ type: 'reaction', actor: target.id, text: target.name + ' usa su reacción: Esquiva asombrosa. Recibe la mitad del daño.' });
          }
        }
      }
      if (!roll.hit) return { hit: false };

      var sneakOk = !!attacker.traits.sneakAttack && roll.dis.length === 0 && (roll.adv.length > 0 || all().some(function (o) {
        return o !== attacker && alive(o) && !hostile(o, attacker) && !incapacitated(o) && distanceFt(o, target) <= 5;
      }));
      var parts = weaponDamageParts(attacker, target, atk, roll.crit, { ownTurn: ctx.ownTurn !== false && !ctx.opportunity, sneakOk: sneakOk });

      // Opciones tras impactar, antes del daño (castigo, golpe aturdidor, mano abierta)
      var after = afterHitOptions(attacker, target, atk, ctx);
      var chosen = {};
      while (after.length) {
        var pick = yield* decide(attacker, {
          type: 'afterHit', title: attacker.name + ' impacta a ' + target.name,
          text: '¿Querés sumar algo a este impacto?',
          options: after.map(function (o) { return { id: o.id, label: o.label }; }).concat([{ id: 'no', label: 'Nada más' }])
        }, function () {
          var auto = after.find(function (o) { return o.ai && o.ai(roll); });
          return auto ? auto.id : 'no';
        });
        if (pick === 'no') break;
        var opt = after.find(function (o) { return o.id === pick; });
        chosen[pick] = true;
        opt.apply(parts, roll);
        after = afterHitOptions(attacker, target, atk, ctx).filter(function (o) { return !chosen[o.id] && !(o.group && Object.keys(chosen).some(function (k) { return k.indexOf(o.group) === 0; })); });
      }

      emit({ type: 'roll', kind: 'damage', actor: attacker.id, target: target.id,
        text: 'Daño de ' + atk.name + (roll.crit ? ' (crítico: dados dobles)' : ''), parts: describeParts(parts),
        total: parts.reduce(function (a, p) { return a + p.amount; }, 0) });
      var dealt = yield* dealDamage(target, parts, attacker, { crit: roll.crit, halve: halve, lifeDrain: atk.lifeDrain });

      // Efectos al impactar
      if (atk.onHit && alive(target)) {
        var oh = atk.onHit;
        if (oh.grapple && !has(target, 'agarrado') && target.size <= 2) {
          addCondition(target, { id: 'agarrado', by: attacker.id, dc: oh.grapple });
          info(target.name + ' queda agarrado (CD ' + oh.grapple + ' para liberarse).');
        }
        if (oh.prone && !has(target, 'derribado') && target.size <= (oh.maxSize || 2)) {
          if (!savingThrow(target, 'fue', oh.prone, { name: 'derribo' })) { addCondition(target, { id: 'derribado' }); info(target.name + ' cae derribado.'); }
        }
        if (oh.ignite) { addCondition(target, { id: 'ardiendo', dice: oh.ignite }); info(target.name + ' se prende fuego.'); }
        if (oh.condition) {
          if (!oh.save || !savingThrow(target, oh.save.ab, oh.save.dc, { name: atk.name })) {
            addCondition(target, { id: oh.condition, ends: oh.ends || 'endOfTurn', of: oh.ends === 'endOfSourceNextTurn' ? attacker.id : target.id, save: oh.repeatSave, source: attacker.id, roundsLeft: oh.rounds });
            info(target.name + ' queda ' + (CONDITION_NAMES[oh.condition] || oh.condition).toLowerCase() + '.');
          }
        }
        if (oh.illuminate) addCondition(target, { id: 'iluminado', ends: 'endOfTurnAfterNext', of: attacker.id });
      }
      if (attacker.traits.biteHeals && atk.biteHeals && dealt > 0) {
        var nec = parts.filter(function (p) { return p.type === 'necrótico'; }).reduce(function (a, p) { return a + p.amount; }, 0);
        if (nec) {
          heal(attacker, nec, attacker);
          if (alive(target)) { target.maxHp = Math.max(1, target.maxHp - nec); info('El máximo de puntos de golpe de ' + target.name + ' baja a ' + target.maxHp + '.'); }
        }
      }
      // Forma de fuego: tocar o golpear cuerpo a cuerpo a la criatura quema
      if (target.traits.fireForm && isMelee(atk) && distanceFt(attacker, target) <= 5 && alive(attacker)) {
        var ff = rollDice('1d10', rng);
        info(attacker.name + ' se quema al golpear a ' + target.name + '.');
        yield* dealDamage(attacker, [{ amount: ff.total, type: 'fuego', magical: true }], target, {});
      }
      return { hit: true, crit: roll.crit, damage: dealt };
    }

    function afterHitOptions(attacker, target, atk, ctx) {
      var out = [];
      if (!alive(target) && !target.pc) return out;
      if (attacker.traits.divineSmite && atk.weapon && isMelee(atk)) {
        var lvl = [1, 2, 3].find(function (l) { return (attacker.resources['slot' + l] || 0) > 0; });
        if (lvl) out.push({
          id: 'castigo', label: 'Castigo divino (espacio de nivel ' + lvl + '): +' + (lvl + 1) + 'd8 radiante' + (target.creatureType === 'muerto viviente' || target.creatureType === 'infernal' ? ' (+1d8 contra ' + target.creatureType + ')' : ''),
          ai: function (r) { return r.crit || target.hp > 20; },
          apply: function (parts, r) {
            attacker.resources['slot' + lvl]--;
            var n = lvl + 1 + (target.creatureType === 'muerto viviente' || target.creatureType === 'infernal' ? 1 : 0);
            var sm = rollDice(n + 'd8', rng, { crit: r.crit });
            parts.push({ amount: sm.total, type: 'radiante', magical: true, roll: sm, label: 'castigo divino' });
            info(attacker.name + ' canaliza un castigo divino.');
          }
        });
      }
      if (attacker.traits.stunningStrike && isMelee(atk) && (attacker.resources.ki || 0) > 0 && !has(target, 'aturdido')) {
        out.push({
          id: 'aturdidor', label: 'Golpe aturdidor (1 ki): salvación de Constitución CD ' + attacker.traits.stunningStrike + ' o queda aturdido',
          ai: function () { return attacker.resources.ki >= 2; },
          apply: function () {
            attacker.resources.ki--;
            if (!savingThrow(target, 'con', attacker.traits.stunningStrike, { name: 'golpe aturdidor' })) {
              addCondition(target, { id: 'aturdido', ends: 'endOfTurn', of: attacker.id, skipCurrent: true });
              info(target.name + ' queda aturdido hasta el final del próximo turno de ' + attacker.name + '.');
            }
          }
        });
      }
      if (ctx.flurry && attacker.traits.openHand && alive(target)) {
        var dc = attacker.traits.openHand;
        out.push({ id: 'manoAbierta:derribo', group: 'manoAbierta', label: 'Mano abierta: derribar (salvación de Destreza CD ' + dc + ')',
          ai: function () { return !has(target, 'derribado'); },
          apply: function () { if (!savingThrow(target, 'des', dc, { name: 'mano abierta' })) { addCondition(target, { id: 'derribado' }); info(target.name + ' cae derribado.'); } } });
        out.push({ id: 'manoAbierta:empuje', group: 'manoAbierta', label: 'Mano abierta: empujar 15 pies (salvación de Fuerza CD ' + dc + ')',
          apply: function () { if (!savingThrow(target, 'fue', dc, { name: 'mano abierta' })) push(attacker, target, 15); } });
        out.push({ id: 'manoAbierta:reaccion', group: 'manoAbierta', label: 'Mano abierta: sin reacciones hasta el final de tu turno',
          apply: function () { target.reaction = false; addCondition(target, { id: 'sinReaccion', ends: 'endOfTurn', of: attacker.id }); info(target.name + ' no puede usar reacciones este turno.'); } });
      }
      return out;
    }

    /** Empuje: movimiento forzado, no provoca ataques de oportunidad. */
    function push(from, target, feet) {
      var steps = feet / 5;
      for (var i = 0; i < steps; i++) {
        var a = cells(from)[0], b = target.pos;
        var dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y);
        if (!dx && !dy) dx = 1;
        if (!canStand(target, b.x + dx, b.y + dy)) break;
        target.pos = { x: b.x + dx, y: b.y + dy };
      }
      info(target.name + ' es empujado (movimiento forzado: no provoca ataques de oportunidad).');
      checkGrappleRange(target);
    }

    function checkGrappleRange(c) {
      all().forEach(function (o) {
        o.conditions.filter(function (x) { return x.id === 'agarrado'; }).forEach(function (g) {
          var by = get(g.by);
          if (!by || !alive(by) || incapacitated(by) || distanceFt(by, o) > (by.reach || 5)) removeCondition(o, 'agarrado');
        });
      });
    }

    /**
     * Una decisión: si la toma una persona, el motor se pausa en state.pending.
     */
    function* decide(who, prompt, aiChoice) {
      if (who.controller === 'human') {
        prompt.who = who.id;
        var answer = yield { prompt: prompt };
        return answer;
      }
      return aiChoice();
    }

    // ── Ataque de oportunidad ──
    function oaAttack(c) {
      var melee = c.attacks.filter(function (a) { return isMelee(a); });
      if (!melee.length) return null;
      return melee.slice().sort(function (a, b) { return avgDamage(b) - avgDamage(a); })[0];
    }
    function avgDamage(a) { return (a.damage || []).reduce(function (s, d) { return s + averageDice(d.dice); }, 0); }

    /** ¿Quién puede atacar de oportunidad si `mover` pasa de `from` a `to`? Solo al SALIR del alcance. */
    function opportunityReactors(mover, from, to) {
      if (has(mover, 'destrabado')) return [];
      return all().filter(function (r) {
        if (!alive(r) || !hostile(r, mover) || !r.reaction || incapacitated(r)) return false;
        if (!oaAttack(r)) return false;
        var reach = r.reach || 5;
        return distanceFt(r, mover, null, from) <= reach && distanceFt(r, mover, null, to) > reach;
      });
    }

    function* walk(c, path) {
      for (var i = 0; i < path.length; i++) {
        var step = path[i];
        var from = { x: c.pos.x, y: c.pos.y };
        var reactors = opportunityReactors(c, from, step);
        for (var j = 0; j < reactors.length; j++) {
          var r = reactors[j];
          if (!r.reaction || !alive(c) || incapacitated(r)) continue;
          var weapon = oaAttack(r);
          var use = yield* decide(r, {
            type: 'reaction', title: 'Reacción de ' + r.name,
            text: c.name + ' sale de tu alcance. ¿Usás tu reacción para un ataque de oportunidad (' + weapon.name + ')? Solo tenés una reacción por ronda.',
            options: [{ id: 'si', label: 'Atacar de oportunidad' }, { id: 'no', label: 'Dejarlo ir' }]
          }, function () { return 'si'; });
          if (use === 'si') {
            r.reaction = false;
            emit({ type: 'reaction', actor: r.id, text: r.name + ' usa su reacción: ataque de oportunidad contra ' + c.name + '.' });
            yield* resolveAttack(r, c, weapon, { opportunity: true, ownTurn: false });
          }
          if (!alive(c) || state.over) return;
        }
        if (has(c, 'agarrado') || speedOf(c) === 0) return;
        var cost = stepCost(c, step.x, step.y);
        state.turn.movement -= cost;
        c.pos = { x: step.x, y: step.y };
        checkGrappleRange(c);
        yield* auraOnEnter(c);
        if (!alive(c) || state.over) return;
      }
    }

    // ── Auras (Espíritus guardianes) ──
    function auras() {
      return all().filter(function (o) { return alive(o) && o.effects.aura; });
    }
    function* auraOnEnter(c) {
      var list = auras();
      for (var i = 0; i < list.length; i++) {
        var src = list[i], au = src.effects.aura;
        if (!hostile(src, c) || distanceFt(src, c) > au.radius) continue;
        state.turn.auraHit = state.turn.auraHit || {};
        if (state.turn.auraHit[src.id + '>' + c.id]) continue;
        state.turn.auraHit[src.id + '>' + c.id] = true;
        yield* auraDamage(src, c);
      }
    }
    function* auraDamage(src, c) {
      var au = src.effects.aura;
      info(c.name + ' está dentro de ' + au.name + ' de ' + src.name + '.');
      var ok = savingThrow(c, au.save.ab, au.save.dc, { name: au.name, magic: true });
      var r = rollDice(au.damage.dice, rng);
      emit({ type: 'roll', kind: 'damage', actor: src.id, target: c.id, text: 'Daño de ' + au.name, parts: [{ label: au.name, type: au.damage.type, roll: r }], total: r.total });
      yield* dealDamage(c, [{ amount: r.total, type: au.damage.type, magical: true }], src, { halve: ok });
    }

    // ── Acciones ──
    function findAction(c, id) {
      return c.actions.find(function (a) { return a.id === id; }) || STANDARD[id] && Object.assign({ id: id }, STANDARD[id]);
    }
    var STANDARD = {
      atacar: { name: 'Atacar', cost: 'action', kind: 'attack' },
      correr: { name: 'Correr', cost: 'action', kind: 'dash', desc: 'Duplica tu movimiento este turno.' },
      destrabarse: { name: 'Destrabarse', cost: 'action', kind: 'disengage', desc: 'Tu movimiento no provoca ataques de oportunidad este turno.' },
      esquivar: { name: 'Esquivar', cost: 'action', kind: 'dodge', desc: 'Hasta tu próximo turno, los ataques contra vos tienen desventaja y tenés ventaja en salvaciones de Destreza.' },
      liberarse: { name: 'Liberarse', cost: 'action', kind: 'escape', desc: 'Prueba de Atletismo o Acrobacias contra la CD del agarre.' },
      apagarse: { name: 'Apagar las llamas', cost: 'action', kind: 'douse', desc: 'Dejás de arder.' }
    };

    function actionCostAvailable(c, cost) {
      var t = state.turn;
      if (cost === 'action') return t.action > 0;
      if (cost === 'bonus') return t.bonus > 0;
      if (cost === 'free') return true;
      return false;
    }

    /** Lista de opciones para la interfaz y la IA, con motivo si no se pueden usar. */
    function options(id) {
      var c = get(id), t = state.turn, out = [];
      if (!t || t.actorId !== id) return out;
      function push2(a, reason) { out.push({ action: a, enabled: !reason, reason: reason || '' }); }
      var busy = incapacitated(c) ? 'Estás incapacitado' : null;
      // Atacar (con presupuesto de ataques: Ataque extra / multiataque)
      c.attacks.forEach(function (atk) {
        var reason = busy;
        if (!reason) {
          if (t.attackBudget && t.attackBudget.length) { if (!matchSlot(t.attackBudget, atk.id)) reason = 'No te quedan ataques de este tipo'; }
          else if (t.action <= 0) reason = 'Ya usaste tu acción';
        }
        push2({ id: 'atacar:' + atk.id, group: 'atacar', name: atk.name, cost: 'action', kind: 'attack', attack: atk, target: 'enemy',
          desc: (atk.range ? 'A distancia ' + atk.range[0] + '/' + atk.range[1] + ' pies' : 'Cuerpo a cuerpo, alcance ' + (atk.reach || 5) + ' pies') + ' · ' + signed(atk.bonus) + ' al ataque · ' + atk.damage.map(function (d) { return d.dice + ' ' + d.type; }).join(' + ') }, reason);
      });
      ['correr', 'destrabarse', 'esquivar'].forEach(function (s) {
        push2(Object.assign({ id: s, group: 'basicas' }, STANDARD[s]), busy || (t.action <= 0 ? 'Ya usaste tu acción' : null));
      });
      if (has(c, 'agarrado')) push2(Object.assign({ id: 'liberarse', group: 'basicas' }, STANDARD.liberarse), t.action <= 0 ? 'Ya usaste tu acción' : null);
      if (has(c, 'ardiendo')) push2(Object.assign({ id: 'apagarse', group: 'basicas' }, STANDARD.apagarse), t.action <= 0 ? 'Ya usaste tu acción' : null);
      c.actions.forEach(function (a) {
        var reason = busy || (!actionCostAvailable(c, a.cost) ? (a.cost === 'bonus' ? 'Ya usaste tu acción adicional' : 'Ya usaste tu acción') : null);
        if (!reason && a.resource && (c.resources[a.resource] || 0) < (a.amount || 1)) reason = 'Sin ' + (a.resourceName || 'usos');
        if (!reason && a.recharge && c.recharge[a.id] === false) reason = 'Recargando (' + a.recharge + '–6)';
        if (!reason && a.requires === 'attackAction' && !t.tookAttack) reason = 'Primero usá la acción de Atacar';
        if (!reason && a.requiresEffect && !c.effects[a.requiresEffect]) reason = 'Requiere ' + a.requiresName;
        if (!reason && a.requiresMarkMove && !(c.effects.marca && get(c.effects.marca) && !alive(get(c.effects.marca)))) reason = 'Solo si tu objetivo marcado cayó';
        if (!reason && a.whenBelowHalf && c.hp > c.maxHp / 2) reason = 'Solo con la mitad de tus PG o menos';
        if (!reason && a.oncePerTurn && t.used[a.id]) reason = 'Ya lo usaste este turno';
        if (!reason && a.kind === 'surge' && t.surged) reason = 'Ya lo usaste este turno';
        push2(Object.assign({ group: a.cost === 'bonus' ? 'adicional' : 'rasgos' }, a), reason);
      });
      return out;
    }

    function matchSlot(budget, atkId) {
      var best = -1;
      budget.forEach(function (slot, i) {
        if (slot === '*' || slot.indexOf(atkId) !== -1) {
          var size = slot === '*' ? 99 : slot.length;
          if (best === -1 || size < (budget[best] === '*' ? 99 : budget[best].length)) best = i;
        }
      });
      return best === -1 ? null : { index: best };
    }

    function validTarget(c, a, target) {
      if (!target || target.removed) return 'Elegí un objetivo';
      var wantsAlly = a.target === 'ally' || a.target === 'self';
      if (a.target === 'self' && target !== c) return 'Solo sobre vos';
      if (wantsAlly && hostile(c, target)) return 'Tiene que ser un aliado';
      if (!wantsAlly && !hostile(c, target)) return 'Tiene que ser un enemigo';
      if (target.dead) return 'Está muerto';
      if (!wantsAlly && target.hp <= 0 && !target.pc) return 'Ya cayó';
      var atk = a.attack || a;
      var d = distanceFt(c, target);
      var range = atk.range ? atk.range[1] : (atk.rangeFt != null ? atk.rangeFt : (atk.reach || 5));
      if (d > range) return 'Fuera de alcance (' + d + ' pies; alcance ' + range + ')';
      if (target !== c && !lineOfSight(c, target)) return 'Sin línea de visión';
      if (atk.requiresGrappled && !(target.conditions.some(function (x) { return x.id === 'agarrado' && x.by === c.id; }) || incapacitated(target)))
        return 'Solo contra una criatura que tengas agarrada o incapacitada';
      return null;
    }

    function begin(id, label) {
      if (state.over) throw new Error('El combate terminó');
      if (state.pending) throw new Error('Hay una decisión pendiente');
      if (!state.turn || state.turn.actorId !== id) throw new Error('No es el turno de ' + (get(id) ? get(id).name : id));
      return get(id);
    }

    function run(gen) {
      var r = gen.next();
      return step(gen, r);
    }
    function step(gen, r) {
      while (!r.done) {
        if (r.value && r.value.prompt) {
          state.pending = Object.assign({}, r.value.prompt, { _gen: gen });
          emit({ type: 'pending', text: r.value.prompt.title });
          return { pending: true };
        }
        r = gen.next();
      }
      return { ok: true, value: r.value };
    }

    /** Responder a la decisión pendiente. */
    function answer(choiceId) {
      var p = state.pending;
      if (!p) throw new Error('No hay ninguna decisión pendiente');
      if (!p.options.some(function (o) { return o.id === choiceId; })) throw new Error('Opción inválida');
      state.pending = null;
      var res = step(p._gen, p._gen.next(choiceId));
      emit({ type: 'update' });
      return res;
    }

    /** Mover a una casilla, paso a paso (los ataques de oportunidad se resuelven en el camino). */
    function moveTo(id, x, y) {
      var c = begin(id);
      if (speedOf(c) === 0) return { error: 'No podés moverte (velocidad 0)' };
      var p = pathTo(c, x, y, state.turn.movement);
      if (!p) return { error: 'No llegás a esa casilla' };
      var res = run(walk(c, p.path));
      emit({ type: 'update' });
      return res;
    }

    function standUp(id) {
      var c = begin(id);
      if (!has(c, 'derribado')) return { error: 'No estás derribado' };
      var cost = Math.ceil(c.speed / 2);
      if (state.turn.movement < cost) return { error: 'Necesitás ' + cost + ' pies de movimiento para levantarte' };
      state.turn.movement -= cost;
      removeCondition(c, 'derribado', true);
      info(c.name + ' se levanta (' + cost + ' pies de movimiento).');
      emit({ type: 'update' });
      return { ok: true };
    }

    /** Usar una acción. opts: { targetId, point:{x,y} } */
    function act(id, actionId, opts) {
      var c = begin(id);
      opts = opts || {};
      var opt = options(id).find(function (o) { return o.action.id === actionId; });
      if (!opt) return { error: 'Acción desconocida' };
      if (!opt.enabled) return { error: opt.reason };
      var a = opt.action;
      var target = opts.targetId ? get(opts.targetId) : null;
      if (a.target === 'self') target = c;
      if (a.kind === 'attack' || (a.target && a.target !== 'none' && a.target !== 'point' && a.target !== 'auto')) {
        var bad = validTarget(c, a, target);
        if (bad) return { error: bad };
      }
      if (a.target === 'point') {
        if (!opts.point) return { error: 'Elegí una casilla' };
        var dPt = distToPointFt(c, opts.point);
        if (a.rangeFt != null && dPt > a.rangeFt) return { error: 'Fuera de alcance (' + dPt + ' pies; alcance ' + a.rangeFt + ')' };
        if (a.kind === 'teleport' && !canStand(c, opts.point.x, opts.point.y)) return { error: 'La casilla está ocupada' };
        if (a.kind !== 'teleport' && !lineClear(cells(c)[0].x, cells(c)[0].y, opts.point.x, opts.point.y)) return { error: 'Sin línea de visión' };
      }
      var res = run(perform(c, a, target, opts));
      emit({ type: 'update' });
      return res;
    }

    function pay(c, a) {
      var t = state.turn;
      if (a.cost === 'action') t.action--;
      else if (a.cost === 'bonus') t.bonus--;
      if (a.resource && !a.pool) c.resources[a.resource] -= (a.amount || 1);
      if (a.recharge) c.recharge[a.id] = false;
      if (a.oncePerTurn) t.used[a.id] = true;
    }

    function* perform(c, a, target, opts) {
      var t = state.turn;
      if (a.kind === 'attack' && a.attack) {
        if (!t.attackBudget || !t.attackBudget.length) {
          t.action--;
          t.tookAttack = true;
          t.attackBudget = c.multiattack ? clone(c.multiattack) : Array.apply(null, Array(c.attacksPerAction)).map(function () { return '*'; });
          info(c.name + ' usa la acción de Atacar' + (t.attackBudget.length > 1 ? ' (' + t.attackBudget.length + ' ataques)' : '') + '.');
        }
        var slot = matchSlot(t.attackBudget, a.attack.id);
        t.attackBudget.splice(slot.index, 1);
        yield* resolveAttack(c, target, a.attack, { ownTurn: true });
        return;
      }
      pay(c, a);
      var label = a.name;
      if (a.kind !== 'surge' && a.kind !== 'dash' && a.kind !== 'disengage' && a.kind !== 'dodge')
        emit({ type: 'action', actor: c.id, text: c.name + ' usa ' + label + (a.cost === 'bonus' ? ' (acción adicional)' : '') + (target && target !== c ? ' sobre ' + target.name : '') + '.' });
      if (a.concentration) startConcentration(c, a.name, function () { endEffect(c, a); });
      switch (a.kind) {
        case 'dash': t.movement += c.speed; info(c.name + ' corre: +' + c.speed + ' pies de movimiento.'); break;
        case 'disengage': addCondition(c, { id: 'destrabado', ends: 'endOfTurn', of: c.id }); info(c.name + ' se destraba: su movimiento no provoca ataques de oportunidad este turno.'); break;
        case 'dodge': addCondition(c, { id: 'esquivando', ends: 'startOfTurn', of: c.id }); info(c.name + ' se pone a la defensiva (Esquivar).'); break;
        case 'dashAndDisengage': break;
        case 'surge': t.action++; t.surged = true; info(c.name + ' usa ' + a.name + ': gana una acción más este turno.'); break;
        case 'escape': {
          var g = c.conditions.find(function (x) { return x.id === 'agarrado'; });
          var sk = Math.max(c.skills.atletismo != null ? c.skills.atletismo : c.mods.fue, c.skills.acrobacias != null ? c.skills.acrobacias : c.mods.des);
          var r = rollD20(rng, false, false), total = r.natural + sk;
          var ok = total >= g.dc;
          emit({ type: 'roll', kind: 'check', actor: c.id, text: c.name + ' — liberarse del agarre CD ' + g.dc, d20: r, bonus: sk, total: total, outcome: ok ? 'se libera' : 'sigue agarrado', success: ok });
          if (ok) removeCondition(c, 'agarrado');
          break;
        }
        case 'douse': removeCondition(c, 'ardiendo'); break;
        case 'spellAttack': case 'multiAttackSpell': {
          var n = a.count || 1;
          for (var i = 0; i < n && alive(target) ; i++) yield* resolveAttack(c, target, Object.assign({ name: a.name, spell: true, magical: true }, a.attack), { ownTurn: true, flurry: a.flurry });
          if (a.grants) { c.effects[a.grants.effect] = a.grants.rounds; }
          break;
        }
        case 'weaponBonus': {
          var w = c.attacks.find(function (x) { return x.id === a.weapon; });
          var m = a.count || 1;
          for (var k = 0; k < m; k++) {
            if (!alive(target) && !(target.pc && !target.dead)) break;
            yield* resolveAttack(c, target, w, { ownTurn: true, flurry: a.flurry });
          }
          break;
        }
        case 'autoHit': {
          var parts = [], rr;
          for (var j = 0; j < (a.count || 1); j++) { rr = rollDice(a.damage.dice, rng); parts.push({ amount: rr.total, type: a.damage.type, magical: true, roll: rr, label: a.name + ' ' + (j + 1) }); }
          emit({ type: 'roll', kind: 'damage', actor: c.id, target: target.id, text: 'Daño de ' + a.name + ' (impacta siempre)', parts: describeParts(parts), total: parts.reduce(function (s, p) { return s + p.amount; }, 0) });
          yield* dealDamage(target, parts, c, {});
          break;
        }
        case 'save': {
          var victims;
          if (a.area) {
            var center = a.area.self ? cells(c)[0] : opts.point;
            victims = all().filter(function (o) {
              return alive(o) && o !== c && distToPointFt(o, center) <= a.area.radius;
            });
            var spared = victims.filter(function (o) { return !hostile(o, c); });
            if (!a.area.friendlyFire || a.sculpt) {
              if (a.sculpt && spared.length) info(c.name + ' esculpe el conjuro: ' + spared.map(function (o) { return o.name; }).join(', ') + ' no ' + (spared.length > 1 ? 'reciben' : 'recibe') + ' daño.');
              victims = victims.filter(function (o) { return hostile(o, c); });
            }
          } else victims = [target];
          if (!victims.length) info('No hay nadie en el área.');
          var dmgRoll = a.damage ? rollDice(a.damage.dice, rng) : null;
          if (dmgRoll) emit({ type: 'roll', kind: 'damage', actor: c.id, text: 'Daño de ' + a.name, parts: [{ label: a.name, type: a.damage.type, roll: dmgRoll }], total: dmgRoll.total });
          for (var v = 0; v < victims.length; v++) {
            var vic = victims[v];
            var saved = savingThrow(vic, a.save.ab, a.save.dc, { name: a.name, magic: !!a.spell });
            if (a.damage) {
              var amount = dmgRoll.total;
              var halveIt = false, zero = false;
              if (saved) { if (a.half) halveIt = true; else zero = true; }
              if (a.save.ab === 'des' && vic.traits.evasion) { if (saved) zero = true; else halveIt = true; }
              if (!zero) yield* dealDamage(vic, [{ amount: amount, type: a.damage.type, magical: true }], c, { halve: halveIt });
              else info(vic.name + ' evita el daño.');
            }
            if (!saved && a.condition && alive(vic)) {
              addCondition(vic, { id: a.condition, ends: a.ends || 'endOfTurn', of: a.ends === 'endOfSourceNextTurn' ? c.id : vic.id, save: a.repeatSave });
              info(vic.name + ' queda ' + (CONDITION_NAMES[a.condition] || a.condition).toLowerCase() + '.');
            }
            if (state.over) break;
          }
          break;
        }
        case 'heal': {
          var who = target || c;
          var amt;
          if (a.pool) {
            amt = Math.min(c.resources[a.pool], who.maxHp - who.hp);
            if (amt <= 0) { info(who.name + ' ya está al máximo.'); break; }
            c.resources[a.pool] -= amt;
            info('Gasta ' + amt + ' de su reserva (quedan ' + c.resources[a.pool] + ').');
          } else if (a.fixed) {
            amt = Math.min(a.fixed, Math.max(0, Math.floor(who.maxHp / 2) - who.hp));
            if (a.fixedUncapped) amt = a.fixed;
          } else {
            var hr = rollDice(a.heal, rng);
            emit({ type: 'roll', kind: 'heal', actor: c.id, target: who.id, text: 'Curación de ' + a.name, parts: [{ label: a.name, type: 'curación', roll: hr }], total: hr.total });
            amt = hr.total;
          }
          heal(who, amt, c);
          break;
        }
        case 'buff': {
          var targets = [c];
          if (a.alliesUpTo) {
            targets = all().filter(function (o) { return alive(o) && !hostile(o, c) && distanceFt(o, c) <= (a.rangeFt || 30); })
              .sort(function (x, y) { return (x === c ? -1 : 0) - (y === c ? -1 : 0); }).slice(0, a.alliesUpTo);
          }
          targets.forEach(function (o) {
            if (a.condition) addCondition(o, { id: a.condition, source: c.id, ends: a.ends, of: c.id });
            if (a.effect) o.effects[a.effect] = a.effectValue == null ? true : a.effectValue;
          });
          info(a.text || (targets.map(function (o) { return o.name; }).join(', ') + ': ' + a.name + '.'));
          if (a.alsoDash) { t.movement += c.speed; }
          if (a.alsoDisengage) addCondition(c, { id: 'destrabado', ends: 'endOfTurn', of: c.id });
          if (a.alsoDodge) addCondition(c, { id: 'esquivando', ends: 'startOfTurn', of: c.id });
          break;
        }
        case 'mark': {
          c.effects.marca = target.id;
          info(target.name + ' queda marcado por ' + c.name + ' (+1d6 a sus impactos con arma).');
          break;
        }
        case 'aura': {
          c.effects.aura = { name: a.name, radius: a.radius, save: a.save, damage: a.damage };
          info('Espíritus protectores rodean a ' + c.name + ' (' + a.radius + ' pies).');
          break;
        }
        case 'teleport': {
          c.pos = { x: opts.point.x, y: opts.point.y };
          info(c.name + ' se teletransporta. Teletransportarse no provoca ataques de oportunidad.');
          checkGrappleRange(c);
          yield* auraOnEnter(c);
          break;
        }
        case 'summon': summon(c, a.summon); break;
        case 'multiattackAction': {
          // Multiataque de criaturas: igual que Atacar
          break;
        }
      }
      if (a.selfDamage) yield* dealDamage(c, [{ amount: a.selfDamage, type: 'necrótico', magical: true }], c, {});
      checkOver();
    }

    function endEffect(c, a) {
      if (a.kind === 'aura') delete c.effects.aura;
      if (a.kind === 'mark') delete c.effects.marca;
      if (a.effect) all().forEach(function (o) { delete o.effects[a.effect]; });
      if (a.condition) all().forEach(function (o) { o.conditions = o.conditions.filter(function (x) { return !(x.id === a.condition && x.source === c.id); }); });
    }

    function summon(c, s) {
      var made = [];
      for (var i = 0; i < s.count; i++) {
        var spot = freeSpotNear(c, s.template.size || 1);
        if (!spot) break;
        var d = clone(s.template);
        d.id = c.id + '-inv' + (++uid);
        d.name = s.template.name + (s.count > 1 ? ' ' + (i + 1) : '');
        d.side = c.side;
        d.controller = c.controller;
        d.pos = spot;
        var n = addCombatant(d);
        n.initiative = c.initiative;
        var idx = state.order.indexOf(c.id);
        state.order.splice(idx + 1 + i, 0, n.id);
        made.push(n);
      }
      info(c.name + ' invoca: ' + made.map(function (m) { return m.name; }).join(', ') + '. Actúan justo después de ' + c.name + ' en la iniciativa.');
    }
    function freeSpotNear(c, size) {
      var best = null, bd = Infinity;
      for (var x = 0; x < map.w; x++) for (var y = 0; y < map.h; y++) {
        var probe = { size: size, pos: { x: x, y: y }, id: '__probe' };
        var ok = cells(probe).every(function (p) { return inBounds(p.x, p.y) && !blocked.has(key(p.x, p.y)) && !occupant(p.x, p.y); });
        if (!ok) continue;
        var d = distanceFt(c, probe, null, { x: x, y: y });
        if (d >= 5 && d < bd) { bd = d; best = { x: x, y: y }; }
      }
      return best;
    }

    // ── Turnos ──
    function rollInitiative() {
      var list = all().filter(function (c) { return onField(c); });
      list.forEach(function (c) {
        var r = rollD20(rng, !!c.traits.initiativeAdvantage, false);
        c.initiative = r.natural + c.initBonus;
        c._tiebreak = rng();
        emit({ type: 'roll', kind: 'initiative', actor: c.id, text: c.name + ' — iniciativa', d20: r, bonus: c.initBonus, total: c.initiative, outcome: '' });
      });
      list.sort(function (a, b) {
        return b.initiative - a.initiative || b.mods.des - a.mods.des || b._tiebreak - a._tiebreak;
      });
      state.order = list.map(function (c) { return c.id; });
    }

    function start() {
      if (state.started) return;
      state.started = true;
      rollInitiative();
      emit({ type: 'info', text: 'Orden de iniciativa: ' + state.order.map(function (id) { return get(id).name + ' (' + get(id).initiative + ')'; }).join(', ') + '.' });
      state.round = 1;
      emit({ type: 'round', text: 'Ronda 1' });
      state.turnIndex = -1;
      advance();
    }

    function advance() {
      if (state.over) return;
      for (var guard = 0; guard < 200; guard++) {
        state.turnIndex++;
        if (state.turnIndex >= state.order.length) {
          state.turnIndex = 0;
          state.round++;
          state.order = state.order.filter(function (id) { var c = get(id); return !c.dead || c.pc; });
          emit({ type: 'round', text: 'Ronda ' + state.round });
        }
        var c = get(state.order[state.turnIndex]);
        if (!c || c.dead || c.removed) continue;
        beginTurn(c);
        if (state.over) return;
        if (c.hp <= 0 || !canAct(c)) { var skip = c.hp <= 0 ? null : 'no puede actuar'; if (skip) info(c.name + ' ' + skip + ' este turno.'); endTurnInternal(c); continue; }
        return;
      }
    }

    function canAct(c) { return !incapacitated(c); }

    function beginTurn(c) {
      state.turn = { actorId: c.id, action: 1, bonus: 1, movement: speedOf(c), attackBudget: null, tookAttack: false, used: {}, surged: false };
      c.reaction = true; // una reacción por ronda: se recupera al empezar su turno
      // Condiciones que terminan al inicio del turno de esta criatura
      all().forEach(function (o) {
        o.conditions.filter(function (x) { return x.ends === 'startOfTurn' && x.of === c.id; }).forEach(function (x) { removeCondition(o, x.id); });
      });
      emit({ type: 'turn', actor: c.id, text: 'Turno de ' + c.name + '.' });
      // Salvaciones contra la muerte
      if (c.pc && c.hp <= 0 && !c.dead) {
        if (has(c, 'estable')) { info(c.name + ' está estable, inconsciente.'); return; }
        var r = rollD20(rng, false, false);
        var res;
        if (r.natural === 20) { res = 'recupera 1 PG'; heal(c, 1, c); state.turn.movement = speedOf(c); }
        else if (r.natural === 1) { c.deathSaves.fail += 2; res = 'dos fallos'; }
        else if (r.natural >= 10) { c.deathSaves.ok++; res = 'éxito'; }
        else { c.deathSaves.fail++; res = 'fallo'; }
        emit({ type: 'roll', kind: 'death', actor: c.id, text: c.name + ' — salvación contra la muerte', d20: r, bonus: 0, total: r.natural, outcome: res + ' (' + c.deathSaves.ok + ' éxitos, ' + c.deathSaves.fail + ' fallos)' });
        if (c.deathSaves.fail >= 3) die(c, 'tres fallos');
        else if (c.deathSaves.ok >= 3) { addCondition(c, { id: 'estable' }); info(c.name + ' se estabiliza.'); }
        return;
      }
      // Recargas
      c.actions.forEach(function (a) {
        if (a.recharge && c.recharge[a.id] === false) {
          var rr = 1 + Math.floor(rng() * 6);
          var ok = rr >= a.recharge;
          emit({ type: 'roll', kind: 'recharge', actor: c.id, text: c.name + ' — recarga de ' + a.name + ' (' + a.recharge + '–6)', d6: rr, outcome: ok ? 'lista' : 'todavía no' });
          if (ok) c.recharge[a.id] = true;
        }
      });
      // Regeneración
      if (c.traits.regeneration && alive(c)) {
        if (c.effects.noRegen) { info(c.name + ' no se regenera este turno (daño radiante).'); }
        else if (c.hp < c.maxHp) { info(c.name + ' se regenera.'); heal(c, c.traits.regeneration, c); }
      }
      delete c.effects.noRegen;
      // Arder
      if (has(c, 'ardiendo')) {
        var b = rollDice('1d10', rng);
        info(c.name + ' arde.');
        run((function* () { yield* dealDamage(c, [{ amount: b.total, type: 'fuego', magical: true }], null, {}); })());
      }
      // Auras al empezar el turno dentro
      auras().forEach(function (src) {
        if (hostile(src, c) && alive(c) && distanceFt(src, c) <= src.effects.aura.radius) {
          state.turn.auraHit = state.turn.auraHit || {};
          state.turn.auraHit[src.id + '>' + c.id] = true;
          run(auraDamage(src, c));
        }
      });
      // Duración de efectos con rondas
      Object.keys(c.effects).forEach(function (k) {
        if (typeof c.effects[k] === 'number' && k !== 'marca') { c.effects[k]--; if (c.effects[k] <= 0) delete c.effects[k]; }
      });
    }

    function endTurnInternal(c) {
      // Salvaciones repetidas al final del turno
      c.conditions.filter(function (x) { return x.save; }).forEach(function (x) {
        if (savingThrow(c, x.save.ab, x.save.dc, { name: CONDITION_NAMES[x.id] || x.id })) removeCondition(c, x.id);
      });
      all().forEach(function (o) {
        o.conditions.filter(function (x) { return x.ends === 'endOfTurn' && x.of === c.id; }).forEach(function (x) {
          if (x.skipCurrent) { x.skipCurrent = false; return; }
          removeCondition(o, x.id);
        });
        o.conditions.filter(function (x) { return x.ends === 'endOfTurnAfterNext' && x.of === c.id; }).forEach(function (x) { x.ends = 'endOfTurn'; });
      });
    }

    function endTurn(id) {
      var c = begin(id);
      emit({ type: 'endTurn', actor: c.id, text: c.name + ' termina su turno.' });
      endTurnInternal(c);
      advance();
      emit({ type: 'update' });
      return { ok: true };
    }

    (config.combatants || []).forEach(addCombatant);

    function current() { return state.turn ? get(state.turn.actorId) : null; }

    return {
      state: state, map: map, blocked: blocked, difficult: difficult,
      on: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; },
      start: start, current: current, get: get, all: all,
      moveTo: moveTo, standUp: standUp, act: act, endTurn: endTurn, answer: answer, options: options,
      reachable: function (id) { var c = get(id); return reachable(c, state.turn && state.turn.actorId === id ? state.turn.movement : c.speed).cells; },
      pathTo: function (id, x, y, budget) { return pathTo(get(id), x, y, budget); },
      distance: function (a, b) { return distanceFt(get(a), get(b)); },
      distToPoint: function (id, pt) { return distToPointFt(get(id), pt); },
      lineOfSight: function (a, b) { return lineOfSight(get(a), get(b)); },
      lineClear: lineClear,
      validTarget: function (id, action, targetId) { return validTarget(get(id), action, get(targetId)); },
      opportunityThreats: function (id, to) { var c = get(id); return opportunityReactors(c, c.pos, to).map(function (r) { return r.id; }); },
      /** Quiénes podrían atacar de oportunidad si `id` camina hasta (x, y) por el camino más corto. */
      provokesAlong: function (id, x, y) {
        var c = get(id), p = pathTo(c, x, y, state.turn && state.turn.actorId === id ? state.turn.movement : c.speed);
        if (!p) return [];
        var seen = {}, prev = c.pos;
        p.path.forEach(function (step) {
          opportunityReactors(c, prev, step).forEach(function (r) { seen[r.id] = true; });
          prev = step;
        });
        return Object.keys(seen);
      },
      has: function (id, cond) { return has(get(id), cond); },
      incapacitated: function (id) { return incapacitated(get(id)); },
      alive: function (id) { return alive(get(id)); },
      effectiveAC: function (id) { return effectiveAC(get(id)); },
      cells: function (id) { return cells(get(id)); },
      canStand: function (id, x, y) { return canStand(get(id), x, y); },
      addCombatant: addCombatant,
      rng: rng
    };
  }

  return {
    createCombat: createCombat, rollDice: rollDice, rollD20: rollD20, parseDice: parseDice,
    averageDice: averageDice, mulberry32: mulberry32, mod: mod, ABILITY_NAMES: ABILITY_NAMES,
    CONDITION_NAMES: CONDITION_NAMES
  };
}));
