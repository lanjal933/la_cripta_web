/**
 * IA de las cámaras de combate. Usa solo la API pública del motor (mover, actuar, terminar turno),
 * con las mismas reglas que una persona: no hace trampa.
 *
 * step(game) hace UNA cosa (moverse, una acción...) para que la interfaz pueda mostrarla con pausa.
 * Devuelve 'acted', 'wait' (hay una decisión humana pendiente) o 'ended'.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.CriptaCombatAI = factory(root.CriptaCombat);
}(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';

  function avg(dmg) { return (dmg || []).reduce(function (s, d) { return s + C.averageDice(d.dice); }, 0); }
  function hitChance(bonus, ac) { return Math.min(0.95, Math.max(0.05, (21 - (ac - bonus)) / 20)); }

  function enemiesOf(g, me) { return g.all().filter(function (o) { return o.side !== me.side && g.alive(o.id) && !o.removed; }); }
  function alliesOf(g, me) { return g.all().filter(function (o) { return o.side === me.side && !o.dead && !o.removed; }); }

  /** Valor esperado de usar una opción contra un objetivo (o un punto). */
  function score(g, me, opt, target) {
    var a = opt.action;
    if (a.kind === 'attack' && a.attack) {
      if (target.hp <= 0) return 0.1; // no se ensaña con un caído si hay otro de pie
      var s = hitChance(a.attack.bonus, g.effectiveAC(target.id)) * avg(a.attack.damage);
      if (target.hp <= avg(a.attack.damage)) s += 4; // rematar
      return s;
    }
    if (a.kind === 'spellAttack') return hitChance(a.attack.bonus, g.effectiveAC(target.id)) * avg(a.attack.damage) * (a.count || 1) + (a.ai && a.ai.bonus || 0);
    if (a.kind === 'autoHit') return C.averageDice(a.damage.dice) * (a.count || 1);
    if (a.kind === 'weaponBonus') {
      var w = me.attacks.find(function (x) { return x.id === a.weapon; });
      return w ? hitChance(w.bonus, g.effectiveAC(target.id)) * avg(w.damage) * (a.count || 1) : 0;
    }
    if (a.kind === 'save' && a.damage) {
      var per = C.averageDice(a.damage.dice) * (a.half ? 0.75 : 0.5);
      return per * (target && target._count ? target._count : 1) + (a.ai && a.ai.bonus || 0);
    }
    if (a.kind === 'heal') {
      var missing = target.maxHp - target.hp;
      if (target.hp <= 0 && target.side === me.side) return 30;
      if (target.hp > target.maxHp * 0.5) return 0;
      return Math.min(missing, a.heal ? C.averageDice(a.heal) : (a.fixed || 10));
    }
    if (a.kind === 'summon') return 12;
    if (a.kind === 'aura' && !me.effects.aura) return 14;
    if (a.kind === 'mark' && !me.effects.marca) return 6;
    if (a.kind === 'buff' && a.ai && a.ai.value) return a.ai.value(me);
    return 0;
  }

  function targetsFor(g, me, opt) {
    var a = opt.action;
    if (a.target === 'ally' || a.target === 'self') return alliesOf(g, me).filter(function (o) { return a.target === 'ally' || o === me; });
    if (a.target === 'point' && a.kind === 'save') {
      // probar centrar el área en cada enemigo
      return enemiesOf(g, me).map(function (e) {
        var count = enemiesOf(g, me).filter(function (o) { return g.distToPoint(o.id, e.pos) <= a.area.radius; }).length;
        var allies = alliesOf(g, me).filter(function (o) { return o !== me && g.distToPoint(o.id, e.pos) <= a.area.radius; }).length;
        return { _point: e.pos, _count: count - (a.area.friendlyFire && !a.sculpt ? allies * 2 : 0), id: e.id, hp: e.hp, maxHp: e.maxHp, pos: e.pos };
      });
    }
    if (a.kind === 'save' && a.area && a.area.self) {
      var n = enemiesOf(g, me).filter(function (o) { return g.distance(me.id, o.id) <= a.area.radius; }).length;
      return n ? [{ _self: true, _count: n, id: me.id, hp: me.hp, maxHp: me.maxHp }] : [];
    }
    if (a.target === 'none' || a.target === 'auto' || !a.target) return [{ _none: true, id: me.id, hp: me.hp, maxHp: me.maxHp }];
    return enemiesOf(g, me);
  }

  function inRangeFrom(g, me, opt, target) {
    var t = target._point ? null : target;
    var a = opt.action;
    if (target._none || target._self) return true;
    if (target._point) return g.distToPoint(me.id, target._point) <= (a.rangeFt || 5);
    return !g.validTarget(me.id, a, t.id);
  }

  /** Mejor jugada disponible ahora mismo, sin moverse. */
  function bestNow(g, me, groups) {
    var best = null;
    g.options(me.id).forEach(function (opt) {
      if (!opt.enabled) return;
      if (groups && groups.indexOf(opt.action.group) === -1) return;
      if (opt.action.kind === 'dash' || opt.action.kind === 'disengage' || opt.action.kind === 'dodge' || opt.action.kind === 'surge') return;
      targetsFor(g, me, opt).forEach(function (t) {
        if (!inRangeFrom(g, me, opt, t)) return;
        var s = score(g, me, opt, t);
        if (opt.action.ai && opt.action.ai.prefer) s *= opt.action.ai.prefer;
        if (s > 0 && (!best || s > best.score)) best = { opt: opt, target: t, score: s };
      });
    });
    return best;
  }

  /** Casilla a la que moverse para atacar al objetivo más conveniente. */
  function approach(g, me) {
    var foes = enemiesOf(g, me).filter(function (o) { return o.hp > 0; });
    if (!foes.length) foes = enemiesOf(g, me);
    if (!foes.length) return null;
    var reach = g.reachable(me.id);
    var hasRanged = me.attacks.some(function (a) { return a.range; }) || me.actions.some(function (a) { return a.kind === 'spellAttack' && a.attack && a.attack.range && (!a.resource || me.resources[a.resource] > 0); });
    var meleeReach = me.reach || 5;
    var bestCell = null, bestScore = -Infinity;
    Object.keys(reach).forEach(function (k) {
      var cell = reach[k];
      var s = 0;
      foes.forEach(function (f) {
        var d = distFrom(g, me, cell, f);
        var weight = (f.hp <= 0 ? 0.2 : 1) * (1 + (f.maxHp - f.hp) / Math.max(1, f.maxHp));
        if (hasRanged && !me.preferMelee) s += weight * (d <= 5 ? -1 : d <= 60 ? 2 : -d / 30);
        else s += weight * (d <= meleeReach ? 6 : -d / 5);
      });
      // no provocar ataques de oportunidad si se puede evitar
      var threats = g.opportunityThreats(me.id, cell).length;
      s -= threats * 4;
      s -= cell.cost / 50;
      if (s > bestScore) { bestScore = s; bestCell = cell; }
    });
    // quedarse quieto también es una opción
    var stay = 0;
    foes.forEach(function (f) {
      var d = g.distance(me.id, f.id);
      var weight = (f.hp <= 0 ? 0.2 : 1) * (1 + (f.maxHp - f.hp) / Math.max(1, f.maxHp));
      if (hasRanged && !me.preferMelee) stay += weight * (d <= 5 ? -1 : d <= 60 ? 2 : -d / 30);
      else stay += weight * (d <= meleeReach ? 6 : -d / 5);
    });
    if (bestCell && bestScore > stay + 0.01) return bestCell;
    return null;
  }

  function distFrom(g, me, cell, foe) {
    var best = Infinity;
    for (var dx = 0; dx < me.size; dx++) for (var dy = 0; dy < me.size; dy++) {
      g.cells(foe.id).forEach(function (p) {
        best = Math.min(best, Math.max(Math.abs(cell.x + dx - p.x), Math.abs(cell.y + dy - p.y)));
      });
    }
    return best * 5;
  }

  function execute(g, me, best) {
    var a = best.opt.action, t = best.target;
    if (t._point) return g.act(me.id, a.id, { point: t._point });
    if (t._none || t._self) return g.act(me.id, a.id, {});
    return g.act(me.id, a.id, { targetId: t.id });
  }

  function step(g) {
    if (g.state.over) return 'ended';
    if (g.state.pending) return 'wait';
    var me = g.current();
    if (!me) return 'ended';
    var t = g.state.turn;
    var memo = t._ai || (t._ai = { moves: 0, tries: 0 });
    if (++memo.tries > 30) { g.endTurn(me.id); return 'ended'; }

    if (g.has(me.id, 'derribado') && t.movement >= Math.ceil(me.speed / 2) && !memo.stood) {
      memo.stood = true;
      g.standUp(me.id);
      return 'acted';
    }
    if (g.has(me.id, 'agarrado') && t.action > 0 && !memo.escaped) {
      memo.escaped = true;
      var near = enemiesOf(g, me).some(function (o) { return g.distance(me.id, o.id) <= 5; });
      if (!near) { g.act(me.id, 'liberarse'); return 'acted'; }
    }
    if (g.has(me.id, 'ardiendo') && t.action > 0 && me.hp < 12 && !memo.doused) { memo.doused = true; g.act(me.id, 'apagarse'); return 'acted'; }

    // acciones adicionales que conviene usar antes (curarse, marcar, preparar)
    var bonusFirst = bestNow(g, me, ['adicional']);
    if (bonusFirst && bonusFirst.score >= 6 && !memo.bonusDone) { memo.bonusDone = true; execute(g, me, bonusFirst); return 'acted'; }

    // acción principal (o ataques que quedan del multiataque)
    var budget = t.attackBudget && t.attackBudget.length;
    if (t.action > 0 || budget) {
      var groups = budget ? ['atacar'] : null;
      var now = bestNow(g, me, groups);
      if (now && (now.score >= 3 || memo.moves >= 2 || t.movement < 5)) { execute(g, me, now); return 'acted'; }
      if (t.movement >= 5 && memo.moves < 3) {
        var cell = approach(g, me);
        if (cell) { memo.moves++; g.moveTo(me.id, cell.x, cell.y); return 'acted'; }
      }
      if (now) { execute(g, me, now); return 'acted'; }
      // nada al alcance: correr hacia el enemigo
      if (t.action > 0 && !budget && !memo.dashed) {
        memo.dashed = true;
        var dash = g.options(me.id).find(function (o) { return o.action.id === 'correr' && o.enabled; });
        if (dash) { g.act(me.id, 'correr'); return 'acted'; }
      }
      if (budget) t.attackBudget = [];
    }

    // acciones adicionales restantes
    if (t.bonus > 0 && !memo.bonusDone) {
      memo.bonusDone = true;
      var bonus = bestNow(g, me, ['adicional']);
      if (bonus && bonus.score > 1) { execute(g, me, bonus); return 'acted'; }
    }
    // reposicionarse con el movimiento que quede
    if (t.movement >= 5 && memo.moves < 3) {
      var c2 = approach(g, me);
      memo.moves++;
      if (c2) { g.moveTo(me.id, c2.x, c2.y); return 'acted'; }
    }
    g.endTurn(me.id);
    return 'ended';
  }

  /** Juega el turno entero (para simulaciones y tests). */
  function playTurn(g) {
    for (var i = 0; i < 60; i++) {
      var r = step(g);
      if (r !== 'acted') return r;
    }
    if (!g.state.pending && g.current()) g.endTurn(g.current().id);
    return 'ended';
  }

  return { step: step, playTurn: playTurn };
}));
