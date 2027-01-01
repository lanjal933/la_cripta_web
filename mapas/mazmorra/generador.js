// Generador de mazmorras: salas amuebladas, temas y formas de repartirlas. Usa `plan` y `catalogo`, de editor.js.
'use strict';

// ───────── Generador ─────────
const azar = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const suerte = (p) => Math.random() < p;
const mezclar = (l) => l.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
const objeto = (id, x, y, giro = 0, esc = 1) => plan.objetos.push({ id, x, y, giro, esc, oculto: !!catalogo.find((c) => c.id === id)?.oculto });
const pisoN = (id) => pisos.find((p) => p.id === id)?.n || 0;
function embaldosar([x, y, w, h], id) { const n = pisoN(id); for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (dentroMapa(i, j)) plan.piso[j * plan.cols + i] = n; }
function inundar([x, y, w, h], tipo) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (dentroMapa(i, j) && plan.grilla[j * plan.cols + i]) plan.terreno[j * plan.cols + i] = tipo; }
const esPiso = (i, j) => dentroMapa(i, j) && plan.grilla[j * plan.cols + i] > 0;

/** Cómo se amuebla cada sala: s = { x, y, w, h }, p(objeto, x, y, giro, escala) redondea a media casilla. */
const RECETAS = {
  cripta: ['Cripta', (s, p) => { for (let x = s.x + 1.5; x <= s.x + s.w - 1.5; x += 2) p(suerte(.75) ? 'sarcofago' : 'ataud', x, s.y + s.h / 2); p('huesos', s.x + .8, s.y + s.h - .8); p('velas', s.x + s.w - .5, s.y + .5); }],
  tesoro: ['Tesoro', (s, p) => { p('cofreA', s.x + s.w / 2, s.y + 1); p('tesoro', s.x + s.w / 2 + 1, s.y + 1); p('tesoro', s.x + s.w / 2 - 1, s.y + 1.5); p('jarron', s.x + .5, s.y + .5); p('estatua', s.x + s.w - 1, s.y + s.h - 1); p('placa', s.x + s.w / 2, s.y + 2.5); }],
  deposito: ['Depósito', (s, p) => { p('barril', s.x + .5, s.y + .5); p('barril', s.x + 1.5, s.y + .5); p('cajones', s.x + s.w - 1, s.y + 1); p('cajon', s.x + .5, s.y + 1.5, 20); p('bolsas', s.x + 1, s.y + s.h - .5); p('barrilA', s.x + s.w - 1, s.y + s.h - .5); }],
  comedor: ['Comedor', (s, p) => { const x = s.x + s.w / 2, y = s.y + s.h / 2; p('mesa', x, y); for (const a of [-.5, .5]) { p('silla', x + a, y - 1); p('silla', x + a, y + 1, 180); } p('candelabro', s.x + .5, s.y + s.h - .5); }],
  santuario: ['Santuario', (s, p) => { embaldosar([s.x + (s.w >> 1) - 1, s.y + 1, s.w & 1 ? 3 : 2, s.h - 1], 'alfombra'); p('altar', s.x + s.w / 2, s.y + 1); p('candelabro', s.x + .5, s.y + .5); p('candelabro', s.x + s.w - .5, s.y + .5); }],
  derrumbe: ['Derrumbe', (s, p) => { p('escombros', s.x + s.w - 1, s.y + 1); p('roca', s.x + s.w - 1, s.y + 1); p('columnaRota', s.x + s.w / 2, s.y + s.h / 2, 45); p('huesos', s.x + 1, s.y + s.h - 1, 90); p('telarana', s.x + .5, s.y + .5); }],
  biblioteca: ['Biblioteca', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'madera'); for (let x = s.x + 1; x <= s.x + s.w - 1; x += 2) p('estante', x, s.y + .25); p('escritorio', s.x + s.w / 2, s.y + s.h - 1.5); p('silla', s.x + s.w / 2, s.y + s.h - .5, 180); p('atril', s.x + .5, s.y + s.h - 1); }],
  trono: ['Salón del trono', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'damero'); embaldosar([s.x + (s.w >> 1) - 1, s.y, s.w & 1 ? 3 : 2, s.h], 'alfombra'); p('trono', s.x + s.w / 2, s.y + 1); p('brasero', s.x + .5, s.y + 1); p('brasero', s.x + s.w - .5, s.y + 1); }],
  prision: ['Prisión', (s, p) => { for (let x = s.x + 1; x <= s.x + s.w - 1; x += 1.5) p('reja', x, s.y + 1); p('cadenas', s.x + s.w - 1, s.y + s.h - .5, 180); p('potro', s.x + 1, s.y + s.h - 1.5, 90); p('sangre', s.x + s.w / 2, s.y + s.h / 2); }],
  armeria: ['Armería', (s, p) => { p('armero', s.x + 1, s.y + .5); p('maniqui', s.x + s.w - .5, s.y + .5); p('maniqui', s.x + s.w - 1.5, s.y + .5); p('yunque', s.x + s.w / 2, s.y + s.h / 2); p('cajon', s.x + .5, s.y + s.h - .5); }],
  forja: ['Fragua', (s, p) => { p('forja', s.x + s.w / 2, s.y + 1); p('yunque', s.x + s.w / 2, s.y + 2.5); p('carbon', s.x + .5, s.y + .5); p('armero', s.x + 1, s.y + s.h - .5); p('barril', s.x + s.w - .5, s.y + s.h - .5); }],
  laboratorio: ['Laboratorio', (s, p) => { p('alquimia', s.x + 1.5, s.y + .5); p('caldero', s.x + s.w / 2, s.y + s.h / 2); p('estante', s.x + s.w - 1, s.y + .25); p('baba', s.x + s.w - 1, s.y + s.h - 1); }],
  ritual: ['Ritual', (s, p) => { const x = s.x + s.w / 2, y = s.y + s.h / 2; p('circulo', x, y); for (const [a, b] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) p('velas', x + a, y + b, 0, .8); p('gargola', s.x + 1, s.y + .5); }],
  fuente: ['Fuente', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'marmol'); p('fuente', s.x + s.w / 2, s.y + s.h / 2); p('banco', s.x + 1, s.y + .5); p('banco', s.x + s.w - 1, s.y + .5); }],
  estanque: ['Estanque', (s, p) => { inundar([s.x + 1, s.y + 1, s.w - 2, s.h - 2], 1); p('nenufares', s.x + s.w / 2, s.y + s.h / 2); p('estatua', s.x + .5, s.y + .5); }],
  foso: ['Foso', (s, p) => { const y = s.y + (s.h >> 1) - 1; inundar([s.x, y, s.w, 2], plan.estilo === 'volcan' ? 2 : 3); p('puente', s.x + s.w / 2, y + 1); }],
  lava: ['Pozo de lava', (s, p) => { inundar([s.x + 1, s.y + 1, s.w - 2, s.h - 3], 2); p('obelisco', s.x + .5, s.y + .5); p('cadenas', s.x + s.w - 1, s.y + s.h - .5); }],
  dormitorio: ['Dormitorio', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'madera'); for (let x = s.x + 1; x <= s.x + s.w - 1; x += 2) p('cama', x, s.y + 1); p('cofre', s.x + .5, s.y + s.h - .5); p('alfombraA', s.x + s.w / 2, s.y + s.h - 1, 90, .5); }],
  nido: ['Nido', (s, p) => { p('nido', s.x + s.w / 2, s.y + s.h / 2); p('telarana', s.x + 1, s.y + 1); p('telarana', s.x + s.w - 1, s.y + s.h - 1); p('huesos', s.x + s.w - 1, s.y + 1); p('huesos', s.x + 1, s.y + s.h - 1, 60); }],
  profano: ['Altar profano', (s, p) => { p('altarSangre', s.x + s.w / 2, s.y + 1); p('sangre', s.x + s.w / 2, s.y + 2.5); p('ojo', s.x + 1, s.y + s.h - 1); p('tentaculos', s.x + s.w - 1, s.y + s.h - 1, 0, .8); }],
  portal: ['Portal', (s, p) => { p('portal', s.x + s.w / 2, s.y + s.h / 2); p('obelisco', s.x + .5, s.y + .5); p('obelisco', s.x + s.w - .5, s.y + .5); }],
  jardin: ['Jardín', (s, p) => { embaldosar([s.x + 1, s.y + 1, s.w - 2, s.h - 2], 'pasto'); p('arbol', s.x + s.w / 2, s.y + s.h / 2, 0, .8); p('flores', s.x + 1.5, s.y + 1.5); p('arbustoF', s.x + s.w - 1.5, s.y + s.h - 1.5); p('enredadera', s.x + 1, s.y + s.h - .5); }],
  veta: ['Veta', (s, p) => { p('veta', s.x + .5, s.y + .5); p('veta', s.x + s.w - .5, s.y + 1, 60); p('pico', s.x + 1.5, s.y + 1.5); p('carbon', s.x + s.w - 1, s.y + s.h - 1); p('farol', s.x + s.w / 2, s.y + .5); }],
  campamento: ['Campamento', (s, p) => { p('fogata', s.x + s.w / 2, s.y + s.h / 2); p('bolsa', s.x + 1, s.y + 1.5); p('bolsa', s.x + s.w - 1, s.y + 1.5, 15); p('troncos', s.x + 1, s.y + s.h - .5); }]
};
/** estilo: con qué se dibuja · arma: función que reparte las salas · ancho de pasillo, canal y rieles solo para arma 'salas' */
Object.assign(RECETAS, {
  observatorio: ['Observatorio', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'mosaico'); p('telescopio', s.x + s.w / 2, s.y + 1.5); p('globo', s.x + .7, s.y + s.h - .7); p('lamparaA', s.x + s.w - .6, s.y + .6); p('escritorio', s.x + s.w - 1.5, s.y + s.h - 1); }],
  aposentos: ['Aposentos', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'parquet'); p('camaReal', s.x + s.w / 2, s.y + 1.3); p('piano', s.x + .9, s.y + s.h - 1.1, 90); p('candelabro', s.x + s.w - .5, s.y + .5); p('monedas', s.x + s.w - 1, s.y + s.h - .8); }],
  verdugo: ['Patíbulo', (s, p) => { p('guillotina', s.x + s.w / 2, s.y + 1.3); p('jaula', s.x + .7, s.y + .7); p('jaula', s.x + s.w - .7, s.y + .7); p('sangre', s.x + s.w / 2, s.y + s.h - 1.2); p('cadenas', s.x + .6, s.y + s.h - .6); }],
  osario: ['Osario', (s, p) => { for (let x = s.x + 1.2; x <= s.x + s.w - 1.2; x += 2.2) { p('osario', x, s.y + .6); p('velas', x, s.y + s.h - .6); } p('pentagrama', s.x + s.w / 2, s.y + s.h / 2, 0, .8); }],
  maquinas: ['Sala de máquinas', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'metal'); p('engranaje', s.x + 1, s.y + 1); p('engranaje', s.x + 2.3, s.y + 1.4, 20, .7); p('engranaje', s.x + s.w - 1, s.y + s.h - 1, 0, 1.2); p('palanca', s.x + s.w - .6, s.y + .6); p('cajon', s.x + .6, s.y + s.h - .6); }],
  coloso: ['Sala del coloso', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'obsidiana'); p('estatuaG', s.x + s.w / 2, s.y + 1.4); p('pebetero', s.x + .6, s.y + s.h - .6); p('pebetero', s.x + s.w - .6, s.y + s.h - .6); }]
});
Object.assign(RECETAS, {
  guarida: ['Guarida del dragón', (s, p) => { p('craneoG', s.x + s.w / 2, s.y + 1.5); for (const [a, b] of [[-1, 3], [0, 3.2], [1, 3], [-2, 2], [2, 2]]) p('tesoro', s.x + s.w / 2 + a, s.y + b); p('lingotes', s.x + 1, s.y + s.h - 1); p('nido', s.x + s.w - 1, s.y + s.h - 1); p('quemado', s.x + s.w / 2, s.y + s.h / 2); p('cofreA', s.x + s.w - 1, s.y + .6); }],
  guerra: ['Sala de guerra', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'alfombraAzul'); const x = s.x + s.w / 2, y = s.y + s.h / 2; p('mesaGuerra', x, y); for (const a of [-.5, .5]) { p('silla', x + a, y - 1.5); p('silla', x + a, y + 1.5, 180); } p('estandarte', s.x + .6, s.y + .6); p('estandarte', s.x + s.w - .6, s.y + .6); p('atlas', x, s.y + .3); }],
  banos: ['Baños', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'terracota'); if (s.w > 5 && s.h > 4) inundar([s.x + 2, s.y + 1, s.w - 4, s.h - 3], 1); else p('banera', s.x + s.w / 2, s.y + s.h / 2); p('banco', s.x + s.w / 2, s.y + s.h - .5); p('anforas', s.x + .8, s.y + .7); p('espejo', s.x + s.w - .7, s.y + .5); }],
  salon: ['Salón', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'parquet'); p('chimenea', s.x + s.w / 2, s.y + .4); p('divan', s.x + s.w / 2, s.y + 2.5, 180); p('arpa', s.x + s.w - .8, s.y + .9); p('piel', s.x + s.w / 2, s.y + 1.5); p('mesaRedonda', s.x + 1, s.y + s.h - 1); p('espejo', s.x + .7, s.y + .5); }],
  archivo: ['Archivo', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'terracota'); for (let x = s.x + 1; x <= s.x + s.w - 1; x += 2) { p('atlas', x, s.y + .3); if (s.h > 5) p('estante', x, s.y + 2.5); } p('escritorio', s.x + s.w / 2, s.y + s.h - 1); p('reloj', s.x + s.w - .6, s.y + s.h - .6); }],
  calderas: ['Sala de calderas', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'hexagonos'); p('caldera', s.x + s.w / 2, s.y + 1); p('tuberias', s.x + 1, s.y + s.h - .5); p('tablero', s.x + s.w - 1, s.y + s.h - .5); p('carbon', s.x + .7, s.y + .7); inundar([s.x + s.w - 1, s.y, 1, 2], 11); }],
  automatas: ['Taller de autómatas', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'metal'); for (let x = s.x + 1; x <= s.x + s.w - 1; x += 1.5) p('automata', x, s.y + .7); p('bobina', s.x + s.w / 2, s.y + s.h / 2 + .5); p('escritorio', s.x + 1, s.y + s.h - .6); p('engranaje', s.x + s.w - 1, s.y + s.h - 1); }],
  calaveras: ['Foso de calaveras', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'huesera'); p('tronoHuesos', s.x + s.w / 2, s.y + .9); p('calaveras', s.x + .8, s.y + s.h - .8); p('calaveras', s.x + s.w - .8, s.y + s.h - .8); p('costillar', s.x + s.w / 2, s.y + s.h - 2, 90, .7); p('cirios', s.x + 1, s.y + .4); p('cirios', s.x + s.w - 1, s.y + .4); }],
  tumbas: ['Tumbas saqueadas', (s, p) => { for (let x = s.x + 1.2; x <= s.x + s.w - 1; x += 2.5) p(suerte(.6) ? 'sarcofagoA' : 'fosa', x, s.y + s.h / 2); p('angel', s.x + s.w / 2, s.y + .6); p('cirios', s.x + 1, s.y + s.h - .4); }],
  circulo: ['Círculo de menhires', (s, p) => { const x = s.x + s.w / 2, y = s.y + s.h / 2, r = Math.min(s.w, s.h) / 2 - .6; embaldosar([s.x + 1, s.y + 1, s.w - 2, s.h - 2], 'musgo'); for (let n = 0; n < 7; n++) p('menhir', x + Math.cos(n * .898) * r, y + Math.sin(n * .898) * r, n * 51); p('circulo', x, y, 0, .7); }],
  gimnasio: ['Patio de armas', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'arena'); p('diana', s.x + 1, s.y + .6); p('diana', s.x + 2.5, s.y + .6); p('maniqui', s.x + s.w - 1, s.y + 1); p('maniqui', s.x + s.w - 1, s.y + 2.5); p('armero', s.x + s.w / 2, s.y + s.h - .5); p('sangre', s.x + s.w / 2, s.y + s.h / 2, 0, .6); }],
  tormento: ['Cámara de tormentos', (s, p) => { p('dama', s.x + s.w / 2, s.y + .7); p('potro', s.x + 1, s.y + s.h / 2); p('jaulaR', s.x + s.w - .7, s.y + .7); p('cepo', s.x + s.w - 1, s.y + s.h - .6); p('sierra', s.x + s.w / 2, s.y + s.h / 2 + .5); p('sangre', s.x + s.w / 2, s.y + 2); }],
  boveda: ['Bóveda', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'granito'); for (let x = s.x + 1; x <= s.x + s.w - 1; x += 1.5) p('lingotes', x, s.y + .6); p('cofre', s.x + .8, s.y + s.h - .5); p('cofreA', s.x + s.w - .8, s.y + s.h - .6); p('dardos', s.x + s.w / 2, s.y + s.h - 1); p('orbe', s.x + s.w / 2, s.y + s.h / 2); }],
  capilla: ['Capilla de luz', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'marmol'); p('orbe', s.x + s.w / 2, s.y + .8); p('angel', s.x + 1, s.y + .7); p('angel', s.x + s.w - 1, s.y + .7); for (let y = s.y + 2.5; y < s.y + s.h - .5; y++) { p('banco', s.x + s.w / 2 - 1.3, y); p('banco', s.x + s.w / 2 + 1.3, y); } }],
  arboleda: ['Arboleda feérica', (s, p) => { embaldosar([s.x + 1, s.y + 1, s.w - 2, s.h - 2], 'petalos'); p('arbolF', s.x + s.w / 2, s.y + s.h / 2, 0, .8); p('enredFlor', s.x + s.w / 2, s.y + .4); p('menhir', s.x + .7, s.y + .7); p('hongosL', s.x + s.w - .8, s.y + s.h - .8); p('capullo', s.x + .8, s.y + s.h - 1); }],
  arrecife: ['Arrecife', (s, p) => { inundar([s.x + 1, s.y + 1, s.w - 2, s.h - 2], 12); p('coral', s.x + .8, s.y + .8); p('coral', s.x + s.w - .8, s.y + s.h - .8, 90); p('coral', s.x + s.w - .8, s.y + .8, 200, .8); p('ancla', s.x + .8, s.y + s.h - .8); }],
  bodega: ['Bodega', (s, p) => { for (let y = s.y + .6; y < s.y + s.h - .4; y += 1) p('barrilA', s.x + .7, y); p('cajones', s.x + s.w - 1, s.y + 1); p('soga', s.x + s.w / 2, s.y + .6); p('balas', s.x + s.w - .6, s.y + s.h - .6); p('estanteria', s.x + s.w / 2, s.y + s.h - .3, 180); p('bolsas', s.x + 2, s.y + s.h - 1.2); }],
  camarote: ['Camarote', (s, p) => { for (let x = s.x + .7; x < s.x + s.w - 1; x += 1.3) p('hamaca', x, s.y + 1.2); p('cofre', s.x + s.w - .7, s.y + .5); p('mesaRedonda', s.x + s.w / 2, s.y + s.h - 1); p('banqueta', s.x + s.w / 2 - 1, s.y + s.h - 1); p('farol', s.x + s.w - .5, s.y + s.h - .5); }],
  capitan: ['Camarote del capitán', (s, p) => { embaldosar([s.x, s.y, s.w, s.h], 'alfombra'); p('mesaGuerra', s.x + s.w / 2, s.y + s.h / 2); p('camaDoble', s.x + 1, s.y + 1.1); p('globo', s.x + s.w - .7, s.y + .7); p('cofre', s.x + s.w - .7, s.y + s.h - .5); p('farol', s.x + .5, s.y + s.h - .5); }]
});
const TEMAS = [
  ['enana', 'Fortaleza enana', { estilo: 'enano', arma: 'salas', ancho: 3, rieles: true, final: 'boveda', salas: ['forja', 'boveda', 'armeria', 'guerra', 'comedor', 'veta', 'deposito', 'tumbas', 'calderas', 'trono'] }],
  ['mansion', 'Mansión señorial', { estilo: 'taberna', arma: 'planta', pasillo: 'alfombra', salas: ['salon', 'aposentos', 'comedor', 'biblioteca', 'banos', 'dormitorio', 'archivo', 'deposito', 'observatorio', 'guerra', 'jardin'] }],
  ['castillo', 'Castillo con murallas', { estilo: 'cripta', arma: 'castillo', salas: ['trono', 'guerra', 'aposentos', 'comedor', 'capilla', 'armeria', 'biblioteca', 'prision', 'deposito', 'salon'] }],
  ['laberinto', 'Laberinto del minotauro', { estilo: 'desierto', arma: 'laberinto', final: 'guarida', salas: ['tesoro', 'osario', 'santuario', 'nido', 'tormento', 'fuente'] }],
  ['galeon', 'Galeón', { estilo: 'barco', arma: 'barco' }],
  ['celestial', 'Ciudadela celestial', { estilo: 'celestial', arma: 'salas', redondas: .6, final: 'capilla', salas: ['capilla', 'fuente', 'observatorio', 'jardin', 'trono', 'archivo', 'banos', 'coloso'] }],
  ['huesos', 'Catacumba de huesos', { estilo: 'huesos', arma: 'salas', final: 'calaveras', salas: ['calaveras', 'osario', 'tumbas', 'cripta', 'tormento', 'ritual', 'foso'] }],
  ['feerico', 'Corte feérica', { estilo: 'feerico', arma: 'caverna', charco: 12, cosas: ['arbolF', 'arbolF', 'cerezo', 'hongosL', 'flores', 'menhir', 'capullo', 'arbustoF', 'helecho', 'hongos'], luces: ['hongosL', 'cristalG'] }],
  ['astral', 'Santuario astral', { estilo: 'astral', arma: 'salas', redondas: .85, final: 'portal', salas: ['portal', 'circulo', 'observatorio', 'ritual', 'capilla', 'coloso', 'archivo'] }],
  ['mecanica', 'Fortaleza mecánica', { estilo: 'mecanico', arma: 'planta', pasillo: 'hexagonos', salas: ['calderas', 'automatas', 'maquinas', 'laboratorio', 'deposito', 'prision', 'guerra', 'boveda'] }],
  ['dragon', 'Guarida del dragón', { estilo: 'volcan', arma: 'salas', ancho: 3, final: 'guarida', salas: ['lava', 'tesoro', 'derrumbe', 'nido', 'foso', 'tumbas', 'lava'] }],
  ['arrecife', 'Gruta del arrecife', { estilo: 'coral', arma: 'caverna', charco: 12, cosas: ['coral', 'coral', 'roca', 'rocas', 'anforas', 'ancla', 'cristalG', 'tesoro', 'costillar'], luces: ['cristalG', 'cristales'] }],
  ['vampiro', 'Castillo vampírico', { estilo: 'sombras', arma: 'salas', salas: ['aposentos', 'comedor', 'biblioteca', 'cripta', 'verdugo', 'osario', 'santuario', 'profano'] }],
  ['palacio', 'Palacio dorado', { estilo: 'oro', arma: 'salas', salas: ['trono', 'aposentos', 'tesoro', 'jardin', 'fuente', 'observatorio', 'comedor', 'coloso'] }],
  ['sumergido', 'Templo sumergido', { estilo: 'coral', arma: 'salas', salas: ['arrecife', 'estanque', 'santuario', 'coloso', 'estanque', 'tesoro', 'portal', 'derrumbe'] }],
  ['relojero', 'Torre del artífice', { estilo: 'taberna', arma: 'salas', salas: ['maquinas', 'maquinas', 'observatorio', 'laboratorio', 'biblioteca', 'deposito', 'forja'] }],
  ['libre', 'Mazmorra (estilo elegido)', { arma: 'salas', salas: ['cripta', 'tesoro', 'deposito', 'comedor', 'santuario', 'derrumbe', 'biblioteca', 'armeria', 'prision'] }],
  ['cripta', 'Cripta', { estilo: 'cripta', arma: 'salas', salas: ['cripta', 'cripta', 'ritual', 'santuario', 'derrumbe', 'nido', 'foso', 'tesoro', 'biblioteca'] }],
  ['caverna', 'Caverna', { estilo: 'cripta', arma: 'caverna', charco: 1, cosas: ['estalagmita', 'estalagmita', 'roca', 'rocas', 'cristales', 'hongos', 'huesos', 'charco', 'escombros'], luces: ['cristales', 'fogata'] }],
  ['mina', 'Mina', { estilo: 'mina', arma: 'salas', ancho: 3, rieles: true, salas: ['veta', 'veta', 'deposito', 'campamento', 'forja', 'derrumbe'] }],
  ['templo', 'Templo', { estilo: 'templo', arma: 'templo' }],
  ['taberna', 'Taberna', { estilo: 'taberna', arma: 'taberna' }],
  ['bosque', 'Ruinas en el bosque', { estilo: 'bosque', arma: 'bosque' }],
  ['selva', 'Templo en la selva', { estilo: 'selva', arma: 'salas', salas: ['arboleda', 'circulo', 'jardin', 'estanque', 'derrumbe', 'santuario', 'tesoro', 'nido', 'jardin', 'foso'] }],
  ['volcan', 'Forja volcánica', { estilo: 'volcan', arma: 'salas', salas: ['forja', 'lava', 'foso', 'armeria', 'prision', 'tesoro', 'lava', 'trono'] }],
  ['cloaca', 'Alcantarilla', { estilo: 'cloaca', arma: 'salas', ancho: 3, canal: 1, salas: ['laboratorio', 'deposito', 'nido', 'estanque', 'prision'] }],
  ['hongos', 'Gruta de hongos', { estilo: 'hongos', arma: 'caverna', charco: 9, cosas: ['hongoG', 'hongoG', 'hongos', 'hongosL', 'hongosL', 'helecho', 'estalagmita', 'nido', 'raices'], luces: ['hongosL', 'cristalesR'] }],
  ['hielo', 'Caverna de hielo', { estilo: 'hielo', arma: 'caverna', charco: 6, cosas: ['roca', 'estalagmita', 'cristales', 'huesos', 'costillar', 'rocas'], luces: ['cristales', 'fogata'] }],
  ['abismo', 'Santuario abismal', { estilo: 'abismo', arma: 'salas', salas: ['profano', 'ritual', 'portal', 'nido', 'foso', 'prision', 'trono'] }],
  ['desierto', 'Tumba del desierto', { estilo: 'desierto', arma: 'salas', salas: ['cripta', 'tesoro', 'trono', 'derrumbe', 'foso', 'fuente', 'cripta'] }]
];
const redondo = (id, x, y, giro = 0, esc = 1) => objeto(id, Math.round(x * 2) / 2, Math.round(y * 2) / 2, giro, esc);
const nota = (x, y, texto) => plan.notas.push({ x, y, texto });

