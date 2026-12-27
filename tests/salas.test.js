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
    } else if (s.fase === 'tirada') mandar(h.turnPlayer().id, { t: 'tirar', mod: 5 });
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
