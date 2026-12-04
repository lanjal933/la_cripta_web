'use strict';
const test = require('node:test');
const assert = require('node:assert');
const CH = require('../js/adventure/contrahechizo-minigame.js');

/** rng que devuelve los d20/d6/d8 indicados en orden (valor v en un dado de n caras). */
function scripted(values, sides) {
  let i = 0;
  return function () {
    const v = values[i], n = sides[i];
    i++;
    if (v == null) return 0.5;
    return (v - 1 + 0.5) / n;
  };
}

function served(opts) {
  const m = CH.createMatch(Object.assign({ seed: 1 }, opts));
  m.start();
  m.answer(3); // saque del equipo A en la columna 3
  return m;
}

test('saque: la pelota aparece en la última fila del que saca a 15 pies y sin gravedad', () => {
  const m = served();
  assert.deepStrictEqual([m.state.ball.x, m.state.ball.y, m.state.ball.h], [3, 15, 15]);
  assert.strictEqual(m.state.turn.team, 'A');
  assert.strictEqual(m.state.turn.serve, true);
});

test('cada jugador tiene 3 casillas de movimiento y no cruza la red', () => {
  const m = served();
  const p = m.get('A1'); // empieza en (2,10)
  assert.ok(!m.move('A1', 2, 6).ok, 'no puede pasar al campo rival');
  assert.ok(m.move('A1', 2, 13).ok);
  assert.ok(!m.move('A1', 2, 14).ok, 'ya gastó sus 3 casillas');
  assert.strictEqual(p.moved, 3);
});

test('una sola acción por jugador y por turno', () => {
  const m = served();
  m.move('A1', 3, 13); // dos casillas de la pelota
  assert.ok(m.act('A1', 'preparar').ok);
  assert.match(m.whyNot('A1', 'preparar'), /Ya usó su acción/);
});

test('golpe de varita: requiere pelota al lado y a 10 pies o menos', () => {
  const m = served();
  m.move('A1', 3, 13);
  assert.match(m.whyNot('A1', 'golpe'), /al lado/);
  m.get('A1').y = 14;
  assert.match(m.whyNot('A1', 'golpe'), /más de 10 pies/); // saque a 15 pies
});

test('golpe de varita fallido: la pelota cae y es punto del rival', () => {
  const m = CH.createMatch({ rng: scripted([3], [20]) });
  m.start(); m.answer(3);
  m.state.ball.h = 10; m.get('A1').x = 3; m.get('A1').y = 14;
  m.act('A1', 'golpe');
  assert.strictEqual(m.state.score.B, 1);
  assert.strictEqual(m.state.pending.type, 'saque');
  assert.strictEqual(m.state.pending.team, 'A', 'saca quien perdió el punto');
});

test('la pelota que cruza la red por debajo de 10 pies choca: punto rival', () => {
  const m = CH.createMatch({ rng: scripted([15, 3], [20, 6]) });
  m.start(); m.answer(3);
  m.state.ball.x = 3; m.state.ball.y = 9; m.state.ball.h = 5;
  m.act('A1', 'contrahechizo'); // A1 en (2,10): adyacente, sin penalización
  assert.strictEqual(m.state.score.B, 1);
});

test('contrahechizo: −2 por cada 10 pies más allá de 10 y bloqueo por jugadores en la línea', () => {
  const m = CH.createMatch({ seed: 4 });
  m.start(); m.answer(3);
  // A1 (2,10) y pelota (2,15): distancia 25 pies → −2; con A2 en el medio queda bloqueado
  m.state.ball.x = 2; m.state.ball.y = 15;
  const a2 = m.get('A2'); a2.x = 2; a2.y = 12;
  assert.match(m.whyNot('A1', 'contrahechizo'), /línea/);
  a2.x = 4;
  assert.strictEqual(m.whyNot('A1', 'contrahechizo'), null);
  m.act('A1', 'contrahechizo');
  const r = m.state.log.filter(e => e.type === 'roll' && e.label === 'Contrahechizo').pop();
  assert.deepStrictEqual(r.mods.map(x => x.value), [-2]);
});

test('acciones encadenadas: −1 acumulado por cada acción previa del equipo en el turno', () => {
  const m = CH.createMatch({ rng: scripted([10, 10], [20, 20]) });
  m.start(); m.answer(3);
  m.move('A1', 3, 13); m.move('A2', 4, 13);
  m.act('A1', 'preparar');
  m.act('A2', 'preparar');
  const rolls = m.state.log.filter(e => e.type === 'roll' && e.label === 'Preparar');
  assert.deepStrictEqual(rolls[0].mods, []);
  assert.deepStrictEqual(rolls[1].mods.map(x => x.value), [-1]);
});

test('preparar sube 10 pies y nunca pasa de 20', () => {
  const m = CH.createMatch({ rng: scripted([12], [20]) });
  m.start(); m.answer(3);
  m.move('A1', 3, 13);
  m.act('A1', 'preparar');
  assert.strictEqual(m.state.ball.h, 20);
});