/** Cantidad de salas elegida en el panel: 0.6, 1 o 1.5. */
const cuantas = () => +($('densidad')?.value) || 1;
function enForma(s, i, j) {
  const a = Math.min(i - s.x, s.x + s.w - 1 - i), b = Math.min(j - s.y, s.y + s.h - 1 - j);
  if (s.forma === 'ochava') return a + b >= (s.w > 7 && s.h > 5 ? 2 : 1);
  if (s.forma === 'cruz') return a > 1 || b > 1;
  if (s.forma === 'redonda') return ((i + .5 - s.x - s.w / 2) / (s.w / 2)) ** 2 + ((j + .5 - s.y - s.h / 2) / (s.h / 2)) ** 2 <= 1.02;
  return true;
}
/** Camino más corto entre dos casillas sin pisar lo reservado. */
function rodear([ax, ay], [bx, by], reservado) {
  const { cols, filas } = plan, de = new Map([[ay * cols + ax, -1]]), meta = by * cols + bx;
  for (const n of de.keys()) {
    if (n === meta) { const c = []; for (let q = n; q >= 0; q = de.get(q)) c.unshift([q % cols, q / cols | 0]); return c; }
    const i = n % cols, j = n / cols | 0;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { const m = b * cols + a; if (a > 0 && b > 0 && a < cols - 1 && b < filas - 1 && !de.has(m) && (!reservado.has(m) || m === meta)) de.set(m, n); }
  }
  return null;
}
/** Amuebla un lugar con su receta, sin encimar muebles ni meterlos en la roca. Las salas muy anchas llevan dos recetas. */
function amueblar(s, clave, otra) {
  if (otra && s.w > 10 && !s.forma) { const m = s.w >> 1; amueblar({ ...s, w: m }, clave); amueblar({ ...s, x: s.x + m, w: s.w - m }, otra); return; }
  if (otra && s.h > 11 && !s.forma) { const m = s.h >> 1; amueblar({ ...s, h: m }, clave); amueblar({ ...s, y: s.y + m, h: s.h - m }, otra); return; }
  const [nombre, amoblar] = RECETAS[clave], propios = [], medida = (o) => { const d = catalogo.find((c) => c.id === o.id); return d && !d.plano ? Math.min(...d.r) * (o.esc || 1) : 0; };
  amoblar(s, (id, x, y, giro, esc = 1) => {
    const o = { id, x: Math.round(x * 2) / 2, y: Math.round(y * 2) / 2, esc }, r = medida(o), cabe = (a, b) => a >= s.x && a <= s.x + s.w && b >= s.y && b <= s.y + s.h && esPiso(Math.min(Math.floor(a), s.x + s.w - 1), Math.min(Math.floor(b), s.y + s.h - 1));
    if (!cabe(o.x, o.y) || r && propios.some((q) => Math.hypot(q.x - o.x, q.y - o.y) < (q.r + r) * .7)) return;
    if (r) propios.push({ ...o, r });
    redondo(id, x, y, giro, esc);
  });
  nota(s.x + s.w / 2, s.y + s.h / 2, nombre);
}

