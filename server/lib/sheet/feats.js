// Dotes de La Cripta. Módulo compartido: backend (require) y navegador (window.CriptaFeats).
// La copia de js/character/sheet/ se genera con `node server/scripts/sync-sheet.js`.
//
// Los resúmenes están escritos con palabras propias: son una guía rápida, el texto completo está en cada libro.
// Las dotes de libros de terceros figuran solo con su nombre; su descripción la carga un admin.
// Solo se aplica solo el +1 / +2 a las características; el resto de cada dote se juega en la mesa.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CriptaFeats = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ALL = ['FUE', 'DES', 'CON', 'INT', 'SAB', 'CAR'];
  /** [id, nombre, libro, requisito, resumen, características a elegir para el +1] */
  const RAW = [
    ['asi', 'Mejora de característica', 'srd51', '', 'En lugar de una dote: +2 a una característica o +1 a dos (máximo 20).', ALL],

    // Manual del jugador
    ['actor', 'Actor', 'phb', '', '+1 Carisma. Ventaja para hacerte pasar por otro y podés imitar voces.', ['CAR']],
    ['alerta', 'Alerta', 'phb', '', '+5 a la iniciativa, no te sorprenden estando consciente y los atacantes ocultos no ganan ventaja.'],
    ['atleta', 'Atleta', 'phb', '', '+1 Fuerza o Destreza. Te levantás gastando poco movimiento y trepás y saltás mejor.', ['FUE', 'DES']],
    ['acometedor', 'Acometedor', 'phb', '', 'Después de correr podés atacar o empujar como acción adicional, con daño o empuje extra.'],
    ['ballestas', 'Experto en ballestas', 'phb', '', 'Ignorás la recarga, disparás sin desventaja a quemarropa y podés sumar un disparo de ballesta de mano.'],
    ['duelista-defensivo', 'Duelista defensivo', 'phb', 'Destreza 13', 'Con un arma sutil, usás tu reacción para sumar tu competencia a la CA contra un golpe.'],
    ['dos-armas', 'Combatiente con dos armas', 'phb', '', '+1 CA con un arma en cada mano y podés combatir así con armas que no sean ligeras.'],
    ['mazmorras', 'Explorador de mazmorras', 'phb', '', 'Mejor para encontrar puertas secretas y trampas, y para resistirlas.'],
    ['duradero', 'Duradero', 'phb', '', '+1 Constitución. Tus dados de golpe curan un mínimo más alto.', ['CON']],
    ['adepto-elemental', 'Adepto elemental', 'phb', 'Lanzar conjuros', 'Elegís un tipo de energía: tus conjuros ignoran la resistencia y los 1 de daño cuentan como 2.'],
    ['apresador', 'Apresador', 'srd51', 'Fuerza 13', 'Ventaja al atacar a quien tenés agarrado y podés intentar inmovilizarlo.'],
    ['gran-arma', 'Maestro en armas pesadas', 'phb', '', 'Ataque extra tras un crítico o al derribar; podés restar 5 al ataque para sumar 10 de daño.'],
    ['sanador', 'Sanador', 'phb', '', 'Con un kit de sanador estabilizás y levantás, y curás puntos de golpe una vez por descanso a cada criatura.'],
    ['armadura-pesada', 'Competencia con armadura pesada', 'phb', 'Competencia con armadura media', '+1 Fuerza y competencia con armadura pesada.', ['FUE']],
    ['maestro-pesada', 'Maestro en armadura pesada', 'phb', 'Competencia con armadura pesada', '+1 Fuerza. La armadura pesada reduce el daño de armas no mágicas.', ['FUE']],
    ['lider', 'Líder inspirador', 'phb', 'Carisma 13', 'Un discurso da puntos de golpe temporales a hasta seis aliados.'],
    ['mente-aguda', 'Mente aguda', 'phb', '', '+1 Inteligencia. Siempre sabés el norte y la hora, y recordás con detalle el último mes.', ['INT']],
    ['armadura-ligera', 'Competencia con armadura ligera', 'phb', '', '+1 Fuerza o Destreza y competencia con armadura ligera.', ['FUE', 'DES']],
    ['linguista', 'Lingüista', 'phb', '', '+1 Inteligencia, tres idiomas y podés crear cifrados escritos.', ['INT']],
    ['afortunado', 'Afortunado', 'phb', '', 'Tres puntos de suerte por descanso largo para repetir tiradas propias o ataques en tu contra.'],
    ['matamagos', 'Matamagos', 'phb', '', 'Presionás a los lanzadores cercanos: los atacás cuando conjuran y les cuesta concentrarse.'],
    ['iniciado-magia', 'Iniciado en la magia', 'phb', '', 'Dos trucos y un conjuro de nivel 1 de una clase lanzadora.'],
    ['adepto-marcial', 'Adepto marcial', 'phb', '', 'Dos maniobras de maestro de batalla y un dado de superioridad.'],
    ['maestro-media', 'Maestro en armadura media', 'phb', 'Competencia con armadura media', 'Sin desventaja en sigilo y hasta +3 de Destreza a la CA.'],
    ['movil', 'Móvil', 'phb', '', '+10 pies de velocidad; te retirás sin provocar ataques de quien atacaste.'],
    ['armadura-media', 'Competencia con armadura media', 'phb', 'Competencia con armadura ligera', '+1 Fuerza o Destreza, y competencia con armadura media y escudos.', ['FUE', 'DES']],
    ['montado', 'Combatiente montado', 'phb', '', 'Ventaja contra enemigos más chicos que tu montura y la protegés de ataques y efectos.'],
    ['observador', 'Observador', 'phb', '', '+1 Inteligencia o Sabiduría, leés labios y sumás a tu percepción e investigación pasivas.', ['INT', 'SAB']],
    ['asta', 'Maestro en armas de asta', 'phb', '', 'Golpe extra con la otra punta y ataque de oportunidad cuando entran en tu alcance.'],
    ['resiliente', 'Resiliente', 'phb', '', '+1 a una característica y competencia en sus tiradas de salvación.', ALL],
    ['ritual', 'Lanzador de rituales', 'phb', 'Inteligencia o Sabiduría 13', 'Un libro de rituales que podés lanzar y ampliar.'],
    ['atacante-salvaje', 'Atacante salvaje', 'phb', '', 'Una vez por turno repetís el daño de un arma cuerpo a cuerpo y elegís el mejor.'],
    ['centinela', 'Centinela', 'phb', '', 'Tus ataques de oportunidad frenan al enemigo y respondés si atacan a un aliado a tu lado.'],
    ['tirador', 'Tirador de primera', 'phb', '', 'Ignorás cobertura y desventaja por distancia; podés restar 5 al ataque para sumar 10 de daño.'],
    ['escudos', 'Maestro en escudos', 'phb', '', 'Empujás con el escudo y te protege mejor de efectos de área.'],
    ['habilidoso', 'Habilidoso', 'phb', '', 'Competencia en tres habilidades o herramientas.'],
    ['acechador', 'Acechador', 'phb', 'Destreza 13', 'Te escondés con cobertura ligera y fallar un disparo no revela dónde estás.'],
    ['francotirador-conjuros', 'Francotirador de conjuros', 'phb', 'Lanzar conjuros', 'Duplicás el alcance de ataques de conjuro, ignorás cobertura y aprendés un truco de ataque.'],
    ['taberna', 'Matón de taberna', 'phb', '', '+1 Fuerza o Constitución, mejores golpes desarmados y con objetos improvisados, y agarre rápido.', ['FUE', 'CON']],
    ['duro', 'Duro', 'phb', '', '+2 puntos de golpe máximos por cada nivel.'],
    ['conjurador-guerra', 'Conjurador de guerra', 'phb', 'Lanzar conjuros', 'Ventaja para mantener la concentración, conjurás con las manos ocupadas y como ataque de oportunidad.'],
    ['maestro-armas', 'Maestro de armas', 'phb', '', '+1 Fuerza o Destreza y competencia con cuatro armas.', ['FUE', 'DES']],

    // Guía de Xanathar (dotes raciales)
    ['suerte-generosa', 'Suerte generosa', 'xanathar', 'Mediano', 'Podés compartir tu suerte de mediano con un aliado cercano.'],
    ['miedo-draconico', 'Miedo dracónico', 'xanathar', 'Dracónido', '+1 Fuerza, Constitución o Carisma; tu aliento puede cambiarse por un rugido que asusta.', ['FUE', 'CON', 'CAR']],
    ['piel-draconica', 'Piel de dragón', 'xanathar', 'Dracónido', '+1 Fuerza, Constitución o Carisma, más CA sin armadura y garras.', ['FUE', 'CON', 'CAR']],
    ['alta-magia-drow', 'Alta magia drow', 'xanathar', 'Drow', 'Sumás detectar magia, levitar y disipar magia.'],
    ['fortaleza-enana', 'Fortaleza enana', 'xanathar', 'Enano', '+1 Constitución; al esquivar podés gastar un dado de golpe para curarte.', ['CON']],
    ['precision-elfica', 'Precisión élfica', 'xanathar', 'Elfo o semielfo', '+1 Destreza, Inteligencia, Sabiduría o Carisma; con ventaja podés repetir uno de los dados.', ['DES', 'INT', 'SAB', 'CAR']],
    ['desvanecerse', 'Desvanecerse', 'xanathar', 'Gnomo', '+1 Destreza o Inteligencia; al recibir daño podés volverte invisible un momento.', ['DES', 'INT']],
    ['teleport-feerico', 'Teletransporte feérico', 'xanathar', 'Alto elfo', '+1 Inteligencia o Carisma, idioma silvano y paso brumoso.', ['INT', 'CAR']],
    ['flamas-flegetos', 'Llamas de Flegetos', 'xanathar', 'Tiefling', '+1 Inteligencia o Carisma; tu fuego daña más y te envuelve en llamas.', ['INT', 'CAR']],
    ['constitucion-infernal', 'Constitución infernal', 'xanathar', 'Tiefling', '+1 Constitución, resistencia a frío y veneno, y ventaja contra envenenamiento.', ['CON']],
    ['furia-orca', 'Furia orca', 'xanathar', 'Semiorco', '+1 Fuerza o Constitución, daño extra una vez por descanso y contraataque al resistir la muerte.', ['FUE', 'CON']],
    ['prodigio', 'Prodigio', 'xanathar', 'Humano, semielfo o semiorco', 'Una habilidad, una herramienta, un idioma y pericia en una habilidad.'],
    ['segunda-oportunidad', 'Segunda oportunidad', 'xanathar', 'Mediano', '+1 Destreza, Constitución o Carisma; obligás a un atacante a repetir su tirada.', ['DES', 'CON', 'CAR']],
    ['agilidad-rechoncha', 'Agilidad rechoncha', 'xanathar', 'Enano o raza pequeña', '+1 Fuerza o Destreza, más velocidad y mejor en acrobacias o atletismo.', ['FUE', 'DES']],
    ['magia-elfo-bosque', 'Magia de elfo del bosque', 'xanathar', 'Elfo de los bosques', 'Un truco de druida, zancada prodigiosa y pasar sin rastro.'],

    // Caldero de Tasha
    ['iniciado-artifice', 'Iniciado artífice', 'tasha', '', 'Un truco y un conjuro de nivel 1 de artífice, y una herramienta de artesano.'],
    ['chef', 'Chef', 'tasha', '', '+1 Constitución o Sabiduría; cocinás comida que cura y da vida temporal.', ['CON', 'SAB']],
    ['triturador', 'Triturador', 'tasha', '', '+1 Fuerza o Constitución; tu daño contundente mueve enemigos y los críticos los exponen.', ['FUE', 'CON']],
    ['adepto-sobrenatural', 'Adepto sobrenatural', 'tasha', 'Lanzar conjuros o Pacto', 'Aprendés una invocación de brujo.'],
    ['tocado-feerico', 'Tocado por las hadas', 'tasha', '', '+1 Inteligencia, Sabiduría o Carisma, paso brumoso y un conjuro de adivinación o encantamiento.', ['INT', 'SAB', 'CAR']],
    ['iniciado-combate', 'Iniciado en el combate', 'tasha', 'Competencia con un arma marcial', 'Aprendés un estilo de combate de guerrero.'],
    ['pistolero', 'Pistolero', 'tasha', '', '+1 Destreza, competencia con armas de fuego y disparás a quemarropa.', ['DES']],
    ['adepto-metamagia', 'Adepto en metamagia', 'tasha', 'Lanzar conjuros', 'Dos opciones de metamagia y dos puntos de hechicería.'],
    ['perforador', 'Perforador', 'tasha', '', '+1 Fuerza o Destreza; repetís un dado de daño perforante y pega más en crítico.', ['FUE', 'DES']],
    ['envenenador', 'Envenenador', 'tasha', '', 'Tu veneno ignora resistencias y preparás dosis para tus armas.'],
    ['tocado-sombra', 'Tocado por las sombras', 'tasha', '', '+1 Inteligencia, Sabiduría o Carisma, invisibilidad y un conjuro de ilusión o nigromancia.', ['INT', 'SAB', 'CAR']],
    ['experto-habilidad', 'Experto en habilidades', 'tasha', '', '+1 a una característica, una competencia y pericia en una habilidad.', ALL],
    ['cercenador', 'Cercenador', 'tasha', '', '+1 Fuerza o Destreza; tu daño cortante frena al objetivo y el crítico lo debilita.', ['FUE', 'DES']],
    ['telequinetico', 'Telequinético', 'tasha', '', '+1 Inteligencia, Sabiduría o Carisma; mano de mago invisible y empujón mental.', ['INT', 'SAB', 'CAR']],
    ['telepatico', 'Telepático', 'tasha', '', '+1 Inteligencia, Sabiduría o Carisma; hablás en la mente y detectás pensamientos.', ['INT', 'SAB', 'CAR']],

    // Fizban y Costa de la Espada
    ['don-cromatico', 'Don del dragón cromático', 'fizban', '', 'Imbuís un arma con energía y podés resistir un daño elemental.'],
    ['don-gema', 'Don del dragón gema', 'fizban', '', '+1 Inteligencia, Sabiduría o Carisma y un estallido telequinético al ser herido.', ['INT', 'SAB', 'CAR']],
    ['don-metalico', 'Don del dragón metálico', 'fizban', '', 'Curar heridas una vez por descanso y alas protectoras que suben la CA.'],
    ['magia-svirfneblin', 'Magia de svirfneblin', 'scag', 'Gnomo de las profundidades', 'Magia de ocultación propia de los gnomos de las profundidades.'],

    // Libros de Zafa: solo los nombres que muestra la portada pública de cada libro
    ['runa-teletransporte', 'Runa de Teletransportación', 'celulas', '', ''],
    ['runa-carnero', 'Runa de Carnero', 'celulas', '', ''],
    ['runa-arana', 'Runa de Araña', 'celulas', '', ''],
    ['barista', 'Barista Cafeinómano', 'academia', '', ''],
    ['bestia-nocturna', 'Linaje de la Bestia Nocturna', 'academia', '', ''],
    ["iniciado-strixhaven", "Iniciado de Strixhaven", "strixhaven", "", "Elegís colegio: dos trucos y un conjuro de nivel 1 de ese colegio. Lorehold: Luz, Llama sagrada o Taumaturgia + clérigo o mago. Prismari: Saeta de fuego, Prestidigitación o Rayo de escarcha + bardo o hechicero. Quandrix: Saber druídico, Orientación o Mano de mago + druida o mago. Silverquill: Llama sagrada, Taumaturgia o Burla cruel + bardo o clérigo. Witherbloom: Toque helado, Saber druídico o Piedad con los moribundos + druida o mago."],
    ["mascota-strixhaven", "Mascota de Strixhaven", "strixhaven", "Nivel 4 e Iniciado de Strixhaven", "Invocás como ritual un familiar con forma de la mascota de tu colegio, puede atacar en tu lugar y podés intercambiar posiciones con él."],
    ["golpe-gigantes", "Golpe de los gigantes", "gigantes", "Competencia con arma marcial o trasfondo Criado entre gigantes", "Elegís un golpe (nube, fuego, escarcha, colina, piedra o tormenta) que añade daño y un efecto a un ataque, tantas veces como tu competencia por descanso largo."],
    ["formador-runas", "Formador de runas", "gigantes", "Lanzar conjuros o trasfondo Tallador de runas", "Aprendés Comprender idiomas y grabás runas (la mitad de tu competencia) que te dan conjuros de nivel 1; cada runa se puede invocar una vez sin gastar espacio."],
    ["ascua-fuego", "Ascua del gigante de fuego", "gigantes", "Nivel 4 y Golpe de fuego", "+1 a FUE, CON o SAB, resistencia al fuego y podés cambiar un ataque por una explosión ígnea que además puede cegar.", ["FUE","CON","SAB"]],
    ["furia-escarcha", "Furia del gigante de escarcha", "gigantes", "Nivel 4 y Golpe de escarcha", "+1 a FUE, CON o SAB, resistencia al frío y reacción helada contra quien te hiere, que puede frenarlo.", ["FUE","CON","SAB"]],
    ["astucia-nubes", "Astucia del gigante de las nubes", "gigantes", "Nivel 4 y Golpe de nube", "+1 a FUE, CON o CAR; con tu reacción ganás resistencia a un golpe y te teletransportás 30 pies.", ["FUE","CON","CAR"]],
    ["agudeza-piedra", "Agudeza del gigante de piedra", "gigantes", "Nivel 4 y Golpe de piedra", "+1 a FUE, CON o SAB, visión en la oscuridad y lanzás una roca como acción adicional que puede derribar.", ["FUE","CON","SAB"]],
    ["alma-tormenta", "Alma del gigante de la tormenta", "gigantes", "Nivel 4 y Golpe de tormenta", "+1 a FUE, SAB o CAR; aura de viento y relámpagos que te protege y castiga a quienes empiezan su turno dentro.", ["FUE","SAB","CAR"]],
    ["vigor-colina", "Vigor del gigante de las colinas", "gigantes", "Nivel 4 y Golpe de colina", "+1 a FUE, CON o SAB; evitás que te muevan o derriben y curás más al comer en un descanso corto.", ["FUE","CON","SAB"]],
    ['estilo-kaslana', 'Estilo Kaslana', 'academia', '', '']
  ];

  const FEATS = RAW.map(([id, name, book, prereq, summary, up]) => ({ id, name, book, prereq, summary, up: up || [] }));
  const BY_ID = Object.fromEntries(FEATS.map((f) => [f.id, f]));

  const ASI_LEVELS = [4, 8, 12, 16, 19];
  const EXTRA_ASI = { Guerrero: [6, 14], Picaro: [10] };

  /** Cuántas dotes (o mejoras de característica) le tocan: las de clase más las que regale la raza. */
  function featSlots(race, classKey, level) {
    const byClass = classKey ? ASI_LEVELS.concat(EXTRA_ASI[classKey] || []).filter((l) => l <= level).length : 0;
    const text = [race?.spells, race?.extras, race?.skills].filter(Boolean).join(', ');
    const byRace = [...text.matchAll(/dotes? adicional(?:\s*Niv-(\d+))?/gi)].filter((m) => Number(m[1] || 1) <= level).length;
    return byClass + byRace;
  }

  /** Suma de las mejoras de característica de las dotes elegidas. */
  function featBonuses(feats) {
    const out = {};
    for (const f of Array.isArray(feats) ? feats : []) {
      const up = Array.isArray(f?.up) ? f.up.filter((a) => ALL.includes(a)).slice(0, f.id === 'asi' ? 2 : 1) : [];
      const amount = f?.id === 'asi' && up.length === 1 ? 2 : 1;
      for (const a of up) out[a] = (out[a] || 0) + amount;
    }
    return out;
  }

  return { FEATS, BY_ID, featSlots, featBonuses };
});
