// Mundo de La Cripta: ciudades, residencia, alistamiento y el creador de NPCs comunitarios.
// Módulo compartido: lo usan el backend (require) y el navegador (window.CriptaWorld).
// La copia de js/character/sheet/ se genera con `node server/scripts/sync-sheet.js`; no la edites a mano.
//
// Para sumar una ciudad: agregá una entrada a CITIES (id = carpeta de content/ciudades/<id>/)
// y su contenido en content/ciudades/index.json. La página pages/ciudad.html?c=<id> sale sola.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CriptaWorld = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ─────────────── Ciudades ───────────────
  // force: cuerpo en el que un PJ residente puede alistarse. jobs: oficios propios de la ciudad.
  const CITIES = [
    { id: 'mordicuis', name: 'Mordicuis', force: 'Guardia Interna de Mordicuis',
      forceNote: 'Mantiene el orden en los mercados y protege a los funcionarios de la ciudad.',
      jobs: [['aduanero', 'Aduanero'], ['refinador', 'Refinador de productos'], ['tasador', 'Tasador de mercancías']] },
    { id: 'fuerte-norte', name: 'Fuerte Norte', force: 'Guarnición de Fuerte Norte',
      forceNote: 'Un ejército bien equipado que custodia las canteras y los pasos de montaña.',
      jobs: [['cantero', 'Cantero'], ['marmolista', 'Marmolista'], ['minero-plata', 'Minero de plata']] },
    { id: 'avarus', name: 'Avarus', force: 'Ejército de Avarus',
      forceNote: 'Miles de soldados pagados por la ciudad para proteger sus joyas y sus rutas.',
      jobs: [['joyero', 'Joyero'], ['lapidario', 'Lapidario'], ['pequeno-accionista', 'Pequeño accionista']] },
    { id: 'reino-esmeralda', name: 'Reino Esmeralda', force: 'Guardianes del Bosque',
      forceNote: 'Druidas, exploradores y criaturas aliadas que defienden el bosque.',
      jobs: [['recolector-hongos', 'Recolector de hongos'], ['resinero', 'Resinero'], ['herbolario', 'Herbolario']] },
    { id: 'bahia-del-campeon', name: 'Bahía del Campeón', force: 'Guardia Costera de la Bahía',
      forceNote: 'Marineros veteranos, exploradores dracónicos y atletas locales que responden a las amenazas del océano.',
      jobs: [['atleta-torneo', 'Atleta del torneo'], ['bardo-costero', 'Bardo de la costa'], ['vendedor-salino', 'Vendedor del Mercado Salino']] },
    { id: 'ariana', name: 'Ariana', force: 'Guardia del Muro de Ariana',
      forceNote: 'Vecinos armados que vigilan el muro de piedra y los caminos hacia el bosque.',
      jobs: [['pescador-laguebelt', 'Pescador de Laguebelt'], ['cocinero-hill-cross', 'Cocinero de Hill Cross'], ['mercader-mediano', 'Mercader del Mercado Mediano']] }
  ];
  const CITY = Object.fromEntries(CITIES.map((c) => [c.id, c]));
  const ENLIST_MIN_LEVEL = 5;

  /** ¿Puede este personaje alistarse en su ciudad? Devuelve { ok, reason }. */
  function canEnlist(c) {
    if (!c) return { ok: false, reason: 'Personaje no encontrado' };
    if (c.mode !== 'CRIPTA' || c.status !== 'APROBADO') return { ok: false, reason: 'Solo los personajes Cripta aprobados pueden alistarse' };
    if (!c.residenceCity || !CITY[c.residenceCity]) return { ok: false, reason: 'Primero marcá una ciudad de residencia' };
    if ((c.level || 1) < ENLIST_MIN_LEVEL) return { ok: false, reason: `Hace falta nivel ${ENLIST_MIN_LEVEL} para alistarse` };
    return { ok: true };
  }

  // ─────────────── Opciones del creador de NPCs ───────────────
  const opts = (list) => list.map(([id, name]) => ({ id, name }));

  // Oficios generales. Nada de cargos de poder (gobernantes, líderes, jefes): esos los define el lore.
  const JOB_GROUPS = [
    ['Oficios', [['herrero', 'Herrero'], ['carpintero', 'Carpintero'], ['sastre', 'Sastre'], ['curtidor', 'Curtidor'], ['alfarero', 'Alfarero'], ['panadero', 'Panadero']]],
    ['Comercio', [['mercader', 'Mercader'], ['tendero', 'Tendero'], ['tabernero', 'Tabernero'], ['posadero', 'Posadero'], ['buhonero', 'Vendedor ambulante']]],
    ['Campo', [['granjero', 'Granjero'], ['pastor', 'Pastor'], ['pescador', 'Pescador'], ['cazador', 'Cazador'], ['lenador', 'Leñador'], ['minero', 'Minero']]],
    ['Saber', [['escriba', 'Escriba'], ['erudito', 'Erudito'], ['curandero', 'Curandero'], ['alquimista', 'Alquimista'], ['boticario', 'Boticario']]],
    ['Fe', [['acolito', 'Acólito'], ['peregrino', 'Peregrino'], ['ermitano', 'Ermitaño']]],
    ['Armas', [['guardia', 'Guardia raso'], ['mercenario', 'Mercenario'], ['cazarrecompensas', 'Cazarrecompensas'], ['soldado-retirado', 'Soldado retirado']]],
    ['Calle', [['mendigo', 'Mendigo'], ['ladronzuelo', 'Ladronzuelo'], ['informante', 'Informante'], ['contrabandista', 'Contrabandista']]],
    ['Caminos', [['carretero', 'Carretero'], ['marinero', 'Marinero'], ['mensajero', 'Mensajero'], ['guia', 'Guía de caminos']]],
    ['Arte y servicio', [['juglar', 'Juglar'], ['artista', 'Artista callejero'], ['criado', 'Criado'], ['cocinero', 'Cocinero'], ['mozo-cuadra', 'Mozo de cuadra']]],
    ['Otros', [['sin-oficio', 'Sin oficio']]]
  ];
  const JOBS = Object.fromEntries([
    ...JOB_GROUPS.flatMap(([, l]) => l),
    ...CITIES.flatMap((c) => c.jobs)
  ].map(([id, name]) => [id, name]));
  /** Oficios que puede tener un NPC de esta ciudad (los propios de otra ciudad no). */
  function jobsFor(cityId) {
    const groups = JOB_GROUPS.map(([g, l]) => ({ group: g, jobs: opts(l) }));
    const c = CITY[cityId];
    return c ? [{ group: `Propios de ${c.name}`, jobs: opts(c.jobs) }, ...groups] : groups;
  }

  const RACES = opts([['humano', 'Humano'], ['elfo', 'Elfo'], ['enano', 'Enano'], ['mediano', 'Mediano'], ['gnomo', 'Gnomo'],
    ['semielfo', 'Semielfo'], ['semiorco', 'Semiorco'], ['orco', 'Orco'], ['tiefling', 'Tiefling'], ['draconido', 'Dracónido'],
    ['goliat', 'Goliat'], ['tortoga', 'Tortoga'], ['goblin', 'Goblin'], ['kobold', 'Kobold']]);
  const AGES = opts([['joven', 'Joven'], ['adulto', 'Adulto'], ['maduro', 'Maduro'], ['anciano', 'Anciano']]);
  const BUILDS = opts([['menudo', 'Menudo'], ['delgado', 'Delgado'], ['comun', 'Común'], ['robusto', 'Robusto'], ['corpulento', 'Corpulento']]);
  const HEIGHTS = opts([['bajo', 'Bajo'], ['mediano', 'Mediano'], ['alto', 'Alto']]);
  const FEATURES = opts([['cicatriz', 'Cicatriz visible'], ['tatuajes', 'Tatuajes'], ['pecas', 'Pecas'], ['ojos-distintos', 'Ojos de distinto color'],
    ['calvo', 'Calvo'], ['barba', 'Barba trenzada'], ['canoso', 'Pelo canoso'], ['pelo-largo', 'Pelo largo'], ['joyas', 'Joyas llamativas'],
    ['remendado', 'Ropa remendada'], ['elegante', 'Ropa elegante'], ['cojera', 'Cojea'], ['dedo', 'Le falta un dedo'], ['voz-ronca', 'Voz ronca'],
    ['sonrisa', 'Siempre sonríe'], ['esquivo', 'Mirada esquiva'], ['hierbas', 'Huele a hierbas'], ['tinta', 'Manos manchadas de tinta'],
    ['quemaduras', 'Quemaduras viejas'], ['parche', 'Parche en un ojo']]);
  const TRAITS = opts([['amable', 'Amable'], ['desconfiado', 'Desconfiado'], ['charlatan', 'Charlatán'], ['callado', 'Callado'], ['nervioso', 'Nervioso'],
    ['orgulloso', 'Orgulloso'], ['curioso', 'Curioso'], ['grunon', 'Gruñón'], ['generoso', 'Generoso'], ['codicioso', 'Codicioso'],
    ['valiente', 'Valiente'], ['cobarde', 'Cobarde'], ['devoto', 'Devoto'], ['bromista', 'Bromista'], ['melancolico', 'Melancólico'],
    ['honesto', 'Honesto'], ['mentiroso', 'Mentiroso'], ['leal', 'Leal']]);
  const ATTITUDES = opts([['amistosa', 'Amistosa'], ['neutral', 'Neutral'], ['recelosa', 'Recelosa'], ['interesada', 'Interesada'], ['hostil', 'Hostil']]);
  const MOTIVES = opts([['dinero', 'Dinero'], ['familia', 'Su familia'], ['venganza', 'Venganza'], ['fe', 'Su fe'], ['saber', 'Conocimiento'],
    ['poder', 'Poder'], ['amor', 'Amor'], ['deuda', 'Pagar una deuda'], ['redencion', 'Redención'], ['sobrevivir', 'Sobrevivir'],
    ['fama', 'Fama'], ['ciudad', 'Proteger su ciudad']]);

  // ─────────────── Estadísticas (reparto de puntos) ───────────────
  const ABILITIES = [['fue', 'FUE'], ['des', 'DES'], ['con', 'CON'], ['int', 'INT'], ['sab', 'SAB'], ['car', 'CAR']];
  const POINT_COST = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
  const POINTS = 27;
  const SKILLS = opts([['acrobacias', 'Acrobacias'], ['arcanos', 'Arcanos'], ['atletismo', 'Atletismo'], ['engano', 'Engaño'],
    ['historia', 'Historia'], ['interpretacion', 'Interpretación'], ['intimidacion', 'Intimidación'], ['investigacion', 'Investigación'],
    ['juego-manos', 'Juego de manos'], ['medicina', 'Medicina'], ['naturaleza', 'Naturaleza'], ['percepcion', 'Percepción'],
    ['perspicacia', 'Perspicacia'], ['persuasion', 'Persuasión'], ['religion', 'Religión'], ['sigilo', 'Sigilo'],
    ['supervivencia', 'Supervivencia'], ['trato-animales', 'Trato con animales']]);
  const SKILL_ABILITY = { acrobacias: 'des', arcanos: 'int', atletismo: 'fue', engano: 'car', historia: 'int', interpretacion: 'car',
    intimidacion: 'car', investigacion: 'int', 'juego-manos': 'des', medicina: 'sab', naturaleza: 'int', percepcion: 'sab',
    perspicacia: 'sab', persuasion: 'car', religion: 'int', sigilo: 'des', supervivencia: 'sab', 'trato-animales': 'sab' };

  // Arquetipo: cómo pelea. Nivel de poder: cuánto aguanta.
  const ARCHETYPES = [
    { id: 'plebeyo', name: 'Plebeyo', die: 6, skills: 1, note: 'Gente común: no está hecha para pelear.' },
    { id: 'combatiente', name: 'Combatiente', die: 10, skills: 2, note: 'Guardias, mercenarios y soldados.' },
    { id: 'experto', name: 'Experto', die: 8, skills: 4, note: 'Hábil en su oficio: pícaros, guías, artesanos.' },
    { id: 'lanzador', name: 'Lanzador', die: 6, skills: 2, note: 'Usa magia: sacerdotes, magos de pueblo, druidas.' }
  ];
  const ARCHETYPE = Object.fromEntries(ARCHETYPES.map((a) => [a.id, a]));
  const TIERS = [
    { id: 'comun', name: 'Común', level: 1, prof: 2 },
    { id: 'veterano', name: 'Veterano', level: 3, prof: 2 },
    { id: 'elite', name: 'Élite', level: 5, prof: 3 }
  ];
  const TIER = Object.fromEntries(TIERS.map((t) => [t.id, t]));
  const CR = { plebeyo: ['0', '1/8', '1/2'], combatiente: ['1/8', '1', '3'], experto: ['1/8', '1/2', '2'], lanzador: ['1/8', '1', '3'] };

  const mod = (score) => Math.floor((score - 10) / 2);
  const signed = (n) => (n >= 0 ? `+${n}` : String(n));
  const pointsSpent = (scores) => ABILITIES.reduce((s, [k]) => s + (POINT_COST[scores?.[k]] ?? 99), 0);

  /** Bloque de estadísticas listo para la mesa (y para el futuro VTT). */
  function statBlock(npc) {
    const a = ARCHETYPE[npc.archetype] || ARCHETYPES[0];
    const t = TIER[npc.tier] || TIERS[0];
    const s = npc.scores || {};
    const m = Object.fromEntries(ABILITIES.map(([k]) => [k, mod(s[k] ?? 10)]));
    const hp = Math.max(t.level, t.level * (a.die / 2 + 1 + m.con));
    const ac = { plebeyo: 10 + m.des, combatiente: 15 + TIERS.indexOf(t), experto: 12 + m.des, lanzador: 10 + m.des }[a.id];
    const castAb = ['int', 'sab', 'car'].reduce((b, k) => (m[k] > m[b] ? k : b), 'sab');
    const attacks = [];
    if (a.id === 'plebeyo') attacks.push({ name: 'Garrote', toHit: t.prof + m.fue, damage: `1d4${signed(m.fue)}`, type: 'contundente' });
    if (a.id === 'combatiente') {
      const ab = m.fue >= m.des ? 'fue' : 'des';
      attacks.push({ name: ab === 'fue' ? 'Espada larga' : 'Estoque', toHit: t.prof + m[ab], damage: `1d8${signed(m[ab])}`, type: 'cortante', count: t.level >= 5 ? 2 : 1 });
      attacks.push({ name: 'Ballesta ligera', toHit: t.prof + m.des, damage: `1d8${signed(m.des)}`, type: 'perforante', range: '24/96 m' });
    }
    if (a.id === 'experto') attacks.push({ name: 'Daga', toHit: t.prof + m.des, damage: `1d4${signed(m.des)}`, type: 'perforante', extra: t.level >= 3 ? `+${Math.ceil(t.level / 2)}d6 con ventaja (ataque furtivo)` : null });
    if (a.id === 'lanzador') attacks.push({ name: 'Truco de daño', toHit: t.prof + m[castAb], damage: `${t.level >= 5 ? 2 : 1}d10`, type: 'fuerza', range: '36 m' });
    const skills = (npc.skills || []).filter((k) => SKILL_ABILITY[k]).map((k) => ({
      id: k, name: SKILLS.find((x) => x.id === k).name, bonus: t.prof + m[SKILL_ABILITY[k]]
    }));
    return {
      archetype: a.name, tier: t.name, level: t.level, cr: CR[a.id][TIERS.indexOf(t)], prof: t.prof,
      ac, hp, hitDice: `${t.level}d${a.die}${m.con ? signed(t.level * m.con) : ''}`, speed: '9 m',
      scores: Object.fromEntries(ABILITIES.map(([k]) => [k, s[k] ?? 10])), mods: m,
      skills, passivePerception: 10 + m.sab + (skills.some((x) => x.id === 'percepcion') ? t.prof : 0),
      attacks, spellcasting: a.id === 'lanzador'
        ? { ability: castAb.toUpperCase(), dc: 8 + t.prof + m[castAb], toHit: t.prof + m[castAb], slots: { comun: '2 de nivel 1', veterano: '4 de nivel 1, 2 de nivel 2', elite: '4/3/2 (niveles 1 a 3)' }[t.id] }
        : null
    };
  }

  // ─────────────── Validación del NPC ───────────────
  const NPC_MAX_ITEMS = 5;
  const NPC_MONTHLY_LIMIT = 3;
  const NAME_RE = /^[A-Za-zÀ-ÿ' -]{2,40}$/u;
  // Cargos de poder: no van en el nombre (los define el lore, no la comunidad)
  const TITLE_RE = /(^|[\s'-])(president[ea]?|rey|reina|princes[ae]|principe|emperador|emperatriz|gobernador[a]?|alcalde(sa)?|lord|lady|duque(sa)?|conde(sa)?|baron(esa)?|general|comandante|capitan[a]?|sumo|archi\w*|canciller|ministr[oa]|senador[a]?|consejer[oa]|jefe|jefa|lider|soberan[oa]|monarca)(?=$|[\s'-])/i;
  const plain = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '');
  const has = (list, id) => list.some((o) => o.id === id);
  const str = (v) => (typeof v === 'string' ? v.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim() : '');
  const longText = (v) => (typeof v === 'string' ? v.replace(/[<>]/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim() : '');
  const uniq = (v, list, max) => [...new Set(Array.isArray(v) ? v : [])].filter((id) => has(list, id)).slice(0, max);

  /**
   * Valida y normaliza lo que manda el creador. Devuelve { errors: string[], value }.
   * Los ítems (ids del Mercado) los valida el backend contra la base.
   */
  function validateNpc(input = {}) {
    const errors = [];
    const v = {
      name: str(input.name),
      race: input.race, age: input.age, build: input.build, height: input.height,
      features: uniq(input.features, FEATURES, 2),
      traits: uniq(input.traits, TRAITS, 2),
      attitude: input.attitude,
      city: input.city || null,
      job: input.job,
      summary: str(input.summary),
      description: longText(input.description),
      archetype: input.archetype, tier: input.tier,
      scores: Object.fromEntries(ABILITIES.map(([k]) => [k, Number(input.scores?.[k])])),
      skills: [],
      motive: input.motive,
      secret: longText(input.secret),
      items: [...new Set(Array.isArray(input.items) ? input.items.filter((x) => typeof x === 'string') : [])]
    };
    if (!NAME_RE.test(v.name)) errors.push('El nombre tiene que tener entre 2 y 40 letras (sin números ni símbolos)');
    else if (TITLE_RE.test(plain(v.name))) errors.push('El nombre no puede llevar cargos ni títulos de poder');
    if (!has(RACES, v.race)) errors.push('Elegí una raza de la lista');
    if (!has(AGES, v.age)) errors.push('Elegí una edad');
    if (!has(BUILDS, v.build)) errors.push('Elegí una complexión');
    if (!has(HEIGHTS, v.height)) errors.push('Elegí una altura');
    if (!v.traits.length) errors.push('Elegí al menos un rasgo de personalidad');
    if (!has(ATTITUDES, v.attitude)) errors.push('Elegí la actitud hacia los aventureros');
    if (v.city !== null && !CITY[v.city]) errors.push('Esa ciudad no existe');
    const jobOk = jobsFor(v.city).some((g) => g.jobs.some((j) => j.id === v.job));
    if (!jobOk) errors.push(v.city ? 'Ese oficio no está disponible en esa ciudad' : 'Elegí un oficio de la lista');
    if (v.summary.length < 20 || v.summary.length > 160) errors.push('El resumen tiene que tener entre 20 y 160 caracteres');
    if (v.description.length < 80 || v.description.length > 1500) errors.push('La descripción tiene que tener entre 80 y 1500 caracteres');
    if (!ARCHETYPE[v.archetype]) errors.push('Elegí un arquetipo');
    if (!TIER[v.tier]) errors.push('Elegí un nivel de poder');
    if (ABILITIES.some(([k]) => !(v.scores[k] in POINT_COST))) errors.push('Cada característica va de 8 a 15');
    else if (pointsSpent(v.scores) !== POINTS) errors.push(`Repartí exactamente ${POINTS} puntos (llevás ${pointsSpent(v.scores)})`);
    if (ARCHETYPE[v.archetype]) {
      const n = ARCHETYPE[v.archetype].skills;
      v.skills = uniq(input.skills, SKILLS, n);
      if (v.skills.length !== n) errors.push(`Elegí ${n} habilidad${n > 1 ? 'es' : ''}`);
    }
    if (!has(MOTIVES, v.motive)) errors.push('Elegí qué lo mueve');
    if (v.secret.length > 400) errors.push('El secreto tiene como máximo 400 caracteres');
    if (v.items.length > NPC_MAX_ITEMS) errors.push(`Como máximo ${NPC_MAX_ITEMS} objetos`);
    return { errors, value: v };
  }

  const labelOf = (list, id) => list.find((o) => o.id === id)?.name || '';

  /** Parte pública (la ve cualquiera) y parte oculta (autor y DMs). */
  function splitNpc(n) {
    const pub = {
      id: n.id, shortId: n.shortId, name: n.name, city: n.city, cityName: CITY[n.city]?.name || 'Sin residencia',
      job: n.job, jobName: JOBS[n.job] || '', race: labelOf(RACES, n.race), age: labelOf(AGES, n.age),
      build: labelOf(BUILDS, n.build), height: labelOf(HEIGHTS, n.height),
      features: n.features.map((f) => labelOf(FEATURES, f)), traits: n.traits.map((t) => labelOf(TRAITS, t)),
      attitude: labelOf(ATTITUDES, n.attitude), summary: n.summary, description: n.description,
      archetype: ARCHETYPE[n.archetype]?.name, tier: TIER[n.tier]?.name
    };
    const hidden = { motive: labelOf(MOTIVES, n.motive), secret: n.secret, items: n.items || [], stats: statBlock(n) };
    return { pub, hidden };
  }

  return {
    CITIES, CITY, ENLIST_MIN_LEVEL, canEnlist,
    JOB_GROUPS, JOBS, jobsFor, RACES, AGES, BUILDS, HEIGHTS, FEATURES, TRAITS, ATTITUDES, MOTIVES,
    ABILITIES, POINT_COST, POINTS, SKILLS, ARCHETYPES, TIERS, mod, signed, pointsSpent, statBlock,
    NPC_MAX_ITEMS, NPC_MONTHLY_LIMIT, validateNpc, splitNpc, labelOf
  };
});
