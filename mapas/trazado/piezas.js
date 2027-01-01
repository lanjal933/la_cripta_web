// Edificios y objetos del creador de ciudades, vistos desde arriba. Todo se dibuja por código.
'use strict';
const ESTILOS = {
  medieval:     { n: 'Medieval', suelo: '#8a9a5b', calle: '#d6c49a', muro: '#b7ad99', agua: '#4f86a8', plaza: '#c9b990', techos: ['#a8432f', '#b9573a', '#8f3a2c', '#5b6b8c'], piedra: '#c8beab', hoja: ['#4f7a35', '#5f8a3c', '#3f6a30'] },
  gotico:       { n: 'Gótico', suelo: '#4a4a52', calle: '#77727c', muro: '#5a5662', agua: '#33424f', plaza: '#68626e', techos: ['#2f2a3d', '#3a3350', '#252232', '#4a2f3f'], piedra: '#8d8798', hoja: ['#2f4034', '#3a4a3a', '#26362c'], noche: true },
  nordico:      { n: 'Nórdico', suelo: '#dfe6ea', calle: '#b9ab94', muro: '#8a6a4c', agua: '#5c86a0', plaza: '#c3b7a2', techos: ['#7a4e30', '#e9eef2', '#5f3d28', '#cfd8de'], piedra: '#aab2b8', hoja: ['#2f5a48', '#3d6a55', '#244a3c'] },
  mediterraneo: { n: 'Mediterráneo', suelo: '#c6b87e', calle: '#efe3c2', muro: '#e8ddc4', agua: '#2f90b8', plaza: '#e6d5ab', techos: ['#c8623a', '#d87a48', '#f0ead8', '#3a72a8'], piedra: '#efe6d2', hoja: ['#5c8438', '#6f9440', '#48702f'] },
  oriental:     { n: 'Oriental', suelo: '#93a36c', calle: '#d2c7a6', muro: '#c9bfa6', agua: '#3f8a8a', plaza: '#cbbf9c', techos: ['#9c2f2a', '#2f6a58', '#3a4a52', '#b8452f'], piedra: '#ddd4be', hoja: ['#d98aa8', '#c96f94', '#4f7a40'] },
  desierto:     { n: 'Desierto', suelo: '#d9bf85', calle: '#ecdcb0', muro: '#c49c66', agua: '#3a96a0', plaza: '#e3ca94', techos: ['#d8b478', '#c89a62', '#e8cc94', '#3c94a0'], piedra: '#e2c792', hoja: ['#5e8a3a', '#739a44', '#4c7430'] },
  pergamino:    { n: 'Pergamino', suelo: '#e8dcbc', calle: '#f6efd8', muro: '#b8a882', agua: '#a9bfbc', plaza: '#f1e7c9', techos: ['#b99068', '#a87c58', '#c7a47c', '#8f8a80'], piedra: '#d8cbab', hoja: ['#8a9464', '#9aa270', '#7a8458'] }
};
const tinte = (c, k) => { const n = parseInt(c.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; };

// Cada pieza se dibuja centrada en (0, 0). w, h: medidas; d(g, E, al) con al = número fijo de 0 a 1.
const PIEZAS = (() => {
  const caja = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x - w / 2, y - h / 2, w, h); };
  const disco = (g, x, y, r, c) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c; g.fill(); };
  const poli = (g, p, c) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fillStyle = c; g.fill(); };
  /** Techo a dos aguas: una mitad iluminada y otra en sombra. */
  const techo = (g, x, y, w, h, c) => { caja(g, x, y - h / 4, w, h / 2, tinte(c, 1.15)); caja(g, x, y + h / 4, w, h / 2, tinte(c, .8)); caja(g, x, y, w, .25, tinte(c, .55)); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = .25; g.strokeRect(x - w / 2, y - h / 2, w, h); };
  /** Techo a cuatro aguas o cónico. */
  const punta = (g, x, y, r, c, n = 4, giro = Math.PI / 4) => {
    const p = Array.from({ length: n }, (_, i) => [x + Math.cos(giro + i / n * 6.283) * r, y + Math.sin(giro + i / n * 6.283) * r]);
    p.forEach((a, i) => { const b = p[(i + 1) % n], m = Math.atan2(a[1] + b[1] - 2 * y, a[0] + b[0] - 2 * x); poli(g, [[x, y], a, b], tinte(c, .95 - .3 * Math.cos(m - 1))); });
    disco(g, x, y, r * .1, '#e8c66a');
  };
  const T = (E, al) => E.techos[Math.floor(al * E.techos.length) % E.techos.length];
  const copa = (g, x, y, r, c) => { disco(g, x, y, r, tinte(c, .75)); disco(g, x - r * .2, y - r * .2, r * .72, c); disco(g, x - r * .35, y - r * .35, r * .38, tinte(c, 1.2)); };
  const p = (n, cat, w, h, d) => ({ n, cat, w, h, d });
  return {
    casa: p('Casa', 'Casas', 5, 4, (g, E, a) => techo(g, 0, 0, 5, 4, T(E, a))),
    casaL: p('Casa en L', 'Casas', 7, 6, (g, E, a) => { techo(g, 0, -1.5, 7, 3, T(E, a)); techo(g, -2, 1.5, 3, 3, T(E, a)); }),
    casona: p('Casona', 'Casas', 9, 7, (g, E, a) => { techo(g, 0, 0, 9, 5, T(E, a)); techo(g, 0, 2.5, 4, 2, T(E, a)); caja(g, -3, -1.5, 1, 1, '#4a3a30'); caja(g, 3, -1.5, 1, 1, '#4a3a30'); }),
    choza: p('Choza', 'Casas', 4, 4, (g) => punta(g, 0, 0, 2.2, '#a8884a', 9, 0)),
    carpa: p('Carpa', 'Casas', 5, 5, (g, E, a) => punta(g, 0, 0, 2.8, T(E, a), 6, 0)),

    taberna: p('Taberna', 'Oficios', 9, 7, (g, E) => { techo(g, 0, -.8, 9, 5, '#7a4a2a'); caja(g, 0, 2.6, 6, 1.4, '#c9a96a'); for (const x of [-2, 0, 2]) disco(g, x, 2.6, .55, '#6a4326'); disco(g, 3.2, -2, .6, '#3a2a20'); }),
    herreria: p('Herrería', 'Oficios', 8, 7, (g) => { techo(g, -1, 0, 6, 6, '#5a5a62'); caja(g, 3, 1, 2.4, 4, '#8a7a66'); disco(g, 3, 0, .9, '#ff9a3a'); caja(g, 3, 2, 1.4, .6, '#33333a'); }),
    mercado: p('Mercado', 'Oficios', 14, 10, (g, E) => { caja(g, 0, 0, 14, 10, E.plaza); ['#c23c2c', '#2f6aa8', '#d8a62a', '#3f8a52'].forEach((c, i) => { for (const y of [-2.6, 2.6]) { const x = -4.8 + i * 3.2; caja(g, x, y, 2.6, 2.4, c); for (let k = -1; k <= 1; k += 2) caja(g, x + k * .6, y, .5, 2.4, '#f2e8d0'); } }); }),
    puesto: p('Puesto', 'Oficios', 3, 3, (g, E, a) => { const c = ['#c23c2c', '#2f6aa8', '#d8a62a', '#3f8a52'][Math.floor(a * 4)]; caja(g, 0, 0, 3, 2.6, c); caja(g, -.6, 0, .5, 2.6, '#f2e8d0'); caja(g, .6, 0, .5, 2.6, '#f2e8d0'); }),
    molino: p('Molino', 'Oficios', 9, 9, (g, E) => { disco(g, 0, 0, 2.6, E.piedra); punta(g, 0, 0, 2, '#8a5a34', 8, 0); g.save(); g.rotate(.5); for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); caja(g, 0, -3, .35, 4, '#5a3c22'); caja(g, .8, -3.2, 1.2, 3.2, 'rgba(240,230,200,.92)'); } g.restore(); }),
    granero: p('Granero', 'Oficios', 8, 10, (g) => { g.save(); g.rotate(Math.PI / 2); techo(g, 0, 0, 10, 8, '#9a4a30'); g.restore(); caja(g, 0, 4.6, 3, .8, '#3a2414'); }),
    establo: p('Establo', 'Oficios', 11, 6, (g) => { techo(g, 0, -1, 11, 4, '#8a6a40'); caja(g, 0, 2, 11, 2, '#9a8458'); for (let x = -5.5; x <= 5.5; x += 2.2) caja(g, x, 2, .25, 2, '#4a3420'); }),

    templo: p('Templo', 'Edificios grandes', 10, 14, (g, E) => { caja(g, 0, 0, 10, 14, tinte(E.piedra, .8)); g.save(); g.rotate(Math.PI / 2); techo(g, -1, 0, 11, 8, E.techos[0]); g.restore(); for (let y = -5; y <= 5; y += 2.5) for (const x of [-4.4, 4.4]) disco(g, x, y, .6, E.piedra); disco(g, 0, 5.4, 1.6, E.piedra); }),
    catedral: p('Catedral', 'Edificios grandes', 18, 26, (g, E) => { const c = E.techos[0]; caja(g, 0, 0, 10, 26, E.piedra); caja(g, 0, -3, 18, 9, E.piedra); g.save(); g.rotate(Math.PI / 2); techo(g, 0, 0, 24, 7, c); g.restore(); techo(g, 0, -3, 17, 7, c); punta(g, 0, -3, 4.4, c, 8, 0); for (const x of [-4, 4]) punta(g, x, 11, 2.8, c); disco(g, 0, 11.5, 1.1, '#c85a7a'); for (let y = 2; y < 9; y += 2) for (const x of [-4.6, 4.6]) caja(g, x, y, 1.6, .7, tinte(E.piedra, .7)); }),
    castillo: p('Castillo', 'Edificios grandes', 30, 26, (g, E) => { caja(g, 0, 0, 27, 23, E.muro); caja(g, 0, 0, 23, 19, E.plaza); caja(g, 0, -3, 13, 10, E.piedra); g.save(); g.translate(0, -3); techo(g, 0, 0, 11, 8, E.techos[0]); g.restore(); for (const [x, y] of [[-13.5, -11.5], [13.5, -11.5], [-13.5, 11.5], [13.5, 11.5]]) { disco(g, x, y, 3.4, E.muro); punta(g, x, y, 3, E.techos[1], 10, 0); } for (const x of [-4, 4]) { disco(g, x, 11.5, 2.4, E.muro); punta(g, x, 11.5, 2, E.techos[1], 8, 0); } caja(g, 0, 11.5, 3.4, 3, '#3a2414'); }),
    gremio: p('Gremio', 'Edificios grandes', 12, 10, (g, E) => { caja(g, 0, 0, 12, 10, E.piedra); techo(g, 0, -3, 12, 4, E.techos[2]); techo(g, -4, 2, 4, 6, E.techos[2]); techo(g, 4, 2, 4, 6, E.techos[2]); disco(g, 0, 2, 1.3, '#d8a62a'); }),
    biblioteca: p('Biblioteca', 'Edificios grandes', 13, 10, (g, E) => { techo(g, 0, 0, 13, 9, E.techos[3]); disco(g, 0, 0, 2.8, E.piedra); punta(g, 0, 0, 2.4, E.techos[0], 12, 0); for (let x = -5; x <= 5; x += 2.5) disco(g, x, 5, .55, E.piedra); }),
    coliseo: p('Coliseo', 'Edificios grandes', 24, 20, (g, E) => { const ov = (rx, ry, c) => { g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.fillStyle = c; g.fill(); }; ov(12, 10, tinte(E.piedra, .8)); ov(10.5, 8.6, E.piedra); ov(8, 6.4, tinte(E.piedra, .65)); ov(6, 4.6, '#d9bf85'); g.strokeStyle = tinte(E.piedra, .6); g.lineWidth = .4; for (let k = 0; k < 20; k++) { const a = k / 20 * 6.283; g.beginPath(); g.moveTo(Math.cos(a) * 6, Math.sin(a) * 4.6); g.lineTo(Math.cos(a) * 12, Math.sin(a) * 10); g.stroke(); } }),

    torre: p('Torre', 'Defensa', 7, 7, (g, E, a) => { disco(g, 0, 0, 3.5, E.muro); disco(g, 0, 0, 2.9, tinte(E.piedra, 1.05)); punta(g, 0, 0, 2.7, T(E, a), 10, 0); }),
    torreon: p('Torreón', 'Defensa', 8, 8, (g, E) => { caja(g, 0, 0, 8, 8, E.muro); for (let k = -3; k <= 3; k += 2) for (const [x, y] of [[k, -4], [k, 4], [-4, k], [4, k]]) caja(g, x, y, 1.1, 1.1, E.piedra); caja(g, 0, 0, 5.5, 5.5, tinte(E.piedra, .75)); caja(g, 1.4, 1.4, 1.8, 1.8, '#3a2f28'); }),
    puerta: p('Puerta', 'Defensa', 11, 5, (g, E) => { caja(g, 0, 0, 5, 3, '#3a2414'); for (const x of [-3.6, 3.6]) { disco(g, x, 0, 2.6, E.muro); punta(g, x, 0, 2.2, E.techos[0], 8, 0); } }),
    faro: p('Faro', 'Defensa', 8, 8, (g) => { disco(g, 0, 0, 4, '#8a8078'); disco(g, 0, 0, 3, '#f2ead8'); disco(g, 0, 0, 2.2, '#c23c2c'); disco(g, 0, 0, 1.2, '#ffe9a0'); g.fillStyle = 'rgba(255,240,170,.3)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 13, -.35, .35); g.fill(); }),

    fuente: p('Fuente', 'Plaza', 6, 6, (g, E) => { disco(g, 0, 0, 3, E.piedra); disco(g, 0, 0, 2.3, E.agua); disco(g, 0, 0, .8, E.piedra); disco(g, 0, 0, .35, '#dff4ff'); }),
    pozo: p('Pozo', 'Plaza', 3, 3, (g, E) => { disco(g, 0, 0, 1.5, E.piedra); disco(g, 0, 0, .9, '#1c2a34'); caja(g, 0, 0, 3.2, .35, '#6a4326'); }),
    estatua: p('Estatua', 'Plaza', 4, 4, (g, E) => { caja(g, 0, 0, 4, 4, tinte(E.piedra, .8)); caja(g, 0, 0, 2.6, 2.6, E.piedra); disco(g, 0, 0, .9, '#6a8a80'); caja(g, .9, -.6, 1.8, .35, '#6a8a80'); }),
    obelisco: p('Obelisco', 'Plaza', 4, 4, (g, E) => { g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.moveTo(-1, 1); g.lineTo(6, 5); g.lineTo(1, -1); g.fill(); caja(g, 0, 0, 3.4, 3.4, tinte(E.piedra, .8)); punta(g, 0, 0, 1.8, E.piedra); }),
    hoguera: p('Hoguera', 'Plaza', 3, 3, (g) => { for (let k = 0; k < 8; k++) disco(g, Math.cos(k * .785) * 1.3, Math.sin(k * .785) * 1.3, .45, '#6a6660'); disco(g, 0, 0, .9, '#ff8a2a'); disco(g, 0, 0, .45, '#ffe07a'); }),
    cementerio: p('Cementerio', 'Plaza', 14, 11, (g, E) => { caja(g, 0, 0, 14, 11, tinte(E.suelo, .8)); g.strokeStyle = E.muro; g.lineWidth = .5; g.strokeRect(-7, -5.5, 14, 11); for (let y = -3.5; y <= 3.5; y += 3.5) for (let x = -5; x <= 5; x += 2.5) { caja(g, x, y, .35, 1.8, '#d6d2c8'); caja(g, x, y - .35, 1.1, .35, '#d6d2c8'); } }),

    arbol: p('Árbol', 'Naturaleza', 5, 5, (g, E, a) => copa(g, 0, 0, 2.5, E.hoja[Math.floor(a * 3)])),
    bosquete: p('Arboleda', 'Naturaleza', 11, 10, (g, E) => [[-3, -2, 2.6], [2, -2.5, 2.4], [0, 1.5, 2.9], [-3.5, 2.5, 2], [3.5, 1.5, 2.3]].forEach(([x, y, r], i) => copa(g, x, y, r, E.hoja[i % 3]))),
    pino: p('Pino', 'Naturaleza', 5, 5, (g, E) => { punta(g, 0, 0, 2.6, E.hoja[2], 9, 0); punta(g, 0, 0, 1.5, E.hoja[0], 9, .35); }),
    palmera: p('Palmera', 'Naturaleza', 6, 6, (g) => { for (let k = 0; k < 6; k++) { g.save(); g.rotate(k * 1.047); g.beginPath(); g.ellipse(1.7, 0, 1.8, .55, 0, 0, 7); g.fillStyle = k % 2 ? '#4f8a38' : '#62a044'; g.fill(); g.restore(); } disco(g, 0, 0, .6, '#7a5a34'); }),
    roca: p('Roca', 'Naturaleza', 5, 4, (g) => { poli(g, [[-2.5, .5], [-1.2, -1.8], [1.4, -1.5], [2.5, .4], [1, 2], [-1.4, 1.8]], '#8d877c'); poli(g, [[-1.2, -1.8], [1.4, -1.5], [.2, .2], [-2.5, .5]], '#aaa498'); }),

    muelle: p('Muelle', 'Puerto', 4, 16, (g) => { caja(g, 0, 0, 4, 16, '#8a6a44'); for (let y = -7; y <= 7; y += 1.4) caja(g, 0, y, 4, .25, '#5a4028'); for (const x of [-2.2, 2.2]) for (const y of [-7, 0, 7]) disco(g, x, y, .6, '#4a3420'); }),
    barco: p('Barco', 'Puerto', 5, 14, (g) => { g.beginPath(); g.moveTo(0, -7); g.quadraticCurveTo(3.4, -2, 2, 7); g.lineTo(-2, 7); g.quadraticCurveTo(-3.4, -2, 0, -7); g.fillStyle = '#8a5a30'; g.fill(); g.strokeStyle = '#3a2414'; g.lineWidth = .35; g.stroke(); caja(g, 0, -1, 6, 3.4, '#f0e8d4'); caja(g, 0, 3.4, 4.6, 2.2, '#e4dac0'); disco(g, 0, -1, .5, '#5a3c22'); }),
    bote: p('Bote', 'Puerto', 2, 5, (g) => { g.beginPath(); g.ellipse(0, 0, 1.1, 2.5, 0, 0, 7); g.fillStyle = '#9a6a3c'; g.fill(); caja(g, 0, 0, 1.6, .4, '#5a3c22'); }),
    puente: p('Puente', 'Puerto', 7, 16, (g, E) => { caja(g, 0, 0, 7, 16, E.muro); caja(g, 0, 0, 5, 16, E.calle); for (const y of [-7.4, -2.5, 2.5, 7.4]) for (const x of [-3.4, 3.4]) disco(g, x, y, .8, E.piedra); }),
    ruina: p('Ruina', 'Puerto', 8, 7, (g, E) => { g.strokeStyle = E.piedra; g.lineWidth = 1; g.setLineDash([3, 1.2, 1.5, 1]); g.strokeRect(-3.5, -3, 7, 6); g.setLineDash([]); for (const [x, y, r] of [[-1, 0, .8], [1.4, 1.2, .6], [1, -1.4, .5]]) disco(g, x, y, r, tinte(E.piedra, .7)); })
  };
})();