const ARMADORES = {
  /** hechas: lugares ya dibujados a los que hay que llegar · reservado: casillas que los pasillos tienen que rodear */
  salas(t, hechas = [], reservado = new Set()) {
    const area = plan.cols * plan.filas, chico = area < 260, ancho = chico ? 1 : t.ancho || 1, aire = ancho > 1 ? 3 : chico ? 0 : 1, grande = area > 2000, salas = [];
    const meta = Math.max(2, Math.round((area - reservado.size) / (ancho > 1 ? 125 : chico ? 55 : 90) * cuantas()));
    const libre = (x, y, w, h) => { for (let j = y - 1; j <= y + h; j++) for (let i = x - 1; i <= x + w; i++) if (reservado.has(j * plan.cols + i)) return false; return true; };
    if (area < 130 && !hechas.length) { // plano de un solo encuentro: una sala que lo llena
      const w = azar(plan.cols - 4, plan.cols - 2), h = azar(plan.filas - 3, plan.filas - 2), x = plan.cols - w >> 1, y = plan.filas - h >> 1;
      salas.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1), forma: ['', 'ochava', w > 6 ? 'cruz' : ''][azar(0, 2)] });
    } else for (let i = 0; i < 400 + meta * 60 && salas.length < meta; i++) {
      if (chico && i % 40 === 39 && salas.length < 2) salas.length = 0; // quedó una sola: se prueba de nuevo
      const min = chico ? 3 : ancho > 1 ? 5 : 4, enorme = grande && suerte(.22), lado = !chico && salas.length && suerte(t.redondas || .1) ? azar(7, enorme ? 11 : 8) : 0; // lado: sala redonda
      const w = lado ? Math.min(lado, plan.cols - 3, plan.filas - 3) : Math.min(plan.cols - 3, enorme ? azar(9, 13) : azar(min, area < 140 ? 4 : chico ? 5 : 8)), h = lado ? w : Math.min(plan.filas - 3, enorme ? azar(7, 9) : azar(min, chico ? 4 : 6)), x = azar(1, plan.cols - w - 1), y = azar(1, plan.filas - h - 1);
      if (!libre(x, y, w, h)) continue;
      if (salas.every((s) => x > s.x + s.w + aire || s.x > x + w + aire || y > s.y + s.h + aire || s.y > y + h + aire)) salas.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1), forma: lado ? 'redonda' : salas.length && w > 5 && h > 4 ? suerte(.25) ? 'ochava' : suerte(.12) && w > 6 && h > 5 ? 'cruz' : '' : '' });
    }
    const deSala = (i, j) => dentro[j * plan.cols + i] === 1, dentro = new Uint8Array(area);
    for (const s of salas) for (let j = s.y; j < s.y + s.h; j++) for (let i = s.x; i < s.x + s.w; i++) if (enForma(s, i, j)) plan.grilla[j * plan.cols + i] = dentro[j * plan.cols + i] = 1;
    for (const s of hechas) for (let j = s.y; j < s.y + s.h; j++) for (let i = s.x; i < s.x + s.w; i++) dentro[j * plan.cols + i] = 1;
    const unidas = [...hechas, ...salas].slice(0, 1), canal = new Set(), via = new Map(), pares = new Set(), par = (a, b) => [a, b].map((q) => q.x + ',' + q.y).sort().join('|');
    function unir(s, o) {
      pares.add(par(s, o));
      let i = s.cx, j = s.cy, camino = [[i, j]];
      for (const eje of suerte(.5) ? [0, 1] : [1, 0]) {
        if (eje === 0) while (i !== o.cx) { i += Math.sign(o.cx - i); camino.push([i, j]); }
        else while (j !== o.cy) { j += Math.sign(o.cy - j); camino.push([i, j]); }
      }
      if (camino.some(([a, b]) => reservado.has(b * plan.cols + a))) camino = rodear([s.cx, s.cy], [o.cx, o.cy], reservado) || camino;
      const m = ancho >> 1;
      for (const [a, b] of camino) for (let q = -m; q <= m; q++) for (let r = -m; r <= m; r++) { const x = a + r, y = b + q; if (x > 0 && y > 0 && x < plan.cols - 1 && y < plan.filas - 1 && !reservado.has(y * plan.cols + x)) plan.grilla[y * plan.cols + x] ||= 1; }
      if (ancho === 1) for (let n = 1; n < camino.length; n++) { // puertas donde el pasillo entra a una sala
        const [a, b] = camino[n - 1], [c, d] = camino[n];
        if (deSala(a, b) === deSala(c, d)) continue;
        const puerta = a !== c ? { x: Math.max(a, c), y: b, v: true } : { x: a, y: Math.max(b, d), v: false };
        if (!plan.puertas.some((q) => misma(q, puerta))) plan.puertas.push({ ...puerta, tipo: suerte(.1) ? 'secreta' : suerte(.08) ? 'reja' : 'normal' });
      }
      if (t.canal) for (const [a, b] of camino) if (!deSala(a, b)) canal.add(b * plan.cols + a);
      if (t.rieles && camino.length > 1) camino.forEach(([a, b], n) => { // riel recto o en curva según de dónde viene y adónde va
        const clave = b * plan.cols + a; if (via.has(clave)) return;
        const ant = camino[n - 1] || [2 * a - camino[n + 1][0], 2 * b - camino[n + 1][1]], sig = camino[n + 1] || [2 * a - ant[0], 2 * b - ant[1]];
        if (ant[0] === sig[0]) via.set(clave, ['rieles', 0]);
        else if (ant[1] === sig[1]) via.set(clave, ['rieles', 90]);
        else { const der = ant[0] > a || sig[0] > a, abajo = ant[1] > b || sig[1] > b; via.set(clave, ['rielesC', der ? abajo ? 0 : 270 : abajo ? 90 : 180]); }
      });
    }
    const lejos = (a, b) => Math.hypot(a.cx - b.cx, a.cy - b.cy), faltan = [...hechas, ...salas].slice(1);
    while (faltan.length) { // siempre la sala suelta más cercana a las ya unidas: pasillos cortos
      let m = [1e9]; faltan.forEach((s, n) => { for (const o of unidas) { const d = lejos(s, o); if (d < m[0]) m = [d, n, o]; } });
      const [s] = faltan.splice(m[1], 1); unir(s, m[2]); unidas.push(s);
    }
    for (const s of mezclar(salas).slice(0, salas.length / 6)) { // algunas vueltas, para que no sea todo ida y vuelta por el mismo lugar
      const o = salas.filter((q) => q !== s && !pares.has(par(s, q))).sort((a, b) => lejos(a, s) - lejos(b, s))[0]; if (o && lejos(s, o) < 20) unir(s, o);
    }
    // una puerta sirve solo donde el paso quedó angosto
    plan.puertas = plan.puertas.filter((d) => { const [a, b] = d.v ? [[d.x - 1, d.y], [d.x, d.y]] : [[d.x, d.y - 1], [d.x, d.y]], tapado = ([i, j]) => d.v ? !esPiso(i, j - 1) && !esPiso(i, j + 1) : !esPiso(i - 1, j) && !esPiso(i + 1, j); return esPiso(...a) && esPiso(...b) && (tapado(a) || tapado(b) || hechas.length && reservado.has(b[1] * plan.cols + b[0])); });
    for (const n of canal) plan.terreno[n] = t.canal;
    for (const [n, [id, giro]] of via) objeto(id, n % plan.cols + .5, (n / plan.cols | 0) + .5, giro);
    const temas = mezclar([...new Set(t.salas)]), entrada = salas[0], jefe = t.final && salas.length > 2 ? salas.reduce((a, b) => lejos(b, entrada) > lejos(a, entrada) ? b : a) : null;
    if (!entrada) return;
    salas.forEach((s, n) => {
      const clave = s === jefe ? t.final : temas[(n - 1 + temas.length) % temas.length], luz = t.rieles ? 'farol' : 'antorcha';
      if (n === 0) { redondo('escalera', s.x + s.w - 1, s.y + 1); if (salas.length > 1) nota(s.x + s.w / 2, s.y + s.h / 2, 'Entrada'); } if (n || salas.length === 1) amueblar(s, clave, temas[n * 3 % temas.length]);
      if (salas.length === 1) plan.objetos = plan.objetos.filter((o) => o.id === 'escalera' || Math.hypot(o.x - s.x - s.w + 1, o.y - s.y - 1) > 1.3);
      // antorchas pegadas a la pared de arriba y de abajo
      const costado = s.forma ? s.w / 2 - .5 : 1;
      objeto(luz, s.x + costado, s.y + .15); objeto(luz, s.x + s.w - costado, s.y + s.h - .15);
      if (s.w > 8) { objeto(luz, s.x + s.w - costado, s.y + .15); objeto(luz, s.x + costado, s.y + s.h - .15); }
      if (s.w >= 7 && s.h >= 6 && n && ancho === 1 && !s.forma) for (const [x, y] of [[1.5, 1.5], [s.w - 1.5, 1.5], [1.5, s.h - 1.5], [s.w - 1.5, s.h - 1.5]]) if (!plan.objetos.some((o) => Math.hypot(o.x - s.x - x, o.y - s.y - y) < 1.2)) redondo('columna', s.x + x, s.y + y);
    });
    const pasillos = plan.grilla.map((v, n) => [v, n % plan.cols, n / plan.cols | 0]).filter(([v, i, j]) => v && !deSala(i, j));
    if (ancho === 1) for (const [, i, j] of mezclar(pasillos).slice(0, 1 + area / 700)) objeto(['trampa', 'trampa', 'dardos', 'trampilla'][azar(0, 3)], i + .5, j + .5);
    else {
      const rectos = pasillos.filter(([, i, j]) => (esPiso(i - 1, j) && esPiso(i + 1, j) && !esPiso(i - 2, j) && !esPiso(i + 2, j)) || (esPiso(i, j - 1) && esPiso(i, j + 1) && !esPiso(i, j - 2) && !esPiso(i, j + 2)));
      let ultimos = [];
      for (const [, i, j] of mezclar(rectos)) {
        if (ultimos.length > 8 + area / 250 || ultimos.some(([a, b]) => Math.hypot(a - i, b - j) < 4)) continue;
        ultimos.push([i, j]);
        const vertical = esPiso(i, j - 1) && esPiso(i, j + 1) && !esPiso(i - 2, j);
        if (t.rieles) { objeto('puntal', i + .5, j + .5, vertical ? 0 : 90); if (suerte(.4) && via.get(j * plan.cols + i)?.[0] === 'rieles') objeto('vagoneta', i + .5 + (vertical ? 0 : 1), j + .5 + (vertical ? 1 : 0), vertical ? 0 : 90); }
        else if (suerte(.5)) objeto('tablones', i + .5, j + .5, vertical ? 90 : 0);
        else objeto('antorcha', i + .5 + (vertical ? -1.35 : 0), j + .5 + (vertical ? 0 : -1.35));
      }
    }
  },

  caverna(t) {
    const { cols, filas } = plan; let g = plan.grilla.map((_, n) => { const i = n % cols, j = n / cols | 0; return i < 2 || j < 2 || i > cols - 3 || j > filas - 3 || suerte(.43) ? 0 : 1; });
    for (let v = 0; v < 5; v++) g = g.map((_, n) => { const i = n % cols, j = n / cols | 0; let s = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) s += i + a >= 0 && i + a < cols && j + b >= 0 && j + b < filas ? g[(j + b) * cols + i + a] : 0; return i < 1 || j < 1 || i > cols - 2 || j > filas - 2 ? 0 : s >= 5 ? 1 : 0; });
    // queda la cueva más grande; las demás se unen con un túnel
    const grupo = new Int32Array(g.length).fill(-1), grupos = [];
    g.forEach((v, n) => { if (!v || grupo[n] >= 0) return; const l = [n]; grupo[n] = grupos.length; for (const q of l) for (const d of [1, -1, cols, -cols]) if (g[q + d] && grupo[q + d] < 0) { grupo[q + d] = grupos.length; l.push(q + d); } grupos.push(l); });
    grupos.sort((a, b) => b.length - a.length);
    if (!grupos.length || grupos[0].length < cols * filas * .12) { // en planos chicos el azar puede no dejar cueva: una sola cámara ovalada
      grupos.length = 0; grupos.push(g.map((_, n) => n).filter((n) => { const x = (n % cols + .5) / cols * 2 - 1, y = ((n / cols | 0) + .5) / filas * 2 - 1; return x * x + y * y < .62 + Math.sin(Math.atan2(y, x) * 3 + cols) * .1; }));
    }
    const abierta = [...grupos[0]];
    for (const l of grupos.slice(1)) {
      if (l.length < 9) continue;
      const a = l[azar(0, l.length - 1)], b = abierta.reduce((m, q) => { const d = Math.hypot(q % cols - a % cols, (q / cols | 0) - (a / cols | 0)); return d < m[0] ? [d, q] : m; }, [1e9, 0])[1];
      let i = a % cols, j = a / cols | 0; const bi = b % cols, bj = b / cols | 0;
      while (i !== bi || j !== bj) { if (i !== bi && (j === bj || suerte(.5))) i += Math.sign(bi - i); else j += Math.sign(bj - j); abierta.push(j * cols + i); if (i + 1 < cols - 1) abierta.push(j * cols + i + 1); }
      abierta.push(...l);
    }
    for (const n of abierta) plan.grilla[n] = 2;
    const lejos = (i, j) => { let r = 0; while (r < 4) { for (let b = -r - 1; b <= r + 1; b++) for (let a = -r - 1; a <= r + 1; a++) if (!esPiso(i + a, j + b)) return r; r++; } return r; };
    const libres = mezclar([...new Set(abierta)].map((n) => [n % cols, n / cols | 0, 0])).map(([i, j]) => [i, j, lejos(i, j)]);
    const pozas = []; for (const q of [...libres].sort((a, b) => b[2] - a[2])) { if (pozas.length > cols * filas / 1100) break; if (pozas.every(([a, b]) => Math.hypot(a - q[0], b - q[1]) > 13)) pozas.push(q); }
    for (const [ci, cj] of cols * filas < 200 ? [] : pozas) for (const [i, j] of libres) if (Math.hypot((i - ci) / 1.5, j - cj) < 2.2 + Math.sin(i * 2.1 + j) * .7) plan.terreno[j * cols + i] = t.charco;
    const usados = [], cabe = (i, j, d) => !plan.terreno[j * cols + i] && usados.every(([a, b]) => Math.hypot(a - i, b - j) > d);
    const van = new Map(); // dónde quedó cada búsqueda: lo que ya no entró no vuelve a entrar
    const lugar = (id, minimo, d, esc = 1) => { const k = minimo + ',' + d; let n = van.get(k) || 0; while (n < libres.length && !(libres[n][2] >= minimo && cabe(libres[n][0], libres[n][1], d))) n++; van.set(k, n); const q = libres[n]; if (!q) return null; usados.push(q); objeto(id, q[0] + .5, q[1] + .5, azar(0, 7) * 45, esc); return q; };
    const entrada = lugar('escalera', 1, 3); if (entrada) { plan.objetos.at(-1).giro = 0; nota(entrada[0] + 1.5, entrada[1] + .5, 'Entrada'); }
    for (let n = 0; n < cols * filas / 75; n++) { const q = lugar(t.luces[n % t.luces.length === 1 && n > 2 ? 0 : n % t.luces.length], 1, 4); if (q && n % 9 === 1) nota(q[0] + 1.5, q[1] + .5, ['Campamento abandonado', 'Rincón iluminado', 'Lugar de descanso'][n / 9 % 3 | 0]); }
    for (let n = 0; n <= cols * filas / 1500; n++) { const cofre = lugar('cofre', 0, 4); if (cofre) nota(cofre[0] + 1.5, cofre[1] + .5, 'Botín escondido'); }
    for (let n = 0; n < cols * filas / 20; n++) { const id = t.cosas[azar(0, t.cosas.length - 1)], r = Math.max(...catalogo.find((c) => c.id === id).r); lugar(id, r > .9 ? 1 : 0, r > .9 ? 2.5 : 1.5, id === 'costillar' ? 1 : azar(7, 11) / 10); }
  },

  templo() {
    // el templo llega hasta 46 × 36; en planos más grandes lo que sobra son catacumbas alrededor
    const C = Math.min(46, plan.cols), F = plan.cols < 34 ? plan.filas : Math.min(36, plan.filas), ox = plan.cols - C >> 1, oy = plan.filas - F >> 1, atrio = F >= 13;
    const cx = ox + (C >> 1), nw = C >= 28 ? 10 : C >= 13 ? 8 : 6, x0 = cx - nw / 2, y0 = oy + (F >= 20 ? 5 : 3), y1 = oy + F - (atrio ? 4 : 1), h = y1 - y0;
    rellenar([x0, y0, nw, h], 1); rellenar([x0 + 1, y0 - 2, nw - 2, 2], 1); if (atrio) { rellenar([cx - 2, y1 + 1, 4, 2], 1); rellenar([cx - 1, y1, 2, 1], 1); }
    embaldosar([x0, y0 - 2, nw, h + 2], 'marmol'); embaldosar([cx - 1, y0 + 1, 2, atrio ? h + 2 : h - 1], 'alfombra');
    for (const x of [cx - 1, cx]) plan.puertas.push({ x, y: y1, v: false, tipo: 'normal' });
    redondo('altar', cx, y0 - 1); redondo('candelabro', cx - 2, y0 - 1); redondo('candelabro', cx + 2, y0 - 1);
    nota(cx, y0 + .5, 'Altar mayor'); if (atrio) { nota(cx, y1 + 2, 'Atrio'); redondo('escalera', cx - 1.5, y1 + 2, 0, .8); }
    for (let y = y0 + 1.5, n = 0; y < y1 - .5; y += 3, n++) for (const l of [-1, 1]) { redondo(n % 2 ? 'estatua' : 'columna', cx + l * (nw / 2 - 1), y); objeto('antorcha', cx + l * (nw / 2 - .15), y + 1.5); }
    for (let y = y0 + 3; y < y1 - 1; y += 1.5) for (const l of [-1, 1]) objeto('banco', cx + l * 2.25, y, 0, .9);
    const cw = Math.min(7, x0 - ox - 3), capillas = mezclar(['cripta', 'biblioteca', 'fuente', 'dormitorio', 'tesoro', 'ritual', 'estanque', 'comedor', 'armeria', 'deposito', 'archivo', 'tumbas', 'capilla', 'boveda']);
    if (cw >= 4) for (let y = y0, n = 0; y + 4 <= y1 + 1; y += 5) for (const l of [-1, 1]) {
      const s = { x: l < 0 ? x0 - 1 - cw : x0 + nw + 1, y, w: cw, h: 4 }, paso = l < 0 ? x0 - 1 : x0 + nw, clave = capillas[n++ % capillas.length];
      rellenar([s.x, s.y, s.w, s.h], 1); rellenar([paso, y + 1, 1, 1], 1);
      plan.puertas.push({ x: l < 0 ? x0 : x0 + nw, y: y + 1, v: true, tipo: suerte(.12) ? 'secreta' : 'normal' });
      plan.objetos = plan.objetos.filter((o) => !(o.id === 'antorcha' && Math.abs(o.x - (l < 0 ? x0 : x0 + nw)) < .5 && Math.abs(o.y - y - 1.5) < .8));
      amueblar(s, clave); objeto('antorcha', s.x + 1, s.y + .15); objeto('antorcha', s.x + s.w - 1, s.y + 3.85);
    }
    if (plan.cols - C > 9 || plan.filas - F > 9) {
      const reservado = new Set(); for (let j = y0 - 3; j <= y1; j++) for (let i = x0 - Math.max(0, cw) - 2; i <= x0 + nw + Math.max(0, cw) + 1; i++) if (dentroMapa(i, j)) reservado.add(j * plan.cols + i);
      ARMADORES.salas({ salas: ['tumbas', 'osario', 'cripta', 'ritual', 'jardin', 'archivo', 'capilla', 'derrumbe', 'fuente', 'tesoro'] }, [{ x: cx - 2, y: y1 + 1, w: 4, h: 2, cx, cy: y1 + 1 }], reservado);
    }
  },

  taberna() {
    const pueblo = plan.cols > 42 || plan.filas > 32, borde = pueblo ? 7 : 2, w = Math.min(26, plan.cols - borde), h = Math.min(18, plan.filas - borde), x = plan.cols - w >> 1, y = plan.filas - h >> 1;
    if (pueblo) { const todo = [0, 0, plan.cols, plan.filas]; rellenar(todo, 1); embaldosar(todo, 'pasto'); rellenar([x - 1, y - 1, w + 2, h + 2], 0); }
    const sx = x + Math.round(w * .6), dw = x + w - sx;
    rellenar([x, y, w, h], 1);
    const lineaV = (X, a, b) => { for (let j = a; j < b; j++) plan.tabiques.push({ x: X, y: j, v: true }); }, lineaH = (Y, a, b) => { for (let i = a; i < b; i++) plan.tabiques.push({ x: i, y: Y, v: false }); };
    const puerta = (X, Y, v, tipo = 'normal') => { const a = { x: X, y: Y, v }; plan.tabiques = plan.tabiques.filter((q) => !misma(q, a)); plan.puertas.push({ ...a, tipo }); };
    lineaV(sx, y, y + h);
    const tramos = h >= 14 ? 4 : h >= 9 ? 3 : 2, alto = Math.floor(h / tramos), cuartos = [['Cocina', 'cocina'], ['Despensa', 'despensa'], ['Habitación', 'cuarto'], ['Habitación', 'cuarto']];
    for (let n = 0; n < tramos; n++) {
      const a = y + n * alto, b = n === tramos - 1 ? y + h : a + alto, alt = b - a, der = x + w; if (n) lineaH(a, sx, der);
      const [nombre, tipo] = cuartos[n]; puerta(sx, a + (alt >> 1), true); nota(sx + dw / 2, a + alt / 2 + .5, nombre);
      if (tipo === 'cocina') { embaldosar([sx, a, dw, alt], 'ladrillo'); redondo('cocina', sx + 2, a + .5); redondo('mesa', sx + dw / 2 + 1, a + alt - 1); redondo('barril', der - .5, a + .5); redondo('bolsas', der - 1, a + 1.5); }
      if (tipo === 'despensa') { embaldosar([sx, a, dw, alt], 'adoquin'); redondo('cajones', der - 1, a + 1); for (let i = 0; i < 3; i++) redondo('barrilA', sx + 1.5 + i * 1.5, a + .5, 90); redondo('jarron', der - .5, a + alt - .5); objeto('farol', sx + 1, a + alt - .5); plan.objetos.push({ id: 'cofre', x: der - 2, y: a + alt - .5, giro: 180, esc: 1, oculto: true }); }
      if (tipo === 'cuarto') { redondo(n === 2 ? 'camaDoble' : 'cama', der - 1, a + 1.2); redondo('alfombraA', sx + dw / 2, a + alt / 2, 90, .6); redondo('armario', sx + 1.5, a + .35); redondo('cofre', der - .5, a + alt - .5, 180); objeto('velas', sx + .5, a + alt - .5); }
    }
    const ex = x + Math.round(w * .3); if (pueblo) { rellenar([ex, y + h, 2, 1], 1); embaldosar([ex, y + h, 2, 1], 'adoquin'); } puerta(ex, y + h, false); puerta(ex + 1, y + h, false); nota(ex + 1, y + h - 1, 'Entrada');
    redondo('barra', x + w * .3, y + 2.5); redondo('estante', x + w * .3 - 1, y + .25); redondo('estante', x + w * .3 + 1, y + .25); redondo('barrilA', x + 1, y + .5, 90); redondo('barrilA', x + 2, y + .5, 90); nota(x + w * .3, y + 1.3, 'Barra');
    for (let i = -1; i <= 1; i++) redondo('banqueta', x + w * .3 + i, y + 3.5);
    objeto('chimenea', x + .45, y + h / 2, 270); redondo('piel', x + 2, y + h / 2, 90);
    const hx = sx - x; let n = 0;
    for (let b = y + 5.5; b <= y + h - 2.5; b += 3) for (let a = x + 4; a <= x + hx - 1.5; a += 3.5) {
      if (Math.abs(b - y - h / 2) < 1 && a < x + 4) continue;
      if (n++ % 4 === 2 && a + 1.5 < x + hx - 1) { redondo('mesa', a, b); for (const q of [-.5, .5]) { redondo('silla', a + q, b - 1); redondo('silla', a + q, b + 1, 180); } }
      else { redondo('mesaRedonda', a, b); for (const g of mezclar([0, 90, 180, 270]).slice(0, 3)) redondo('banqueta', a + Math.cos(g / 57.3), b + Math.sin(g / 57.3)); }
    }
    for (const [a, b] of [[x + .15, y + 4], [x + .15, y + h - 2], [sx - .25, y + 4.5], [sx - .25, y + h - 2.5]]) objeto('antorcha', a, b);
    objeto(h > 12 ? 'arana' : 'candelabro', x + hx / 2, y + h / 2 + .5);
    if (!pueblo) return;
    // alrededor de la taberna queda el pueblo: casas, calles de adoquín y árboles
    const casas = edificios([[x - 1, y - 1, w + 2, h + 2]], [1, 1, plan.cols - 2, plan.filas - 2], plan.cols * plan.filas / 260, { salas: ['dormitorio', 'comedor', 'deposito', 'salon', 'forja', 'banos', 'archivo', 'bodega', 'armeria'] }), muros = new Set();
    plan.grilla.forEach((v, n) => { if (!v) muros.add(n); });
    for (const [a, b] of casas) for (const c of rodear([a, b + 1], [ex, y + h + 1], new Set([...muros, ...plan.grilla.keys()].filter((n) => !plan.grilla[n] || !plan.piso[n]))) || []) embaldosar([c[0], c[1], 2, 1], 'adoquin');
    plan.grilla.forEach((v, n) => { if (!v) plan.piso[n] = 0; });
    esparcir(['arbol', 'arbol', 'pino', 'arbusto', 'arbustoF', 'flores', 'cerezo', 'troncos', 'carro', 'aljibe', 'farol', 'farol', 'tienda'], plan.cols * plan.filas / 55, 1.3, (n) => plan.piso[n] === pisoN('pasto'));
  },

  bosque() {
    const { cols, filas } = plan, cx = cols / 2, cy = filas / 2, f = [Math.random() * 6, Math.random() * 6, Math.random() * 6];
    const sendero = (i) => cy + Math.sin(i * .22 + f[0]) * filas * .14, arroyo = (j) => cols * .68 + Math.sin(j * .35 + f[1]) * 2;
    for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) {
      const a = Math.atan2((j - cy) / filas, (i - cx) / cols), r = Math.hypot((i + .5 - cx) / cols, (j + .5 - cy) / filas) * 2, borde = .8 + Math.sin(a * 3 + f[0]) * .08 + Math.sin(a * 5 + f[1]) * .07;
      const n = j * cols + i, camino = Math.abs(j + .5 - sendero(i)) < 1.1, agua = Math.abs(i + .5 - arroyo(j)) < 1.1;
      if (r < borde || Math.abs(j + .5 - sendero(i)) < 1.6 || Math.abs(i + .5 - arroyo(j)) < 1.6) plan.grilla[n] = 2;
      if (camino) plan.piso[n] = pisoN('tierra');
      if (agua && plan.grilla[n]) plan.terreno[n] = 1;
    }
    const bi = Math.round(arroyo(Math.round(sendero(cols * .68)))), bj = sendero(bi); redondo('puente', bi, bj, 90); nota(bi, bj - 1.5, 'Puente');
    // ruina de piedra, con paredes a medio caer
    const chico = cols * filas < 260;
    for (let k = 0; k < 1 + cols * filas / 1700; k++) {
    const rw = chico ? 4 : azar(6, 8), rh = chico ? 3 : azar(5, 6), rx = k ? azar(3, cols - rw - 4) : Math.round(cols * .2), arriba = Math.round(Math.min(sendero(rx), sendero(rx + rw)) - rh - 2), ry = Math.max(1, k % 2 ? Math.min(filas - rh - 3, arriba + rh + azar(8, 12)) : arriba - (k ? azar(0, 6) : 0));
    if (k && (Math.abs(rx + rw / 2 - arroyo(ry)) < rw / 2 + 3 || plan.notas.some((n) => Math.hypot(n.x - rx - rw / 2, n.y - ry - rh / 2) < 11))) continue;
    for (let j = ry; j < ry + rh; j++) for (let i = rx; i < rx + rw; i++) { plan.grilla[j * cols + i] = 2; plan.terreno[j * cols + i] = 0; if (suerte(.9)) plan.piso[j * cols + i] = pisoN('losas'); }
    const mx = rx + (rw >> 1), my = Math.round(sendero(mx)); for (let j = Math.min(my, ry + rh); j <= Math.max(my, ry - 1); j++) for (const i of [mx, mx + 1]) if (dentroMapa(i, j)) plan.grilla[j * cols + i] ||= 2; // claro hasta el sendero
    for (let i = rx; i < rx + rw; i++) { if (suerte(chico ? .4 : .8)) plan.tabiques.push({ x: i, y: ry, v: false }); if (suerte(.5) && i !== rx + (rw >> 1)) plan.tabiques.push({ x: i, y: ry + rh, v: false }); }
    for (let j = ry; j < ry + rh; j++) { if (suerte(chico ? .4 : .8)) plan.tabiques.push({ x: rx, y: j, v: true }); if (suerte(.45)) plan.tabiques.push({ x: rx + rw, y: j, v: true }); }
    redondo('altar', rx + rw / 2, ry + 1); redondo('columnaRota', rx + rw - 1.5, ry + rh - 1.5, 30); redondo('columna', rx + 1, ry + rh - 1); redondo('enredadera', rx + 1, ry + 1); redondo('escombros', rx + rw - 1, ry + 1, 0, .7); nota(rx + rw / 2, ry + rh / 2, ['Ruinas', 'Capilla derruida', 'Torre de guardia caída'][k % 3]);
    }
    // campamento del otro lado del sendero
    const ax = Math.round(cols * .38), ay = Math.min(filas - 5, Math.round(sendero(ax) + 4.5));
    if (!chico) { embaldosar([ax - 1, ay - 1, 2, 2], 'tierra'); redondo('fogata', ax, ay); redondo('carpa', ax - 3, ay - .5, 270); redondo('carpaV', ax + 3, ay, 100); redondo('tronco', ax, ay + 2, 0, .8); redondo('bolsa', ax - 1, ay - 1.5, 80); redondo('troncos', ax + 1.5, ay - 1.5); nota(ax + 1, ay + 1, 'Campamento');
    for (let j = ay - 2; j <= ay + 2; j++) for (let i = ax - 4; i <= ax + 4; i++) if (dentroMapa(i, j) && !plan.grilla[j * cols + i]) plan.grilla[j * cols + i] = 2; }
    const libre = (i, j, r) => esPiso(i, j) && plan.piso[j * cols + i] !== pisoN('losas') && !plan.terreno[j * cols + i] && Math.abs(j + .5 - sendero(i)) > 1.2 + r * .7 && plan.objetos.every((o) => Math.hypot(o.x - i - .5, o.y - j - .5) > r + 1);
    const todas = mezclar(plan.grilla.map((_, n) => [n % cols, n / cols | 0]));
    const sembrar = (ids, cuantos, r) => { let n = 0; for (const [i, j] of todas) { if (n >= cuantos) break; if (!libre(i, j, r)) continue; objeto(ids[n++ % ids.length], i + .5, j + .5, azar(0, 7) * 45, azar(8, 12) / 10); } }, area = cols * filas;
    sembrar(['arbol', 'arbol', 'pino', 'arbolO', 'arbolS'], area / 70, 1.3);
    sembrar(['arbusto', 'flores', 'roca', 'helecho', 'pastizal', 'arbustoF', 'tocon', 'hongos', 'rocas'], area / 24, .3);
    for (let j = 2; j < filas - 1; j += 5) if (Math.abs(j - sendero(Math.round(arroyo(j)))) > 2.5) objeto('nenufares', arroyo(j) - .2, j + .5, azar(0, 3) * 90);
  },

  /** Edificio dividido en habitaciones con paredes finas; los grandes llevan pasillos. Devuelve la casilla de la entrada. */
  planta(t, [X, Y, W, H] = [1, 1, plan.cols - 2, plan.filas - 2], suelto = false) {
    rellenar([X, Y, W, H], 1);
    const lugares = [], { cols } = plan, min = W * H < 110 ? 3 : 4;
    (function partir(x, y, w, h) {
      const largo = w >= h;
      if (Math.max(w, h) > 24 && Math.min(w, h) > 5) { // pasillo de dos casillas al medio
        const m = (largo ? w : h) / 2 + azar(-3, 3) | 0; lugares.push({ x: largo ? x + m : x, y: largo ? y : y + m, w: largo ? 2 : w, h: largo ? h : 2, pasillo: true });
        if (largo) { partir(x, y, m, h); partir(x + m + 2, y, w - m - 2, h); } else { partir(x, y, w, m); partir(x, y + m + 2, w, h - m - 2); }
        return;
      }
      if (Math.max(w, h) < min * 2 || w * h < azar(26, 46) * (plan.grilla.length > 2500 ? 1.4 : 1) / cuantas()) { lugares.push({ x, y, w, h }); return; }
      const c = azar(min, (largo ? w : h) - min);
      if (largo) { partir(x, y, c, h); partir(x + c, y, w - c, h); } else { partir(x, y, w, c); partir(x, y + c, w, h - c); }
    })(X, Y, W, H);
    // a veces falta una esquina, para que la planta no sea siempre un rectángulo
    if (!suelto && lugares.length > 7) for (const [a, b] of [[X, Y], [X + W - 1, Y], [X, Y + H - 1], [X + W - 1, Y + H - 1]]) { const n = lugares.findIndex((l) => !l.pasillo && a >= l.x && a < l.x + l.w && b >= l.y && b < l.y + l.h); if (n >= 0 && suerte(.4)) { const l = lugares.splice(n, 1)[0]; rellenar([l.x, l.y, l.w, l.h], 0); } }
    const de = new Int32Array(plan.grilla.length).fill(-1), juntas = new Map(), jefe = lugares.map((_, n) => n), raiz = (n) => jefe[n] === n ? n : jefe[n] = raiz(jefe[n]);
    lugares.forEach((l, n) => { for (let j = l.y; j < l.y + l.h; j++) for (let i = l.x; i < l.x + l.w; i++) de[j * cols + i] = n; });
    for (let j = Y; j < Y + H; j++) for (let i = X; i < X + W; i++) for (const v of [true, false]) {
      const a = de[j * cols + i], b = v ? i > X ? de[j * cols + i - 1] : -1 : j > Y ? de[(j - 1) * cols + i] : -1; if (a < 0 || b < 0 || a === b) continue;
      const q = Math.min(a, b) + ',' + Math.max(a, b); juntas.has(q) ? juntas.get(q).push({ x: i, y: j, v }) : juntas.set(q, [{ x: i, y: j, v }]);
    }
    const peso = (q) => q[0].split(',').reduce((s, n) => s + (lugares[n].pasillo ? 0 : 1), 0); // primero se abren los pasillos
    for (const [q, lista] of mezclar([...juntas]).sort((a, b) => peso(a) - peso(b))) {
      const [a, b] = q.split(',').map(Number); if (lugares[a].pasillo && lugares[b].pasillo) { jefe[raiz(a)] = raiz(b); continue; }
      const abre = raiz(a) !== raiz(b) || suerte(.1) ? lista[lista.length > 2 ? azar(1, lista.length - 2) : 0] : null; if (abre) jefe[raiz(a)] = raiz(b);
      for (const s of lista) if (s === abre) plan.puertas.push({ ...s, tipo: suerte(.07) ? 'secreta' : 'normal' }); else plan.tabiques.push(s);
    }
    let bajo = []; for (let j = Y + H - 1; j >= Y && !bajo.length; j--) for (let i = X; i < X + W; i++) if (esPiso(i, j)) bajo.push([i, j + 1]);
    const medio = X + W / 2, puerta = bajo.sort((a, b) => Math.abs(a[0] - medio) - Math.abs(b[0] - medio))[0];
    plan.puertas.push({ x: puerta[0], y: puerta[1], v: false, tipo: 'normal' });
    if (!suelto) nota(puerta[0] + .5, puerta[1] - .6, 'Entrada');
    const temas = mezclar(t.salas); let n = 0;
    for (const l of lugares) {
      if (l.pasillo) { embaldosar([l.x, l.y, l.w, l.h], t.pasillo || 'adoquin'); for (let q = 2; q < Math.max(l.w, l.h); q += 7) l.w > l.h ? objeto('antorcha', l.x + q, l.y + .3) : objeto('antorcha', l.x + .3, l.y + q); continue; }
      amueblar(l, temas[n++ % temas.length]); objeto('antorcha', l.x + .5, l.y + l.h - .35); if (l.w > 4) objeto('antorcha', l.x + l.w - .5, l.y + .35);
    }
    // nada de muebles tapando puertas
    plan.objetos = plan.objetos.filter((o) => o.id === 'antorcha' || !plan.puertas.some((d) => Math.hypot(o.x - d.x - (d.v ? 0 : .5), o.y - d.y - (d.v ? .5 : 0)) < .75));
    return puerta;
  },

  castillo(t) {
    const { cols, filas } = plan; if (cols < 24 || filas < 19) { ARMADORES.planta({ ...t, pasillo: 'alfombra' }); return; }
    const r = Math.max(2, Math.min(5, Math.min(cols, filas) / 10 | 0)), c = r + 1, der = cols - 2 - r, aba = filas - 2 - r, torres = [[c, c, 'noroeste'], [der, c, 'noreste'], [c, aba, 'suroeste'], [der, aba, 'sureste']];
    for (const [x, y, w, h] of [[c, c - 1, der - c, 2], [c, aba, der - c, 2], [c - 1, c, 2, aba - c], [der, c, 2, aba - c]]) rellenar([x, y, w, h], 1); // adarve
    const px = c + 2, py = c + 2, pw = der - 1 - px, ph = aba - 1 - py, cerca = (i, j) => torres.some(([a, b]) => Math.hypot(i - a, j - b) <= r + 1.5);
    for (let j = py; j < py + ph; j++) for (let i = px; i < px + pw; i++) if (!cerca(i, j)) { plan.grilla[j * cols + i] = 1; plan.piso[j * cols + i] = pisoN('pasto'); }
    for (const [x, y, nombre] of torres) {
      for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++) if (Math.hypot(i - x, j - y) <= r + .35) { plan.grilla[j * cols + i] = 1; plan.piso[j * cols + i] = 0; }
      objeto('caracol', x + .5, y + .5, 0, r > 2 ? 1 : .8); objeto('antorcha', x + .5, y - r + .2); objeto('antorcha', x + .5, y + r + .8); if (r > 2) { redondo('armero', x + .5, y - r + 1); redondo('barril', x - r + 1.5, y + 1.5); } nota(x + .5, y + 1.8, 'Torre ' + nombre);
    }
    const cx = cols >> 1, cy = filas >> 1;
    rellenar([cx - 1, aba - 1, 2, filas - aba], 1); embaldosar([cx - 1, aba - 3, 2, filas - aba + 2], 'adoquin'); // portón
    for (const x of [cx - 1, cx]) { plan.puertas.push({ x, y: filas - 1, v: false, tipo: 'reja' }, { x, y: aba - 1, v: false, tipo: 'normal' }); plan.grilla[(filas - 1) * cols + x] = 1; }
    nota(cx, aba + .9, 'Portón');
    for (const [i, j, d] of [[cx, c + 1, { x: cx, y: c + 1, v: false }], [c + 1, cy, { x: c + 1, y: cy, v: true }], [der - 1, cy, { x: der, y: cy, v: true }]]) { plan.grilla[j * cols + i] = 1; plan.puertas.push({ ...d, tipo: 'normal' }); }
    for (let x = c + r + 3; x < der - r - 1; x += 6) { objeto('antorcha', x, c - .8); objeto('antorcha', x, aba + 1.85); }
    for (let y = c + r + 3; y < aba - r - 1; y += 6) { objeto('antorcha', c - .8, y); objeto('antorcha', der + 1.85, y); }
    // torre del homenaje en el medio del patio y, si sobra lugar, otros edificios
    const kw = Math.min(56, Math.round(pw * (pw > 30 ? .62 : .7))), kh = Math.min(40, Math.round(ph * .58)), ocupados = [[cx - 2, cy, 4, aba - cy]];
    if (kw >= 7 && kh >= 5) { const K = [cx - (kw >> 1), py + (ph - kh >> 1), kw, kh]; rellenar([K[0] - 1, K[1] - 1, kw + 2, kh + 2], 0); const [a, b] = ARMADORES.planta({ ...t, pasillo: 'alfombra' }, K, true); rellenar([a, b, 1, 1], 1); embaldosar([a, b, 1, 1], 'adoquin'); embaldosar([cx - 1, b + 1, 2, aba - b - 2], 'adoquin'); ocupados.push([K[0] - 1, K[1] - 1, kw + 2, kh + 2]); nota(a + .5, b + 1, 'Torre del homenaje'); }
    if (cols * filas > 1800) edificios(ocupados, [px + 1, py + 1, pw - 2, ph - 2], cols * filas / 500, { salas: ['deposito', 'forja', 'armeria', 'dormitorio', 'bodega', 'gimnasio'] }, cerca);
    esparcir(['arbol', 'arbusto', 'carro', 'aljibe', 'diana', 'troncos', 'estandarte', 'flores', 'farol', 'fogata'], pw * ph / 45, 1, (n) => plan.piso[n] === pisoN('pasto'));
  },

  laberinto(t) {
    const { cols, filas } = plan, area = cols * filas, paso = area < 420 ? 1 : 2, p = paso + 1, nx = (cols - 1) / p | 0, ny = (filas - 1) / p | 0, ox = (cols - nx * p + 1) >> 1, oy = (filas - ny * p + 1) >> 1;
    const camaras = [], deCamara = new Map(), jefe = Array.from({ length: nx * ny }, (_, n) => n), raiz = (n) => jefe[n] === n ? n : jefe[n] = raiz(jefe[n]), grado = new Map();
    const cam = (a, b, w, h) => { if (a < 1 || b < 0 || a + w > nx || b + h > ny || camaras.some((c) => a < c.a + c.nw + 1 && c.a < a + w + 1 && b < c.b + c.nh + 1 && c.b < b + h + 1)) return; const c = { a, b, nw: w, nh: h, x: ox + a * p, y: oy + b * p, w: w * p - 1, h: h * p - 1 }; for (let j = b; j < b + h; j++) for (let i = a; i < a + w; i++) { deCamara.set(j * nx + i, c); jefe[raiz(j * nx + i)] = raiz(b * nx + a); } camaras.push(c); rellenar([c.x, c.y, c.w, c.h], 1); };
    const cw = Math.min(nx - 2, area < 200 ? 2 : paso === 1 ? 4 : area > 2000 ? 5 : 3), ch = Math.min(ny - 1, area < 420 ? 2 : area > 2000 ? 4 : 3); cam((nx - cw >> 1) || 1, ny - ch >> 1, cw, ch);
    for (let k = 0; k < 300 && camaras.length < 1 + area / 330 * cuantas(); k++) cam(azar(1, nx - 2), azar(0, ny - 2), azar(2, paso === 1 ? 4 : 3), 2);
    const lados = []; for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) { const n = b * nx + a; if (a + 1 < nx) lados.push([n, n + 1, 1, 0, a, b]); if (b + 1 < ny) lados.push([n, n + nx, 0, 1, a, b]); rellenar([ox + a * p, oy + b * p, paso, paso], 1); }
    for (const [n, m, dx, dy, a, b] of mezclar(lados)) {
      const c1 = deCamara.get(n), c2 = deCamara.get(m); if (c1 && c1 === c2 || raiz(n) === raiz(m) && !suerte(.05)) continue;
      jefe[raiz(n)] = raiz(m); grado.set(n, (grado.get(n) || 0) + 1); grado.set(m, (grado.get(m) || 0) + 1);
      const x = ox + a * p + dx * paso, y = oy + b * p + dy * paso; rellenar([x, y, dx ? 1 : paso, dy ? 1 : paso], 1);
      if (c1 || c2) for (let q = 0; q < paso; q++) plan.puertas.push(dx ? { x: x + (c1 ? 0 : 1), y: y + q, v: true, tipo: 'normal' } : { x: x + q, y: y + (c1 ? 0 : 1), v: false, tipo: 'normal' });
    }
    const temas = mezclar(t.salas); camaras.forEach((c, n) => { amueblar(c, n ? temas[n % temas.length] : t.final); objeto('antorcha', c.x + .6, c.y + .15); objeto('antorcha', c.x + c.w - .6, c.y + c.h - .15); });
    const ent = ((ny - 1) * nx), centro = (n) => [ox + n % nx * p + paso / 2, oy + (n / nx | 0) * p + paso / 2]; objeto('escalera', ...centro(ent), 0, paso === 1 ? .48 : .9); nota(...centro(ent), 'Entrada');
    let k = 0; for (const n of mezclar([...Array(nx * ny).keys()])) {
      if (n === ent || deCamara.has(n)) continue; const [x, y] = centro(n);
      if (grado.get(n) === 1) { const id = ['cofre', 'esqueleto', 'telarana', 'calaveras', 'dardos', 'jarron', 'trampilla', 'huesos', 'estatua'][k++ % 9]; objeto(id, x, y, 0, paso === 1 ? .8 : 1); } else if (k < nx * ny / 6 && !esPiso(Math.floor(x), oy + (n / nx | 0) * p - 1)) { k++; objeto('antorcha', x, y - paso / 2 + .15); } else if (suerte(.05)) objeto(azar(0, 1) ? 'trampa' : 'sierra', Math.floor(x) + .5, Math.floor(y) + .5);
    }
  },

  /** Las cubiertas del barco, una debajo de la otra. La proa mira a la derecha. */
  barco() {
    const { cols, filas } = plan, L = Math.min(72, cols - 2), quiere = Math.max(5, Math.min(19, Math.round(L / 3.4))), pisosB = Math.max(1, Math.min(3, (filas - 1) / (Math.min(quiere, 9) + 2) | 0)), B = Math.min(quiere, ((filas - 1) / pisosB | 0) - 1), x0 = cols - L >> 1, y00 = filas - pisosB * (B + 1) + 1 >> 1;
    const medio = (i) => { const q = (i + .5) / L; return B / 2 * (q < .12 ? .78 + q * 1.8 : q > .66 ? Math.sqrt(Math.max(0, 1 - ((q - .66) / .345) ** 2)) : 1); };
    for (let k = 0; k < pisosB; k++) {
      const y0 = y00 + k * (B + 1), cy = y0 + B / 2, fila = Math.floor(cy), cortes = [];
      for (let i = 0; i < L; i++) for (let j = 0; j < B; j++) if (Math.abs(j + .5 - B / 2) <= medio(i) + .1) plan.grilla[(y0 + j) * cols + x0 + i] = 1;
      const mamparo = (q) => { const x = x0 + q; for (let j = 0; j < B; j++) if (esPiso(x, y0 + j) && esPiso(x - 1, y0 + j)) j + y0 === fila ? plan.puertas.push({ x, y: fila, v: true, tipo: 'normal' }) : plan.tabiques.push({ x, y: y0 + j, v: true }); cortes.push(q); };
      const tramo = (a, b, clave, otra) => { const q = Math.max(1, Math.min(medio(a), medio(b - 1)) | 0); amueblar({ x: x0 + a, y: Math.round(cy - q), w: b - a, h: q * 2 }, clave, otra); objeto('farol', x0 + a + .6, cy + .9); };
      if (!k) {
        const pop = L >= 20 ? Math.round(L * .2) : 0; if (pop) { mamparo(pop); tramo(0, pop, 'capitan'); }
        redondo('timon', x0 + pop + 1.5, cy, 90); nota(x0 + L * .55, cy + .5, 'Cubierta');
        for (const q of L > 30 ? [.34, .55, .74] : [.45, .7]) objeto('mastil', x0 + L * q, cy, 0, Math.min(1.9, medio(L * q | 0) / 2.6));
        if (L > 16) objeto('cabrestante', x0 + L * .86, cy, 0, Math.min(1, B / 9)); redondo('ancla', x0 + L * .92, cy, 90, .7);
        for (let q = pop + 2.5; q < L * .78; q += L > 30 ? 4 : 3) for (const l of [-1, 1]) { const y = cy + l * (medio(q | 0) - .9); objeto('canon', x0 + q, y, l < 0 ? 0 : 180, .85); if (B > 8) objeto('balas', x0 + q + 1.1, y, 0, .8); }
        redondo('trampilla', x0 + pop + 3.5, cy); redondo('soga', x0 + L * .8, cy - 1.5); objeto('farol', x0 + .8, cy - 1); objeto('farol', x0 + L * .96, cy);
      } else {
        const cuantos = Math.max(2, Math.round(L / (k === 1 ? 9 : 13))), claves = k === 1 ? ['comedor', 'camarote', 'deposito', 'camarote', 'armeria', 'dormitorio', 'camarote', 'archivo'] : ['bodega', 'prision', 'bodega', 'tesoro', 'deposito', 'bodega'];
        const util = Math.round(L * .93), borde = (n) => Math.round(util * n / cuantos);
        for (let n = 0; n < cuantos; n++) { if (n) mamparo(borde(n)); tramo(borde(n), borde(n + 1), claves[n % claves.length], claves[(n * 3 + 1) % claves.length]); }
        redondo('escalera', x0 + borde(1) + 1.5, cy, 0, .7); nota(x0 + L - 3, cy, k === 1 ? 'Segunda cubierta' : 'Bodega');
      }
    }
  }
};

