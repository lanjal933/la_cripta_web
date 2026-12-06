// Mesa virtual · Etapa 5: bestiario de la biblioteca de criaturas.
//
// Estadísticas de juego: System Reference Document 5.1 de Wizards of the Coast LLC, con licencia
// Creative Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/legalcode). Traducción propia.
// Descripción, comportamiento, hábitat y botín: textos originales de La Cripta (el SRD no los trae).
// Las criaturas de `CRIPTA` son originales de La Cripta.
'use strict';

const SRD = { source: 'SRD 5.1', license: 'CC BY 4.0' };
const OWN = { source: 'La Cripta', license: 'Original de La Cripta' };

const ab = (fue, des, con, int, sab, car) => ({ fue, des, con, int, sab, car });
const d = (dice, type) => ({ dice, type });
const melee = (name, bonus, dmg, text = '', reach = '5 pies') => ({ name, attack: { kind: 'melee', bonus, reach, target: 'un objetivo' }, damage: dmg, text });
const ranged = (name, bonus, range, dmg, text = '') => ({ name, attack: { kind: 'ranged', bonus, reach: `${range} pies`, target: 'un objetivo' }, damage: dmg, text });
const thrown = (name, bonus, range, dmg, text = '') => ({ name, attack: { kind: 'melee', bonus, reach: `5 pies o alcance ${range} pies`, target: 'un objetivo' }, damage: dmg, text });
const t = (name, text, extra = {}) => ({ name, text, ...extra });

const BPS = 'contundente, perforante y cortante de ataques no mágicos';
const BPS_SILVER = 'contundente, perforante y cortante de ataques no mágicos que no sean de plata';
const SUNLIGHT = t('Sensibilidad a la luz solar', 'Con luz solar tiene desventaja en las tiradas de ataque y en las pruebas de Sabiduría (Percepción) que dependen de la vista.');
const PACK = t('Táctica de manada', 'Tiene ventaja en las tiradas de ataque contra una criatura si al menos uno de sus aliados está a 5 pies de ella y no está incapacitado.');
const INCORPOREAL = t('Movimiento incorpóreo', 'Puede moverse a través de criaturas y objetos como si fueran terreno difícil. Si termina su turno dentro de un objeto, recibe 5 (1d10) de daño de fuerza.');

