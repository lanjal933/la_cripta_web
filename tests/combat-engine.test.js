// Tests de las reglas del motor de combate (node --test tests/)
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/combat/engine.js');

// rng fijo: todos los d20 salen 11, los d6 4, los d8 5...
const mid = () => 0.5;
// cola de valores para tiradas concretas; luego sigue en 0.5
function queue(values) { const q = values.slice(); return () => (q.length ? q.shift() : 0.5); }
const d20 = (n) => (n - 0.5) / 20; // valor de rng que produce ese resultado en un d20

function fighter(over) {
  return Object.assign({
    id: 'heroe', name: 'Heroína', side: 'heroes', controller: 'ai', pc: true, hp: 40, ac: 15, speed: 30,
    abilities: { fue: 16, des: 12, con: 14, int: 10, sab: 10, car: 10 }, initBonus: 5,
    attacks: [{ id: 'espada', name: 'Espada', bonus: 100, damage: [{ dice: '1d8+3', type: 'cortante' }], weapon: true }],
    pos: { x: 2, y: 2 }
  }, over || {});
}
function brute(over) {
  return Object.assign({
    id: 'bruto', name: 'Bruto', side: 'enemigos', controller: 'ai', hp: 60, ac: 12, speed: 30,
    abilities: { fue: 16, des: 10, con: 14, int: 6, sab: 10, car: 6 }, initBonus: 0,
    attacks: [{ id: 'garrote', name: 'Garrote', bonus: 100, damage: [{ dice: '1d6+3', type: 'contundente' }] }],
    pos: { x: 3, y: 2 }
  }, over || {});
}
function setup(defs, opts) {
  const g = C.createCombat(Object.assign({ map: { w: 12, h: 10 }, combatants: defs, rng: mid }, opts || {}));
  g.start();
  return g;
}
const oaEvents = (g) => g.state.log.filter((e) => e.type === 'reaction' && /oportunidad/.test(e.text));

test('dados: parsea expresiones y respeta los límites', () => {
  const p = C.parseDice('2d6+1d4-1');
  assert.deepEqual(p.terms, [{ count: 2, sides: 6 }, { count: 1, sides: 4 }]);
  assert.equal(p.mod, -1);
  const rng = C.mulberry32(7);
  for (let i = 0; i < 500; i++) {
    const r = C.rollDice('3d6+2', rng);
    assert.ok(r.total >= 5 && r.total <= 20);
  }
  assert.equal(C.rollDice('1d8+3', () => 0.999, { crit: true }).dice[0].rolls.length, 2, 'el crítico duplica los dados');
  assert.equal(C.averageDice('2d6+3'), 10);
});

test('d20: ventaja y desventaja juntas se anulan', () => {
  const r = C.rollD20(mid, true, true);
  assert.equal(r.rolls.length, 1);
  assert.equal(r.mode, 'anuladas');
  assert.equal(C.rollD20(queue([d20(3), d20(17)]), true, false).natural, 17);
  assert.equal(C.rollD20(queue([d20(3), d20(17)]), false, true).natural, 3);
});

test('iniciativa: tiradas visibles y orden de mayor a menor', () => {
  const g = setup([fighter(), brute()]);
  const ini = g.state.log.filter((e) => e.kind === 'initiative');
  assert.equal(ini.length, 2);
  assert.ok(ini.every((e) => e.d20 && typeof e.total === 'number'));
  assert.deepEqual(g.state.order, ['heroe', 'bruto']);
  assert.equal(g.current().id, 'heroe');
});

test('economía: una acción, una acción adicional y el movimiento de la velocidad', () => {
  const g = setup([fighter({ pos: { x: 0, y: 0 } }), brute({ pos: { x: 10, y: 8 } })]);
  assert.ok(g.act('heroe', 'esquivar').ok);
  assert.match(g.act('heroe', 'correr').error, /acción/);
  assert.equal(g.state.turn.movement, 30);
  assert.ok(g.moveTo('heroe', 6, 0).ok);
  assert.equal(g.state.turn.movement, 0);
  assert.match(g.moveTo('heroe', 7, 0).error, /No llegás/);
  g.endTurn('heroe');
  g.endTurn('bruto');
  assert.ok(g.act('heroe', 'correr').ok, 'la acción se recupera en el turno siguiente');
  assert.equal(g.state.turn.movement, 60, 'Correr duplica el movimiento');
});

