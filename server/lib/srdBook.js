// Arma, a partir de los datos del SRD 5.1 que ya tiene la ficha, el contenido de los libros "SRD 5.1":
// razas y subrazas, clases (con sus rasgos por nivel), subclases y los 319 conjuros.
// Contiene material del SRD 5.1 de Wizards of the Coast LLC, bajo licencia CC-BY-4.0. Traducción y resumen de La Cripta.
'use strict';

const C = require('./sheet/catalog');
const F = require('./sheet/features');
const SP = require('./sheet/spells');
const SD = require('./sheet/spell-details');
const BE = require('./bookEntries');
const { RACES } = require('./srdRaces');

const ATTRIBUTION = 'Contiene material del SRD 5.1 de Wizards of the Coast LLC, bajo licencia CC-BY-4.0. Traducción y resumen de La Cripta.';
const CODES = { rules: 'srd51-reglas', spells: 'srd51-conjuros' };
const ACT = { bonus: 'ADICIONAL', reaction: 'REACCION', action: 'ACCION' };
const TIME = { action: 'action', bonus: 'bonus', reaction: 'reaction' };
const SCHOOL_ICON = { Abjuración: 'delapouite/healing-shield', Adivinación: 'delapouite/all-seeing-eye', Conjuración: 'delapouite/magic-hat', Encantamiento: 'lorc/fairy-wand',
  Evocación: 'lorc/fire-breath', Ilusión: 'delapouite/bottled-shadow', Nigromancia: 'delapouite/skull-staff', Transmutación: 'delapouite/magic-potion' };
const CLASS_ICON = { Barbaro: 'lorc/axe-swing', Bardo: 'lorc/lyre', Brujo: 'delapouite/warlock-eye', Clerigo: 'delapouite/healing-shield', Druida: 'lorc/wolf-howl',
  Explorador: 'lorc/lightning-bow', Guerrero: 'lorc/crossed-swords', Hechicero: 'lorc/fire-breath', Mago: 'delapouite/magic-hat', Monje: 'lorc/sprint',
  Paladin: 'delapouite/sun-priest', Picaro: 'delapouite/dagger-rose' };
const GENERIC = {
  'Mejora de característica': 'Aumentas una puntuación de característica en 2, o dos puntuaciones en 1 cada una. No puedes superar 20.',
  'Mejora de puntuación de característica': 'Aumentas una puntuación de característica en 2, o dos puntuaciones en 1 cada una. No puedes superar 20.'
};