const SRD_CREATURES = {
  plebeyo: {
    name: 'Plebeyo', size: 'Mediano', type: 'humanoide', subtype: 'cualquier raza', alignment: 'cualquiera',
    ac: 10, hp: 4, hpDice: '1d8', speed: { walk: 30 }, abilities: ab(10, 10, 10, 10, 10, 10),
    senses: null, passive: 10, languages: 'un idioma (normalmente común)', cr: '0',
    actions: [melee('Garrote', 2, [d('1d4', 'contundente')])],
    description: 'Granjeros, aprendices, carreteros: la gente común que llena los caminos y las aldeas.',
    behavior: 'Huye o se rinde apenas ve sangre, salvo que defienda a su familia o su casa.',
    habitat: ['urbano', 'pradera', 'colinas'], loot: 'Algunas monedas de cobre y herramientas de su oficio.'
  },
  guardia: {
    name: 'Guardia', size: 'Mediano', type: 'humanoide', subtype: 'cualquier raza', alignment: 'cualquiera',
    ac: 16, acNote: 'camisote de mallas, escudo', hp: 11, hpDice: '2d8+2', speed: { walk: 30 }, abilities: ab(13, 12, 12, 10, 11, 10),
    skills: { percepcion: 2 }, passive: 12, languages: 'un idioma (normalmente común)', cr: '1/8',
    actions: [thrown('Lanza', 3, '20/60', [d('1d6+1', 'perforante')], 'O 5 (1d8+1) de daño perforante si la usa con dos manos para un ataque cuerpo a cuerpo.')],
    description: 'Soldados de la guardia de una ciudad, de un castillo o de una caravana.',
    behavior: 'Pelea en grupo, da la voz de alarma y prefiere detener antes que matar.',
    habitat: ['urbano'], loot: 'Lanza, escudo, silbato de alarma y una paga de 1d6 po.'
  },
  bandido: {
    name: 'Bandido', size: 'Mediano', type: 'humanoide', subtype: 'cualquier raza', alignment: 'cualquiera no legal',
    ac: 12, acNote: 'armadura de cuero', hp: 11, hpDice: '2d8+2', speed: { walk: 30 }, abilities: ab(11, 12, 12, 10, 10, 10),
    passive: 10, languages: 'un idioma (normalmente común)', cr: '1/8',
    actions: [melee('Cimitarra', 3, [d('1d6+1', 'cortante')]), ranged('Ballesta ligera', 3, '80/320', [d('1d8+1', 'perforante')])],
    description: 'Salteadores de caminos que viven de lo que roban a los viajeros.',
    behavior: 'Embosca desde la cobertura y huye si cae la mitad de la banda o el jefe.',
    habitat: ['bosque', 'colinas', 'pradera', 'urbano'], loot: '2d6 pp y algún objeto robado a la última víctima.'
  },
  capitanBandido: {
    name: 'Capitán bandido', size: 'Mediano', type: 'humanoide', subtype: 'cualquier raza', alignment: 'cualquiera no legal',
    ac: 15, acNote: 'armadura de cuero tachonado', hp: 65, hpDice: '10d8+20', speed: { walk: 30 }, abilities: ab(15, 16, 14, 14, 11, 14),
    saves: { fue: 4, des: 5, sab: 2 }, skills: { atletismo: 4, engano: 4 }, passive: 10, languages: 'dos idiomas cualesquiera', cr: '2',
    actions: [
      t('Ataque múltiple', 'Hace tres ataques cuerpo a cuerpo: dos con la cimitarra y uno con la daga. O hace dos ataques a distancia con dagas.'),
      melee('Cimitarra', 5, [d('1d6+3', 'cortante')]),
      thrown('Daga', 5, '20/60', [d('1d4+3', 'perforante')])
    ],
    reactions: [t('Parada', 'Suma 2 a su CA contra un ataque cuerpo a cuerpo que lo impactaría. Tiene que ver al atacante y empuñar un arma cuerpo a cuerpo.')],
    description: 'El cerebro de la banda: carismático, astuto y con más de una cicatriz.',
    behavior: 'Dirige desde la segunda línea, se concentra en el lanzador de conjuros y negocia si la pelea se pone fea.',
    habitat: ['bosque', 'colinas', 'urbano'], loot: '1d4 × 10 po, un mapa de escondites y una joya de 25 po.'
  },
  sectario: {
    name: 'Sectario', size: 'Mediano', type: 'humanoide', subtype: 'cualquier raza', alignment: 'cualquiera no bueno',
    ac: 12, acNote: 'armadura de cuero', hp: 9, hpDice: '2d8', speed: { walk: 30 }, abilities: ab(11, 12, 10, 10, 11, 10),
    skills: { engano: 2, religion: 2 }, passive: 10, languages: 'un idioma (normalmente común)', cr: '1/8',
    traits: [t('Devoción oscura', 'Tiene ventaja en las tiradas de salvación contra ser hechizado o asustado.')],
    actions: [melee('Cimitarra', 3, [d('1d6+1', 'cortante')])],
    description: 'Fieles de un culto prohibido, dispuestos a todo por su señor oscuro.',
    behavior: 'Defiende el ritual hasta el final y se sacrifica para darle tiempo a su líder.',
    habitat: ['urbano', 'mazmorra'], loot: 'Símbolo del culto, una vela negra y 1d6 pp.'
  },
  veterano: {
    name: 'Veterano', size: 'Mediano', type: 'humanoide', subtype: 'cualquier raza', alignment: 'cualquiera',
    ac: 17, acNote: 'cota de bandas', hp: 58, hpDice: '9d8+18', speed: { walk: 30 }, abilities: ab(16, 13, 14, 10, 11, 10),
    skills: { atletismo: 5, percepcion: 2 }, passive: 12, languages: 'un idioma (normalmente común)', cr: '3',
    actions: [
      t('Ataque múltiple', 'Hace dos ataques con la espada larga. Si tiene la espada corta desenvainada, también puede hacer un ataque con ella.'),
      melee('Espada larga', 5, [d('1d8+3', 'cortante')], 'O 8 (1d10+3) de daño cortante si la usa con dos manos.'),
      melee('Espada corta', 5, [d('1d6+3', 'perforante')]),
      ranged('Ballesta pesada', 3, '100/400', [d('1d10+1', 'perforante')])
    ],
    description: 'Soldados profesionales que sobrevivieron a más guerras de las que quieren contar.',
    behavior: 'Mantiene la formación, protege a los heridos y no persigue a quien se retira.',
    habitat: ['urbano', 'pradera', 'colinas'], loot: 'Medallas de campaña y 2d10 po.'
  },
  caballero: {
    name: 'Caballero', size: 'Mediano', type: 'humanoide', subtype: 'cualquier raza', alignment: 'cualquiera',
    ac: 18, acNote: 'armadura de placas', hp: 52, hpDice: '8d8+16', speed: { walk: 30 }, abilities: ab(16, 11, 14, 11, 11, 15),
    saves: { con: 4, sab: 2 }, passive: 10, languages: 'un idioma (normalmente común)', cr: '3',
    traits: [t('Valiente', 'Tiene ventaja en las tiradas de salvación contra estar asustado.')],
    actions: [
      t('Ataque múltiple', 'Hace dos ataques cuerpo a cuerpo.'),
      melee('Espadón', 5, [d('2d6+3', 'cortante')]),
      ranged('Ballesta pesada', 2, '100/400', [d('1d10', 'perforante')]),
      t('Liderazgo', 'Durante 1 minuto puede pronunciar una orden o advertencia especial cuando una criatura no hostil que pueda ver, a 30 pies o menos, hace una tirada de ataque o de salvación. Esa criatura suma un d4 a la tirada si puede oír y entender al caballero. Una criatura solo se beneficia de un dado de Liderazgo a la vez. El efecto termina si el caballero queda incapacitado.', { recharge: 'tras un descanso corto o largo' })
    ],
    reactions: [t('Parada', 'Suma 2 a su CA contra un ataque cuerpo a cuerpo que lo impactaría. Tiene que ver al atacante y empuñar un arma cuerpo a cuerpo.')],
    description: 'Guerreros juramentados al servicio de un señor, una orden o una causa.',
    behavior: 'Desafía al enemigo más fuerte, cumple su palabra y acepta una rendición honorable.',
    habitat: ['urbano', 'pradera'], loot: 'Blasón de su casa, montura entrenada y 3d10 po.'
  },
  sacerdote: {
    name: 'Sacerdote', size: 'Mediano', type: 'humanoide', subtype: 'cualquier raza', alignment: 'cualquiera',
    ac: 13, acNote: 'camisote de mallas', hp: 27, hpDice: '5d8+5', speed: { walk: 25 }, abilities: ab(10, 10, 12, 13, 16, 13),
    skills: { medicina: 7, persuasion: 3, religion: 4 }, passive: 13, languages: 'dos idiomas cualesquiera', cr: '2',
    traits: [
      t('Eminencia divina', 'Como acción adicional puede gastar un espacio de conjuro para que sus ataques cuerpo a cuerpo hagan 10 (3d6) de daño radiante extra al impactar, hasta el final del turno. Con un espacio de nivel 2 o superior, el daño extra sube 1d6 por nivel por encima del 1.'),
      t('Lanzamiento de conjuros', 'Es lanzador de nivel 5. Su característica es Sabiduría (CD de salvación 13, +5 al ataque con conjuros). Trucos (a voluntad): luz, llama sagrada, taumaturgia. Nivel 1 (4 espacios): curar heridas, rayo guía, santuario. Nivel 2 (3 espacios): restablecimiento menor, arma espiritual. Nivel 3 (2 espacios): disipar magia, espíritus guardianes.')
    ],
    actions: [melee('Maza', 2, [d('1d6', 'contundente')])],
    description: 'Sirvientes de un templo, consejeros de la comunidad y guardianes de la fe.',
    behavior: 'Cura a sus aliados primero y usa espíritus guardianes cuando lo rodean.',
    habitat: ['urbano'], loot: 'Símbolo sagrado de plata (25 po) y una poción de curación.'
  },
  mago: {
    name: 'Mago', size: 'Mediano', type: 'humanoide', subtype: 'cualquier raza', alignment: 'cualquiera',
    ac: 12, acNote: '15 con armadura de mago', hp: 40, hpDice: '9d8', speed: { walk: 30 }, abilities: ab(9, 14, 11, 17, 12, 11),
    saves: { int: 6, sab: 4 }, skills: { arcanos: 6, historia: 6 }, passive: 11, languages: 'cuatro idiomas cualesquiera', cr: '6',
    traits: [t('Lanzamiento de conjuros', 'Es lanzador de nivel 9. Su característica es Inteligencia (CD de salvación 14, +6 al ataque con conjuros). Trucos (a voluntad): rayo de fuego, luz, mano de mago, prestidigitación. Nivel 1 (4 espacios): detectar magia, armadura de mago, proyectil mágico, escudo. Nivel 2 (3 espacios): paso brumoso, sugestión. Nivel 3 (3 espacios): contrahechizo, bola de fuego, volar. Nivel 4 (3 espacios): invisibilidad mayor, tormenta de hielo. Nivel 5 (1 espacio): cono de frío.')],
    actions: [thrown('Daga', 5, '20/60', [d('1d4+2', 'perforante')])],
    description: 'Estudiosos de lo arcano que cambiaron años de lectura por un poder terrible.',
    behavior: 'Se lanza armadura de mago antes de pelear, abre con bola de fuego y guarda contrahechizo y escudo.',
    habitat: ['urbano', 'mazmorra'], loot: 'Libro de conjuros, componentes por 50 po y un pergamino de nivel 2.'
  },
  kobold: {
    name: 'Kobold', size: 'Pequeño', type: 'humanoide', subtype: 'kobold', alignment: 'legal malvado',
    ac: 12, hp: 5, hpDice: '2d6-2', speed: { walk: 30 }, abilities: ab(7, 15, 9, 8, 7, 8),
    senses: 'visión en la oscuridad 60 pies', passive: 8, languages: 'común, dracónico', cr: '1/8',
    traits: [SUNLIGHT, PACK],
    actions: [melee('Daga', 4, [d('1d4+2', 'perforante')]), ranged('Honda', 4, '30/120', [d('1d4+2', 'contundente')])],
    description: 'Pequeños reptiles que adoran a los dragones y llenan sus túneles de trampas.',
    behavior: 'Nunca pelea de frente: atrae al grupo a sus trampas y ataca en masa desde la oscuridad.',
    habitat: ['subterraneo', 'mazmorra', 'montana'], loot: 'Trampas desarmadas, 1d10 pc y piedras brillantes sin valor.'
  },
  goblin: {
    name: 'Goblin', size: 'Pequeño', type: 'humanoide', subtype: 'goblinoide', alignment: 'neutral malvado',
    ac: 15, acNote: 'armadura de cuero, escudo', hp: 7, hpDice: '2d6', speed: { walk: 30 }, abilities: ab(8, 14, 10, 10, 8, 8),
    skills: { sigilo: 6 }, senses: 'visión en la oscuridad 60 pies', passive: 9, languages: 'común, goblin', cr: '1/4',
    bonusActions: [t('Huida ágil', 'Puede usar la acción de Retirarse o de Esconderse como acción adicional en cada uno de sus turnos.')],
    actions: [melee('Cimitarra', 4, [d('1d6+2', 'cortante')]), ranged('Arco corto', 4, '80/320', [d('1d6+2', 'perforante')])],
    description: 'Criaturas pequeñas, ruidosas y crueles que viven en cuevas y ruinas.',
    behavior: 'Dispara y se esconde, rodea a los rezagados y huye en desbandada si cae su jefe.',
    habitat: ['bosque', 'colinas', 'subterraneo', 'mazmorra'], loot: '1d6 pp y baratijas robadas.'
  },
  hobgoblin: {
    name: 'Hobgoblin', size: 'Mediano', type: 'humanoide', subtype: 'goblinoide', alignment: 'legal malvado',
    ac: 18, acNote: 'cota de mallas, escudo', hp: 11, hpDice: '2d8+2', speed: { walk: 30 }, abilities: ab(13, 12, 12, 10, 10, 9),
    senses: 'visión en la oscuridad 60 pies', passive: 10, languages: 'común, goblin', cr: '1/2',
    traits: [t('Ventaja marcial', 'Una vez por turno puede hacer 7 (2d6) de daño extra a una criatura que impacte con un ataque de arma, si esa criatura está a 5 pies de un aliado del hobgoblin que no esté incapacitado.')],
    actions: [
      melee('Espada larga', 3, [d('1d8+1', 'cortante')], 'O 6 (1d10+1) de daño cortante si la usa con dos manos.'),
      ranged('Arco largo', 3, '150/600', [d('1d8+1', 'perforante')])
    ],
    description: 'Goblinoides disciplinados que viven para la guerra y el orden de su legión.',
    behavior: 'Pelea en formación cerrada, de a pares, para aprovechar su ventaja marcial.',
    habitat: ['colinas', 'bosque', 'subterraneo'], loot: 'Estandarte de la legión y 2d6 pp.'
  },
  osgo: {
    name: 'Osgo', size: 'Mediano', type: 'humanoide', subtype: 'goblinoide', alignment: 'caótico malvado',
    ac: 16, acNote: 'armadura de pieles, escudo', hp: 27, hpDice: '5d8+5', speed: { walk: 30 }, abilities: ab(15, 14, 13, 8, 11, 9),
    skills: { sigilo: 6, supervivencia: 2 }, senses: 'visión en la oscuridad 60 pies', passive: 10, languages: 'común, goblin', cr: '1',
    traits: [
      t('Bruto', 'Un arma cuerpo a cuerpo hace un dado extra de daño cuando el osgo impacta con ella (ya está incluido).'),
      t('Ataque sorpresa', 'Si sorprende a una criatura y la impacta en la primera ronda del combate, le hace 7 (2d6) de daño extra.')
    ],
    actions: [
      melee('Lucero del alba', 4, [d('2d8+2', 'perforante')]),
      thrown('Jabalina', 4, '30/120', [d('2d6+2', 'perforante')], 'A distancia hace 5 (1d6+2) de daño perforante.')
    ],
    description: 'Goblinoides grandes, peludos y sorprendentemente silenciosos.',
    behavior: 'Acecha, golpea primero con todo y se retira a la sombra si recibe mucho daño.',
    habitat: ['bosque', 'subterraneo', 'mazmorra'], loot: 'Trofeos de caza y 3d6 pp.'
  },
  orco: {
    name: 'Orco', size: 'Mediano', type: 'humanoide', subtype: 'orco', alignment: 'caótico malvado',
    ac: 13, acNote: 'armadura de pieles', hp: 15, hpDice: '2d8+6', speed: { walk: 30 }, abilities: ab(16, 12, 16, 7, 11, 10),
    skills: { intimidacion: 2 }, senses: 'visión en la oscuridad 60 pies', passive: 10, languages: 'común, orco', cr: '1/2',
    bonusActions: [t('Agresivo', 'Como acción adicional puede moverse hasta su velocidad hacia una criatura hostil que pueda ver.')],
    actions: [melee('Gran hacha', 5, [d('1d12+3', 'cortante')]), thrown('Jabalina', 5, '30/120', [d('1d6+3', 'perforante')])],
    description: 'Saqueadores salvajes que viven para la guerra y el botín.',
    behavior: 'Carga de frente, persigue al que huye y respeta solo a quien lo vence.',
    habitat: ['colinas', 'montana', 'pradera', 'subterraneo'], loot: 'Collar de dientes y 2d6 pp.'
  },
  gnoll: {
    name: 'Gnoll', size: 'Mediano', type: 'humanoide', subtype: 'gnoll', alignment: 'caótico malvado',
    ac: 15, acNote: 'armadura de pieles, escudo', hp: 22, hpDice: '5d8', speed: { walk: 30 }, abilities: ab(14, 12, 11, 6, 10, 7),
    senses: 'visión en la oscuridad 60 pies', passive: 10, languages: 'gnoll', cr: '1/2',
    bonusActions: [t('Desenfreno', 'Cuando reduce a 0 los puntos de golpe de una criatura con un ataque cuerpo a cuerpo en su turno, puede moverse hasta la mitad de su velocidad y hacer un ataque de mordisco como acción adicional.')],
    actions: [
      melee('Mordisco', 4, [d('1d4+2', 'perforante')]),
      thrown('Lanza', 4, '20/60', [d('1d6+2', 'perforante')], 'O 6 (1d8+2) de daño perforante si la usa con dos manos para un ataque cuerpo a cuerpo.'),
      ranged('Arco largo', 3, '150/600', [d('1d8+1', 'perforante')])
    ],
    description: 'Hienas humanoides que arrasan aldeas en nombre de un hambre que nunca se calma.',
    behavior: 'Ataca en jauría, se ensaña con los caídos y pelea hasta la muerte.',
    habitat: ['pradera', 'desierto', 'colinas'], loot: 'Huesos tallados y 1d6 po.'
  },
  esqueleto: {
    name: 'Esqueleto', size: 'Mediano', type: 'muerto viviente', alignment: 'legal malvado',
    ac: 13, acNote: 'restos de armadura', hp: 13, hpDice: '2d8+4', speed: { walk: 30 }, abilities: ab(10, 14, 15, 6, 8, 5),
    vulnerable: ['contundente'], immune: ['veneno'], conditionImmune: ['agotamiento', 'envenenado'],
    senses: 'visión en la oscuridad 60 pies', passive: 9, languages: 'entiende los idiomas que conocía en vida, pero no puede hablar', cr: '1/4',
    actions: [melee('Espada corta', 4, [d('1d6+2', 'perforante')]), ranged('Arco corto', 4, '80/320', [d('1d6+2', 'perforante')])],
    description: 'Huesos animados por magia nigromántica que obedecen la última orden recibida.',
    behavior: 'No siente miedo ni dolor: sigue su orden hasta quedar hecho pedazos.',
    habitat: ['mazmorra', 'subterraneo', 'urbano'], loot: 'Restos de equipo oxidado.'
  },
  zombi: {
    name: 'Zombi', size: 'Mediano', type: 'muerto viviente', alignment: 'neutral malvado',
    ac: 8, hp: 22, hpDice: '3d8+9', speed: { walk: 20 }, abilities: ab(13, 6, 16, 3, 6, 5),
    saves: { sab: 0 }, immune: ['veneno'], conditionImmune: ['envenenado'],
    senses: 'visión en la oscuridad 60 pies', passive: 8, languages: 'entiende los idiomas que conocía en vida, pero no puede hablar', cr: '1/4',
    traits: [t('Fortaleza de muerto viviente', 'Si el daño lo deja en 0 puntos de golpe, hace una salvación de Constitución con CD 5 + el daño recibido, salvo que el daño sea radiante o de un crítico. Si la supera, queda con 1 punto de golpe.')],
    actions: [melee('Golpe', 3, [d('1d6+1', 'contundente')])],
    description: 'Cadáveres que caminan, lentos, insistentes y con un hambre sin sentido.',
    behavior: 'Avanza en línea recta hacia lo vivo más cercano, sin táctica ni retirada.',
    habitat: ['mazmorra', 'pantano', 'urbano'], loot: 'Lo que llevaba encima al morir.'
  },
  necrofago: {
    name: 'Necrófago', size: 'Mediano', type: 'muerto viviente', alignment: 'caótico malvado',
    ac: 12, hp: 22, hpDice: '5d8', speed: { walk: 30 }, abilities: ab(13, 15, 10, 7, 10, 6),
    immune: ['veneno'], conditionImmune: ['hechizado', 'agotamiento', 'envenenado'],
    senses: 'visión en la oscuridad 60 pies', passive: 10, languages: 'común', cr: '1',
    actions: [
      melee('Mordisco', 2, [d('2d6+2', 'perforante')]),
      melee('Garras', 4, [d('2d4+2', 'cortante')], 'Si el objetivo es una criatura que no es elfo ni muerto viviente, tiene que superar una salvación de Constitución CD 10 o queda paralizado durante 1 minuto. Repite la salvación al final de cada uno de sus turnos y termina el efecto si la supera.', '5 pies')
    ],
    description: 'Muertos devoradores de carne que acechan cementerios y criptas.',
    behavior: 'Paraliza primero y se ensaña con quien no puede defenderse.',
    habitat: ['mazmorra', 'urbano', 'pantano'], loot: 'Anillos y dientes de oro arrancados a sus víctimas (2d10 po).'
  },
  sombra: {
    name: 'Sombra', size: 'Mediano', type: 'muerto viviente', alignment: 'caótico malvado',
    ac: 12, hp: 16, hpDice: '3d8+3', speed: { walk: 40 }, abilities: ab(6, 14, 13, 6, 10, 8),
    skills: { sigilo: 4 }, vulnerable: ['radiante'], resist: ['ácido', 'frío', 'fuego', 'relámpago', 'trueno', BPS], immune: ['necrótico', 'veneno'],
    conditionImmune: ['agotamiento', 'asustado', 'agarrado', 'paralizado', 'petrificado', 'envenenado', 'derribado', 'apresado'],
    senses: 'visión en la oscuridad 60 pies', passive: 10, languages: '—', cr: '1/2',
    traits: [
      t('Amorfa', 'Puede moverse por un espacio de hasta 1 pulgada de ancho sin apretarse.'),
      t('Debilidad a la luz solar', 'Con luz solar tiene desventaja en las tiradas de ataque, en las pruebas de característica y en las salvaciones.')
    ],
    bonusActions: [t('Sigilo de las sombras', 'Con luz tenue o en la oscuridad puede usar la acción de Esconderse como acción adicional. Su Sigilo es +6 en esas condiciones.')],
    actions: [melee('Drenar Fuerza', 4, [d('2d6+2', 'necrótico')], 'La Fuerza del objetivo baja 1d4. Si llega a 0, muere. La reducción dura hasta que termine un descanso corto o largo. Si un humanoide que no es malvado muere así, 1d4 horas después se levanta como una sombra nueva.')],
    description: 'Restos oscuros de almas malvadas que se deslizan por los rincones sin luz.',
    behavior: 'Ataca desde la oscuridad y se esconde de nuevo; huye de la luz brillante.',
    habitat: ['mazmorra', 'subterraneo', 'urbano'], loot: '—'
  },
  aparecido: {
    name: 'Aparecido', size: 'Mediano', type: 'muerto viviente', alignment: 'neutral malvado',
    ac: 14, acNote: 'armadura de cuero tachonado', hp: 45, hpDice: '6d8+18', speed: { walk: 30 }, abilities: ab(15, 14, 16, 10, 13, 15),
    skills: { percepcion: 3, sigilo: 4 }, resist: ['necrótico', BPS_SILVER], immune: ['veneno'], conditionImmune: ['agotamiento', 'envenenado'],
    senses: 'visión en la oscuridad 60 pies', passive: 13, languages: 'los idiomas que conocía en vida', cr: '3',
    traits: [SUNLIGHT],
    actions: [
      t('Ataque múltiple', 'Hace dos ataques con la espada larga o dos con el arco largo. Puede usar Drenar vida en lugar de uno de los ataques con la espada larga.'),
      melee('Drenar vida', 4, [d('1d6+2', 'necrótico')], 'El objetivo tiene que superar una salvación de Constitución CD 13 o sus puntos de golpe máximos bajan tanto como el daño recibido, hasta que termine un descanso largo. Si llegan a 0, muere. Un humanoide muerto así se levanta 24 horas después como zombi bajo el control del aparecido.'),
      melee('Espada larga', 4, [d('1d8+2', 'cortante')], 'O 7 (1d10+2) de daño cortante si la usa con dos manos.'),
      ranged('Arco largo', 4, '150/600', [d('1d8+2', 'perforante')])
    ],
    description: 'Guerreros muertos que volvieron por odio, ambición o una promesa rota.',
    behavior: 'Lidera a sus zombis y se concentra en drenar al guerrero más fuerte.',
    habitat: ['mazmorra', 'pantano', 'colinas'], loot: 'Armas antiguas y 4d10 po de su tumba.'
  },
  espectro: {
    name: 'Espectro', size: 'Mediano', type: 'muerto viviente', alignment: 'caótico malvado',
    ac: 12, hp: 22, hpDice: '5d8', speed: { walk: 0, fly: 50, hover: true }, abilities: ab(1, 14, 11, 10, 10, 11),
    resist: ['ácido', 'frío', 'fuego', 'relámpago', 'trueno', BPS], immune: ['necrótico', 'veneno'],
    conditionImmune: ['hechizado', 'agotamiento', 'agarrado', 'paralizado', 'petrificado', 'envenenado', 'derribado', 'apresado', 'inconsciente'],
    senses: 'visión en la oscuridad 60 pies', passive: 10, languages: 'entiende los idiomas que conocía en vida, pero no puede hablar', cr: '1',
    traits: [INCORPOREAL, SUNLIGHT],
    actions: [melee('Drenar vida', 4, [d('3d6', 'necrótico')], 'El objetivo tiene que superar una salvación de Constitución CD 10 o sus puntos de golpe máximos bajan tanto como el daño recibido, hasta que termine un descanso largo. Si llegan a 0, muere.')],
    description: 'Un alma furiosa y sin descanso que odia todo lo que sigue vivo.',
    behavior: 'Atraviesa paredes para atacar al más débil y no se detiene hasta destruirlo.',
    habitat: ['mazmorra', 'urbano'], loot: '—'
  },
  aparicion: {
    name: 'Aparición', size: 'Mediano', type: 'muerto viviente', alignment: 'neutral malvado',
    ac: 13, hp: 67, hpDice: '9d8+27', speed: { walk: 0, fly: 60, hover: true }, abilities: ab(6, 16, 16, 12, 14, 15),
    resist: ['ácido', 'frío', 'fuego', 'relámpago', 'trueno', BPS_SILVER], immune: ['necrótico', 'veneno'],
    conditionImmune: ['hechizado', 'agotamiento', 'agarrado', 'paralizado', 'petrificado', 'envenenado', 'derribado', 'apresado'],
    senses: 'visión en la oscuridad 60 pies', passive: 12, languages: 'los idiomas que conocía en vida', cr: '5',
    traits: [INCORPOREAL, SUNLIGHT],
    actions: [
      melee('Drenar vida', 6, [d('4d8+3', 'necrótico')], 'El objetivo tiene que superar una salvación de Constitución CD 14 o sus puntos de golpe máximos bajan tanto como el daño recibido, hasta que termine un descanso largo. Si llegan a 0, muere.'),
      t('Crear espectro', 'Elige un humanoide a 10 pies o menos que haya muerto de forma violenta hace 1 minuto o menos. Su espíritu se levanta como un espectro en el espacio del cadáver o en el más cercano libre, bajo el control de la aparición. No puede tener más de siete espectros a la vez.')
    ],
    description: 'Maldad pura hecha de sombra, con el rencor de una vida entera.',
    behavior: 'Convierte a cada caído en un espectro a su servicio: hay que derribarla rápido.',
    habitat: ['mazmorra', 'pantano', 'urbano'], loot: '—'
  },
  engendroVampirico: {
    name: 'Engendro vampírico', size: 'Mediano', type: 'muerto viviente', alignment: 'neutral malvado',
    ac: 15, acNote: 'armadura natural', hp: 82, hpDice: '11d8+33', speed: { walk: 30 }, abilities: ab(16, 16, 16, 11, 10, 12),
    saves: { des: 6, sab: 3 }, skills: { percepcion: 3, sigilo: 6 }, resist: ['necrótico', BPS],
    senses: 'visión en la oscuridad 60 pies', passive: 13, languages: 'los idiomas que conocía en vida', cr: '5',
    traits: [
      t('Regeneración', 'Recupera 10 puntos de golpe al comienzo de su turno si tiene al menos 1 punto de golpe y no está bajo la luz solar ni en agua corriente. Si recibe daño radiante o de agua bendita, este rasgo no funciona al comienzo de su próximo turno.'),
      t('Trepar como una araña', 'Puede trepar por superficies difíciles, incluso cabeza abajo por el techo, sin hacer pruebas.'),
      t('Debilidades de vampiro', 'No puede entrar a una residencia sin invitación de uno de sus ocupantes. Recibe 20 de daño de ácido si termina su turno en agua corriente. Si le clavan una estaca de madera en el corazón mientras está incapacitado en su lugar de descanso, queda paralizado hasta que se la quiten. Bajo la luz solar recibe 20 de daño radiante al comienzo de su turno y tiene desventaja en las tiradas de ataque y las pruebas de característica.')
    ],
    actions: [
      t('Ataque múltiple', 'Hace dos ataques, solo uno de ellos puede ser un mordisco.'),
      melee('Garras', 6, [d('2d4+3', 'cortante')], 'En lugar de hacer daño, puede agarrar al objetivo (CD 13 para escapar).'),
      melee('Mordisco', 6, [d('1d6+3', 'perforante'), d('2d6', 'necrótico')], 'Solo contra una criatura dispuesta, o agarrada, incapacitada o apresada por el engendro. Los puntos de golpe máximos del objetivo bajan tanto como el daño necrótico, y el engendro recupera esa cantidad. La reducción dura hasta un descanso largo; si llega a 0, el objetivo muere.')
    ],
    description: 'Víctimas de un vampiro que volvieron como sus sirvientes hambrientos.',
    behavior: 'Agarra a un aislado y lo arrastra a la oscuridad para alimentarse.',
    habitat: ['urbano', 'mazmorra'], loot: 'Joyas de su vida pasada (3d10 po).'
  },
  rataGigante: {
    name: 'Rata gigante', size: 'Pequeño', type: 'bestia', alignment: 'sin alineamiento',
    ac: 12, hp: 7, hpDice: '2d6', speed: { walk: 30 }, abilities: ab(7, 15, 11, 2, 10, 4),
    senses: 'visión en la oscuridad 60 pies', passive: 10, languages: '—', cr: '1/8',
    traits: [t('Olfato agudo', 'Tiene ventaja en las pruebas de Sabiduría (Percepción) que dependen del olfato.'), PACK],
    actions: [melee('Mordisco', 4, [d('1d4+2', 'perforante')])],
    description: 'Ratas del tamaño de un perro que infestan cloacas y bodegas.',
    behavior: 'Ataca en grupo al más cercano y se dispersa si muere la mitad.',
    habitat: ['urbano', 'subterraneo', 'mazmorra'], loot: '—'
  },
  lobo: {
    name: 'Lobo', size: 'Mediano', type: 'bestia', alignment: 'sin alineamiento',
    ac: 13, acNote: 'armadura natural', hp: 11, hpDice: '2d8+2', speed: { walk: 40 }, abilities: ab(12, 15, 12, 3, 12, 6),
    skills: { percepcion: 3, sigilo: 4 }, passive: 13, languages: '—', cr: '1/4',
    traits: [t('Oído y olfato agudos', 'Tiene ventaja en las pruebas de Sabiduría (Percepción) que dependen del oído o del olfato.'), PACK],
    actions: [melee('Mordisco', 4, [d('2d4+2', 'perforante')], 'Si el objetivo es una criatura, tiene que superar una salvación de Fuerza CD 11 o queda derribado.')],
    description: 'Cazadores en manada de los bosques y las estepas.',
    behavior: 'Rodea a la presa, derriba al aislado y se retira si cae el líder de la manada.',
    habitat: ['bosque', 'colinas', 'pradera', 'artico'], loot: 'Piel (2 po).'
  },
  loboTerrible: {
    name: 'Lobo terrible', size: 'Grande', type: 'bestia', alignment: 'sin alineamiento',
    ac: 14, acNote: 'armadura natural', hp: 37, hpDice: '5d10+10', speed: { walk: 50 }, abilities: ab(17, 15, 15, 3, 12, 7),
    skills: { percepcion: 3, sigilo: 4 }, passive: 13, languages: '—', cr: '1',
    traits: [t('Oído y olfato agudos', 'Tiene ventaja en las pruebas de Sabiduría (Percepción) que dependen del oído o del olfato.'), PACK],
    actions: [melee('Mordisco', 5, [d('2d6+3', 'perforante')], 'Si el objetivo es una criatura, tiene que superar una salvación de Fuerza CD 13 o queda derribado.')],
    description: 'Lobos enormes de tiempos más salvajes, a veces montura de goblins.',
    behavior: 'Caza en manada como el lobo común, pero no le teme a nada de su tamaño.',
    habitat: ['bosque', 'colinas', 'artico'], loot: 'Piel grande (10 po).'
  },
  osoPardo: {
    name: 'Oso pardo', size: 'Grande', type: 'bestia', alignment: 'sin alineamiento',
    ac: 11, acNote: 'armadura natural', hp: 34, hpDice: '4d10+12', speed: { walk: 40, climb: 30 }, abilities: ab(19, 10, 16, 2, 13, 7),
    skills: { percepcion: 3 }, passive: 13, languages: '—', cr: '1',
    traits: [t('Olfato agudo', 'Tiene ventaja en las pruebas de Sabiduría (Percepción) que dependen del olfato.')],
    actions: [
      t('Ataque múltiple', 'Hace dos ataques: uno con el mordisco y otro con las garras.'),
      melee('Mordisco', 6, [d('1d8+4', 'perforante')]),
      melee('Garras', 6, [d('2d6+4', 'cortante')])
    ],
    description: 'Un oso grande y territorial de los bosques del norte.',
    behavior: 'Defiende a sus crías y su comida; se retira si lo hieren mucho.',
    habitat: ['bosque', 'colinas', 'montana'], loot: 'Piel y garras (5 po).'
  },
  aranaGigante: {
    name: 'Araña gigante', size: 'Grande', type: 'bestia', alignment: 'sin alineamiento',
    ac: 14, acNote: 'armadura natural', hp: 26, hpDice: '4d10+4', speed: { walk: 30, climb: 30 }, abilities: ab(14, 16, 12, 2, 11, 4),
    skills: { sigilo: 7 }, senses: 'vista ciega 10 pies, visión en la oscuridad 60 pies', passive: 10, languages: '—', cr: '1',
    traits: [
      t('Trepar como una araña', 'Puede trepar por superficies difíciles, incluso cabeza abajo por el techo, sin hacer pruebas.'),
      t('Sentido arácnido', 'Mientras toca una telaraña, sabe la ubicación exacta de cualquier otra criatura que la toque.'),
      t('Andar por la telaraña', 'Ignora las restricciones de movimiento de las telarañas.')
    ],
    actions: [
      melee('Mordisco', 5, [d('1d8+3', 'perforante')], 'El objetivo hace una salvación de Constitución CD 11: recibe 9 (2d8) de daño de veneno si falla o la mitad si la supera. Si el veneno lo deja en 0 puntos de golpe, queda estable pero envenenado durante 1 hora, y paralizado mientras esté envenenado así.'),
      { ...ranged('Telaraña', 5, '30/60', [], 'El objetivo queda apresado por la telaraña. Como acción puede intentar una prueba de Fuerza CD 12 para liberarse. La telaraña tiene CA 10, 5 puntos de golpe, vulnerabilidad al fuego e inmunidad al daño contundente, de veneno y psíquico.'), recharge: '5-6' }
    ],
    description: 'Arañas del tamaño de un caballo que tejen trampas en bosques y cavernas.',
    behavior: 'Espera en el techo, inmoviliza con la red y muerde a la presa atrapada.',
    habitat: ['bosque', 'subterraneo', 'mazmorra'], loot: 'Restos de viajeros envueltos en seda (2d10 po).'
  },
  arpia: {
    name: 'Arpía', size: 'Mediano', type: 'monstruosidad', alignment: 'caótico malvado',
    ac: 11, hp: 38, hpDice: '7d8+7', speed: { walk: 20, fly: 40 }, abilities: ab(12, 13, 12, 7, 10, 13),
    passive: 10, languages: 'común', cr: '1',
    actions: [
      t('Ataque múltiple', 'Hace dos ataques: uno con las garras y otro con el garrote.'),
      melee('Garras', 3, [d('2d4+1', 'cortante')]),
      melee('Garrote', 3, [d('1d4+1', 'contundente')]),
      t('Canto seductor', 'Canta una melodía mágica. Cada humanoide y gigante a 300 pies o menos que pueda oírla hace una salvación de Sabiduría CD 11 o queda hechizado hasta que termine el canto. Tiene que usar una acción adicional en sus turnos siguientes para seguir cantando, y deja de hacerlo si queda incapacitada. Mientras está hechizado, el objetivo está incapacitado y usa su movimiento para acercarse a la arpía por el camino más directo. Repite la salvación cada vez que recibe daño y antes de entrar en un terreno peligroso; también al final de cada turno. Si la supera, queda inmune al canto de esa arpía durante 24 horas.')
    ],
    description: 'Mitad mujer, mitad ave de rapiña, con una voz tan bella como mortal.',
    behavior: 'Canta desde lo alto, atrae a sus víctimas a un precipicio y las remata entre todas.',
    habitat: ['costa', 'montana', 'colinas'], loot: 'Objetos brillantes en el nido (3d10 po).'
  },
  osoLechuza: {
    name: 'Oso lechuza', size: 'Grande', type: 'monstruosidad', alignment: 'sin alineamiento',
    ac: 13, acNote: 'armadura natural', hp: 59, hpDice: '7d10+21', speed: { walk: 40 }, abilities: ab(20, 12, 17, 3, 12, 7),
    skills: { percepcion: 3 }, senses: 'visión en la oscuridad 60 pies', passive: 13, languages: '—', cr: '3',
    traits: [t('Vista y olfato agudos', 'Tiene ventaja en las pruebas de Sabiduría (Percepción) que dependen de la vista o del olfato.')],
    actions: [
      t('Ataque múltiple', 'Hace dos ataques: uno con el pico y otro con las garras.'),
      melee('Pico', 7, [d('1d10+5', 'perforante')]),
      melee('Garras', 7, [d('2d8+5', 'cortante')])
    ],
    description: 'Una mezcla monstruosa de oso y búho, nacida de un experimento arcano.',
    behavior: 'Feroz y territorial: ataca a todo lo que entra en su terreno y no se rinde.',
    habitat: ['bosque'], loot: 'Plumas grandes (para flechas o tocados, 5 po).'
  },
  minotauro: {
    name: 'Minotauro', size: 'Grande', type: 'monstruosidad', alignment: 'caótico malvado',
    ac: 14, acNote: 'armadura natural', hp: 76, hpDice: '9d10+27', speed: { walk: 40 }, abilities: ab(18, 11, 16, 6, 16, 9),
    skills: { percepcion: 7 }, senses: 'visión en la oscuridad 60 pies', passive: 17, languages: 'abisal', cr: '3',
    traits: [
      t('Carga', 'Si se mueve al menos 10 pies en línea recta hacia un objetivo y lo impacta con la cornada en el mismo turno, le hace 9 (2d8) de daño perforante extra. Si el objetivo es una criatura, tiene que superar una salvación de Fuerza CD 14 o sale empujado hasta 10 pies y queda derribado.'),
      t('Memoria del laberinto', 'Recuerda perfectamente cualquier camino que haya recorrido.'),
      t('Temerario', 'Al comienzo de su turno puede ganar ventaja en todas sus tiradas de ataque cuerpo a cuerpo de ese turno, pero las tiradas de ataque contra él tienen ventaja hasta el comienzo de su próximo turno.')
    ],
    actions: [melee('Gran hacha', 6, [d('2d12+4', 'cortante')]), melee('Cornada', 6, [d('2d8+4', 'perforante')])],
    description: 'Cabeza de toro sobre un cuerpo enorme, guardián de laberintos y templos crueles.',
    behavior: 'Carga desde los pasillos, ataca con temeridad y persigue sin perderse nunca.',
    habitat: ['mazmorra', 'subterraneo'], loot: 'Ofrendas de su culto (4d10 po).'
  },
  basilisco: {
    name: 'Basilisco', size: 'Mediano', type: 'monstruosidad', alignment: 'sin alineamiento',
    ac: 15, acNote: 'armadura natural', hp: 52, hpDice: '8d8+16', speed: { walk: 20 }, abilities: ab(16, 8, 15, 2, 8, 7),
    senses: 'visión en la oscuridad 60 pies', passive: 9, languages: '—', cr: '3',
    traits: [t('Mirada petrificadora', 'Si una criatura empieza su turno a 30 pies o menos del basilisco y ambos se ven, el basilisco puede obligarla a una salvación de Constitución CD 12 si no está incapacitado. Si falla, empieza a convertirse en piedra y queda apresada; repite la salvación al final de su próximo turno y, si vuelve a fallar, queda petrificada hasta que la libere un conjuro de restablecimiento mayor u otra magia. Quien no esté sorprendido puede desviar la mirada al comienzo de su turno para no hacer la salvación, pero no ve al basilisco hasta su próximo turno.')],
    actions: [melee('Mordisco', 5, [d('2d6+3', 'perforante'), d('2d6', 'veneno')])],
    description: 'Un reptil de ocho patas cuya mirada convierte en piedra a quien la sostiene.',
    behavior: 'Lento y paciente: deja que sus víctimas lo miren y las devora ya convertidas en piedra.',
    habitat: ['montana', 'subterraneo', 'desierto'], loot: 'Estatuas de aventureros con sus pertenencias.'
  },
  manticora: {
    name: 'Mantícora', size: 'Grande', type: 'monstruosidad', alignment: 'legal malvado',
    ac: 14, acNote: 'armadura natural', hp: 68, hpDice: '8d10+24', speed: { walk: 30, fly: 50 }, abilities: ab(17, 16, 17, 7, 12, 8),
    senses: 'visión en la oscuridad 60 pies', passive: 11, languages: 'común', cr: '3',
    traits: [t('Púas que vuelven a crecer', 'Tiene veinticuatro púas en la cola. Las que usa vuelven a crecer cuando termina un descanso largo.')],
    actions: [
      t('Ataque múltiple', 'Hace tres ataques: uno con el mordisco y dos con las garras, o tres con las púas de la cola.'),
      melee('Mordisco', 5, [d('1d8+3', 'perforante')]),
      melee('Garra', 5, [d('1d6+3', 'cortante')]),
      ranged('Púa de la cola', 5, '100/200', [d('1d8+3', 'perforante')])
    ],
    description: 'Cuerpo de león, alas de dragón, cara casi humana y una cola llena de púas.',
    behavior: 'Dispara púas desde el aire, se burla de sus presas y negocia si va perdiendo.',
    habitat: ['colinas', 'montana', 'pradera'], loot: 'Restos de presas en su guarida (2d20 po).'
  },
  mimico: {
    name: 'Mímico', size: 'Mediano', type: 'monstruosidad', subtype: 'cambiaformas', alignment: 'neutral',
    ac: 12, acNote: 'armadura natural', hp: 58, hpDice: '9d8+18', speed: { walk: 15 }, abilities: ab(17, 12, 15, 5, 13, 8),
    skills: { sigilo: 5 }, immune: ['ácido'], conditionImmune: ['derribado'], senses: 'visión en la oscuridad 60 pies', passive: 11, languages: '—', cr: '2',
    traits: [
      t('Cambiaformas', 'Puede usar su acción para transformarse en un objeto o volver a su forma amorfa. Sus estadísticas no cambian. Lo que lleva encima no se transforma. Si muere, vuelve a su forma real.'),
      t('Adhesivo (solo en forma de objeto)', 'Se pega a todo lo que lo toca. Una criatura Enorme o más chica pegada a él queda agarrada (CD 13 para escapar). Las pruebas para escapar tienen desventaja.'),
      t('Apariencia falsa (solo en forma de objeto)', 'Mientras no se mueve, no se distingue de un objeto común.'),
      t('Agarrador', 'Tiene ventaja en las tiradas de ataque contra cualquier criatura que tenga agarrada.')
    ],
    actions: [
      melee('Seudópodo', 5, [d('1d8+3', 'contundente')], 'Si está en forma de objeto, el objetivo queda sujeto a su rasgo Adhesivo.'),
      melee('Mordisco', 5, [d('1d8+3', 'perforante'), d('1d8', 'ácido')])
    ],
    description: 'Un depredador que imita cofres, puertas y muebles para cazar a los curiosos.',
    behavior: 'Espera inmóvil, se pega a la primera mano que lo toca y muerde sin soltar.',
    habitat: ['mazmorra', 'subterraneo'], loot: 'Lo que dejaron sus víctimas anteriores (3d10 po).'
  },
  ogro: {
    name: 'Ogro', size: 'Grande', type: 'gigante', alignment: 'caótico malvado',
    ac: 11, acNote: 'armadura de pieles', hp: 59, hpDice: '7d10+21', speed: { walk: 40 }, abilities: ab(19, 8, 16, 5, 7, 7),
    senses: 'visión en la oscuridad 60 pies', passive: 8, languages: 'común, gigante', cr: '2',
    actions: [melee('Gran garrote', 6, [d('2d8+4', 'contundente')]), thrown('Jabalina', 6, '30/120', [d('2d6+4', 'perforante')])],
    description: 'Gigantes brutos, perezosos y siempre con hambre.',
    behavior: 'Golpea a lo que tenga más cerca y se distrae con facilidad por comida o brillo.',
    habitat: ['colinas', 'bosque', 'pantano', 'montana'], loot: 'Saco con 2d10 po y algo que no sabe para qué sirve.'
  },
  trol: {
    name: 'Trol', size: 'Grande', type: 'gigante', alignment: 'caótico malvado',
    ac: 15, acNote: 'armadura natural', hp: 84, hpDice: '8d10+40', speed: { walk: 30 }, abilities: ab(18, 13, 20, 7, 9, 7),
    skills: { percepcion: 2 }, senses: 'visión en la oscuridad 60 pies', passive: 12, languages: 'gigante', cr: '5',
    traits: [
      t('Olfato agudo', 'Tiene ventaja en las pruebas de Sabiduría (Percepción) que dependen del olfato.'),
      t('Regeneración', 'Recupera 10 puntos de golpe al comienzo de su turno. Si recibe daño de ácido o de fuego, este rasgo no funciona al comienzo de su próximo turno. Solo muere si empieza su turno con 0 puntos de golpe y no se regenera.')
    ],
    actions: [
      t('Ataque múltiple', 'Hace tres ataques: uno con el mordisco y dos con las garras.'),
      melee('Mordisco', 7, [d('1d6+4', 'perforante')]),
      melee('Garra', 7, [d('2d6+4', 'cortante')])
    ],
    description: 'Gigantes flacos de piel verdosa que vuelven a pararse aunque los corten en pedazos.',
    behavior: 'No le teme a nada salvo al fuego y al ácido; si los ve, va primero contra quien los usa.',
    habitat: ['bosque', 'pantano', 'montana', 'subterraneo'], loot: 'Huesos y 3d10 po entre los restos de su guarida.'
  },
  giganteColinas: {
    name: 'Gigante de las colinas', size: 'Enorme', type: 'gigante', alignment: 'caótico malvado',
    ac: 13, acNote: 'armadura natural', hp: 105, hpDice: '10d12+40', speed: { walk: 40 }, abilities: ab(21, 8, 19, 5, 9, 6),
    skills: { percepcion: 2 }, passive: 12, languages: 'gigante', cr: '5',
    actions: [
      t('Ataque múltiple', 'Hace dos ataques con el gran garrote.'),
      melee('Gran garrote', 8, [d('3d8+5', 'contundente')], '', '10 pies'),
      ranged('Roca', 8, '60/240', [d('3d10+5', 'contundente')])
    ],
    description: 'El más bruto de los gigantes: come lo que encuentra y aplasta lo que molesta.',
    behavior: 'Tira rocas desde lejos y después entra a garrotazos; se aburre si la pelea se alarga.',
    habitat: ['colinas', 'pradera'], loot: 'Bolsa enorme con 4d10 po, un queso y una oveja viva.'
  },
  armaduraAnimada: {
    name: 'Armadura animada', size: 'Mediano', type: 'constructo', alignment: 'sin alineamiento',
    ac: 18, acNote: 'armadura natural', hp: 33, hpDice: '6d8+6', speed: { walk: 25 }, abilities: ab(14, 11, 13, 1, 3, 1),
    immune: ['veneno', 'psíquico'], conditionImmune: ['cegado', 'hechizado', 'ensordecido', 'agotamiento', 'asustado', 'paralizado', 'petrificado', 'envenenado'],
    senses: 'vista ciega 60 pies (ciega más allá de ese radio)', passive: 6, languages: '—', cr: '1',
    traits: [
      t('Susceptibilidad a la antimagia', 'Queda incapacitada mientras está en un campo antimagia. Si es objetivo de disipar magia, tiene que superar una salvación de Constitución contra la CD del lanzador o queda inconsciente durante 1 minuto.'),
      t('Apariencia falsa', 'Mientras no se mueve, no se distingue de una armadura común.')
    ],
    actions: [t('Ataque múltiple', 'Hace dos ataques cuerpo a cuerpo.'), melee('Golpe', 4, [d('1d6+2', 'contundente')])],
    description: 'Una armadura vacía que un mago dejó de guardia.',
    behavior: 'Cumple su orden sin pensar: no persigue más allá de la sala que custodia.',
    habitat: ['mazmorra', 'urbano'], loot: 'La armadura, abollada (vale la mitad).'
  },
  gargola: {
    name: 'Gárgola', size: 'Mediano', type: 'elemental', alignment: 'caótico malvado',
    ac: 15, acNote: 'armadura natural', hp: 52, hpDice: '7d8+21', speed: { walk: 30, fly: 60 }, abilities: ab(15, 11, 16, 6, 11, 7),
    resist: ['contundente, perforante y cortante de ataques no mágicos que no sean de adamantina'], immune: ['veneno'], conditionImmune: ['agotamiento', 'petrificado', 'envenenado'],
    senses: 'visión en la oscuridad 60 pies', passive: 10, languages: 'terrano', cr: '2',
    traits: [t('Apariencia falsa', 'Mientras no se mueve, no se distingue de una estatua.')],
    actions: [
      t('Ataque múltiple', 'Hace dos ataques: uno con el mordisco y otro con las garras.'),
      melee('Mordisco', 4, [d('1d6+2', 'perforante')]),
      melee('Garras', 4, [d('1d6+2', 'cortante')])
    ],
    description: 'Piedra viva con alma elemental, posada en cornisas y techos.',
    behavior: 'Espera quieta como una estatua, ataca desde arriba y disfruta del miedo.',
    habitat: ['urbano', 'mazmorra', 'montana'], loot: '—'
  },
  elementalFuego: {
    name: 'Elemental de fuego', size: 'Grande', type: 'elemental', alignment: 'neutral',
    ac: 13, hp: 102, hpDice: '12d10+36', speed: { walk: 50 }, abilities: ab(10, 17, 16, 6, 10, 7),
    resist: [BPS], immune: ['fuego', 'veneno'],
    conditionImmune: ['agotamiento', 'agarrado', 'paralizado', 'petrificado', 'envenenado', 'derribado', 'apresado', 'inconsciente'],
    senses: 'visión en la oscuridad 60 pies', passive: 10, languages: 'ígneo', cr: '5',
    traits: [
      t('Forma de fuego', 'Puede pasar por un espacio de 1 pulgada sin apretarse. Una criatura que lo toca o lo impacta cuerpo a cuerpo estando a 5 pies recibe 5 (1d10) de daño de fuego. Puede entrar al espacio de una criatura hostil; la primera vez en un turno, esa criatura recibe 5 (1d10) de daño de fuego y se prende fuego: hasta que alguien use una acción para apagarla, recibe 5 (1d10) de daño de fuego al comienzo de cada uno de sus turnos.'),
      t('Iluminación', 'Da luz brillante en un radio de 30 pies y luz tenue 30 pies más allá.'),
      t('Susceptibilidad al agua', 'Por cada 5 pies que se mueve en agua, o por cada galón de agua que le echan, recibe 1 de daño de frío.')
    ],
    actions: [
      t('Ataque múltiple', 'Hace dos ataques de toque.'),
      melee('Toque', 6, [d('2d6+3', 'fuego')], 'Si el objetivo es una criatura o un objeto inflamable, se prende fuego: hasta que alguien use una acción para apagarlo, recibe 5 (1d10) de daño de fuego al comienzo de cada uno de sus turnos.')
    ],
    description: 'Una llama viva del Plano Elemental del Fuego, invocada o escapada.',
    behavior: 'Quema todo a su paso sin malicia ni piedad; huye del agua.',
    habitat: ['planar', 'montana'], loot: '—'
  },
  guardianEscudo: {
    name: 'Guardián escudo', size: 'Grande', type: 'constructo', alignment: 'sin alineamiento',
    ac: 17, acNote: 'armadura natural', hp: 142, hpDice: '15d10+60', speed: { walk: 30 }, abilities: ab(18, 8, 18, 7, 10, 3),
    immune: ['veneno'], conditionImmune: ['hechizado', 'agotamiento', 'asustado', 'paralizado', 'envenenado'],
    senses: 'vista ciega 10 pies, visión en la oscuridad 60 pies', passive: 10, languages: 'entiende las órdenes de quien lleva su amuleto, pero no puede hablar', cr: '7',
    traits: [
      t('Vinculado', 'Está vinculado mágicamente a un amuleto. Mientras ambos estén en el mismo plano, quien lleva el amuleto puede llamarlo telepáticamente y el guardián sabe a qué distancia y en qué dirección está.'),
      t('Regeneración', 'Recupera 10 puntos de golpe al comienzo de su turno si tiene al menos 1 punto de golpe.'),
      t('Almacenar conjuro', 'Quien lleva el amuleto puede guardar en el guardián un conjuro de nivel 4 o menor. El guardián lo lanza cuando se da una condición que fija quien lo guardó, y después queda vacío.')
    ],
    actions: [t('Ataque múltiple', 'Hace dos ataques con los puños.'), melee('Puño', 7, [d('2d6+4', 'contundente')])],
    reactions: [t('Escudo', 'Cuando una criatura ataca a quien lleva el amuleto, el guardián le da +2 a la CA si está a 5 pies o menos de esa persona.')],
    description: 'Un constructo creado para proteger a quien lleve su amuleto.',
    behavior: 'Se queda pegado a su protegido y recibe los golpes por él.',
    habitat: ['mazmorra', 'urbano'], loot: 'El amuleto, si se lo quitan a su dueño.'
  },
  cuboGelatinoso: {
    name: 'Cubo gelatinoso', size: 'Grande', type: 'cieno', alignment: 'sin alineamiento',
    ac: 6, hp: 84, hpDice: '8d10+40', speed: { walk: 15 }, abilities: ab(14, 3, 20, 1, 6, 1),
    conditionImmune: ['cegado', 'hechizado', 'ensordecido', 'agotamiento', 'asustado', 'derribado'],
    senses: 'vista ciega 60 pies (ciego más allá de ese radio)', passive: 8, languages: '—', cr: '2',
    traits: [
      t('Cubo de cieno', 'Ocupa todo su espacio. Otras criaturas pueden entrar, pero quedan sujetas a Engullir con desventaja en la salvación. Las criaturas dentro se ven, pero tienen cobertura total. Una criatura a 5 pies puede usar una acción para sacar algo o a alguien de adentro con una prueba de Fuerza CD 12, recibiendo 10 (3d6) de daño de ácido. Solo puede tener adentro una criatura Grande o hasta cuatro Medianas o más chicas.'),
      t('Transparente', 'Aunque esté a la vista, hace falta superar una prueba de Sabiduría (Percepción) CD 15 para verlo si no se movió ni atacó. Quien intente entrar a su espacio sin saberlo queda sorprendido.')
    ],
    actions: [
      melee('Seudópodo', 4, [d('3d6', 'ácido')]),
      t('Engullir', 'Se mueve hasta su velocidad y puede entrar en los espacios de criaturas Grandes o más chicas. Cada una hace una salvación de Destreza CD 12. Si la supera, elige salir empujada 5 pies hacia atrás o a un costado (si no puede, falla). Si falla, queda dentro del cubo: recibe 10 (3d6) de daño de ácido, queda apresada, no puede respirar y recibe 21 (6d6) de daño de ácido al comienzo de cada turno del cubo. Puede intentar escapar con una acción y una prueba de Fuerza CD 12.', { save: { ability: 'des', dc: 12 }, damage: [d('3d6', 'ácido')] })
    ],
    description: 'Un bloque de gelatina ácida que limpia los pasillos de las mazmorras.',
    behavior: 'Recorre los mismos pasillos una y otra vez, tragándose todo lo orgánico.',
    habitat: ['mazmorra', 'subterraneo'], loot: 'Objetos metálicos flotando adentro (3d10 po y quizás un arma mágica).'
  },
  dragonVerdeJoven: {
    name: 'Dragón verde joven', size: 'Grande', type: 'dragón', alignment: 'legal malvado',
    ac: 18, acNote: 'armadura natural', hp: 136, hpDice: '16d10+48', speed: { walk: 40, fly: 80, swim: 40 }, abilities: ab(19, 12, 17, 16, 13, 15),
    saves: { des: 4, con: 6, sab: 4, car: 5 }, skills: { engano: 5, percepcion: 7, sigilo: 4 }, immune: ['veneno'], conditionImmune: ['envenenado'],
    senses: 'vista ciega 30 pies, visión en la oscuridad 120 pies', passive: 17, languages: 'común, dracónico', cr: '8',
    traits: [t('Anfibio', 'Puede respirar aire y agua.')],
    actions: [
      t('Ataque múltiple', 'Hace tres ataques: uno con el mordisco y dos con las garras.'),
      melee('Mordisco', 7, [d('2d10+4', 'perforante'), d('2d6', 'veneno')], '', '10 pies'),
      melee('Garra', 7, [d('2d6+4', 'cortante')]),
      t('Aliento venenoso', 'Exhala gas venenoso en un cono de 30 pies. Cada criatura en esa área hace una salvación de Constitución CD 14: recibe 42 (12d6) de daño de veneno si falla, o la mitad si la supera.', { recharge: '5-6', save: { ability: 'con', dc: 14, half: true }, damage: [d('12d6', 'veneno')] })
    ],
    description: 'Un dragón mentiroso y manipulador que reina sobre un bosque entero.',
    behavior: 'Prefiere engañar y esclavizar antes que matar; abre con el aliento y vuela si lo hieren de verdad.',
    habitat: ['bosque'], loot: 'Tesoro joven: 2d10 × 10 po en monedas, 1d4 gemas de 50 po y un objeto mágico menor.'
  },
  dragonRojoAdulto: {
    name: 'Dragón rojo adulto', size: 'Enorme', type: 'dragón', alignment: 'caótico malvado',
    ac: 19, acNote: 'armadura natural', hp: 256, hpDice: '19d12+133', speed: { walk: 40, climb: 40, fly: 80 }, abilities: ab(27, 10, 25, 16, 13, 21),
    saves: { des: 6, con: 13, sab: 7, car: 11 }, skills: { percepcion: 13, sigilo: 6 }, immune: ['fuego'],
    senses: 'vista ciega 60 pies, visión en la oscuridad 120 pies', passive: 23, languages: 'común, dracónico', cr: '17',
    traits: [t('Resistencia legendaria', 'Si falla una tirada de salvación, puede elegir superarla.', { uses: '3/día' })],
    actions: [
      t('Ataque múltiple', 'Puede usar Presencia aterradora y después hace tres ataques: uno con el mordisco y dos con las garras.'),
      melee('Mordisco', 14, [d('2d10+8', 'perforante'), d('2d6', 'fuego')], '', '10 pies'),
      melee('Garra', 14, [d('2d6+8', 'cortante')]),
      melee('Cola', 14, [d('2d8+8', 'contundente')], '', '15 pies'),
      t('Presencia aterradora', 'Cada criatura que el dragón elija, a 120 pies o menos y consciente de él, hace una salvación de Sabiduría CD 19 o queda asustada durante 1 minuto. Repite la salvación al final de cada uno de sus turnos. Si la supera o el efecto termina, queda inmune a la Presencia aterradora de este dragón durante 24 horas.', { save: { ability: 'sab', dc: 19 } }),
      t('Aliento de fuego', 'Exhala fuego en un cono de 60 pies. Cada criatura en esa área hace una salvación de Destreza CD 21: recibe 63 (18d6) de daño de fuego si falla, o la mitad si la supera.', { recharge: '5-6', save: { ability: 'des', dc: 21, half: true }, damage: [d('18d6', 'fuego')] })
    ],
    legendary: {
      count: 3,
      intro: 'Puede hacer 3 acciones legendarias, elegidas de las opciones de abajo. Solo puede usar una a la vez y solo al final del turno de otra criatura. Recupera las acciones legendarias gastadas al comienzo de su turno.',
      actions: [
        t('Detectar', 'Hace una prueba de Sabiduría (Percepción).', { cost: 1 }),
        t('Ataque con la cola', 'Hace un ataque con la cola.', { cost: 1 }),
        t('Ataque con las alas', 'Bate las alas. Cada criatura a 10 pies o menos hace una salvación de Destreza CD 22 o recibe 15 (2d6+8) de daño contundente y queda derribada. Después puede volar hasta la mitad de su velocidad de vuelo.', { cost: 2, save: { ability: 'des', dc: 22 }, damage: [d('2d6+8', 'contundente')] })
      ]
    },
    description: 'El más orgulloso y codicioso de los dragones cromáticos. Su guarida está en un volcán.',
    behavior: 'Se cree el dueño del mundo: humilla antes de destruir y nunca perdona un robo.',
    habitat: ['montana', 'colinas'], loot: 'Tesoro de guarida adulta: miles de monedas, obras de arte y varios objetos mágicos.'
  },
  momia: {
    name: 'Momia', size: 'Mediano', type: 'muerto viviente', alignment: 'legal malvado',
    ac: 11, acNote: 'armadura natural', hp: 58, hpDice: '9d8+18', speed: { walk: 20 }, abilities: ab(16, 8, 15, 6, 10, 12),
    saves: { sab: 2 }, vulnerable: ['fuego'], resist: [BPS], immune: ['necrótico', 'veneno'],
    conditionImmune: ['hechizado', 'agotamiento', 'asustado', 'paralizado', 'envenenado'],
    senses: 'visión en la oscuridad 60 pies', passive: 10, languages: 'los que sabía en vida', cr: '3',
    actions: [
      t('Ataque múltiple', 'Puede usar su Mirada terrible y hace un ataque con el puño podrido.'),
      melee('Puño podrido', 5, [d('2d6+3', 'contundente'), d('3d6', 'necrótico')], 'Si el objetivo es una criatura, hace una salvación de Constitución CD 12 o queda maldito con la podredumbre de momia: no puede recuperar puntos de golpe y su máximo baja 10 (3d6) cada 24 horas. Si llega a 0, muere y su cuerpo se vuelve polvo. La maldición dura hasta que la quite levantar maldición u otra magia.'),
      t('Mirada terrible', 'Elige una criatura que pueda ver a 60 pies o menos. Si el objetivo ve a la momia, hace una salvación de Sabiduría CD 11 o queda asustado hasta el final del próximo turno de la momia. Si falla por 5 o más, también queda paralizado ese tiempo. Si la supera, queda inmune a la Mirada terrible de todas las momias (no de los señores momia) durante 24 horas.', { save: { ability: 'sab', dc: 11 } })
    ],
    description: 'Un cadáver embalsamado con ritos oscuros para custodiar una tumba para siempre.',
    behavior: 'Lenta y paciente: no deja la tumba que cuida y persigue a quien se llevó algo de ella.',
    habitat: ['desierto', 'mazmorra'], loot: 'Ofrendas funerarias: joyas y vasijas por 2d6 × 25 po.'
  },
  fantasma: {
    name: 'Fantasma', size: 'Mediano', type: 'muerto viviente', alignment: 'cualquiera',
    ac: 11, hp: 45, hpDice: '10d8', speed: { walk: 0, fly: 40, hover: true }, abilities: ab(7, 13, 10, 10, 12, 17),
    resist: ['ácido', 'fuego', 'relámpago', 'trueno', BPS], immune: ['frío', 'necrótico', 'veneno'],
    conditionImmune: ['hechizado', 'agotamiento', 'asustado', 'agarrado', 'paralizado', 'petrificado', 'envenenado', 'derribado', 'apresado'],
    senses: 'visión en la oscuridad 60 pies', passive: 11, languages: 'los que sabía en vida', cr: '4',
    traits: [
      t('Visión etérea', 'Ve 60 pies dentro del Plano Etéreo cuando está en el Material, y al revés.'),
      INCORPOREAL
    ],
    actions: [
      melee('Toque marchitador', 5, [d('4d6+3', 'necrótico')]),
      t('Forma etérea', 'Entra en el Plano Etéreo desde el Material, o al revés. Se lo ve en el Material mientras está en la Frontera Etérea, y al revés, pero no puede afectar ni ser afectado por nada del otro plano.'),
      t('Rostro horripilante', 'Cada criatura que no sea muerta viviente, a 60 pies o menos que pueda ver al fantasma hace una salvación de Sabiduría CD 13 o queda asustada durante 1 minuto. Si falla por 5 o más, también envejece 1d4 × 10 años. Repite la salvación al final de cada uno de sus turnos. Si la supera o el efecto termina, queda inmune a este Rostro durante 24 horas. El envejecimiento se revierte con restablecimiento mayor dentro de las 24 horas.', { save: { ability: 'sab', dc: 13 } }),
      t('Posesión', 'Un humanoide a 5 pies o menos que el fantasma pueda ver hace una salvación de Carisma CD 13 o queda poseído: el fantasma desaparece y el objetivo queda incapacitado y bajo su control. El fantasma usa las estadísticas del objetivo salvo Inteligencia, Sabiduría, Carisma e inmunidades a estados. La posesión termina si el cuerpo llega a 0 puntos de golpe, si el fantasma la termina como acción adicional o si es expulsado.', { recharge: '6', save: { ability: 'car', dc: 13 } })
    ],
    description: 'El alma de alguien que murió con un asunto pendiente y no puede irse.',
    behavior: 'Repite su tragedia una y otra vez; ataca a quien interrumpe y se calma si lo ayudan a cerrar su historia.',
    habitat: ['urbano', 'mazmorra', 'pantano'], loot: 'El objeto que lo ata al mundo: una carta, un anillo, un retrato.'
  },
  banshee: {
    name: 'Banshee', size: 'Mediano', type: 'muerto viviente', alignment: 'caótico malvado',
    ac: 12, hp: 58, hpDice: '13d8', speed: { walk: 0, fly: 40, hover: true }, abilities: ab(1, 14, 10, 12, 11, 17),
    saves: { sab: 2, car: 5 }, resist: ['ácido', 'fuego', 'relámpago', 'trueno', BPS], immune: ['frío', 'necrótico', 'veneno'],
    conditionImmune: ['hechizado', 'agotamiento', 'asustado', 'agarrado', 'paralizado', 'petrificado', 'envenenado', 'derribado', 'apresado'],
    senses: 'visión en la oscuridad 60 pies', passive: 10, languages: 'común, élfico', cr: '4',
    traits: [
      t('Detectar vida', 'Percibe mágicamente a las criaturas vivas a 5 millas o menos. Sabe en qué dirección están, pero no dónde exactamente.'),
      INCORPOREAL
    ],
    actions: [
      melee('Toque corruptor', 4, [d('3d6+2', 'necrótico')]),
      t('Rostro horripilante', 'Cada criatura que no sea muerta viviente, a 60 pies o menos que pueda ver a la banshee hace una salvación de Sabiduría CD 13 o queda asustada durante 1 minuto. Repite la salvación al final de cada uno de sus turnos, con desventaja si la banshee está a la vista. Si la supera o el efecto termina, queda inmune a este Rostro durante 24 horas.', { save: { ability: 'sab', dc: 13 } }),
      t('Lamento', 'Suelta un lamento desgarrador, siempre que no esté bajo la luz del sol. No afecta a constructos ni muertos vivientes. Cada criatura a 30 pies o menos que la pueda oír hace una salvación de Constitución CD 13: si falla queda a 0 puntos de golpe; si la supera recibe 10 (3d6) de daño psíquico.', { uses: '1/día', save: { ability: 'con', dc: 13 }, damage: [d('3d6', 'psíquico')] })
    ],
    description: 'El espíritu de una elfa que en vida fue bella y cruel, condenada a llorar lo que perdió.',
    behavior: 'Odia a los vivos y su belleza; guarda el lamento para cuando el grupo está junto.',
    habitat: ['bosque', 'pantano', 'mazmorra'], loot: 'Un espejo de plata y joyas élficas por 3d6 × 10 po.'
  },
  ettin: {
    name: 'Ettin', size: 'Grande', type: 'gigante', alignment: 'caótico malvado',
    ac: 12, acNote: 'armadura natural', hp: 85, hpDice: '10d10+30', speed: { walk: 40 }, abilities: ab(21, 8, 17, 6, 10, 8),
    skills: { percepcion: 4 }, senses: 'visión en la oscuridad 60 pies', passive: 14, languages: 'gigante, orco', cr: '4',
    traits: [
      t('Dos cabezas', 'Tiene ventaja en las pruebas de Sabiduría (Percepción) y en las salvaciones contra quedar cegado, hechizado, ensordecido, asustado, aturdido o inconsciente.'),
      t('Despierto', 'Cuando una de sus cabezas duerme, la otra está despierta.')
    ],
    actions: [
      t('Ataque múltiple', 'Hace dos ataques: uno con el hacha de guerra y otro con el lucero del alba.'),
      melee('Hacha de guerra', 7, [d('2d8+5', 'cortante')]),
      melee('Lucero del alba', 7, [d('2d8+5', 'perforante')])
    ],
    description: 'Un gigante de dos cabezas que nunca se ponen de acuerdo en nada.',
    behavior: 'Las cabezas discuten hasta que algo se mueve; entonces atacan las dos a la vez.',
    habitat: ['colinas', 'montana', 'subterraneo'], loot: 'Un saco con 2d10 × 10 pp y huesos roídos.'
  },
  elementalTierra: {
    name: 'Elemental de tierra', size: 'Grande', type: 'elemental', alignment: 'neutral',
    ac: 17, acNote: 'armadura natural', hp: 126, hpDice: '12d10+60', speed: { walk: 30, burrow: 30 }, abilities: ab(20, 8, 20, 5, 10, 5),
    vulnerable: ['trueno'], resist: [BPS], immune: ['veneno'], conditionImmune: ['agotamiento', 'paralizado', 'petrificado', 'envenenado', 'inconsciente'],
    senses: 'visión en la oscuridad 60 pies, sentido de la vibración 60 pies', passive: 10, languages: 'terrano', cr: '5',
    traits: [
      t('Deslizarse en la tierra', 'Puede excavar a través de tierra y piedra no mágicas sin removerlas ni dejar túnel.'),
      t('Monstruo de asedio', 'Hace el doble de daño a objetos y estructuras.')
    ],
    actions: [t('Ataque múltiple', 'Hace dos ataques de golpe.'), melee('Golpe', 8, [d('2d8+5', 'contundente')], '', '10 pies')],
    description: 'Una mole de roca viva del Plano Elemental de la Tierra.',
    behavior: 'Emerge del suelo bajo los enemigos y vuelve a hundirse si lo rodean.',
    habitat: ['montana', 'subterraneo', 'planar'], loot: 'Geodas y gemas en bruto por 2d4 × 50 po.'
  },
  golemCarne: {
    name: 'Gólem de carne', size: 'Mediano', type: 'constructo', alignment: 'neutral',
    ac: 9, hp: 93, hpDice: '11d8+44', speed: { walk: 30 }, abilities: ab(19, 9, 18, 6, 10, 5),
    immune: ['relámpago', 'veneno', 'contundente, perforante y cortante de ataques no mágicos que no sean de adamantina'],
    conditionImmune: ['hechizado', 'agotamiento', 'asustado', 'paralizado', 'petrificado', 'envenenado'],
    senses: 'visión en la oscuridad 60 pies', passive: 10, languages: 'entiende los idiomas de su creador, pero no habla', cr: '5',
    traits: [
      t('Furia', 'Cuando empieza su turno con 40 puntos de golpe o menos, tira 1d6. Con un 6 entra en furia: ataca a la criatura más cercana que vea, o a un objeto si no hay ninguna. Dura hasta que lo destruyan o recupere todos sus puntos de golpe. Su creador puede calmarlo hablándole (Persuasión CD 15, a 60 pies o menos).'),
      t('Aversión al fuego', 'Si recibe daño de fuego, tiene desventaja en las tiradas de ataque y las pruebas de característica hasta el final de su próximo turno.'),
      t('Forma inmutable', 'Es inmune a cualquier conjuro o efecto que altere su forma.'),
      t('Absorber relámpagos', 'Cuando recibiría daño de relámpago, en cambio recupera esa cantidad de puntos de golpe.'),
      t('Resistencia a la magia', 'Tiene ventaja en las salvaciones contra conjuros y otros efectos mágicos.'),
      t('Armas mágicas', 'Sus ataques con armas son mágicos.')
    ],
    actions: [t('Ataque múltiple', 'Hace dos ataques de golpe.'), melee('Golpe', 7, [d('2d8+4', 'contundente')])],
    description: 'Partes de cadáveres cosidas y animadas con un rayo y un ritual prohibido.',
    behavior: 'Obedece a su creador sin pensar, hasta que el dolor lo vuelve loco.',
    habitat: ['urbano', 'mazmorra'], loot: 'Herramientas de cirujano y notas de alquimia por 100 po.'
  },
  hidra: {
    name: 'Hidra', size: 'Enorme', type: 'monstruosidad', alignment: 'sin alineamiento',
    ac: 15, acNote: 'armadura natural', hp: 172, hpDice: '15d12+75', speed: { walk: 30, swim: 30 }, abilities: ab(20, 12, 20, 2, 10, 7),
    skills: { percepcion: 6 }, senses: 'visión en la oscuridad 60 pies', passive: 16, languages: '—', cr: '8',
    traits: [
      t('Contener la respiración', 'Puede contener la respiración durante 1 hora.'),
      t('Varias cabezas', 'Tiene cinco cabezas. Si recibe 25 o más de daño en un solo turno, pierde una. Si se queda sin cabezas, muere. Al final de su turno le crecen dos cabezas por cada una perdida desde su último turno, salvo que haya recibido daño de fuego desde entonces. Recupera 10 puntos de golpe por cada cabeza nueva.'),
      t('Cabezas reactivas', 'Por cada cabeza que tenga además de la primera, recibe una reacción extra que solo puede usar en ataques de oportunidad.'),
      t('Despierta', 'Mientras duerme, al menos una de sus cabezas está despierta.')
    ],
    actions: [
      t('Ataque múltiple', 'Hace tantos ataques de mordisco como cabezas tenga.'),
      melee('Mordisco', 8, [d('1d10+5', 'perforante')], '', '10 pies')
    ],
    description: 'Una serpiente gigante de muchas cabezas que vuelven a crecer cuando las cortan.',
    behavior: 'Nunca se retira: cuantas más cabezas le cortan, más furiosa se pone. Solo el fuego la frena.',
    habitat: ['pantano', 'costa'], loot: 'Restos de víctimas en el fondo del pantano: 4d10 × 10 po en objetos.'
  },
  giganteEscarcha: {
    name: 'Gigante de escarcha', size: 'Enorme', type: 'gigante', alignment: 'neutral malvado',
    ac: 15, acNote: 'armadura de retazos', hp: 138, hpDice: '12d12+60', speed: { walk: 40 }, abilities: ab(23, 9, 21, 9, 10, 12),
    saves: { con: 8, sab: 3, car: 4 }, skills: { atletismo: 9, percepcion: 3 }, immune: ['frío'], passive: 13, languages: 'gigante', cr: '8',
    actions: [
      t('Ataque múltiple', 'Hace dos ataques con el hacha a dos manos.'),
      melee('Hacha a dos manos', 9, [d('3d12+6', 'cortante')], '', '10 pies'),
      ranged('Roca', 9, '60/240', [d('4d10+6', 'contundente')])
    ],
    description: 'Saqueadores de las tierras heladas que viven para la guerra y el botín.',
    behavior: 'Respeta solo la fuerza: desafía al más fuerte del grupo y desprecia a los magos.',
    habitat: ['artico', 'montana'], loot: 'Trofeos de batalla y 3d6 × 25 po en piezas de plata.'
  },
  giganteFuego: {
    name: 'Gigante de fuego', size: 'Enorme', type: 'gigante', alignment: 'legal malvado',
    ac: 18, acNote: 'armadura de placas', hp: 162, hpDice: '13d12+78', speed: { walk: 30 }, abilities: ab(25, 9, 23, 10, 14, 13),
    saves: { des: 3, con: 10, car: 5 }, skills: { atletismo: 11, percepcion: 6 }, immune: ['fuego'], passive: 16, languages: 'gigante', cr: '9',
    actions: [
      t('Ataque múltiple', 'Hace dos ataques con el espadón.'),
      melee('Espadón', 11, [d('6d6+7', 'cortante')], '', '10 pies'),
      ranged('Roca', 11, '60/240', [d('4d10+7', 'contundente')])
    ],
    description: 'Herreros y conquistadores disciplinados que viven en fortalezas dentro de volcanes.',
    behavior: 'Pelea en formación con sus esclavos al frente; toma prisioneros para que trabajen en la forja.',
    habitat: ['montana', 'subterraneo'], loot: 'Armas forjadas de calidad y 2d6 × 50 po.'
  },
  golemPiedra: {
    name: 'Gólem de piedra', size: 'Grande', type: 'constructo', alignment: 'sin alineamiento',
    ac: 17, acNote: 'armadura natural', hp: 178, hpDice: '17d10+85', speed: { walk: 30 }, abilities: ab(22, 9, 20, 3, 11, 1),
    immune: ['veneno', 'psíquico', 'contundente, perforante y cortante de ataques no mágicos que no sean de adamantina'],
    conditionImmune: ['hechizado', 'agotamiento', 'asustado', 'paralizado', 'petrificado', 'envenenado'],
    senses: 'visión en la oscuridad 120 pies', passive: 10, languages: 'entiende los idiomas de su creador, pero no habla', cr: '10',
    traits: [
      t('Forma inmutable', 'Es inmune a cualquier conjuro o efecto que altere su forma.'),
      t('Resistencia a la magia', 'Tiene ventaja en las salvaciones contra conjuros y otros efectos mágicos.'),
      t('Armas mágicas', 'Sus ataques con armas son mágicos.')
    ],
    actions: [
      t('Ataque múltiple', 'Hace dos ataques de golpe.'),
      melee('Golpe', 10, [d('3d8+6', 'contundente')]),
      t('Lentitud', 'Elige una o más criaturas que vea a 10 pies o menos. Cada una hace una salvación de Sabiduría CD 17 o, durante 1 minuto, no puede usar reacciones, su velocidad se reduce a la mitad, no puede hacer más de un ataque en su turno y solo puede usar una acción o una acción adicional, no las dos. Repite la salvación al final de cada uno de sus turnos.', { recharge: '5-6', save: { ability: 'sab', dc: 17 } })
    ],
    description: 'Una estatua enorme tallada y animada para custodiar un lugar sagrado.',
    behavior: 'Cumple su orden al pie de la letra: no persigue más allá de lo que custodia.',
    habitat: ['mazmorra', 'urbano'], loot: 'La runa de control de su pecho, que vale 500 po para un mago.'
  },
  vampiro: {
    name: 'Vampiro', size: 'Mediano', type: 'muerto viviente', subtype: 'cambiaformas', alignment: 'legal malvado',
    ac: 16, acNote: 'armadura natural', hp: 144, hpDice: '17d8+68', speed: { walk: 30 }, abilities: ab(18, 18, 18, 17, 15, 18),
    saves: { des: 9, sab: 7, car: 9 }, skills: { percepcion: 7, sigilo: 9 }, resist: ['necrótico', BPS],
    senses: 'visión en la oscuridad 120 pies', passive: 17, languages: 'los que sabía en vida', cr: '13',
    traits: [
      t('Cambiaformas', 'Si no está a la luz del sol ni en agua corriente, puede usar su acción para convertirse en un murciélago Diminuto, en una nube de niebla Mediana o volver a su forma real.'),
      t('Resistencia legendaria', 'Si falla una tirada de salvación, puede elegir superarla.', { uses: '3/día' }),
      t('Escape brumoso', 'Si llega a 0 puntos de golpe fuera de su lugar de descanso, se convierte en niebla y vuelve a su ataúd en 2 horas. Allí queda paralizado hasta recuperar 1 punto de golpe, 1 hora después.'),
      t('Regeneración', 'Recupera 20 puntos de golpe al comienzo de su turno si tiene al menos 1 y no está a la luz del sol ni en agua corriente. Si recibe daño radiante o de agua bendita, este rasgo no funciona al comienzo de su próximo turno.'),
      t('Trepar como araña', 'Puede trepar por superficies difíciles, incluso cabeza abajo por el techo, sin hacer pruebas.'),
      t('Debilidades del vampiro', 'No puede entrar a una vivienda sin invitación. Recibe 20 de daño de ácido si termina su turno en agua corriente. Una estaca de madera en el corazón lo paraliza mientras esté clavada si está incapacitado en su lugar de descanso. Recibe 20 de daño radiante si empieza su turno a la luz del sol, y ahí tiene desventaja en ataques y pruebas de característica.')
    ],
    actions: [
      t('Ataque múltiple', 'Solo en forma de vampiro. Hace dos ataques, solo uno de ellos con el mordisco.'),
      melee('Golpe sin armas', 9, [d('1d8+4', 'contundente')], 'En lugar de hacer daño, puede agarrar al objetivo (CD 18 para escapar).'),
      melee('Mordisco', 9, [d('1d6+4', 'perforante'), d('3d6', 'necrótico')], 'Solo contra una criatura dispuesta, agarrada, incapacitada o apresada por el vampiro. El máximo de puntos de golpe del objetivo baja tanto como el daño necrótico, y el vampiro recupera esa cantidad. Si un humanoide muere así y lo entierran, se levanta como engendro vampírico.'),
      t('Hechizar', 'Un humanoide que vea a 30 pies o menos hace una salvación de Sabiduría CD 17 o queda hechizado por el vampiro: lo considera un amigo de confianza. Dura 24 horas o hasta que el vampiro muera, cambie de plano o lo dañe.', { save: { ability: 'sab', dc: 17 } }),
      t('Hijos de la noche', 'Llama mágicamente a 2d4 enjambres de murciélagos o ratas, o a 3d6 lobos si está al aire libre. Llegan en 1d4 asaltos y obedecen al vampiro durante 1 hora.', { uses: '1/día' })
    ],
    legendary: {
      count: 3,
      intro: 'Puede hacer 3 acciones legendarias, elegidas de las opciones de abajo. Solo puede usar una a la vez y solo al final del turno de otra criatura. Recupera las acciones legendarias gastadas al comienzo de su turno.',
      actions: [
        t('Moverse', 'Se mueve hasta su velocidad sin provocar ataques de oportunidad.', { cost: 1 }),
        t('Golpe sin armas', 'Hace un ataque de golpe sin armas.', { cost: 1 }),
        t('Mordisco', 'Hace un ataque de mordisco.', { cost: 2 })
      ]
    },
    description: 'Un noble no muerto que se alimenta de sangre y gobierna desde las sombras.',
    behavior: 'Prefiere hechizar y dividir al grupo antes que pelear; huye como niebla si la noche le juega en contra.',
    habitat: ['urbano', 'mazmorra'], loot: 'La riqueza de toda una vida: 6d6 × 100 po en arte y joyas, y algún objeto mágico.'
  },
  lich: {
    name: 'Liche', size: 'Mediano', type: 'muerto viviente', alignment: 'cualquiera malvado',
    ac: 17, acNote: 'armadura natural', hp: 135, hpDice: '18d8+54', speed: { walk: 30 }, abilities: ab(11, 16, 16, 20, 14, 16),
    saves: { con: 10, int: 12, sab: 9 }, skills: { arcanos: 18, historia: 12, perspicacia: 9, percepcion: 9 },
    resist: ['frío', 'relámpago', 'necrótico'], immune: ['veneno', BPS], conditionImmune: ['hechizado', 'agotamiento', 'asustado', 'paralizado', 'envenenado'],
    senses: 'visión verdadera 120 pies', passive: 19, languages: 'común y hasta cinco idiomas más', cr: '21',
    traits: [
      t('Resistencia legendaria', 'Si falla una tirada de salvación, puede elegir superarla.', { uses: '3/día' }),
      t('Rejuvenecer', 'Si tiene filacteria, al ser destruido obtiene un cuerpo nuevo en 1d10 días, con todos sus puntos de golpe, que aparece a 5 pies o menos de la filacteria.'),
      t('Lanzamiento de conjuros', 'Es lanzador de nivel 18. Su característica es Inteligencia (CD de salvación 20, +12 al ataque con conjuros). Trucos (a voluntad): mano de mago, prestidigitación, rayo de escarcha. Nivel 1 (4 espacios): detectar magia, proyectil mágico, escudo, onda atronadora. Nivel 2 (3 espacios): detectar pensamientos, invisibilidad, flecha ácida de Melf, imagen especular. Nivel 3 (3 espacios): animar a los muertos, contrahechizo, disipar magia, bola de fuego. Nivel 4 (3 espacios): plaga, puerta dimensional. Nivel 5 (3 espacios): nube aniquiladora, escudriñar. Nivel 6 (1 espacio): desintegrar, globo de invulnerabilidad. Nivel 7 (1 espacio): dedo de la muerte, desplazamiento entre planos. Nivel 8 (1 espacio): dominar monstruo, palabra de poder aturdir. Nivel 9 (1 espacio): palabra de poder matar.'),
      t('Resistencia a expulsar', 'Tiene ventaja en las salvaciones contra efectos que expulsan muertos vivientes.')
    ],
    actions: [
      melee('Toque paralizante', 12, [d('3d6', 'frío')], 'El objetivo hace una salvación de Constitución CD 18 o queda paralizado durante 1 minuto. Repite la salvación al final de cada uno de sus turnos.')
    ],
    legendary: {
      count: 3,
      intro: 'Puede hacer 3 acciones legendarias, elegidas de las opciones de abajo. Solo puede usar una a la vez y solo al final del turno de otra criatura. Recupera las acciones legendarias gastadas al comienzo de su turno.',
      actions: [
        t('Truco', 'Lanza un truco.', { cost: 1 }),
        t('Toque paralizante', 'Usa su Toque paralizante.', { cost: 2 }),
        t('Mirada aterradora', 'Fija la mirada en una criatura que vea a 10 pies o menos. El objetivo hace una salvación de Sabiduría CD 18 contra esta magia o queda asustado durante 1 minuto. Repite la salvación al final de cada uno de sus turnos. Si la supera o el efecto termina, queda inmune a la mirada del liche durante 24 horas.', { cost: 2, save: { ability: 'sab', dc: 18 } }),
        t('Perturbar la vida', 'Cada criatura que no sea muerta viviente, a 20 pies o menos hace una salvación de Constitución CD 18 contra esta magia: recibe 21 (6d6) de daño necrótico si falla, o la mitad si la supera.', { cost: 3, save: { ability: 'con', dc: 18, half: true }, damage: [d('6d6', 'necrótico')] })
      ]
    },
    description: 'Un hechicero que cambió su alma por la inmortalidad y la guarda en una filacteria.',
    behavior: 'Planea durante siglos: nunca pelea sin preparar el terreno, y si pierde, vuelve.',
    habitat: ['mazmorra', 'planar'], loot: 'Biblioteca arcana, varios objetos mágicos poderosos y el lugar donde esconde la filacteria.'
  }
};

