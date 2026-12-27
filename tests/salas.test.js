const test = require('node:test');
const assert = require('node:assert');
const S = require('../js/salas/motor.js');
const C = require('../js/combat/engine.js');
const AI = require('../js/combat/ai.js');
const SC = require('../js/combat/scenarios.js');
const CH = require('../js/adventure/contrahechizo-minigame.js');

const deps = { C, AI, SC, CH };
const players = [{ id: 'u1', name: 'Ana' }, { id: 'u2', name: 'Beto' }];
const historias = ['escape-prision-moorgon', 'cetro-vilmoor'].map((id) => require(`../content/aventuras/${id}/historia.json`));
let n = 0;
const azar = () => (n = (n * 1103515245 + 12345) % 2147483647);

/** Juega entre todos hasta que termine, devolviendo el registro (como lo guardaría el servidor). */
function jugarHistoria(story, modo, quienes = players) {
  const h = S.storySession({ story, players: quienes, hostId: 'u1' }, deps);
  const log = [];
  const mandar = (u, a) => { const e = { u, a, r: azar() }; log.push(e); h.apply(e); };
  mandar('u1', { t: 'modo', modo });
  for (let i = 0; i < 6000 && h.s.fase !== 'fin'; i++) {
    const s = h.s;
    if (s.fase === 'eligiendo') {
      const libres = h.scene().opciones.map((o, j) => [o, j]).filter(([o]) => !h.locked(o));
      const [, j] = libres[azar() % libres.length];
      if (modo === 'turnos') mandar(h.turnPlayer().id, { t: 'voto', i: j, escena: s.escena });
      else quienes.forEach((p) => h.s.fase === 'eligiendo' && h.s.escena === s.escena && mandar(p.id, { t: 'voto', i: j, escena: s.escena }));
    } else if (s.fase === 'tirada') mandar(s.pide.quien, { t: 'tirar', mod: 5 });
    else if (s.fase === 'grupo') mandar(h.pending()[0].id, { t: 'tirar', mod: 5 });
    else if (s.fase === 'resultado') mandar('u2', { t: 'seguir', escena: s.escena });
    else if (s.fase === 'combate') {
      if (s.combate.g.state.over) mandar('u2', { t: 'post' });
      else mandar('u1', { t: 'cmd', cmd: { c: 'auto' } });
    }
  }
  return { h, log };
}

test('las dos aventuras se juegan de principio a fin, por votos y por turnos', () => {
  for (const story of historias) {
    for (const modo of ['votos', 'turnos']) {
      let finales = 0;
      for (let i = 0; i < 8; i++) finales += jugarHistoria(story, modo).h.s.fase === 'fin' ? 1 : 0;
      assert.ok(finales > 0, `${story.id} (${modo}) no llegó a ningún final`);
    }
  }
});

test('el mismo registro arma la misma partida en otro navegador', () => {
  for (const story of historias) {
    const { h, log } = jugarHistoria(story, 'votos');
    const otra = S.storySession({ story, players, hostId: 'u1' }, deps);
    log.forEach((e) => otra.apply(e));
    assert.deepEqual(JSON.parse(JSON.stringify({ ...otra.s, combate: null })), JSON.parse(JSON.stringify({ ...h.s, combate: null })));
  }
});

test('por turnos decide solo a quien le toca, y nadie de afuera vota', () => {
  const h = S.storySession({ story: historias[0], players, hostId: 'u1' }, deps);
  assert.equal(h.apply({ u: 'u2', a: { t: 'modo', modo: 'turnos' }, r: 1 }), false);
  h.apply({ u: 'u1', a: { t: 'modo', modo: 'turnos' }, r: 1 });
  assert.equal(h.apply({ u: 'u2', a: { t: 'voto', i: 0, escena: 'start' }, r: 1 }), false);
  assert.equal(h.apply({ u: 'u9', a: { t: 'voto', i: 0, escena: 'start' }, r: 1 }), false);
  assert.equal(h.apply({ u: 'u1', a: { t: 'voto', i: 0, escena: 'start' }, r: 1 }), true);
  assert.equal(h.turnPlayer().id, 'u2');
});

test('combate cooperativo: cada quien mueve lo suyo y termina', () => {
  for (const scenarioId of Object.keys(SC.SCENARIOS)) {
    const c = S.combatSession({ scenarioId, seed: 11, players }, deps);
    const otro = S.combatSession({ scenarioId, seed: 11, players }, deps);
    let turnos = 0;
    while (!c.g.state.over && turnos++ < 600) {
      const quien = c.ownerOf(c.g.state.pending ? c.g.state.pending.who : c.g.current().id);
      const ajeno = players.find((p) => p.id !== quien.id);
      assert.ok(c.apply(ajeno.id, { c: 'end' }, 'u1').error);
      const cmd = c.g.state.pending ? { c: 'ans', id: c.g.state.pending.options[0].id } : { c: 'end' };
      const jugada = turnos % 2 ? { c: 'auto' } : cmd;
      const autor = jugada.c === 'auto' ? 'u1' : quien.id;
      c.apply(autor, jugada, 'u1');
      otro.apply(autor, jugada, 'u1');
    }
    assert.ok(c.g.state.over, `${scenarioId} no terminó`);
    assert.deepEqual(otro.g.state.over, c.g.state.over);
  }
});