test('oportunidad: moverse DENTRO del alcance no la provoca', () => {
  const g = setup([fighter(), brute()]);
  // el héroe rodea al bruto sin salir de los 5 pies
  assert.ok(g.moveTo('heroe', 2, 1).ok);
  assert.ok(g.moveTo('heroe', 3, 1).ok);
  assert.ok(g.moveTo('heroe', 4, 1).ok);
  assert.equal(oaEvents(g).length, 0);
  assert.equal(g.get('bruto').reaction, true);
});

test('oportunidad: salir del alcance la provoca y gasta la reacción', () => {
  const g = setup([fighter(), brute()]);
  const hp = g.get('heroe').hp;
  assert.ok(g.moveTo('heroe', 0, 2).ok);
  assert.equal(oaEvents(g).length, 1);
  assert.equal(g.get('bruto').reaction, false);
  assert.ok(g.get('heroe').hp < hp, 'el ataque de oportunidad hizo daño');
  // el ataque ocurre antes de salir: el bruto atacó con el héroe todavía al lado
  const atk = g.state.log.find((e) => e.kind === 'attack');
  assert.match(atk.text, /oportunidad/);
});

test('reacción: una sola por ronda; se recupera al empezar el turno propio', () => {
  const g = setup([
    fighter(), fighter({ id: 'heroe2', name: 'Segundo', initBonus: 4, pos: { x: 4, y: 2 } }),
    brute({ initBonus: 0 })
  ]);
  assert.deepEqual(g.state.order, ['heroe', 'heroe2', 'bruto']);
  g.moveTo('heroe', 0, 2); // provoca y gasta la reacción
  g.endTurn('heroe');
  g.moveTo('heroe2', 7, 2); // también sale del alcance, pero el bruto ya no tiene reacción
  assert.equal(oaEvents(g).length, 1);
  g.endTurn('heroe2');
  assert.equal(g.current().id, 'bruto');
  assert.equal(g.get('bruto').reaction, true, 'al empezar su turno recupera la reacción');
});

test('oportunidad: Destrabarse la evita', () => {
  const g = setup([fighter(), brute()]);
  g.act('heroe', 'destrabarse');
  g.moveTo('heroe', 0, 2);
  assert.equal(oaEvents(g).length, 0);
  assert.equal(g.get('bruto').reaction, true);
});

test('oportunidad: alcance de 10 pies solo se dispara al salir de los 10 pies', () => {
  const g = setup([fighter(), brute({ attacks: [{ id: 'pinza', name: 'Pinza', bonus: 100, reach: 10, damage: [{ dice: '1d6', type: 'contundente' }] }] })]);
  g.moveTo('heroe', 1, 2); // de 5 a 10 pies: sigue en alcance
  assert.equal(oaEvents(g).length, 0);
  g.moveTo('heroe', 0, 2); // de 10 a 15: sale
  assert.equal(oaEvents(g).length, 1);
});

test('oportunidad: teletransportarse no la provoca', () => {
  const g = setup([fighter({ actions: [{ id: 'paso', name: 'Paso brumoso', cost: 'bonus', kind: 'teleport', target: 'point', rangeFt: 30 }] }), brute()]);
  assert.ok(g.act('heroe', 'paso', { point: { x: 0, y: 7 } }).ok);
  assert.deepEqual(g.get('heroe').pos, { x: 0, y: 7 });
  assert.equal(oaEvents(g).length, 0);
});

test('oportunidad: una persona decide si usa su reacción', () => {
  const g = setup([fighter({ controller: 'human', initBonus: 0 }), brute({ controller: 'human', initBonus: 5 })]);
  assert.equal(g.current().id, 'bruto');
  const res = g.moveTo('bruto', 6, 2);
  assert.ok(res.pending);
  assert.equal(g.state.pending.who, 'heroe');
  assert.throws(() => g.endTurn('bruto'), /pendiente/);
  g.answer('no');
  assert.equal(g.get('heroe').reaction, true, 'si no la usa, la conserva');
  assert.deepEqual(g.get('bruto').pos, { x: 6, y: 2 }, 'el movimiento sigue después de decidir');
});