// Rasgos de nivel alto que la tabla de la ficha nombra pero no desarrolla (resumen del SRD 5.1)
const EXTRA = {
  Barbaro: {
    'Furia persistente': ['Tu furia solo termina antes de tiempo si quedas inconsciente o si decides terminarla.'],
    'Fuerza indómita': ['Si el total de una prueba de Fuerza o salvación de Fuerza es menor que tu puntuación de Fuerza, puedes usar tu puntuación en su lugar.'],
    'Campeón primigenio': ['Tus puntuaciones de Fuerza y Constitución aumentan en 4. Su máximo pasa a ser 24.']
  },
  Bardo: { 'Inspiración superior': ['Cuando tiras iniciativa y no te quedan usos de Inspiración bárdica, recuperas un uso.'] },
  Brujo: { 'Maestro sobrenatural': ['Invocas a tu patrón durante 1 minuto para recuperar todos tus espacios de conjuro de Magia de pacto gastados. Una vez usado, necesitas un descanso largo.', { activation: 'ESPECIAL', uses: 1, recovery: 'largo' }] },
  Clerigo: { 'Intervención divina mejorada': ['Tu Intervención divina tiene éxito automáticamente, sin tirada.'] },
  Druida: {
    'Cuerpo intemporal': ['Por cada 10 años que pasen, tu cuerpo solo envejece 1 año.'],
    'Conjuros bestiales': ['Puedes lanzar conjuros mientras estás en Forma salvaje, con componentes verbales y somáticos, y sin materiales.'],
    'Archidruida': ['Puedes usar Forma salvaje tantas veces como quieras y puedes ignorar los componentes verbales y somáticos de tus conjuros de druida, y los materiales que no tengan costo.']
  },
  Explorador: {
    'Mejora de Enemigo predilecto': ['Eliges un tipo más de enemigo predilecto y un idioma adicional que hable.'],
    'Desvanecerse': ['Puedes usar la acción Esconderte como acción adicional. Además, no pueden rastrearte por medios no mágicos, salvo que tú quieras dejar rastro.', { activation: 'ADICIONAL' }],
    'Sentidos salvajes': ['Ganas sentido ciego con un alcance de 30 pies.'],
    'Asesino de enemigos': ['Una vez en cada uno de tus turnos, puedes sumar tu modificador de Sabiduría a la tirada de ataque o de daño contra uno de tus enemigos predilectos.']
  },
  Hechicero: { 'Restauración hechicera': ['Recuperas 4 puntos de hechicería gastados cada vez que terminas un descanso corto.'] },
  Mago: { 'Conjuros distintivos': ['Eliges dos conjuros de nivel 3 de tu libro como conjuros distintivos: siempre los tienes preparados y puedes lanzar cada uno una vez sin gastar espacio por descanso corto o largo.', { activation: 'ESPECIAL', uses: 2, recovery: 'corto' }] },
  Monje: {
    'Lengua del sol y la luna': ['Entiendes todos los idiomas hablados, y cualquier criatura que entienda al menos un idioma puede entender lo que dices.'],
    'Alma de diamante': ['Eres competente en todas las salvaciones. Además, puedes gastar 1 punto de ki para repetir una salvación fallida.'],
    'Cuerpo intemporal': ['Ya no sufres los efectos de la edad y no necesitas comer ni beber.'],
    'Cuerpo vacío': ['Con 4 puntos de ki, como acción, te vuelves invisible 1 minuto y tienes resistencia a todo el daño salvo el de fuerza. Con 8 puntos de ki lanzas proyección astral sin componentes materiales.', { activation: 'ACCION' }],
    'Perfección del ser': ['Cuando tiras iniciativa y no te quedan puntos de ki, recuperas 4.']
  },
  Paladin: {
    'Toque purificador': ['Como acción, terminas un conjuro sobre ti o sobre una criatura voluntaria que toques. Puedes usarlo tantas veces como tu modificador de Carisma (mínimo 1) entre descansos largos.', { activation: 'ACCION', uses: 1, usesBy: 'mod:CAR', recovery: 'largo' }],
    'Mejora de auras': ['El alcance de tus auras de paladín aumenta de 10 a 30 pies.']
  },
  Picaro: {
    'Sentido ciego': ['Si puedes oír, sabes dónde está cualquier criatura oculta o invisible a 10 pies o menos de ti.'],
    'Mente escurridiza': ['Eres competente en las salvaciones de Sabiduría.'],
    'Escurridizo': ['Ninguna tirada de ataque tiene ventaja contra ti mientras no estés incapacitado.'],
    'Golpe de suerte': ['Si fallas un ataque, puedes convertirlo en un impacto. O, si fallas una prueba de característica, puedes tratar el resultado del d20 como un 20. Una vez usado, necesitas un descanso corto o largo.', { uses: 1, recovery: 'corto' }]
  }
};

const arr = (v) => (Array.isArray(v) ? v : []);
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/** Usos y recuperación que se leen del texto ("2 usos por descanso largo", "(3/descanso corto)"). */
function usesOf(text, label) {
  const m = /(\d+)\s*(?:usos?\s*)?(?:por|\/)\s*descanso\s*(corto|largo)/i.exec(`${label || ''} ${text || ''}`);
  return m ? { uses: Math.min(99, Number(m[1])), recovery: m[2].toLowerCase() } : {};
}

function feature(name, text, level, action, label, extra = {}) {
  const act = action ? ACT[action.kind] || 'ACCION' : 'PASIVO';
  return { name, description: text, activation: act, level: level > 1 ? level : 1, kindLabel: 'Rasgo de clase', ...usesOf(text, action?.label || label), ...extra };
}

/** Rasgos de una clase por nivel: los del nivel 1 del catálogo y los demás de la tabla de progresión. */
function classTraits(key) {
  const cls = C.CLASSES[key];
  const out = arr(cls.features).map((f) => feature(f.name, f.text, 1, f.action));
  const have = new Set(out.map((f) => norm(f.name)));
  const prog = C.CLASS_PROGRESSION[cls.name];
  const texts = F.FEATURE_TEXT[key] || {};
  arr(prog?.levels).forEach((cell, i) => {
    const level = i + 1;
    if (level === 1) return;
    for (const raw of String(cell || '').split(' · ')) {
      const name = raw.replace(/\s*\(.*\)\s*$/, '').trim();
      const more = EXTRA[key]?.[name];
      const text = texts[raw] || texts[name] || GENERIC[name] || more?.[0];
      if (!name || !text || have.has(norm(name) + level)) continue;
      have.add(norm(name) + level);
      out.push(feature(raw, text, level, null, null, texts[raw] || texts[name] ? {} : more?.[1] || {}));
    }
  });
  return out;
}