test('con más personas que héroes, el control rota', () => {
  const c = S.combatSession({ scenarioId: 'caza-alfa-gris', seed: 3, players }, deps);
  const hero = c.g.all().find((x) => x.side === 'heroes').id;
  const primero = c.ownerOf(hero).id;
  const ronda = c.g.state.round;
  c.g.state.round = ronda + 1;
  assert.notEqual(c.ownerOf(hero).id, primero);
});

test('contrahechizo entre dos personas y contra la Cripta', () => {
  for (const quienes of [players, [players[0]]]) {
    const ch = S.chSession({ seed: 9, players: quienes }, deps);
    let i = 0;
    while (!ch.m.state.over && i++ < 3000) ch.apply('u1', { c: 'auto' }, 'u1');
    assert.ok(ch.m.state.over);
  }
});

const R = require('../js/salas/reglas.js');
const orbe = historias[0];
const conPj = [{ id: 'u1', name: 'Ana', pj: { name: 'Brunna', hp: 20, skills: { percepcion: 6 }, saves: {} } }, { id: 'u2', name: 'Beto' }];

test('la esfera se toma en cuenta y el personaje tira con su ficha', () => {
  const h = S.storySession({ story: orbe, players: conPj, hostId: 'u1' }, deps);
  h.apply({ u: 'u1', a: { t: 'modo', modo: 'turnos' }, r: 1 });
  h.s.inventario.push('mysterious_orb');
  h.s.fase = 'tirada';
  h.s.pide = { quien: 'u1', k: { skill: 'percepcion' }, habilidad: 'Percepción', cd: 12, ayuda: null };
  h.s.elegida = 0;
  assert.equal(h.apply({ u: 'u2', a: { t: 'tirar', mod: 12 }, r: 3 }), false);
  h.apply({ u: 'u1', a: { t: 'tirar', mod: 12 }, r: 3 });
  assert.equal(h.s.tiro.base, 6); // el modificador sale de la ficha, no de lo que mande el navegador
  assert.equal(h.s.tiro.modo, 'ventaja');
  assert.match(h.s.tiro.objetos.join(), /Esfera/);
});

test('toda decisión pide una tirada, el tiempo pasa y fallar cuesta', () => {
  const h = S.storySession({ story: orbe, players, hostId: 'u1' }, deps);
  h.apply({ u: 'u1', a: { t: 'modo', modo: 'turnos' }, r: 1 });
  h.apply({ u: h.turnPlayer().id, a: { t: 'voto', i: 0, escena: h.s.escena }, r: 1 });
  assert.equal(h.s.fase, 'tirada');
  h.apply({ u: h.s.pide.quien, a: { t: 'tirar', mod: 0 }, r: 0 }); // dado en 1: pifia
  assert.equal(h.s.tiro.ok, false);
  assert.ok(h.s.minutos > 0 && h.s.sospecha > 0);
  assert.ok(Object.values(h.s.vida).some((v) => v.hp < v.max));
  assert.equal(R.hora(0).momento, 'noche');
  assert.equal(R.hora(9 * 60).momento, 'amanecer');
});

test('salir gratis de la prisión ya no es seguro', () => {
  let limpias = 0, total = 0, capturas = 0;
  for (let i = 0; i < 60; i++) {
    const { h } = jugarHistoria(orbe, 'votos');
    total++;
    capturas += h.s.capturas;
    if (h.s.fase === 'fin' && !h.s.derrota && !h.s.capturas && Object.values(h.s.vida).every((v) => v.hp === v.max)) limpias++;
  }
  assert.ok(limpias < total / 3, `${limpias} de ${total} salieron sin un rasguño`);
  console.log(`# de ${total} partidas: ${limpias} sin un rasguño, ${capturas} capturas en total`);
});

test('los personajes entran al combate con su ficha y los enemigos se ajustan', () => {
  const pj = (name, level, hp) => ({ name, level, hp, ac: 14, speed: 30, class: 'Guerrero', classKey: 'guerrero', attacks: [{ name: 'Espada', bonus: 5, dice: '1d8+3', type: 'cortante' }], attacksPerAction: 1 });
  const quienes = [{ id: 'u1', name: 'Ana', pj: pj('Brunna', 1, 12) }, { id: 'u2', name: 'Beto', pj: pj('Sable', 1, 10) }];
  for (const scenarioId of Object.keys(SC.SCENARIOS)) {
    const c = S.combatSession({ scenarioId, seed: 5, players: quienes }, deps);
    const heroes = c.g.all().filter((x) => x.side === 'heroes');
    assert.ok(['Brunna', 'Sable'].every((n) => heroes.some((h) => h.name === n)), scenarioId);
    heroes.forEach((h) => assert.ok(h.pos.x >= 0 && h.pos.x < c.g.map.w && h.pos.y >= 0 && h.pos.y < c.g.map.h, `${scenarioId}: ${h.name} fuera del mapa`));
    assert.equal(c.ownerOf(heroes.find((h) => h.name === 'Sable').id).id, 'u2');
    let turnos = 0;
    while (!c.g.state.over && turnos++ < 600) c.apply('u1', { c: 'auto' }, 'u1');
    assert.ok(c.g.state.over, `${scenarioId} no terminó`);
  }
});