test('oportunidad: el agresor ve el ataque y el movimiento se corta si cae', () => {
  const g = setup([fighter({ hp: 1, maxHp: 30, pc: false }), brute({ initBonus: 0, attacks: [{ id: 'g', name: 'Golpe', bonus: 100, damage: [{ dice: '10', type: 'contundente' }] }] })]);
  g.moveTo('heroe', 0, 2);
  assert.equal(g.get('heroe').dead, true);
  assert.deepEqual(g.get('heroe').pos, { x: 2, y: 2 }, 'cayó antes de salir del alcance');
  assert.equal(g.state.over.winner, 'enemigos');
});

test('reacción: usar Escudo gasta la reacción y ya no puede atacar de oportunidad', () => {
  const mage = fighter({ id: 'maga', name: 'Maga', controller: 'human', reactions: ['escudo'], resources: { slot1: 2 }, ac: 12, initBonus: 0 });
  const g = setup([mage, brute({ initBonus: 5, attacks: [{ id: 'g', name: 'Golpe', bonus: 2, damage: [{ dice: '1d6', type: 'contundente' }] }] })]);
  // d20 11 + 2 = 13 contra CA 12: impacta, Escudo lo convierte en fallo
  const r = g.act('bruto', 'atacar:g', { targetId: 'maga' });
  assert.ok(r.pending);
  assert.ok(g.state.pending.options.some((o) => o.id === 'escudo'));
  g.answer('escudo');
  assert.equal(g.get('maga').hp, 40);
  assert.equal(g.get('maga').reaction, false);
  assert.equal(g.get('maga').resources.slot1, 1);
  g.moveTo('bruto', 6, 2); // sale del alcance de la maga: no hay reacción disponible
  assert.equal(g.state.pending, null);
  assert.equal(oaEvents(g).length, 0);
});

test('Ataque extra: dos ataques con una sola acción y Oleada de acción da otra', () => {
  const g = setup([fighter({ attacksPerAction: 2, actions: [{ id: 'oleada', name: 'Oleada de acción', cost: 'free', kind: 'surge', resource: 'oleada' }], resources: { oleada: 1 } }), brute({ hp: 500 })]);
  assert.ok(g.act('heroe', 'atacar:espada', { targetId: 'bruto' }).ok);
  assert.equal(g.state.turn.action, 0);
  assert.ok(g.act('heroe', 'atacar:espada', { targetId: 'bruto' }).ok, 'segundo ataque de la misma acción');
  assert.match(g.act('heroe', 'atacar:espada', { targetId: 'bruto' }).error, /acción/);
  assert.ok(g.act('heroe', 'oleada').ok);
  assert.ok(g.act('heroe', 'atacar:espada', { targetId: 'bruto' }).ok);
  assert.ok(g.act('heroe', 'atacar:espada', { targetId: 'bruto' }).ok);
  assert.equal(g.state.log.filter((e) => e.kind === 'attack').length, 4);
});

test('multiataque: respeta qué ataques se pueden combinar', () => {
  const spawn = brute({
    multiattack: [['garras', 'mordisco'], ['garras']],
    attacks: [
      { id: 'garras', name: 'Garras', bonus: 100, damage: [{ dice: '1d4', type: 'cortante' }] },
      { id: 'mordisco', name: 'Mordisco', bonus: 100, damage: [{ dice: '1d6', type: 'perforante' }] }
    ], initBonus: 9
  });
  const g = setup([fighter({ hp: 200 }), spawn]);
  assert.ok(g.act('bruto', 'atacar:mordisco', { targetId: 'heroe' }).ok);
  assert.match(g.act('bruto', 'atacar:mordisco', { targetId: 'heroe' }).error, /No te quedan/);
  assert.ok(g.act('bruto', 'atacar:garras', { targetId: 'heroe' }).ok);
});

