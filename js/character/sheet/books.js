// Libros de contenido de La Cripta: de qué libro sale cada raza, trasfondo y clase del asistente.
// Módulo compartido: lo usan el backend (require) y el navegador (window.CriptaBooks).
// La copia de js/character/sheet/ se genera con `node server/scripts/sync-sheet.js`; no la edites a mano.
//
// `srd: true` marca los libros con licencia abierta (CC-BY-4.0): su contenido se puede publicar.
// El resto son libros con copyright o creaciones de terceros: acá solo se registra el nombre del
// libro y a qué libro pertenece cada opción, nunca su texto. Un admin los activa o desactiva
// desde el panel ADMIN (pestaña Libros); lo que sale de un libro apagado no aparece al crear.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CriptaBooks = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const N20 = 'https://nivel20.com/games/dnd-5/rulebooks/';

  /** Orden = orden en el panel. `kind`: srd (licencia abierta), oficial (WotC con copyright), terceros, propio. */
  const BOOKS = [
    { id: 'srd51', name: 'SRD 5.1', kind: 'srd', srd: true, license: 'CC-BY-4.0', url: 'https://www.dndbeyond.com/srd',
      note: 'Documento de referencia de 2014. Libre de usar citando a Wizards of the Coast.' },
    { id: 'srd52', name: 'SRD 5.2', kind: 'srd', srd: true, license: 'CC-BY-4.0', url: 'https://www.dndbeyond.com/srd',
      note: 'Documento de referencia de 2024 (suma Goliat, Orco y los trasfondos Criminal, Erudito y Soldado).' },
    { id: 'phb', name: 'Manual del jugador', kind: 'oficial', url: N20 + '7-manual-de-jugador' },
    { id: 'tasha', name: 'Caldero de Tasha para todo', kind: 'oficial', url: N20 + '159-caldero-de-tasha-para-todo' },
    { id: 'scag', name: 'Guía del aventurero de la costa de la espada', kind: 'oficial', url: N20 + '24-guia-del-aventurero-de-la-costa-de-la-espada' },
    { id: 'xanathar', name: 'Guía de Xanathar para todo', kind: 'oficial', url: N20 + '57-guia-del-xanathar-para-todo' },
    { id: 'fizban', name: 'La tesorería de dragones de Fizban', kind: 'oficial', url: N20 + '404-la-tesoreria-de-dragones-de-fizban' },
    { id: 'motm', name: 'Mordenkainen presenta: Monstruos del Multiverso', kind: 'oficial', url: N20 + '784-mordenkainen-presenta-monstruos-del-multiverso' },
    { id: 'vrgr', name: 'Guía de Van Richten para Ravenloft', kind: 'oficial', url: N20 + '316-guia-de-van-richten-para-ravenloft' },
    { id: 'celulas', name: 'Diario del Explorador: La Isla de las Células Muertas', kind: 'terceros', url: N20 + '707-diario-del-explorador-la-isla-de-las-celulas-muertas',
      note: 'Creación de Zafa en Nivel20.' },
    { id: 'academia', name: 'Libro Oficial de la Academia de Héroes', kind: 'terceros', url: N20 + '706-academia-de-heroes-zafadm',
      note: 'Creación de Zafa en Nivel20.' },
    { id: 'cripta', name: 'Cripta20 Original', kind: 'propio', note: 'Contenido creado por La Cripta.' },
    { id: 'dmg', name: 'Guía del Dungeon Master', kind: 'oficial', url: N20 + '26-guia-del-dungeon-master' },
    { id: 'wildemount', name: 'Guía del explorador de Wildemount', kind: 'oficial', url: N20 + '106-guia-del-explorador-de-wildemount' },
    { id: 'spelljammer', name: 'Spelljammer: Aventuras en el espacio', kind: 'oficial', url: N20 + '581-spelljammer-aventuras-en-el-espacio' },
    { id: 'strixhaven', name: 'Strixhaven: un plan de estudios caótico', kind: 'oficial', url: N20 + '1237-strixhaven-un-plan-de-estudios-caotico' },
    { id: 'gigantes', name: 'Bigby presenta: Gloria de los gigantes', kind: 'oficial', url: N20 + '973-bigby-presenta-gloria-de-los-gigantes' },
    { id: 'otros', name: 'Otros libros oficiales', kind: 'oficial',
      note: 'Ravnica, Eberron, Theros, Dragonlance, Plane Shift y Mordenkainen: tomo de enemigos.' },
    { id: 'homebrew', name: 'Homebrew de la comunidad', kind: 'terceros',
      note: 'Razas y variantes creadas por la comunidad (incluye las de Zafa) y la clase Pugilista.' }
  ];
  const BOOK_IDS = BOOKS.map((b) => b.id);
  const byId = Object.fromEntries(BOOKS.map((b) => [b.id, b]));

  // ─────────────── Razas ───────────────
  const RACE_BOOK = {
    // SRD 5.1
    'Alto Elfo': 'srd51', 'Dracónido': 'srd51', 'Enano de las colinas': 'srd51', 'Gnomo de las Rocas': 'srd51',
    'Humano': 'srd51', 'Mediano Pies Ligeros': 'srd51', 'Semielfo': 'srd51', 'Semiorco': 'srd51', 'Tiefling': 'srd51',
    // SRD 5.2
    'Goliat': 'srd52', 'Orco': 'srd52',
    // Manual del jugador
    'Elfo de los bosques': 'phb', 'Elfo Drow (oscuro)': 'phb', 'Enano de las Montañas': 'phb', 'Gnomo de los Bosques': 'phb',
    'Humano (Alternativo)': 'phb', 'Mediano Fornido': 'phb',
    // Costa de la Espada
    'Enanos grises (Duergar)': 'scag', 'Gnomo de las Profundidades( Svirfneblins)': 'scag', 'Medianos Fantasagaces': 'scag',
    'Semi Elfo de bosque (Máscara de la naturaleza)': 'scag', 'Semi Elfo del bosque (entrenamiento de armas élficas)': 'scag',
    'Semi Elfo del bosque (Pies veloces)': 'scag', 'Semi Elfo Drow (costa de la espada)': 'scag', 'Semielfo Marino (costa de la espada)': 'scag',
    'Semielfo Solar/Lunar (Entrenamiento con armas élficas)': 'scag', 'Semielfo Solar/Lunar (Truco)': 'scag', 'Tiefling Variante': 'scag',
    // Fizban
    'Dracónido Cromático': 'fizban', 'Dracónido Gema': 'fizban', 'Dracónido Metálico': 'fizban',
    // Monstruos del Multiverso
    'Aarakocra': 'motm', 'Aasimar': 'motm', 'Cambiante': 'motm', 'Centauro': 'motm', 'Duergar': 'motm', 'Eladrin': 'motm',
    'Elfo Marino': 'motm', 'Firbolg': 'motm', 'Genasi de agua': 'motm', 'Genasi de aire': 'motm', 'Genasi de fuego': 'motm',
    'Genasi de tierra': 'motm', 'Githyanki': 'motm', 'Githzerai': 'motm', 'Gnomo de las Profundidades': 'motm', 'Goblin': 'motm',
    'Hada': 'motm', 'Hobgoblin': 'motm', 'Hombre lagarto': 'motm', 'Kenku': 'motm', 'Kobold': 'motm', 'Liebren': 'motm',
    'Minotauro': 'motm', 'Osgo': 'motm', 'Sátiro': 'motm', 'Shadar-Kai': 'motm', 'Tabaxi': 'motm', 'Tortoga': 'motm',
    'Triton': 'motm', 'Yuan-ti': 'motm',
    // Van Richten
    'Dhampiro': 'vrgr', 'Renacido': 'vrgr', 'Sangre Maléfica': 'vrgr',
    // Células Muertas
    'Decapitado': 'celulas', 'Cazador Cerúleo': 'celulas',
    // Otros oficiales: Spelljammer, Ravnica, Plane Shift, Tomo de enemigos
    'Autognomo': 'spelljammer', 'Elfo Astral': 'spelljammer', 'Giff': 'spelljammer', 'Hadozee': 'spelljammer', 'Plasmoide': 'spelljammer', 'Dracónido Rapaz': 'wildemount', 'Dracónido Sangredraco': 'wildemount', 'Elfo pálido': 'wildemount', 'Mediano Lotusden': 'wildemount', 'Vedalken': 'otros',
    'Búhonido': 'strixhaven', 'Forjado de guerra': 'otros', 'Híbrido símico': 'otros', 'Kalashtar': 'otros', 'Kender': 'otros',
    'Leonino': 'otros', 'Loxodonte': 'otros', 'Thri-kreen': 'spelljammer',
    'Aven (Cabeza de Búho)': 'otros', 'Aven (Cabeza de Halcón)': 'otros', 'Aven (Cabeza de Serpentario)': 'otros',
    'Tiefling Asmodeus': 'otros', 'Tiefling Baalzebul': 'otros', 'Tiefling Dispater': 'otros', 'Tiefling Fierna': 'otros',
    'Tiefling Glasya': 'otros', 'Tiefling Levintus': 'otros', 'Tiefling Mammon': 'otros', 'Tiefling Mefistofeles': 'otros',
    'Tiefling Zariel': 'otros',
    // Academia de Héroes (Zafa)
    'Semielfo (zafa)': 'academia', 'Semielfo del bosque (zafa)': 'academia', 'Semi Elfo Drow (zafa)': 'academia',
    'Semielfo Lunar (zafa)': 'academia', 'Semielfo Marino (zafa)': 'academia', 'Semielfo Solar (zafa)': 'academia',
    'Pseudo-Salamander Herencia de mar de llamas': 'academia', 'Pseudo-Salamander Herencia de Rafaga': 'academia',
    'Pseudo-Salamander Herencia de Robustez': 'academia', 'Pseudo-Salamander Herencia de Torrente': 'academia',
    'Vástago Oseo': 'academia'
    // Lo que no figura acá (Arakne, Kitsune, Cánidos, etc.) es homebrew; un admin puede moverlo de libro.
  };

  // ─────────────── Trasfondos ───────────────
  const BACKGROUND_BOOK = {
    'Acolito': 'srd51',
    'Criminal': 'srd52', 'Erudito': 'srd52', 'Soldado': 'srd52',
    'Artesano Gremial': 'phb', 'Artista': 'phb', 'Charlatan': 'phb', 'Ermitaño': 'phb', 'Forastero Errante': 'phb',
    'Heroe de Pueblo': 'phb', 'Huerfano': 'phb', 'Marinero': 'phb', 'Noble': 'phb',
    'Artesano de Clan': 'scag', 'Cortesano': 'scag', 'Guardia de la Ciudad': 'scag', 'Guardia de la Ciudad (Variante Investigador)': 'scag',
    'Mercenario Veterano': 'scag', 'Miembro de la Tribu Uthgardt': 'scag', 'Noble Waterdeep': 'scag',
    'Atormentado': 'vrgr', 'Investigador': 'vrgr',
    "Oriundo del Espacio Salvaje": 'spelljammer', "Estudiante de Lorehold": 'strixhaven', "Estudiante de Prismari": 'strixhaven', "Estudiante de Quandrix": 'strixhaven', "Estudiante de Silverquill": 'strixhaven', "Estudiante de Witherbloom": 'strixhaven', "Sonriente (Grinner)": 'wildemount', "Agente Volstrucker": 'wildemount', "Criado entre gigantes": 'gigantes', "Tallador de runas": 'gigantes', 'Vagabundo Astral': 'spelljammer', 'Oriundo de la Luna': 'academia'
  };
  const BACKGROUND_PREFIX = [
    ['Agente de una faccion', 'scag'], ['Caballero de la Orden', 'scag'], ['Caza Recompensas urbano', 'scag'],
    ['Erudito Enclaustado', 'scag'], ['Heredero', 'scag']
  ];

  // ─────────────── Clases (clave del catálogo) ───────────────
  const CLASS_BOOK = {
    Barbaro: 'srd51', Bardo: 'srd51', Brujo: 'srd51', Clerigo: 'srd51', Druida: 'srd51', Explorador: 'srd51',
    Guerrero: 'srd51', Hechicero: 'srd51', Mago: 'srd51', Monje: 'srd51', Paladin: 'srd51', Picaro: 'srd51',
    Artifice: 'tasha', Pugilista: 'homebrew'
  };
  const CLASS_NAMES = {
    'Bárbaro': 'Barbaro', 'Clérigo': 'Clerigo', 'Paladín': 'Paladin', 'Pícaro': 'Picaro', 'Artífice': 'Artifice'
  };

  // ─────────────── Conjuros ───────────────
  // Todo el catálogo de spells.js es del SRD 5.1. Un conjuro de otro libro lleva `book` en su entrada
  // (S(..., { book: 'xanathar' })) o se anota acá por id; si su libro se apaga, deja de aparecer.
  const SPELL_BOOK = {};

  // Cambios de libro hechos por un admin: { "tipo:clave": libro }
  let overrides = {};
  function setOverrides(map) { overrides = map && typeof map === 'object' ? map : {}; }

  /**
   * Libro de una opción. kind: 'race' | 'background' | 'class' | 'subclass' | 'feat' | 'spell' | 'creature'.
   * `value` es el nombre o clave; en subclases, dotes y conjuros puede ser la entrada entera ({ id, book }).
   * Devuelve null si el valor está vacío.
   */
  function bookOf(kind, value) {
    if (!value) return null;
    const entry = typeof value === 'object' ? value : null;
    let key = entry ? entry.id : value;
    if (typeof key !== 'string' || !key) return null;
    if (kind === 'class') key = CLASS_NAMES[key] || key;
    if (overrides[kind + ':' + key]) return overrides[kind + ':' + key];
    if (kind === 'spell') return entry?.book || SPELL_BOOK[key] || 'srd51';
    if (kind === 'subclass' || kind === 'feat') return entry?.book || 'homebrew';
    if (kind === 'creature') return key.startsWith('cripta:') ? 'cripta' : key.startsWith('srd:') ? 'srd51' : null;
    if (kind === 'race') return RACE_BOOK[key] || 'homebrew';
    if (kind === 'class') return CLASS_BOOK[key] || 'homebrew';
    if (kind === 'background') {
      if (BACKGROUND_BOOK[key]) return BACKGROUND_BOOK[key];
      const p = BACKGROUND_PREFIX.find(([pre]) => key.startsWith(pre));
      return p ? p[1] : 'homebrew';
    }
    return null;
  }

  // Opciones retiradas del juego: no se pueden elegir en fichas nuevas ni cambiar a ellas, sin importar los libros.
  // Los personajes que ya las tienen las conservan (disabledChoiceErrors no revisa lo que el PJ ya tenía).
  const RETIRED = { race: [/^kitsune/i], subclass: [/^genio$/], spell: [/^mass-polymorph$/] };
  function retired(kind, value) {
    const names = value && typeof value === 'object' ? [value.id, value.name] : [value];
    return names.some((n) => typeof n === 'string' && (RETIRED[kind] || []).some((re) => re.test(n)));
  }

  // Subclases de pago: plan del Panteón mínimo para elegirlas (ids de server/lib/pantheon.js).
  // Los personajes que ya las tienen las conservan, aunque no tengan plan.
  const PAID_SUBCLASS = { crepusculo: 'mision', nigromancia: 'ejercito', muerte: 'ejercito', rompejuramentos: 'region' };
  const PLAN_LABEL = { mision: 'Plan Plateado', ejercito: 'Plan Dorado', region: 'Plan Esmeralda' };

  /** ¿Está permitida la opción con este conjunto de libros activos? (Set o array de ids) */
  function allowed(kind, value, enabled) {
    if (retired(kind, value)) return false;
    const id = bookOf(kind, value);
    if (!id) return true;
    const set = enabled instanceof Set ? enabled : new Set(enabled || BOOK_IDS);
    return set.has(id);
  }

  return { BOOKS, BOOK_IDS, byId, RACE_BOOK, BACKGROUND_BOOK, CLASS_BOOK, SPELL_BOOK, bookOf, allowed, retired, setOverrides, PAID_SUBCLASS, PLAN_LABEL };
});