/** Pone edificios sueltos dentro de una zona abierta, sin encimarlos. Devuelve la casilla que queda frente a cada puerta. */
function edificios(ocupados, [zx, zy, zw, zh], cuantos, t, vetado = () => false) {
  const puertas = [];
  for (let n = 0; n < cuantos * 40 && puertas.length < cuantos; n++) {
    const w = azar(6, 12), h = azar(5, 9), x = azar(zx + 1, zx + zw - w - 1), y = azar(zy + 1, zy + zh - h - 3);
    if (x <= zx || y <= zy || ocupados.some(([a, b, c, d]) => x - 1 < a + c + 2 && a < x + w + 3 && y - 1 < b + d + 2 && b < y + h + 3) || [[x - 1, y - 1], [x + w, y - 1], [x - 1, y + h], [x + w, y + h]].some(([a, b]) => vetado(a, b))) continue;
    rellenar([x - 1, y - 1, w + 2, h + 2], 0); const [a, b] = ARMADORES.planta({ ...t, salas: mezclar(t.salas) }, [x, y, w, h], true);
    rellenar([a, b, 1, 1], 1); embaldosar([a, b, 1, 1], 'adoquin'); ocupados.push([x - 1, y - 1, w + 2, h + 2]); puertas.push([a, b]);
  }
  return puertas;
}
/** Reparte objetos al azar por las casillas que cumplen `vale`. */
function esparcir(ids, cuantos, r, vale) {
  let n = 0;
  for (const q of mezclar([...plan.grilla.keys()])) {
    if (n >= cuantos) return; const i = q % plan.cols, j = q / plan.cols | 0;
    if (!vale(q) || !esPiso(i, j)) continue; const id = ids[n % ids.length], g = catalogo.find((c) => c.id === id)?.r[0] > 1 ? 1 : 0;
    if (g && !(esPiso(i - 1, j) && esPiso(i + 1, j) && esPiso(i, j - 1) && esPiso(i, j + 1)) || plan.objetos.some((o) => Math.hypot(o.x - i - .5, o.y - j - .5) < r + g + .4)) continue;
    objeto(id, i + .5, j + .5, azar(0, 7) * 45, azar(8, 11) / 10); n++;
  }
}
/** Arma el plano entero de un tema sobre el tamaño actual. */
function armar(t) {
  const estilo = t.estilo || plan.estilo;
  plan = vacio(plan.cols, plan.filas); plan.estilo = estilo; plan.semilla = azar(1, 9999);
  ARMADORES[t.arma](t);
  // nada suelto en la roca ni dos veces la misma puerta o pared
  const unicas = (l) => { const ya = new Set(); return l.filter((d) => { const k = `${d.x},${d.y},${d.v}`; return !ya.has(k) && ya.add(k); }); };
  plan.puertas = unicas(plan.puertas); const ocupadas = new Set(plan.puertas.map((d) => `${d.x},${d.y},${d.v}`));
  plan.tabiques = unicas(plan.tabiques).filter((d) => !ocupadas.has(`${d.x},${d.y},${d.v}`));
  plan.objetos = plan.objetos.filter((o) => [[0, 0], [.3, 0], [-.3, 0], [0, .3], [0, -.3]].some(([a, b]) => esPiso(Math.floor(o.x + a), Math.floor(o.y + b))));
  for (const n of plan.notas) { n.x = Math.max(.5, Math.min(plan.cols - .5, n.x)); n.y = Math.max(.5, Math.min(plan.filas - .5, n.y)); }
}