const CRIPTA_CREATURES = {
  thir: {
    ...SRD_CREATURES.engendroVampirico,
    name: 'Thir',
    actions: [
      ...SRD_CREATURES.engendroVampirico.actions,
      t('Hijos de la noche', 'Dos ratas gigantes salen de las paredes y se suman al combate en el turno de Thir.', { uses: '1/combate' })
    ],
    description: 'Un engendro vampírico que perdió a su amo y se quedó con su escondite bajo La Cripta.',
    behavior: 'Llama a sus ratas apenas lo rodean y se alimenta del que quede aislado.',
    habitat: ['mazmorra', 'urbano'], loot: 'El anillo de su antiguo amo (50 po) y 2d10 po.'
  },
  ecoSombrio: {
    name: 'Eco sombrío', size: 'Mediano', type: 'aberración', alignment: 'caótico malvado',
    ac: 12, hp: 11, hpDice: '2d8+2', speed: { walk: 0, fly: 30, hover: true }, abilities: ab(8, 14, 12, 6, 10, 8),
    vulnerable: ['radiante'], resist: ['necrótico', BPS], senses: 'visión en la oscuridad 60 pies', passive: 10, languages: '—', cr: '1/2',
    actions: [melee('Toque', 4, [d('1d8+2', 'necrótico')])],
    description: 'Un jirón de la Sombra que se desprende cuando alguien muere con miedo en las ruinas de La Cripta.',
    behavior: 'Imita la voz de quien murió para atraer a los vivos y los toca hasta enfriarlos.',
    habitat: ['mazmorra', 'subterraneo'], loot: '—'
  },
  fragmentoSombra: {
    name: 'Fragmento de Sombra', size: 'Mediano', type: 'aberración', alignment: 'caótico malvado',
    ac: 15, hp: 90, hpDice: '12d8+36', speed: { walk: 30, fly: 30 }, abilities: ab(10, 18, 16, 12, 14, 16),
    saves: { des: 7, sab: 5 }, vulnerable: ['radiante'], resist: ['necrótico', BPS], senses: 'visión en la oscuridad 120 pies', passive: 12, languages: 'entiende el común', cr: '6',
    actions: [
      t('Ataque múltiple', 'Hace dos ataques de toque gélido.'),
      melee('Toque gélido', 7, [d('2d6+3', 'necrótico')]),
      t('Grito disonante', 'Cada criatura a 15 pies o menos hace una salvación de Constitución CD 14: recibe 13 (3d8) de daño psíquico si falla, o la mitad si la supera.', { recharge: '5-6', save: { ability: 'con', dc: 14, half: true }, damage: [d('3d8', 'psíquico')] })
    ],
    description: 'Un pedazo consciente de la Sombra que se esconde bajo La Cripta.',
    behavior: 'Busca a los lanzadores de conjuros y grita cuando lo rodean.',
    habitat: ['mazmorra', 'planar'], loot: 'Un cristal oscuro que late (vale 100 po para un coleccionista).'
  },
  centinelaRunico: {
    name: 'Centinela rúnico', size: 'Grande', type: 'constructo', alignment: 'sin alineamiento',
    ac: 18, acNote: 'armadura natural', hp: 90, hpDice: '12d10+24', speed: { walk: 30, fly: 30 }, abilities: ab(18, 13, 16, 10, 10, 10),
    immune: ['veneno', 'fuerza'], conditionImmune: ['asustado', 'paralizado', 'envenenado'], senses: 'visión en la oscuridad 60 pies', passive: 10, languages: 'entiende las órdenes de su creador', cr: '5',
    actions: [
      t('Ataque múltiple', 'Hace dos ataques con la espada larga.'),
      melee('Espada larga', 7, [d('1d8+4', 'cortante'), d('1d6', 'fuerza')]),
      t('Descarga rúnica', 'Las runas estallan. Cada criatura a 10 pies o menos hace una salvación de Destreza CD 15: recibe 22 (5d8) de daño de fuerza si falla, o la mitad si la supera.', { recharge: '5-6', save: { ability: 'des', dc: 15, half: true }, damage: [d('5d8', 'fuerza')] })
    ],
    description: 'Un guardián de piedra y runas que custodia las bóvedas antiguas de La Cripta.',
    behavior: 'No sale de su bóveda; descarga las runas cuando lo rodean más de dos.',
    habitat: ['mazmorra'], loot: 'Runas talladas (3 × 50 po).'
  },
  obispoCeniza: {
    name: 'El Obispo de Ceniza', size: 'Mediano', type: 'humanoide', alignment: 'legal malvado',
    ac: 16, acNote: 'vestiduras rituales y escudo', hp: 100, hpDice: '13d8+42', speed: { walk: 30 }, abilities: ab(18, 12, 16, 12, 16, 16),
    saves: { con: 6, sab: 6 }, immune: ['fuego'], senses: '—', passive: 13, languages: 'común, ígneo', cr: '8',
    actions: [
      t('Ataque múltiple', 'Hace dos ataques: uno con la maza de brasas y otro con la llama purificadora.'),
      melee('Maza de brasas', 7, [d('1d8+4', 'contundente'), d('1d6', 'fuego')]),
      { name: 'Llama purificadora', attack: { kind: 'spell', bonus: 7, reach: '60 pies', target: 'un objetivo' }, damage: [d('2d8', 'fuego')], text: '' },
      t('Explosión de ceniza', 'Cada criatura a 10 pies o menos hace una salvación de Constitución CD 15: recibe 27 (6d8) de daño de fuego si falla, o la mitad si la supera.', { recharge: '5-6', save: { ability: 'con', dc: 15, half: true }, damage: [d('6d8', 'fuego')] })
    ],
    description: 'Líder de un culto que quiere purificar La Cripta con fuego.',
    behavior: 'Predica mientras pelea, se rodea de sectarios y nunca se rinde.',
    habitat: ['mazmorra', 'urbano'], loot: 'Báculo de ceniza, sello del culto y 6d10 po.'
  }
};

Object.assign(SRD_CREATURES, require('./srd-dragons-fiends'));

module.exports = { SRD_CREATURES, CRIPTA_CREATURES, META: { srd: SRD, cripta: OWN } };