function classRules(cls) {
  const skills = cls.skills ? `Habilidades: elige ${cls.skills.count} entre ${arr(cls.skills.from).map((k) => C.SKILLS[k]?.name || k).join(', ')}` : '';
  const weapons = [...arr(cls.weapons?.categories).map((c) => (c === 'simple' ? 'armas simples' : 'armas marciales')), ...arr(cls.weapons?.extra)].join(', ');
  return {
    hitDie: `d${cls.hitDie}`, saves: arr(cls.saves).join(', '),
    proficiencies: [cls.armor?.length ? `armaduras: ${cls.armor.join(', ')}` : '', weapons ? `armas: ${weapons}` : '', cls.tools ? `herramientas: ${cls.tools}` : '', skills].filter(Boolean).join('; ')
  };
}

/** Razas, clases y subclases del SRD como grupos con sus rasgos y conjuros propios (formato de BE.save). */
function buildRules() {
  const groups = [];
  for (const r of RACES) {
    groups.push({ kind: 'raza', name: r.name, icon: r.icon, description: `${r.description}\n\n${ATTRIBUTION}`, rules: r.rules, traits: r.traits.map((x) => ({ ...x, kindLabel: 'Rasgo de especie', level: x.level || 1 })), spells: spellRefs(r.spells) });
    for (const s of arr(r.sub)) {
      groups.push({ kind: 'subraza', name: s.name, parent: r.name, icon: s.icon, description: `${s.description}\n\n${ATTRIBUTION}`, rules: s.rules, traits: s.traits.map((x) => ({ ...x, kindLabel: 'Rasgo de subespecie', level: x.level || 1 })), spells: spellRefs(s.spells) });
    }
  }
  for (const key of Object.keys(C.CLASSES)) {
    const cls = C.CLASSES[key];
    if (cls.own) continue; // Artífice y Pugilista no son SRD
    groups.push({ kind: 'clase', name: cls.name, icon: CLASS_ICON[key] || 'lorc/crossed-swords', description: `Clase del SRD 5.1.\n\n${ATTRIBUTION}`, rules: classRules(cls), traits: classTraits(key), spells: [] });
  }
  for (const s of Object.values(F.SUBCLASSES)) {
    if (s.book !== 'srd51') continue;
    const cls = C.CLASSES[s.classKey];
    groups.push({ kind: 'subclase', name: s.name, parent: cls?.name || s.classKey, icon: CLASS_ICON[s.classKey] || 'lorc/crossed-swords', description: `Subclase del SRD 5.1.\n\n${ATTRIBUTION}`,
      rules: s.armor ? { proficiencies: `armadura ${s.armor.join(', ')}` } : {},
      traits: arr(s.features).map((f) => feature(f.name, f.text, f.level || 1, null)).map((f) => ({ ...f, kindLabel: 'Rasgo de subclase' })), spells: [] });
  }
  return groups;
}

/** Conjuros por id del SRD (los que reparte una raza), con el nivel en que se obtienen. */
function spellRefs(list) {
  return arr(list).map((ref) => ({ ...spellBody(SP.SPELLS.find((s) => s.id === ref.id)), from: ref.from, uses: ref.uses, recovery: ref.recovery }));
}

function spellBody(s) {
  const det = SD.DETAILS[s.id] || {};
  const roll = s.save?.dice || s.heal?.dice || s.attack?.dice || null;
  const classes = arr(s.classes).filter((c) => !['Artifice', 'Pugilista'].includes(c));
  const parts = [det.desc || s.text, det.higher ? `A niveles superiores: ${det.higher}` : '', classes.length ? `Clases: ${classes.join(', ')}.` : ''].filter(Boolean);
  return {
    name: s.name, spellLevel: s.level, school: s.school, time: TIME[s.time] || 'special', range: s.range,
    components: det.material ? `${s.components} (${det.material})`.slice(0, 40) : s.components, duration: s.duration, conc: !!s.conc, ritual: !!s.ritual,
    roll: /^\d+d\d+([+-]\d+)?$/.test(roll || '') ? roll : null, description: parts.join('\n\n'), icon: SCHOOL_ICON[s.school] || null, timeText: s.time
  };
}

/** Los 319 conjuros del SRD como entradas de libro (los de otros libros, con `book`, no se publican). */
function buildSpells() {
  return SP.SPELLS.filter((s) => !s.book).map((s) => ({ kind: 'conjuro', ...spellBody(s) }));
}

module.exports = { ATTRIBUTION, CODES, buildRules, buildSpells, classTraits, usesOf };