test('ventaja: atacar cuerpo a cuerpo a un derribado; desventaja a distancia con un enemigo al lado', () => {
  const g = setup([
    fighter({ attacks: [{ id: 'arco', name: 'Arco', bonus: 5, range: [80, 320], damage: [{ dice: '1d8', type: 'perforante' }] }, { id: 'espada', name: 'Espada', bonus: 5, damage: [{ dice: '1d8', type: 'cortante' }] }], attacksPerAction: 2 }),
    brute({ hp: 500 })
  ]);
  g.act('heroe', 'atacar:arco', { targetId: 'bruto' });
  let atk = g.state.log.filter((e) => e.kind === 'attack').pop();
  assert.ok(atk.reasons.dis.includes('enemigo a 5 pies'));
  g.get('bruto').conditions.push({ id: 'derribado' });
  g.act('heroe', 'atacar:espada', { targetId: 'bruto' });
  atk = g.state.log.filter((e) => e.kind === 'attack').pop();
  assert.ok(atk.reasons.adv.includes('objetivo derribado'));
});

test('levantarse cuesta la mitad de la velocidad', () => {
  const g = setup([fighter(), brute({ pos: { x: 9, y: 9 } })]);
  g.get('heroe').conditions.push({ id: 'derribado' });
  assert.ok(g.standUp('heroe').ok);
  assert.equal(g.state.turn.movement, 15);
});

test('caer a 0 PG: inconsciente, salvaciones contra la muerte y fin del combate', () => {
  const g = setup([fighter({ hp: 5, maxHp: 30 }), brute({ initBonus: 9, attacks: [{ id: 'g', name: 'Golpe', bonus: 100, damage: [{ dice: '8', type: 'contundente' }] }] })]);
  g.act('bruto', 'atacar:g', { targetId: 'heroe' });
  const h = g.get('heroe');
  assert.equal(h.hp, 0);
  assert.equal(h.dead, false);
  assert.ok(g.has('heroe', 'inconsciente'));
  assert.equal(g.state.over.winner, 'enemigos', 'no queda nadie de pie en el bando');
});

test('concentración: fallar la salvación termina el conjuro', () => {
  const g = setup([
    fighter({ id: 'clerigo', name: 'Clériga', saves: { con: -10 }, resources: { slot1: 1 },
      actions: [{ id: 'escudoFe', name: 'Escudo de fe', cost: 'bonus', kind: 'buff', target: 'self', effect: 'escudoDeFe', concentration: true, resource: 'slot1' }] }),
    brute({ initBonus: -5 })
  ]);
  g.act('clerigo', 'escudoFe');
  assert.equal(g.effectiveAC('clerigo'), 17);
  g.endTurn('clerigo');
  g.act('bruto', 'atacar:garrote', { targetId: 'clerigo' });
  assert.equal(g.get('clerigo').concentration, null);
  assert.equal(g.effectiveAC('clerigo'), 15);
});

test('recarga: una habilidad gastada se tira al empezar el turno', () => {
  const g = setup([fighter({ hp: 200, initBonus: -5 }), brute({ initBonus: 9, actions: [{ id: 'aliento', name: 'Aliento', cost: 'action', kind: 'save', recharge: 5, target: 'enemy', rangeFt: 30, save: { ab: 'des', dc: 30 }, damage: { dice: '10', type: 'fuego' }, half: true }] })]);
  assert.ok(g.act('bruto', 'aliento', { targetId: 'heroe' }).ok);
  g.endTurn('bruto');
  g.endTurn('heroe');
  // d6 con rng 0.5 = 4: no recarga
  const opt = g.options('bruto').find((o) => o.action.id === 'aliento');
  assert.equal(opt.enabled, false);
  assert.match(opt.reason, /Recargando/);
});

test('empujar es movimiento forzado: no provoca ataques de oportunidad', () => {
  const monk = fighter({ traits: { openHand: 30 }, resources: { ki: 2 }, attacks: [{ id: 'puño', name: 'Puño', bonus: 100, damage: [{ dice: '1d6', type: 'contundente' }], weapon: true }],
    actions: [{ id: 'rafaga', name: 'Ráfaga de golpes', cost: 'bonus', kind: 'weaponBonus', weapon: 'puño', count: 1, flurry: true, target: 'enemy', resource: 'ki' }], controller: 'human' });
  const g = setup([monk, brute({ hp: 500, saves: { fue: -20 } })]);
  const r = g.act('heroe', 'rafaga', { targetId: 'bruto' });
  assert.ok(r.pending);
  g.answer('manoAbierta:empuje');
  if (g.state.pending) g.answer('no');
  assert.ok(g.get('bruto').pos.x > 3, 'el bruto fue empujado');
  assert.equal(oaEvents(g).length, 0);
});
