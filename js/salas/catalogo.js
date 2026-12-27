// Qué se puede jugar en una sala. Lo usan la portada de Juegos y la sala.
(function () {
  'use strict';
  var IMG = '../images/juegos/';
  function historia(id, titulo, texto, img, datos) { return { id: 'historia:' + id, tipo: 'historia', titulo: titulo, texto: texto, img: IMG + img, datos: datos }; }
  function combate(id, titulo, texto, img, datos, solo) { return { id: 'combate:' + id, tipo: 'combate', titulo: titulo, texto: texto, img: IMG + img, datos: datos, solo: solo }; }

  window.CriptaJuegos = [
    historia('escape-prision-moorgon', 'El Escape de la Prisión Moorgön', 'Despiertan en una prisión que no recuerdan. Exploran, discuten, deciden juntos y cargan con la sospecha de los guardias.', 'moorgon.webp', ['2 a 8', '1 a 3 h', 'Sin DM']),
    historia('cetro-vilmoor', 'El Cetro de Vilmoor', 'Una torre en ruinas, guardianes arcanos, tiradas y combates en el camino. Al final deciden qué hacer con el cetro.', 'vilmoor.webp', ['2 a 8', '2 a 4 h', 'Con combates']),
    { id: 'contrahechizo', tipo: 'deporte', titulo: 'Contrahechizo', texto: 'El deporte de los magos: dos equipos, una esfera de energía y una red.', img: IMG + 'contrahechizo.webp', datos: ['1 a 8', '15 a 30 min', 'Dos equipos'], solo: 'contrahechizo.html' },
    combate('caza-alfa-gris', 'La Caza del Alfa Gris', 'Un paladín contra una manada de lobos en un bosque de noche.', 'lobos.webp', ['1 a 8', 'Medio', 'Nivel 4'], '../content/minijuegos/caza-alfa-gris/index.html'),
    combate('ecos-devorador', 'Ecos del Devorador', 'Una guerrera y un oso lechuza en la cámara bajo la cantera.', 'devorador.webp', ['1 a 8', 'Difícil', 'Nivel 5'], '../content/minijuegos/camara-combate-ecos-devorador/index.html'),
    combate('trono-malefico', 'El Trono Maléfico', 'Un explorador contra Thir, que llama a las ratas de su cripta.', 'thir.webp', ['1 a 8', 'Difícil', 'Nivel 7'], '../content/minijuegos/camara-combate-trono-malefico/index.html'),
    combate('catedral-cenizas', 'La Catedral de las Cenizas', 'Jefe en dos fases: una clériga contra el Obispo de Ceniza.', 'obispo.webp', ['1 a 8', 'Difícil', '2 fases'], '../content/minijuegos/camara-combate-catedral-cenizas/index.html'),
    combate('sombras-disonantes', 'Sombras Disonantes', 'Jefe en tres fases: un monje contra el Fragmento de Sombra.', 'sombras.webp', ['1 a 8', 'Difícil', '3 fases'], '../content/minijuegos/sombras-disonantes/index.html'),
    combate('cetro-guardian', 'Vilmoor, atado al guardián', 'El grupo entero contra el guardián del cetro y sus gárgolas.', 'guardian.webp', ['2 a 8', 'Difícil', 'En grupo']),
    combate('cetro-gargolas', 'Las gárgolas del puente', 'Un combate de grupo sobre el Foso Profundo.', 'vilmoor.webp', ['2 a 8', 'Medio', 'En grupo']),
    combate('cetro-elemental', 'La puerta en llamas', 'El grupo contra un elemental de fuego.', 'catedral.webp', ['2 a 8', 'Medio', 'En grupo']),
    combate('cetro-centinela', 'El centinela de la Llave Roja', 'El grupo contra el centinela rúnico.', 'guardian.webp', ['2 a 8', 'Medio', 'En grupo'])
  ];
})();
