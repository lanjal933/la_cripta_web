/**
 * Escenarios de las cámaras de combate. Cada página de combate indica cuál cargar con
 * <body data-scenario="...">. Todos usan el mismo motor, la misma IA y la misma interfaz.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./srd.js'));
  else root.CriptaScenarios = factory(root.CriptaSRD);
}(typeof self !== 'undefined' ? self : this, function (S) {
  'use strict';

  function at(def, x, y, over) { return Object.assign(def, { pos: { x: x, y: y } }, over || {}); }
  /** Pociones de curación (SRD): beber una es una acción y cura 2d4 + 2. */
  function potions(def, n) {
    def.actions = (def.actions || []).concat([{ id: 'pocion', name: 'Poción de curación', cost: 'action', kind: 'heal', target: 'self', heal: '2d4+2',
      resource: 'pociones', resourceName: 'pociones', desc: 'Beberla es una acción: 2d4 + 2 PG.' }]);
    def.resources = Object.assign({}, def.resources, { pociones: n });
    def.features = (def.features || []).concat([n + ' pociones de curación']);
    return def;
  }
  function rect(x0, y0, x1, y1) { var out = []; for (var x = x0; x <= x1; x++) for (var y = y0; y <= y1; y++) out.push([x, y]); return out; }

  // ───────────── Grupo del Cetro de Vilmoor ─────────────
  var PARTY_ORDER = ['guerrero7', 'clerigo7', 'maga7', 'picaro7', 'explorador7'];
  // Las salas fijan el grupo (todos los navegadores tienen que armar el mismo)
  var party = null;
  function setParty(cfg) { party = cfg; }
  function cetroConfig() {
    if (party) return party;
    var cfg = { size: 4, names: [] };
    try {
      var raw = typeof localStorage !== 'undefined' && localStorage.getItem('cetroVilmoorConfig');
      if (raw) {
        var c = JSON.parse(raw);
        cfg.size = Math.min(5, Math.max(3, parseInt(c.playerCount, 10) || 4));
        cfg.names = (c.characters || []).filter(Boolean);
      }
    } catch (e) { /* sin configuración */ }
    return cfg;
  }
  function cetroParty(cfg) {
    return PARTY_ORDER.slice(0, cfg.size).map(function (id, i) {
      var given = cfg.names[i];
      var over = { id: 'pj' + (i + 1), player: 'Jugador ' + (i + 1) };
      if (given) {
        over.name = given;
        over.token = given.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '').slice(0, 2) || S.PCS[id].token;
      }
      return at(S.pc(id, over), 3 + i * 2 - (cfg.size > 4 ? 1 : 0), 9);
    });
  }
  var CETRO_INTRO = 'Cada jugador controla a un personaje pregenerado de nivel 7 (con el nombre que pusieron en la preparación). ' +
    'Pasen el dispositivo cuando le toque a otro: el registro avisa de quién es el turno.';

  function cetro(id, o) {
    return Object.assign({
      id: id, group: true, adventure: 'El Cetro de Vilmoor', kicker: 'Cámara de combate · El Cetro de Vilmoor',
      map: { w: 12, h: 11, blocked: [], difficult: [] },
      heroes: function () { return cetroParty(cetroConfig()); },
      home: '../index.html'
    }, o);
  }

  var SCENARIOS = {
    // ─────────────── Minijuegos en solitario ───────────────
    'ecos-devorador': {
      id: 'ecos-devorador', kicker: 'Cámara de combate', title: 'Ecos del Devorador',
      intro: [
        'La cámara hueca bajo la cantera devuelve cada paso multiplicado. Algo grande se mueve entre las columnas partidas: un oso lechuza que hizo de este lugar su comedero, y al que en el pueblo llaman el Devorador.',
        'Sos una guerrera de nivel 5. Tenés dos ataques por turno, una oleada de acción y un trago de aliento. Él tiene más vida y pega más fuerte. Usá las columnas.'
      ],
      victory: 'El Devorador cae entre los escombros y el eco de la cámara, por fin, se apaga.',
      defeat: 'El eco de tu última respiración tarda en morir. El Devorador vuelve a su rincón.',
      map: { w: 12, h: 9, blocked: [[4, 2], [4, 6], [7, 2], [7, 6]], difficult: rect(5, 4, 6, 4).concat([[2, 1], [9, 7]]) },
      terrain: { blocked: 'columna', difficult: 'escombros' },
      heroes: function () { return [at(potions(S.pc('guerrero5'), 1), 1, 4)]; },
      enemies: function () { return [at(S.monster('osoLechuza', { name: 'El Devorador', token: 'De' }), 9, 3)]; },
      home: '../../../pages/aventuras.html'
    },
    'caza-alfa-gris': {
      id: 'caza-alfa-gris', kicker: 'Cámara de combate', title: 'La Caza del Alfa Gris',
      intro: [
        'Noche cerrada en el bosque. Los aullidos se acercan por los dos flancos: dos lobos y, detrás, el Alfa Gris, un lobo terrible con el hocico lleno de cicatrices.',
        'Sos un paladín de nivel 4. Los lobos atacan en manada (tienen ventaja si otro lobo está junto a vos) y su mordisco te puede derribar. Usá los árboles para que no te rodeen y guardá el castigo divino para el Alfa.'
      ],
      victory: 'El Alfa Gris aúlla una última vez y la manada se dispersa entre los árboles.',
      defeat: 'Los lobos te arrastran hacia la espesura. Mañana habrá otra caza.',
      map: { w: 12, h: 9, blocked: [[3, 1], [8, 1], [2, 6], [6, 3], [9, 6], [5, 7], [10, 3]], difficult: [[4, 4], [5, 4], [7, 5], [1, 2], [10, 1], [3, 7]] },
      terrain: { blocked: 'árbol', difficult: 'maleza' },
      heroes: function () { return [at(potions(S.pc('paladin4'), 2), 5, 5)]; },
      enemies: function () {
        return [
          at(S.monster('loboTerrible', { name: 'Alfa Gris', token: 'AG', id: 'alfa' }), 10, 4),
          at(S.monster('lobo', { name: 'Lobo de la izquierda', token: 'L1' }), 0, 4),
          at(S.monster('lobo', { name: 'Lobo de la derecha', token: 'L2' }), 11, 0)
        ];
      },
      home: '../../../pages/aventuras.html'
    },
    'trono-malefico': {
      id: 'trono-malefico', kicker: 'Cámara de combate', title: 'El Trono Maléfico',
      intro: [
        'En el salón del trono de la fortaleza abandonada te espera Thir, una noble que hace siglos dejó de ser humana. Es un engendro vampírico: se regenera cada turno salvo que la hieras con daño radiante, y si te agarra, te muerde.',
        'Sos una exploradora de nivel 7 con un arco +1. Marcala, mantené la distancia y cuidado: una vez por combate puede llamar a sus ratas.'
      ],
      victory: 'Thir se deshace en ceniza sobre el trono. El salón queda en silencio.',
      defeat: 'Thir se relame en su trono. Otro aventurero más para la colección.',
      map: { w: 12, h: 10, blocked: [[2, 2], [9, 2], [2, 6], [9, 6]], difficult: rect(5, 0, 6, 1) },
      terrain: { blocked: 'columna', difficult: 'escalinata del trono' },
      heroes: function () { return [at(potions(S.pc('explorador7'), 2), 5, 9)]; },
      enemies: function () { return [at(S.monster('thir'), 5, 1)]; },
      home: '../../../pages/aventuras.html'
    },
    'catedral-cenizas': {
      id: 'catedral-cenizas', kicker: 'Cámara de combate · Jefe en dos fases', title: 'La Catedral de las Cenizas',
      intro: [
        'La catedral ardió hace años y no se apagó nunca. En el altar, el Obispo de Ceniza reza al fuego que lo consume. Cuando lo hieras a la mitad, la ceniza lo cubrirá y pelea más rápido y más fuerte.',
        'Sos una clériga enana de nivel 7, del dominio de la vida. Tenés espíritus guardianes, un arma espiritual, saeta guía y curaciones potentes. Administrá los espacios de conjuro: la segunda fase es larga.'
      ],
      victory: 'El Obispo se derrumba sobre el altar y las llamas, por primera vez en años, se apagan.',
      defeat: 'Tu cuerpo se suma a la ceniza de la nave. El Obispo sigue rezando.',
      map: { w: 12, h: 10, blocked: [[2, 2], [2, 5], [2, 8], [9, 2], [9, 5], [9, 8]], difficult: [[5, 3], [6, 4], [4, 6], [7, 6], [5, 7]] },
      terrain: { blocked: 'columna', difficult: 'brasas' },
      heroes: function () { return [at(potions(S.pc('clerigo7'), 1), 5, 9)]; },
      enemies: function () { return [at(S.monster('obispoCeniza'), 6, 1)]; },
      home: '../../../pages/aventuras.html'
    },
    'sombras-disonantes': {
      id: 'sombras-disonantes', kicker: 'Cámara de combate', title: 'Sombras Disonantes',
      intro: [
        'En la cámara ritual, entre velas de llama violeta, se agita un Fragmento de Sombra: un pedazo de alma rota atrapado entre planos. Solo si lo derrotás, el alma que tiene presa queda libre.',
        'Sos un monje de nivel 7 del Camino de la mano abierta. Tenés 7 puntos de ki: golpe aturdidor, ráfaga de golpes y paso del viento. El Fragmento es vulnerable a lo radiante y, cuando se quiebra, suelta ecos de sí mismo.'
      ],
      victory: 'El Fragmento se disuelve en humo. Una figura de luz te agradece en voz baja y se desvanece.',
      defeat: 'Las sombras te envuelven. El alma sigue esperando a otro.',
      map: { w: 11, h: 9, blocked: [[1, 1], [9, 1], [1, 7], [9, 7]], difficult: [[5, 4]] },
      terrain: { blocked: 'vela ritual', difficult: 'círculo de sal' },
      heroes: function () { return [at(potions(S.pc('monje7'), 2), 5, 8)]; },
      enemies: function () { return [at(S.monster('fragmentoSombra'), 5, 1)]; },
      home: '../../../pages/aventuras.html'
    },

    // ─────────────── El Cetro de Vilmoor (grupo) ───────────────
    'cetro-mimico': cetro('cetro-mimico', {
      title: 'El cofre que muerde', back: '../escenario-07.html', next: '../escenario-08.html',
      intro: ['El cofre de la esquina abre una boca llena de dientes. El de enfrente también.', CETRO_INTRO],
      victory: 'Los mímicos se derrumban. Dentro de uno de ellos brilla algo de oro.',
      defeat: 'Los cofres se cierran sobre vosotros.',
      map: { w: 12, h: 11, blocked: [[0, 0], [11, 0], [5, 5], [6, 5]], difficult: [[3, 4], [8, 4]] },
      terrain: { blocked: 'estantería', difficult: 'monedas sueltas' },
      enemies: function () {
        var n = cetroConfig().size;
        var spots = [[2, 1], [9, 1], [5, 2], [0, 4], [11, 4], [7, 0], [4, 0]], list = [];
        for (var i = 0; i < n + 2; i++) list.push(at(S.monster('mimico', { name: 'Mímico ' + (i + 1), token: 'M' + (i + 1) }), spots[i][0], spots[i][1]));
        return list;
      }
    }),
    'cetro-armaduras': cetro('cetro-armaduras', {
      title: 'La galería de armaduras', back: '../escenario-11.html', next: '../escenario-12.html',
      intro: ['Las armaduras de la galería giran el yelmo a la vez y bajan de sus pedestales.', CETRO_INTRO],
      victory: 'Las piezas de metal quedan desparramadas por el suelo de la galería.',
      defeat: 'Las armaduras vuelven a sus pedestales, ahora con trofeos nuevos.',
      map: { w: 12, h: 11, blocked: [[1, 3], [10, 3], [1, 7], [10, 7]], difficult: [] },
      terrain: { blocked: 'pedestal', difficult: '' },
      enemies: function () {
        var n = cetroConfig().size * 2, out = [];
        for (var i = 0; i < n; i++) out.push(at(S.monster('armaduraAnimada', { name: 'Armadura ' + (i + 1), token: 'A' + (i + 1) }), 1 + (i % 5) * 2 + (i >= 5 ? 1 : 0), i >= 5 ? 2 : 0));
        out.push(at(S.monster('guardianEscudo', { name: 'Guardián de la galería', token: 'GG' }), 5, 4));
        return out;
      }
    }),
    'cetro-gargolas': cetro('cetro-gargolas', {
      title: 'Las gárgolas del puente', back: '../escenario-13.html', next: '../escenario-14.html',
      intro: ['Las estatuas del puente se desperezan y abren las alas de piedra.', CETRO_INTRO],
      victory: 'Las gárgolas se parten contra las losas del puente.',
      defeat: 'Las gárgolas vuelven a posarse, inmóviles, sobre vuestros cuerpos.',
      map: { w: 12, h: 11, blocked: rect(0, 0, 1, 10).concat(rect(10, 0, 11, 10)), difficult: [[5, 5], [6, 5]] },
      terrain: { blocked: 'vacío', difficult: 'losas rotas' },
      enemies: function () {
        var n = cetroConfig().size * 2, out = [];
        for (var i = 0; i < n; i++) out.push(at(S.monster('gargola', { name: 'Gárgola ' + (i + 1), token: 'G' + (i + 1) }), 2 + (i % 4) * 2, i >= 4 ? 3 : 1));
        return out;
      }
    }),
    'cetro-centinela': cetro('cetro-centinela', {
      title: 'El centinela de la Llave Roja', back: '../escenario-13.html', next: '../escenario-14.html',
      intro: ['La armadura negra que flota sobre el pedestal se activa: las runas se encienden y desenvaina.', CETRO_INTRO],
      victory: 'Las runas se apagan y la armadura cae, vacía. La Llave Roja es vuestra.',
      defeat: 'El centinela vuelve a flotar sobre el pedestal, vigilando la llave.',
      map: { w: 12, h: 11, blocked: [[5, 1], [6, 1], [2, 4], [9, 4]], difficult: rect(4, 0, 7, 0) },
      terrain: { blocked: 'pedestal', difficult: 'gradas' },
      enemies: function () {
        var n = cetroConfig().size;
        var out = [at(S.monster('centinelaRunico', { hp: 90 + 25 * n, maxHp: 90 + 25 * n }), 5, 3)];
        for (var i = 0; i < n; i++) out.push(at(S.monster('armaduraAnimada', { name: 'Armadura ' + (i + 1), token: 'A' + (i + 1) }), [3, 8, 1, 10, 0][i], 2));
        return out;
      }
    }),
    'cetro-elemental': cetro('cetro-elemental', {
      title: 'La puerta en llamas', back: '../escenario-15.html', next: '../escenario-16.html',
      intro: ['El elemental de fuego que guarda la puerta rechaza vuestra oferta y crece hasta tocar el techo. Su toque prende fuego: si ardés, usá una acción para apagarte.', CETRO_INTRO],
      victory: 'El fuego se reduce a un rescoldo que se apaga en el umbral. La puerta queda libre.',
      defeat: 'Solo quedan cenizas frente a la puerta.',
      map: { w: 12, h: 11, blocked: [[0, 0], [1, 0], [10, 0], [11, 0], [3, 5], [8, 5]], difficult: [[5, 6], [6, 6]] },
      terrain: { blocked: 'muro', difficult: 'charco de aceite' },
      enemies: function () {
        var n = cetroConfig().size, out = [at(S.monster('elementalFuego'), 5, 1)];
        out[0].name = 'Elemental de fuego 1'; out[0].token = 'E1';
        for (var i = 1; i < n - 2; i++) out.push(at(S.monster('elementalFuego', { name: 'Elemental de fuego ' + (i + 1), token: 'E' + (i + 1) }), [8, 2, 10][i - 1], [2, 2, 4][i - 1]));
        return out;
      }
    }),
    'cetro-espectros': cetro('cetro-espectros', {
      title: 'Los espectros del osario', back: '../escenario-17.html', next: '../escenario-16.html',
      intro: ['El frío llega antes que ellos. Los espectros atraviesan los nichos del osario y su toque roba la vida: si fallás la salvación, tu máximo de PG baja.', CETRO_INTRO],
      victory: 'El último espectro se deshace en niebla. El osario vuelve a ser solo piedra.',
      defeat: 'Vuestras sombras se suman a las del osario.',
      map: { w: 12, h: 11, blocked: [[3, 3], [8, 3], [3, 7], [8, 7]], difficult: [] },
      terrain: { blocked: 'nicho', difficult: '' },
      enemies: function () {
        var n = cetroConfig().size * 2 + 1, out = [at(S.monster('aparicion', { name: 'Aparición del osario', token: 'Ap' }), 5, 3)];
        for (var i = 0; i < n; i++) out.push(at(S.monster('espectro', { name: 'Espectro ' + (i + 1), token: 'E' + (i + 1) }), (i % 6) * 2, i >= 6 ? 2 : 0));
        return out;
      }
    }),
    'cetro-aparicion': cetro('cetro-aparicion', {
      title: 'La aparición del Foso Profundo', back: '../escenario-13.html', next: '../escenario-14.html',
      intro: ['Una figura encapuchada de tinieblas se alza en el foso, escoltada por espectros. Su toque drena la vida.', CETRO_INTRO],
      victory: 'La aparición se disuelve con un lamento. El foso queda en calma.',
      defeat: 'La aparición suma nuevos espectros a su escolta.',
      map: { w: 12, h: 11, blocked: [[4, 4], [7, 4], [4, 7], [7, 7]], difficult: rect(5, 5, 6, 6) },
      terrain: { blocked: 'columna', difficult: 'foso' },
      enemies: function () {
        var n = cetroConfig().size, out = [at(S.monster('aparicion', { token: 'A1', name: 'Aparición' }), 5, 1), at(S.monster('aparicion', { token: 'A2', name: 'Aparición menor', hp: 40, maxHp: 40 }), 8, 1)];
        for (var i = 0; i < n + 1; i++) out.push(at(S.monster('espectro', { name: 'Espectro ' + (i + 1), token: 'E' + (i + 1) }), (i % 6) * 2, i >= 6 ? 3 : 2));
        return out;
      }
    }),
    'cetro-guardian': cetro('cetro-guardian', {
      title: 'Vilmoor, atado al guardián', back: '../escenario-18.html', next: '../escenario-16.html',
      intro: ['Lo que queda de Vilmoor está atado a un guardián escudo: un coloso de piedra y metal que se repara solo. Hay que bajarlo rápido, antes de que se regenere.', CETRO_INTRO],
      victory: 'El guardián se arrodilla y se apaga. El cetro está a vuestro alcance.',
      defeat: 'El guardián os aparta del cetro, uno a uno.',
      map: { w: 12, h: 11, blocked: [[2, 2], [9, 2], [2, 7], [9, 7]], difficult: [] },
      terrain: { blocked: 'columna', difficult: '' },
      enemies: function () {
        var n = cetroConfig().size;
        var out = [at(S.monster('guardianEscudo', { name: 'Vilmoor, el guardián', token: 'Vi' }), 5, 1)];
        for (var i = 0; i < n; i++) out.push(at(S.monster('gargola', { name: 'Gárgola ' + (i + 1), token: 'G' + (i + 1) }), [1, 10, 3, 8, 0][i], 1));
        return out;
      }
    })
  };

  return { SCENARIOS: SCENARIOS, cetroConfig: cetroConfig, setParty: setParty };
}));
