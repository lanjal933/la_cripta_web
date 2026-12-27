/**
 * Bestiario y personajes pregenerados de las cámaras de combate.
 *
 * Las criaturas marcadas con `srd` y los rasgos de clase de los personajes vienen del
 * System Reference Document 5.1 (traducción propia). Las criaturas con `own: true` son
 * contenido original de La Cripta.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CriptaSRD = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ATTRIBUTION = {
    es: 'Este trabajo incluye material del System Reference Document 5.1 («SRD 5.1») de Wizards of the Coast LLC, ' +
      'disponible en https://dnd.wizards.com/resources/systems-reference-document. El SRD 5.1 tiene licencia ' +
      'Creative Commons Attribution 4.0 International, disponible en https://creativecommons.org/licenses/by/4.0/legalcode.',
    en: 'This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC ' +
      'and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the ' +
      'Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.'
  };

  var PHYS = 'fisico-no-magico';
  function dmg(dice, type) { return { dice: dice, type: type }; }

  // ───────────────────────── Criaturas del SRD 5.1 ─────────────────────────

  var MONSTERS = {
    osoLechuza: {
      srd: 'Owlbear', name: 'Oso lechuza', token: 'OL', size: 2, creatureType: 'monstruosidad', cr: '3',
      hp: 59, ac: 13, speed: 40, abilities: { fue: 20, des: 12, con: 17, int: 3, sab: 12, car: 7 },
      multiattack: [['pico'], ['garras']],
      attacks: [
        { id: 'pico', name: 'Pico', bonus: 7, damage: [dmg('1d10+5', 'perforante')] },
        { id: 'garras', name: 'Garras', bonus: 7, damage: [dmg('2d8+5', 'cortante')] }
      ],
      notes: 'Multiataque: pico y garras.'
    },
    lobo: {
      srd: 'Wolf', name: 'Lobo', token: 'Lo', creatureType: 'bestia', cr: '1/4',
      hp: 11, ac: 13, speed: 40, abilities: { fue: 12, des: 15, con: 12, int: 3, sab: 12, car: 6 },
      traits: { packTactics: true },
      attacks: [{ id: 'mordisco', name: 'Mordisco', bonus: 4, damage: [dmg('2d4+2', 'perforante')], onHit: { prone: 11 } }],
      notes: 'Táctica de manada. El mordisco derriba (Fuerza CD 11).'
    },
    loboTerrible: {
      srd: 'Dire Wolf', name: 'Lobo terrible', token: 'LT', size: 2, creatureType: 'bestia', cr: '1',
      hp: 37, ac: 14, speed: 50, abilities: { fue: 17, des: 15, con: 15, int: 3, sab: 12, car: 7 },
      traits: { packTactics: true },
      attacks: [{ id: 'mordisco', name: 'Mordisco', bonus: 5, damage: [dmg('2d6+3', 'perforante')], onHit: { prone: 13 } }],
      notes: 'Táctica de manada. El mordisco derriba (Fuerza CD 13).'
    },
    engendroVampirico: {
      srd: 'Vampire Spawn', name: 'Engendro vampírico', token: 'EV', creatureType: 'muerto viviente', cr: '5',
      hp: 82, ac: 15, speed: 30, abilities: { fue: 16, des: 16, con: 16, int: 11, sab: 10, car: 12 },
      saves: { des: 6, sab: 3 }, resist: ['necrótico', PHYS],
      traits: { regeneration: 10, radiantStopsRegen: true, biteHeals: true },
      multiattack: [['garras', 'agarrar', 'mordisco'], ['garras', 'agarrar']],
      attacks: [
        { id: 'garras', name: 'Garras', bonus: 6, damage: [dmg('2d4+3', 'cortante')] },
        { id: 'agarrar', name: 'Garras (agarrar)', bonus: 6, damage: [], onHit: { grapple: 13 } },
        { id: 'mordisco', name: 'Mordisco', bonus: 6, requiresGrappled: true, biteHeals: true, damage: [dmg('1d6+3', 'perforante'), dmg('2d6', 'necrótico')] }
      ],
      notes: 'Regenera 10 PG al empezar su turno salvo si recibió daño radiante. Dos ataques, solo uno puede ser el mordisco (contra quien tenga agarrado o incapacitado): el daño necrótico la cura y reduce tu máximo de PG.'
    },
    rataGigante: {
      srd: 'Giant Rat', name: 'Rata gigante', token: 'Ra', creatureType: 'bestia', cr: '1/8',
      hp: 7, ac: 12, speed: 30, abilities: { fue: 7, des: 15, con: 11, int: 2, sab: 10, car: 4 },
      traits: { packTactics: true },
      attacks: [{ id: 'mordisco', name: 'Mordisco', bonus: 4, damage: [dmg('1d4+2', 'perforante')] }],
      notes: 'Táctica de manada.'
    },
    armaduraAnimada: {
      srd: 'Animated Armor', name: 'Armadura animada', token: 'AA', creatureType: 'constructo', cr: '1',
      hp: 33, ac: 18, speed: 25, abilities: { fue: 14, des: 11, con: 13, int: 1, sab: 3, car: 1 },
      immune: ['veneno', 'psíquico'], conditionImmune: ['asustado', 'paralizado', 'envenenado'],
      multiattack: [['golpe'], ['golpe']],
      attacks: [{ id: 'golpe', name: 'Golpe', bonus: 4, damage: [dmg('1d6+2', 'contundente')] }],
      notes: 'Dos golpes por turno.'
    },
    mimico: {
      srd: 'Mimic', name: 'Mímico', token: 'Mi', creatureType: 'monstruosidad', cr: '2',
      hp: 58, ac: 12, speed: 15, abilities: { fue: 17, des: 12, con: 15, int: 5, sab: 13, car: 8 },
      immune: ['ácido'], conditionImmune: ['derribado'],
      attacks: [
        { id: 'seudopodo', name: 'Seudópodo', bonus: 5, damage: [dmg('1d8+3', 'contundente')] },
        { id: 'mordisco', name: 'Mordisco', bonus: 5, damage: [dmg('1d8+3', 'perforante'), dmg('1d8', 'ácido')] }
      ],
      notes: 'Un ataque por turno.'
    },
    gargola: {
      srd: 'Gargoyle', name: 'Gárgola', token: 'Ga', creatureType: 'elemental', cr: '2',
      hp: 52, ac: 15, speed: 30, traits: { flies: true }, abilities: { fue: 15, des: 11, con: 16, int: 6, sab: 11, car: 7 },
      resist: [PHYS], immune: ['veneno'], conditionImmune: ['envenenado'],
      multiattack: [['mordisco'], ['garras']],
      attacks: [
        { id: 'mordisco', name: 'Mordisco', bonus: 4, damage: [dmg('1d6+2', 'perforante')] },
        { id: 'garras', name: 'Garras', bonus: 4, damage: [dmg('1d6+2', 'cortante')] }
      ],
      notes: 'Vuela. Resiste el daño físico de armas no mágicas.'
    },
    espectro: {
      srd: 'Specter', name: 'Espectro', token: 'Es', creatureType: 'muerto viviente', cr: '1',
      hp: 22, ac: 12, speed: 50, traits: { flies: true }, abilities: { fue: 1, des: 14, con: 11, int: 10, sab: 10, car: 11 },
      resist: ['ácido', 'frío', 'fuego', 'relámpago', 'trueno', PHYS], immune: ['necrótico', 'veneno'],
      conditionImmune: ['agarrado', 'paralizado', 'envenenado', 'derribado', 'inconsciente'],
      attacks: [{ id: 'drenar', name: 'Drenar vida', bonus: 4, damage: [dmg('3d6', 'necrótico')], lifeDrain: 10 }],
      notes: 'Drenar vida: si fallás Constitución CD 10, tu máximo de PG baja tanto como el daño.'
    },
    aparicion: {
      srd: 'Wraith', name: 'Aparición', token: 'Ap', creatureType: 'muerto viviente', cr: '5',
      hp: 67, ac: 13, speed: 60, traits: { flies: true }, abilities: { fue: 6, des: 16, con: 16, int: 12, sab: 14, car: 15 },
      resist: ['ácido', 'frío', 'fuego', 'relámpago', 'trueno', PHYS], immune: ['necrótico', 'veneno'],
      conditionImmune: ['agarrado', 'paralizado', 'envenenado', 'derribado'],
      attacks: [{ id: 'drenar', name: 'Drenar vida', bonus: 6, damage: [dmg('4d8+3', 'necrótico')], lifeDrain: 14 }],
      notes: 'Drenar vida: si fallás Constitución CD 14, tu máximo de PG baja tanto como el daño.'
    },
    elementalFuego: {
      srd: 'Fire Elemental', name: 'Elemental de fuego', token: 'EF', size: 2, creatureType: 'elemental', cr: '5',
      hp: 102, ac: 13, speed: 50, abilities: { fue: 10, des: 17, con: 16, int: 6, sab: 10, car: 7 },
      resist: [PHYS], immune: ['fuego', 'veneno'], conditionImmune: ['agarrado', 'paralizado', 'envenenado', 'derribado', 'inconsciente'],
      traits: { fireForm: true },
      multiattack: [['toque'], ['toque']],
      attacks: [{ id: 'toque', name: 'Toque', bonus: 6, damage: [dmg('2d6+3', 'fuego')], onHit: { ignite: '1d10' } }],
      notes: 'Forma de fuego: golpearlo cuerpo a cuerpo quema (1d10). Su toque te prende fuego: 1d10 al empezar cada turno hasta que uses una acción para apagarte.'
    },
    guardianEscudo: {
      srd: 'Shield Guardian', name: 'Guardián escudo', token: 'GE', size: 2, creatureType: 'constructo', cr: '7',
      hp: 142, ac: 17, speed: 30, abilities: { fue: 18, des: 8, con: 18, int: 7, sab: 10, car: 3 },
      immune: ['veneno'], conditionImmune: ['asustado', 'paralizado', 'envenenado'],
      traits: { regeneration: 10 },
      multiattack: [['puño'], ['puño']],
      attacks: [{ id: 'puño', name: 'Puño', bonus: 7, damage: [dmg('2d6+4', 'contundente')] }],
      notes: 'Regenera 10 PG al empezar su turno.'
    }
  };

  // ───────────────────────── Criaturas propias de La Cripta ─────────────────────────

  var OWN = {
    obispoCeniza: {
      own: true, name: 'El Obispo de Ceniza', token: 'OC', creatureType: 'humanoide', cr: '8 (propio)',
      hp: 100, ac: 16, speed: 30, abilities: { fue: 18, des: 12, con: 16, int: 12, sab: 16, car: 16 },
      saves: { con: 6, sab: 6 }, immune: ['fuego'],
      multiattack: [['maza', 'llama'], ['maza', 'llama']],
      attacks: [
        { id: 'maza', name: 'Maza de brasas', bonus: 7, damage: [dmg('1d8+4', 'contundente'), dmg('1d6', 'fuego')] },
        { id: 'llama', name: 'Llama purificadora', bonus: 7, range: [60, 60], spell: true, damage: [dmg('2d8', 'fuego')] }
      ],
      actions: [
        { id: 'explosion', name: 'Explosión de ceniza', cost: 'action', kind: 'save', recharge: 5, target: 'auto', area: { self: true, radius: 10 },
          save: { ab: 'des', dc: 15 }, damage: dmg('5d6', 'fuego'), half: true, spell: true, desc: 'Todos a 10 pies: Destreza CD 15, 5d6 fuego (mitad si superan).' }
      ],
      phases: [{
        at: 0.5,
        text: 'El Obispo se arranca la casulla en llamas. «¡Que arda la nave entera!» La ceniza lo cubre como una segunda piel.',
        set: { speed: 40 },
        addActions: [{ id: 'tormenta', name: 'Tormenta de brasas', cost: 'action', kind: 'save', recharge: 5, target: 'point', rangeFt: 60,
          area: { radius: 10 }, save: { ab: 'des', dc: 15 }, damage: dmg('4d6', 'fuego'), half: true, spell: true,
          desc: 'Punto a 60 pies, radio 10: Destreza CD 15, 4d6 fuego (mitad si superan).' }]
      }],
      notes: 'Dos ataques por turno. Explosión de ceniza recarga con 5–6. En la segunda fase se mueve más rápido y gana Tormenta de brasas.'
    },
    thir: {
      own: true, base: 'engendroVampirico', name: 'Thir', token: 'Th',
      actions: [{ id: 'hijos', name: 'Hijos de la noche', cost: 'action', kind: 'summon', target: 'none', resource: 'hijos', resourceName: 'usos',
        summon: { count: 2, template: null }, desc: 'Una vez por combate: dos ratas gigantes salen de las paredes.' }],
      resources: { hijos: 1 },
      notes: 'Engendro vampírico (SRD) con un rasgo propio: Hijos de la noche, una vez por combate.'
    },
    fragmentoSombra: {
      own: true, name: 'Fragmento de Sombra', token: 'FS', creatureType: 'aberración', cr: '6 (propio)',
      hp: 90, ac: 15, speed: 30, traits: { flies: true }, abilities: { fue: 10, des: 18, con: 16, int: 12, sab: 14, car: 16 },
      saves: { des: 7, sab: 5 }, resist: ['necrótico', PHYS], vulnerable: ['radiante'],
      multiattack: [['toque'], ['toque']],
      attacks: [{ id: 'toque', name: 'Toque gélido', bonus: 7, damage: [dmg('2d6+3', 'necrótico')] }],
      actions: [
        { id: 'grito', name: 'Grito disonante', cost: 'action', kind: 'save', recharge: 5, target: 'auto', area: { self: true, radius: 15 },
          save: { ab: 'con', dc: 14 }, damage: dmg('3d8', 'psíquico'), half: true, desc: 'Todos a 15 pies: Constitución CD 14, 3d8 psíquico (mitad si superan).' },
        { id: 'paso', name: 'Paso sombrío', cost: 'bonus', kind: 'teleport', target: 'point', rangeFt: 30, recharge: 4, desc: 'Se teletransporta hasta 30 pies (no provoca ataques de oportunidad).' }
      ],
      phases: [
        { at: 0.66, text: 'El Fragmento se resquebraja y de las grietas salen dos ecos con su misma forma.', summon: { count: 2, template: null } },
        { at: 0.33, text: 'El Fragmento entra en estado crítico: su forma se distorsiona y se mueve más rápido.', set: { speed: 45 } }
      ],
      notes: 'Vulnerable al daño radiante. Invoca ecos al bajar de dos tercios de sus PG.'
    },
    ecoSombrio: {
      own: true, name: 'Eco sombrío', token: 'Ec', creatureType: 'aberración', cr: '1/2 (propio)',
      hp: 11, ac: 12, speed: 30, traits: { flies: true }, abilities: { fue: 8, des: 14, con: 12, int: 6, sab: 10, car: 8 },
      resist: ['necrótico', PHYS], vulnerable: ['radiante'],
      attacks: [{ id: 'toque', name: 'Toque', bonus: 4, damage: [dmg('1d8+2', 'necrótico')] }]
    },
    centinelaRunico: {
      own: true, name: 'Centinela rúnico', token: 'CR', creatureType: 'constructo', cr: '5 (propio)',
      hp: 90, ac: 18, speed: 30, traits: { flies: true }, abilities: { fue: 18, des: 13, con: 16, int: 10, sab: 10, car: 10 },
      immune: ['veneno', 'fuerza'], conditionImmune: ['asustado', 'paralizado', 'envenenado'],
      multiattack: [['espada'], ['espada']],
      attacks: [{ id: 'espada', name: 'Espada larga', bonus: 7, damage: [dmg('1d8+4', 'cortante'), dmg('1d6', 'fuerza')] }],
      actions: [{ id: 'descarga', name: 'Descarga rúnica', cost: 'action', kind: 'save', recharge: 5, target: 'auto', area: { self: true, radius: 10 },
        save: { ab: 'des', dc: 15 }, damage: dmg('5d8', 'fuerza'), half: true, desc: 'Todos a 10 pies: Destreza CD 15, 5d8 fuerza (mitad si superan).' }],
      notes: 'Armadura vacía que flota sobre el pedestal. Dos espadazos por turno; Descarga rúnica recarga con 5–6.'
    }
  };
  OWN.thir.actions[0].summon.template = MONSTERS.rataGigante;
  OWN.fragmentoSombra.phases[0].summon.template = OWN.ecoSombrio;

  function monster(id, over) {
    var base = MONSTERS[id] || OWN[id];
    if (!base) throw new Error('Criatura desconocida: ' + id);
    var def = JSON.parse(JSON.stringify(base.base ? Object.assign({}, MONSTERS[base.base], base, {
      actions: (MONSTERS[base.base].actions || []).concat(base.actions || []),
      notes: (MONSTERS[base.base].notes || '') + ' ' + (base.notes || '')
    }) : base));
    def.side = 'enemigos';
    def.kind = id;
    return Object.assign(def, over || {});
  }

  // ───────────────────────── Personajes pregenerados (clases del SRD 5.1) ─────────────────────────

  var SPELL = { cost: 'action' };
  function slotAction(o) { return Object.assign({}, SPELL, o); }

  var PCS = {
    guerrero5: {
      name: 'Guerrera', className: 'Guerrera (Campeona) nivel 5', ancestry: 'Humana', token: 'Gu', pc: true,
      hp: 44, ac: 18, speed: 30, abilities: { fue: 18, des: 13, con: 15, int: 9, sab: 11, car: 11 },
      saves: { fue: 7, con: 5 }, skills: { atletismo: 7 }, critRange: 19, attacksPerAction: 2,
      attacks: [
        { id: 'espada', name: 'Espada larga', bonus: 7, weapon: true, damage: [dmg('1d8+6', 'cortante')] },
        { id: 'jabalina', name: 'Jabalina', bonus: 7, weapon: true, range: [30, 120], damage: [dmg('1d6+4', 'perforante')] }
      ],
      actions: [
        { id: 'tomarAliento', name: 'Tomar aliento', cost: 'bonus', kind: 'heal', target: 'self', heal: '1d10+5', resource: 'aliento', resourceName: 'usos', desc: 'Recuperás 1d10 + 5 PG. Un uso.' },
        { id: 'oleada', name: 'Oleada de acción', cost: 'free', kind: 'surge', target: 'none', resource: 'oleada', resourceName: 'usos', desc: 'Ganás una acción más este turno. Un uso.' }
      ],
      resources: { aliento: 1, oleada: 1 },
      features: ['Ataque extra (dos ataques por acción de Atacar)', 'Crítico mejorado (19–20)', 'Estilo de combate: duelo (+2 al daño con una mano)', 'Tomar aliento', 'Oleada de acción']
    },
    paladin4: {
      name: 'Paladín', className: 'Paladín (Juramento de devoción) nivel 4', ancestry: 'Humano', token: 'Pa', pc: true,
      hp: 40, ac: 18, speed: 30, abilities: { fue: 18, des: 10, con: 16, int: 8, sab: 10, car: 14 },
      saves: { sab: 2, car: 4 }, skills: { atletismo: 6 },
      traits: { divineSmite: true },
      attacks: [
        { id: 'espada', name: 'Espada larga', bonus: 6, weapon: true, damage: [dmg('1d8+6', 'cortante')] },
        { id: 'jabalina', name: 'Jabalina', bonus: 6, weapon: true, range: [30, 120], damage: [dmg('1d6+4', 'perforante')] }
      ],
      actions: [
        slotAction({ id: 'bendecir', name: 'Bendecir', kind: 'buff', target: 'none', alliesUpTo: 3, rangeFt: 30, condition: 'bendecido', concentration: true, resource: 'slot1', resourceName: 'espacios de nivel 1', desc: 'Concentración. Hasta 3 aliados (vos incluido) suman 1d4 a ataques y salvaciones.' }),
        slotAction({ id: 'curar', name: 'Curar heridas', kind: 'heal', target: 'ally', rangeFt: 5, heal: '1d8+2', resource: 'slot1', resourceName: 'espacios de nivel 1', desc: 'Toque: 1d8 + 2 PG.' }),
        { id: 'escudoFe', name: 'Escudo de fe', cost: 'bonus', kind: 'buff', target: 'self', effect: 'escudoDeFe', concentration: true, resource: 'slot1', resourceName: 'espacios de nivel 1', desc: 'Concentración. +2 a la CA.', ai: { value: function () { return 0; } } },
        { id: 'imposicion', name: 'Imposición de manos', cost: 'action', kind: 'heal', target: 'ally', rangeFt: 5, pool: 'manos', resource: 'manos', resourceName: 'reserva', desc: 'Toque: curás lo que falte gastando de tu reserva de 20 PG.' },
        { id: 'armaSagrada', name: 'Canalizar divinidad: arma sagrada', cost: 'action', kind: 'buff', target: 'self', effect: 'armaSagrada', effectValue: 10, resource: 'canalizar', resourceName: 'usos', desc: 'Durante 1 minuto sumás tu Carisma (+2) a las tiradas de ataque con arma.' }
      ],
      resources: { slot1: 3, manos: 20, canalizar: 1 },
      features: ['Castigo divino: tras impactar cuerpo a cuerpo, gastá un espacio para +2d8 radiante', 'Estilo de combate: duelo', 'Imposición de manos (20)', 'Canalizar divinidad: arma sagrada']
    },
    explorador7: {
      name: 'Exploradora', className: 'Exploradora (Cazadora) nivel 7', ancestry: 'Semielfa', token: 'Ex', pc: true,
      hp: 60, ac: 16, speed: 30, abilities: { fue: 12, des: 18, con: 14, int: 10, sab: 14, car: 10 },
      saves: { fue: 4, des: 7 }, skills: { acrobacias: 7 }, attacksPerAction: 2,
      traits: { colossusSlayer: true, escapeHorde: true },
      attacks: [
        { id: 'arco', name: 'Arco largo +1', bonus: 10, weapon: true, magical: true, range: [150, 600], damage: [dmg('1d8+5', 'perforante')] },
        { id: 'espadaCorta', name: 'Espada corta plateada', bonus: 7, weapon: true, finesse: true, damage: [dmg('1d6+4', 'perforante')] }
      ],
      actions: [
        { id: 'marca', name: 'Marca del cazador', cost: 'bonus', kind: 'mark', target: 'enemy', rangeFt: 90, concentration: true, resource: 'slot1', resourceName: 'espacios de nivel 1', desc: 'Concentración. +1d6 a tus impactos con arma contra el objetivo.' },
        { id: 'moverMarca', name: 'Mover la marca', cost: 'bonus', kind: 'mark', target: 'enemy', rangeFt: 90, requiresMarkMove: true, desc: 'Si el objetivo marcado cayó, marcá a otro sin gastar espacio.' },
        slotAction({ id: 'curar', name: 'Curar heridas', kind: 'heal', target: 'ally', rangeFt: 5, heal: '1d8+2', resource: 'slot1', resourceName: 'espacios de nivel 1', desc: 'Toque: 1d8 + 2 PG.' })
      ],
      resources: { slot1: 4 },
      features: ['Ataque extra', 'Estilo de combate: arquería (+2 a distancia)', 'Asesino de colosos: +1d8 una vez por turno a un objetivo herido', 'Escapar de la horda: los ataques de oportunidad contra vos tienen desventaja']
    },
    clerigo7: {
      name: 'Clériga', className: 'Clériga (Dominio de la vida) nivel 7', ancestry: 'Enana de las colinas', token: 'Cl', pc: true,
      hp: 66, ac: 18, speed: 25, abilities: { fue: 14, des: 10, con: 16, int: 10, sab: 18, car: 10 },
      saves: { sab: 7, car: 3 },
      attacks: [{ id: 'maza', name: 'Maza', bonus: 5, weapon: true, damage: [dmg('1d6+2', 'contundente')] }],
      actions: [
        slotAction({ id: 'llamaSagrada', name: 'Llama sagrada', kind: 'save', target: 'enemy', rangeFt: 60, save: { ab: 'des', dc: 15 }, damage: dmg('2d8', 'radiante'), spell: true, desc: 'Truco. Destreza CD 15 o 2d8 radiante.' }),
        slotAction({ id: 'saetaGuia', name: 'Saeta guía', kind: 'spellAttack', target: 'enemy', resource: 'slot1', resourceName: 'espacios de nivel 1', attack: { bonus: 7, range: [120, 120], damage: [dmg('4d6', 'radiante')], onHit: { illuminate: true } }, desc: '4d6 radiante; el próximo ataque contra el objetivo tiene ventaja.' }),
        slotAction({ id: 'curar', name: 'Curar heridas', kind: 'heal', target: 'ally', rangeFt: 5, heal: '1d8+7', resource: 'slot1', resourceName: 'espacios de nivel 1', desc: 'Toque: 1d8 + 7 PG (discípula de la vida).' }),
        { id: 'palabraCurativa', name: 'Palabra curativa', cost: 'bonus', kind: 'heal', target: 'ally', rangeFt: 60, heal: '1d4+7', resource: 'slot1', resourceName: 'espacios de nivel 1', desc: 'A 60 pies: 1d4 + 7 PG.' },
        slotAction({ id: 'bendecir', name: 'Bendecir', kind: 'buff', target: 'none', alliesUpTo: 3, rangeFt: 30, condition: 'bendecido', concentration: true, resource: 'slot1', resourceName: 'espacios de nivel 1', desc: 'Concentración. Hasta 3 aliados suman 1d4 a ataques y salvaciones.' }),
        { id: 'armaEspiritual', name: 'Arma espiritual', cost: 'bonus', kind: 'spellAttack', target: 'enemy', resource: 'slot2', resourceName: 'espacios de nivel 2', grants: { effect: 'armaEspiritual', rounds: 10 }, attack: { bonus: 7, range: [60, 60], noCloseDisadvantage: true, damage: [dmg('1d8+4', 'fuerza')] }, desc: 'Creás un arma de fuerza y atacás con ella (1d8 + 4). Los turnos siguientes podés volver a atacar como acción adicional.' },
        { id: 'golpeArma', name: 'Atacar con el arma espiritual', cost: 'bonus', kind: 'spellAttack', target: 'enemy', requiresEffect: 'armaEspiritual', requiresName: 'el arma espiritual activa', attack: { bonus: 7, range: [60, 60], noCloseDisadvantage: true, damage: [dmg('1d8+4', 'fuerza')] }, desc: '1d8 + 4 de fuerza.' },
        slotAction({ id: 'guardianes', name: 'Espíritus guardianes', kind: 'aura', target: 'none', radius: 15, save: { ab: 'sab', dc: 15 }, damage: dmg('3d8', 'radiante'), concentration: true, resource: 'slot3', resourceName: 'espacios de nivel 3', desc: 'Concentración. Los enemigos que empiezan su turno o entran a 15 pies de vos: Sabiduría CD 15 o 3d8 radiante (mitad si superan).' }),
        slotAction({ id: 'preservar', name: 'Canalizar divinidad: preservar la vida', kind: 'heal', target: 'self', fixed: 35, whenBelowHalf: true, resource: 'canalizar', resourceName: 'usos', desc: 'Te curás hasta la mitad de tus PG máximos (hasta 35).' })
      ],
      resources: { slot1: 4, slot2: 3, slot3: 3, canalizar: 2 },
      features: ['Discípula de la vida: tus curaciones suman 2 + el nivel del espacio', 'Espacios: 4 de nivel 1, 3 de nivel 2, 3 de nivel 3', 'Canalizar divinidad (2)']
    },
    monje7: {
      name: 'Monje', className: 'Monje (Camino de la mano abierta) nivel 7', ancestry: 'Humano', token: 'Mo', pc: true,
      hp: 52, ac: 17, speed: 45, abilities: { fue: 10, des: 18, con: 14, int: 10, sab: 16, car: 8 },
      saves: { fue: 3, des: 7 }, skills: { acrobacias: 7 }, attacksPerAction: 2,
      traits: { stunningStrike: 14, openHand: 14, evasion: true },
      attacks: [{ id: 'puño', name: 'Golpe sin armas', bonus: 7, weapon: true, magical: true, damage: [dmg('1d6+4', 'contundente')] }],
      actions: [
        { id: 'artesMarciales', name: 'Artes marciales: golpe extra', cost: 'bonus', kind: 'weaponBonus', weapon: 'puño', count: 1, target: 'enemy', requires: 'attackAction', desc: 'Tras usar Atacar, un golpe sin armas más.' },
        { id: 'rafaga', name: 'Ráfaga de golpes', cost: 'bonus', kind: 'weaponBonus', weapon: 'puño', count: 2, flurry: true, target: 'enemy', requires: 'attackAction', resource: 'ki', resourceName: 'ki', desc: '1 ki. Dos golpes sin armas; cada impacto permite la técnica de la mano abierta.', ai: { prefer: 1.4 } },
        { id: 'defensa', name: 'Defensa paciente', cost: 'bonus', kind: 'buff', target: 'self', alsoDodge: true, resource: 'ki', resourceName: 'ki', text: 'El monje esquiva (defensa paciente).', desc: '1 ki. Esquivar como acción adicional.' },
        { id: 'pasoViento', name: 'Paso del viento', cost: 'bonus', kind: 'buff', target: 'self', alsoDash: true, alsoDisengage: true, resource: 'ki', amount: 1, resourceName: 'ki', text: 'El monje se mueve como el viento: corre y se destraba.', desc: '1 ki. Correr y Destrabarse como acción adicional.' },
        { id: 'integridad', name: 'Integridad corporal', cost: 'action', kind: 'heal', target: 'self', fixed: 21, fixedUncapped: true, resource: 'integridad', resourceName: 'usos', desc: 'Recuperás 21 PG. Un uso.' }
      ],
      resources: { ki: 7, integridad: 1 },
      features: ['Ataque extra', 'Golpe aturdidor (1 ki, Constitución CD 14)', 'Técnica de la mano abierta (CD 14)', 'Evasión', 'Golpes potenciados por ki (mágicos)']
    },
    guerrero7: {
      name: 'Guerrero', className: 'Guerrero (Campeón) nivel 7', ancestry: 'Humano', token: 'Gu', pc: true,
      hp: 60, ac: 18, speed: 30, abilities: { fue: 18, des: 13, con: 15, int: 9, sab: 11, car: 11 },
      saves: { fue: 7, con: 5 }, skills: { atletismo: 7 }, critRange: 19, attacksPerAction: 2,
      attacks: [
        { id: 'espada', name: 'Espada larga +1', bonus: 8, weapon: true, magical: true, damage: [dmg('1d8+7', 'cortante')] },
        { id: 'jabalina', name: 'Jabalina', bonus: 7, weapon: true, range: [30, 120], damage: [dmg('1d6+4', 'perforante')] }
      ],
      actions: [
        { id: 'tomarAliento', name: 'Tomar aliento', cost: 'bonus', kind: 'heal', target: 'self', heal: '1d10+7', resource: 'aliento', resourceName: 'usos', desc: 'Recuperás 1d10 + 7 PG. Un uso.' },
        { id: 'oleada', name: 'Oleada de acción', cost: 'free', kind: 'surge', target: 'none', resource: 'oleada', resourceName: 'usos', desc: 'Una acción más este turno. Un uso.' }
      ],
      resources: { aliento: 1, oleada: 1 },
      features: ['Ataque extra', 'Crítico mejorado (19–20)', 'Estilo de combate: duelo']
    },
    picaro7: {
      name: 'Pícara', className: 'Pícara (Ladrona) nivel 7', ancestry: 'Mediana piesligeros', token: 'Pi', pc: true,
      hp: 52, ac: 16, speed: 25, abilities: { fue: 8, des: 18, con: 14, int: 12, sab: 12, car: 12 },
      saves: { des: 7, int: 4 }, skills: { acrobacias: 10 },
      traits: { sneakAttack: '4d6', evasion: true },
      reactions: ['esquivaAsombrosa'],
      attacks: [
        { id: 'estoque', name: 'Estoque +1', bonus: 8, weapon: true, magical: true, finesse: true, damage: [dmg('1d8+5', 'perforante')] },
        { id: 'arcoCorto', name: 'Arco corto', bonus: 7, weapon: true, range: [80, 320], damage: [dmg('1d6+4', 'perforante')] }
      ],
      actions: [
        { id: 'astutaCorrer', name: 'Acción astuta: correr', cost: 'bonus', kind: 'buff', target: 'self', alsoDash: true, text: 'La pícara corre (acción astuta).', desc: 'Correr como acción adicional.' },
        { id: 'astutaDestrabarse', name: 'Acción astuta: destrabarse', cost: 'bonus', kind: 'buff', target: 'self', alsoDisengage: true, text: 'La pícara se destraba (acción astuta).', desc: 'Destrabarse como acción adicional.' }
      ],
      resources: {},
      features: ['Ataque furtivo 4d6 (una vez por turno, con ventaja o con un aliado junto al objetivo)', 'Acción astuta', 'Esquiva asombrosa (reacción: mitad del daño)', 'Evasión']
    },
    maga7: {
      name: 'Maga', className: 'Maga (Escuela de evocación) nivel 7', ancestry: 'Alta elfa', token: 'Ma', pc: true,
      hp: 44, ac: 15, speed: 30, abilities: { fue: 8, des: 14, con: 14, int: 18, sab: 12, car: 10 },
      saves: { int: 7, sab: 4 },
      reactions: ['escudo'],
      attacks: [{ id: 'daga', name: 'Daga', bonus: 5, weapon: true, finesse: true, damage: [dmg('1d4+2', 'perforante')] }],
      actions: [
        slotAction({ id: 'rayoFuego', name: 'Rayo de fuego', kind: 'spellAttack', target: 'enemy', attack: { bonus: 7, range: [120, 120], damage: [dmg('2d10', 'fuego')] }, desc: 'Truco. 2d10 fuego a 120 pies.' }),
        slotAction({ id: 'proyectil', name: 'Proyectil mágico', kind: 'autoHit', target: 'enemy', rangeFt: 120, count: 3, damage: dmg('1d4+1', 'fuerza'), resource: 'slot1', resourceName: 'espacios de nivel 1', desc: 'Tres dardos que impactan siempre: 1d4 + 1 de fuerza cada uno.' }),
        slotAction({ id: 'rayoAbrasador', name: 'Rayo abrasador', kind: 'spellAttack', target: 'enemy', count: 3, resource: 'slot2', resourceName: 'espacios de nivel 2', attack: { bonus: 7, range: [120, 120], damage: [dmg('2d6', 'fuego')] }, desc: 'Tres rayos: cada uno 2d6 fuego.' }),
        { id: 'pasoBrumoso', name: 'Paso brumoso', cost: 'bonus', kind: 'teleport', target: 'point', rangeFt: 30, resource: 'slot2', resourceName: 'espacios de nivel 2', desc: 'Te teletransportás hasta 30 pies. No provoca ataques de oportunidad.' },
        slotAction({ id: 'bolaFuego', name: 'Bola de fuego', kind: 'save', target: 'point', rangeFt: 150, area: { radius: 20, friendlyFire: true }, sculpt: true, save: { ab: 'des', dc: 15 }, damage: dmg('8d6', 'fuego'), half: true, spell: true, resource: 'slot3', resourceName: 'espacios de nivel 3', desc: 'Radio 20 pies: Destreza CD 15, 8d6 fuego (mitad si superan). Esculpir conjuros: tus aliados no reciben daño.' })
      ],
      resources: { slot1: 4, slot2: 3, slot3: 3 },
      features: ['Armadura de mago ya lanzada (CA 15)', 'Escudo (reacción, espacio de nivel 1): +5 a la CA', 'Esculpir conjuros']
    }
  };

  function pc(id, over) {
    var def = JSON.parse(JSON.stringify(PCS[id]));
    // las funciones (ai.value) no sobreviven a JSON: se recuperan del original
    (PCS[id].actions || []).forEach(function (a, i) { if (a.ai) def.actions[i].ai = a.ai; });
    def.side = 'heroes';
    def.controller = 'human';
    def.kind = id;
    return Object.assign(def, over || {});
  }

  return { ATTRIBUTION: ATTRIBUTION, MONSTERS: MONSTERS, OWN: OWN, PCS: PCS, monster: monster, pc: pc };
}));
