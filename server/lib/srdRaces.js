// Razas del SRD 5.1 (Wizards of the Coast LLC, CC-BY-4.0). Traducción y resumen de La Cripta.
// Cada raza: reglas informativas + rasgos (act: P pasivo, A acción, D adicional, R reacción) + conjuros añadidos.
'use strict';

const P = 'PASIVO', A = 'ACCION', D = 'ADICIONAL', R = 'REACCION';
const t = (name, description, extra = {}) => ({ name, description, activation: P, ...extra });

const RACES = [
  { name: 'Enano', icon: 'kier-heyl/dwarf-helmet', rules: { abilities: 'CON +2', speed: 25, size: 'Mediano', darkvision: 60, languages: 'Común, Enano', proficiencies: 'hacha de mano, hacha de batalla, martillo ligero, martillo de guerra; una herramienta de artesano (herrero, cervecero o albañil)' },
    description: 'Robustos y tenaces, de larga vida y gran apego a su clan y a la piedra.',
    traits: [
      t('Visión en la oscuridad', 'Ves en la penumbra a 60 pies como si fuera luz brillante, y en la oscuridad como si fuera penumbra. No distingues colores en la oscuridad.'),
      t('Resistencia enana', 'Ventaja en las salvaciones contra veneno y resistencia al daño de veneno.'),
      t('Entrenamiento de combate enano', 'Eres competente con hachas de mano, hachas de batalla, martillos ligeros y martillos de guerra.'),
      t('Competencia con herramientas', 'Eres competente con una herramienta de artesano a elección: herrero, cervecero o albañil.'),
      t('Afinidad con la piedra', 'En pruebas de Inteligencia (Historia) sobre el origen de un trabajo en piedra, eres competente y sumas el doble de tu bono de competencia.'),
      t('Velocidad', 'Tu velocidad base es de 25 pies y no se reduce por llevar armadura pesada.')],
    sub: [{ name: 'Enano de las colinas', icon: 'kier-heyl/dwarf-king', rules: { abilities: 'SAB +1' }, description: 'Agudos y perspicaces, de intuición y resistencia notables.',
      traits: [t('Dureza enana', 'Tu máximo de puntos de golpe aumenta en 1, y vuelve a aumentar en 1 cada vez que subes de nivel.')] }] },

  { name: 'Elfo', icon: 'delapouite/elf-ear', rules: { abilities: 'DES +2', speed: 30, size: 'Mediano', darkvision: 60, languages: 'Común, Élfico', proficiencies: 'Percepción' },
    description: 'Gráciles y longevos, de sentidos agudos y afinidad con la magia.',
    traits: [
      t('Visión en la oscuridad', 'Ves en la penumbra a 60 pies como si fuera luz brillante, y en la oscuridad como si fuera penumbra. No distingues colores en la oscuridad.'),
      t('Sentidos agudos', 'Eres competente en la habilidad Percepción.'),
      t('Ascendencia feérica', 'Ventaja en las salvaciones contra ser hechizado, y no pueden dormirte con magia.'),
      t('Trance', 'Los elfos no duermen: meditan de forma semiconsciente 4 horas al día y obtienen lo mismo que otros con 8 horas de sueño.')],
    sub: [{ name: 'Alto elfo', icon: 'delapouite/magic-hat', rules: { abilities: 'INT +1', languages: 'un idioma adicional a elección', proficiencies: 'espada larga, espada corta, arco corto, arco largo' }, description: 'Mente aguda y dominio básico de la magia.',
      traits: [t('Entrenamiento con armas élficas', 'Eres competente con espadas largas, espadas cortas, arcos cortos y arcos largos.'), t('Truco', 'Conoces un truco de la lista de conjuros del mago. Inteligencia es tu característica para lanzarlo.'), t('Idioma adicional', 'Hablas, lees y escribes un idioma adicional a tu elección.')] }] },

  { name: 'Mediano', icon: 'lorc/sprint', rules: { abilities: 'DES +2', speed: 25, size: 'Pequeño', languages: 'Común, Mediano' },
    description: 'Pequeños, afortunados y valientes, amantes del hogar y la buena mesa.',
    traits: [
      t('Suerte', 'Cuando sacas un 1 natural en una tirada de ataque, prueba de característica o salvación, puedes volver a tirar el dado y debes usar el nuevo resultado.'),
      t('Valiente', 'Ventaja en las salvaciones contra quedar asustado.'),
      t('Agilidad mediana', 'Puedes moverte a través del espacio de cualquier criatura de un tamaño mayor al tuyo.')],
    sub: [{ name: 'Mediano piesligeros', icon: 'lorc/boots', rules: { abilities: 'CAR +1' }, description: 'Sigilosos, pasan fácilmente desapercibidos.',
      traits: [t('Sigilo natural', 'Puedes intentar esconderte incluso cuando solo te oculta una criatura de al menos un tamaño mayor al tuyo.')] }] },

  { name: 'Humano', icon: 'delapouite/person', rules: { abilities: '+1 a todas las características', speed: 30, size: 'Mediano', languages: 'Común y un idioma adicional a elección' },
    description: 'La más joven y versátil de las razas, capaz de adaptarse a todo.',
    traits: [t('Versatilidad', 'Todas tus puntuaciones de característica aumentan en 1.'), t('Idioma adicional', 'Hablas, lees y escribes Común y un idioma adicional a tu elección.')] },

  { name: 'Dracónido', icon: 'delapouite/dragon-shield', rules: { abilities: 'FUE +2, CAR +1', speed: 30, size: 'Mediano', languages: 'Común, Dracónico' },
    description: 'Descendientes de dragones, de aliento destructor y orgullo de linaje.',
    traits: [
      t('Ascendencia dracónica', 'Eliges un tipo de dragón (negro, azul, latón, bronce, cobre, oro, verde, rojo, plata o blanco). Determina el tipo de daño y la forma de tu aliento, y tu resistencia.'),
      t('Arma de aliento', 'Exhalas energía destructiva (línea o cono según tu ascendencia). Salvación de Destreza o Constitución con CD 8 + tu modificador de Constitución + tu bono de competencia. Daño 2d6 a nivel 1, 3d6 a nivel 6, 4d6 a nivel 11 y 5d6 a nivel 16 (la mitad si supera la salvación). Una vez usada, necesitas un descanso corto o largo.',
        { activation: A, uses: 1, recovery: 'corto', roll: '2d6', level: 1 }),
      t('Resistencia al daño', 'Tienes resistencia al tipo de daño de tu ascendencia dracónica.')] },

  { name: 'Gnomo', icon: 'lorc/crystal-wand', rules: { abilities: 'INT +2', speed: 25, size: 'Pequeño', darkvision: 60, languages: 'Común, Gnómico' },
    description: 'Curiosos e ingeniosos, llenos de energía y de entusiasmo por la vida.',
    traits: [
      t('Visión en la oscuridad', 'Ves en la penumbra a 60 pies como si fuera luz brillante, y en la oscuridad como si fuera penumbra. No distingues colores en la oscuridad.'),
      t('Astucia gnoma', 'Ventaja en las salvaciones de Inteligencia, Sabiduría y Carisma contra la magia.')],
    sub: [{ name: 'Gnomo de las rocas', icon: 'lorc/swap-bag', rules: { abilities: 'CON +1', proficiencies: 'herramientas de hojalatero' }, description: 'Inventores natos de ingenios y artefactos.',
      traits: [
        t('Saber de artificiero', 'En pruebas de Inteligencia (Historia) sobre objetos mágicos, dispositivos alquímicos o ingenios tecnológicos, sumas el doble de tu bono de competencia.'),
        t('Hojalatero', 'Eres competente con las herramientas de hojalatero. Con ellas puedes pasar 1 hora y 10 po de material para construir un ingenio diminuto (CA 5, 1 PG) que dura 24 horas: un juguete mecánico, un encendedor o una caja de música.')] }] },

  { name: 'Semielfo', icon: 'delapouite/elf-ear', rules: { abilities: 'CAR +2 y +1 a otras dos características', speed: 30, size: 'Mediano', darkvision: 60, languages: 'Común, Élfico y un idioma adicional' },
    description: 'Entre dos mundos: la curiosidad humana y la gracia élfica.',
    traits: [
      t('Visión en la oscuridad', 'Ves en la penumbra a 60 pies como si fuera luz brillante, y en la oscuridad como si fuera penumbra. No distingues colores en la oscuridad.'),
      t('Ascendencia feérica', 'Ventaja en las salvaciones contra ser hechizado, y no pueden dormirte con magia.'),
      t('Versatilidad en habilidades', 'Eres competente en dos habilidades a tu elección.')] },

  { name: 'Semiorco', icon: 'delapouite/orc-head', rules: { abilities: 'FUE +2, CON +1', speed: 30, size: 'Mediano', darkvision: 60, languages: 'Común, Orco', proficiencies: 'Intimidación' },
    description: 'Fuertes y feroces, aguantan donde otros caen.',
    traits: [
      t('Visión en la oscuridad', 'Ves en la penumbra a 60 pies como si fuera luz brillante, y en la oscuridad como si fuera penumbra. No distingues colores en la oscuridad.'),
      t('Amenazador', 'Eres competente en la habilidad Intimidación.'),
      t('Aguante incansable', 'Cuando te reducen a 0 puntos de golpe pero no mueres en el acto, quedas en 1 punto de golpe. Una vez usado, necesitas un descanso largo.', { activation: R, uses: 1, recovery: 'largo', level: 1 }),
      t('Ataques salvajes', 'Cuando obtienes un golpe crítico con un ataque cuerpo a cuerpo con arma, tiras uno de los dados de daño del arma una vez más y lo sumas al daño extra del crítico.')] },

  { name: 'Tiefling', icon: 'lorc/daemon-skull', rules: { abilities: 'CAR +2, INT +1', speed: 30, size: 'Mediano', darkvision: 60, languages: 'Común, Infernal', resistances: 'fuego' },
    description: 'Marcados por un antiguo pacto infernal, desconfiados pero resueltos.',
    traits: [
      t('Visión en la oscuridad', 'Ves en la penumbra a 60 pies como si fuera luz brillante, y en la oscuridad como si fuera penumbra. No distingues colores en la oscuridad.'),
      t('Resistencia infernal', 'Tienes resistencia al daño de fuego.'),
      t('Legado infernal', 'Conoces el truco taumaturgia. Con el nivel 3 puedes lanzar réplica infernal como conjuro de nivel 2 una vez por descanso largo, y con el nivel 5 puedes lanzar oscuridad una vez por descanso largo. Carisma es tu característica para estos conjuros.')],
    spells: [{ id: 'thaumaturgy', from: 1 }, { id: 'hellish-rebuke', from: 3, uses: 1, recovery: 'largo' }, { id: 'darkness', from: 5, uses: 1, recovery: 'largo' }] }
];

module.exports = { RACES };