test('la pelota que entra al campo rival le pasa el turno; la gravedad la baja 5 pies', () => {
  // contrahechizo 15 → 4 casillas, desvío 3 → recta
  const m = CH.createMatch({ rng: scripted([15, 3], [20, 6]) });
  m.start(); m.answer(3);
  m.state.ball.y = 9; m.state.ball.h = 15;
  m.act('A1', 'contrahechizo');
  assert.strictEqual(m.state.ball.y, 5);
  assert.strictEqual(m.state.turn.team, 'B');
  assert.strictEqual(m.state.ball.h, 10);
});

test('terminar el turno con la pelota en tu campo: vuelve a jugar tu equipo y la gravedad la baja', () => {
  const m = served();
  m.endTurn();
  assert.strictEqual(m.state.turn.team, 'A');
  assert.strictEqual(m.state.ball.h, 10);
});

test('si la gravedad la deja en 0 y nadie está cerca, es punto del rival', () => {
  const m = served();
  m.state.ball.h = 5;
  m.endTurn();
  assert.strictEqual(m.state.score.B, 1);
});

test('lanzarse: con éxito la pelota queda a 5 pies y el jugador no se mueve ese turno', () => {
  const m = CH.createMatch({ rng: scripted([15], [20]) });
  m.start(); m.answer(3);
  m.get('A1').x = 3; m.get('A1').y = 14;
  m.state.ball.h = 5;
  m.endTurn();
  assert.strictEqual(m.state.pending.type, 'lanzarse');
  assert.deepStrictEqual(m.state.pending.candidates, ['A1']);
  m.answer('A1');
  assert.strictEqual(m.state.ball.h, 5);
  assert.strictEqual(m.state.score.B, 0);
  assert.ok(!m.move('A1', 3, 13).ok);
});

test('salir por el costado: punto para el equipo que no la tocó', () => {
  // contrahechizo 12 → 4 casillas, desvío 6 → derecha (x+1 para A) desde la columna 6
  const m = CH.createMatch({ rng: scripted([12, 6], [20, 6]) });
  m.start(); m.answer(6);
  m.state.ball.y = 9; m.state.ball.h = 15;
  m.get('A2').x = 5; m.get('A2').y = 10;
  m.act('A2', 'contrahechizo');
  assert.strictEqual(m.state.score.B, 1);
});

test('pelotazo: el rival en la casilla final tira CD 12 o pierde una vida', () => {
  // contrahechizo 15 → 4 casillas, desvío recto, salvación 5 → pierde vida
  const m = CH.createMatch({ rng: scripted([15, 3, 5], [20, 6, 20]) });
  m.start(); m.answer(3);
  m.state.ball.y = 9; m.state.ball.x = 3; m.state.ball.h = 15;
  const b = m.get('B1'); b.x = 3; b.y = 5;
  m.act('A1', 'contrahechizo');
  assert.strictEqual(b.lives, 2);
});

test('reinvocar: una vez por punto y solo dentro del propio campo', () => {
  const m = CH.createMatch({ rng: scripted([18], [20]) });
  m.start(); m.answer(3);
  m.move('A1', 3, 13);
  assert.match(m.whyNot('A1', 'reinvocar', { target: { x: 3, y: 7 } }), /tu campo/);
  assert.ok(m.act('A1', 'reinvocar', { target: { x: 4, y: 12 } }).ok);
  assert.deepStrictEqual([m.state.ball.x, m.state.ball.y], [4, 12]);
  m.move('A2', 4, 11);
  assert.match(m.whyNot('A2', 'reinvocar', { target: { x: 4, y: 10 } }), /ya reinvocó/);
});

test('20 o más: el jugador elige el desvío', () => {
  const m = CH.createMatch({ rng: scripted([20], [20]) });
  m.start(); m.answer(3);
  m.state.ball.y = 9; m.state.ball.h = 15;
  m.act('A1', 'contrahechizo');
  assert.strictEqual(m.state.pending.type, 'lateral');
  m.answer(-1); // izquierda vista desde A = x−1
  assert.deepStrictEqual([m.state.ball.x, m.state.ball.y], [2, 4]);
  assert.strictEqual(m.state.turn.team, 'B');
});

test('el partido termina al llegar a los puntos pactados', () => {
  const m = CH.createMatch({ seed: 2, target: 1 });
  m.start(); m.answer(3);
  m.state.ball.h = 5;
  m.endTurn();
  assert.ok(m.state.over);
  assert.strictEqual(m.state.winner, 'B');
});

test('partidos IA contra IA terminan siempre y sin errores', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const m = CH.createMatch({ seed, target: 5 });
    m.start();
    let steps = 0;
    while (!m.state.over && steps < 5000) { CH.aiStep(m); steps++; }
    assert.ok(m.state.over, 'partido ' + seed + ' no terminó');
  }
});
