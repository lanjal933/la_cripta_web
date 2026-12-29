// Catálogo de La Cripta para fichas de personaje: razas, trasfondos y clases del asistente,
// habilidades, armas y armaduras. Módulo compartido: lo usan el backend (require) y el
// navegador (window.CriptaCatalog). La copia de js/character/sheet/ se genera con
// `node server/scripts/sync-sheet.js`; no la edites a mano.
//
// Las reglas de clase, habilidades, armas y armaduras son mecánicas del SRD 5.1
// (Wizards of the Coast LLC, CC-BY-4.0), resumidas y traducidas por La Cripta.
// Razas, trasfondos, Artífice y Pugilista son contenido propio del servidor.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CriptaCatalog = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ABILITIES = ['FUE', 'DES', 'CON', 'INT', 'SAB', 'CAR'];
  const ABILITY_NAMES = { FUE: 'Fuerza', DES: 'Destreza', CON: 'Constitución', INT: 'Inteligencia', SAB: 'Sabiduría', CAR: 'Carisma' };

  const SKILLS = {
    acrobacias: { name: 'Acrobacias', ability: 'DES' },
    arcanos: { name: 'Arcanos', ability: 'INT' },
    atletismo: { name: 'Atletismo', ability: 'FUE' },
    engano: { name: 'Engaño', ability: 'CAR' },
    historia: { name: 'Historia', ability: 'INT' },
    interpretacion: { name: 'Interpretación', ability: 'CAR' },
    intimidacion: { name: 'Intimidación', ability: 'CAR' },
    investigacion: { name: 'Investigación', ability: 'INT' },
    juegoDeManos: { name: 'Juego de manos', ability: 'DES' },
    medicina: { name: 'Medicina', ability: 'SAB' },
    naturaleza: { name: 'Naturaleza', ability: 'INT' },
    percepcion: { name: 'Percepción', ability: 'SAB' },
    perspicacia: { name: 'Perspicacia', ability: 'SAB' },
    persuasion: { name: 'Persuasión', ability: 'CAR' },
    religion: { name: 'Religión', ability: 'INT' },
    sigilo: { name: 'Sigilo', ability: 'DES' },
    supervivencia: { name: 'Supervivencia', ability: 'SAB' },
    tratoConAnimales: { name: 'Trato con animales', ability: 'SAB' }
  };
  const ALL_SKILLS = Object.keys(SKILLS);

  // Abreviaturas y erratas que aparecen en los textos de razas y trasfondos.
  const SKILL_ALIASES = {
    acro: 'acrobacias', acrobacias: 'acrobacias',
    arc: 'arcanos', arca: 'arcanos', arcanos: 'arcanos',
    atle: 'atletismo', atletismo: 'atletismo',
    eng: 'engano', engano: 'engano', enganar: 'engano',
    his: 'historia', historia: 'historia', historiar: 'historia',
    inter: 'interpretacion', interpretacion: 'interpretacion',
    inti: 'intimidacion', intimidar: 'intimidacion', intimidacion: 'intimidacion',
    inv: 'investigacion', inve: 'investigacion', investigacion: 'investigacion',
    juem: 'juegoDeManos', 'juego de manos': 'juegoDeManos',
    med: 'medicina', medicina: 'medicina',
    nat: 'naturaleza', naturaleza: 'naturaleza', naturalesa: 'naturaleza',
    perce: 'percepcion', percep: 'percepcion', percepcion: 'percepcion',
    pers: 'perspicacia', perspi: 'perspicacia', perspicacia: 'perspicacia', perpicacia: 'perspicacia', perpicacis: 'perspicacia',
    persu: 'persuasion', persua: 'persuasion', persuasion: 'persuasion', persuacion: 'persuasion',
    rel: 'religion', religion: 'religion',
    sigilo: 'sigilo',
    super: 'supervivencia', supervivencia: 'supervivencia',
    trata: 'tratoConAnimales', 'trato con animales': 'tratoConAnimales'
  };

  // ─────────────── Razas y trasfondos del asistente (contenido propio) ───────────────
  const RACES = [
    { name: "Aarakocra", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "Rafaga de viento Niv-3 int/car/sab", extras: "Garras" },
    { name: "Aasimar", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "Luz Niv-1 car", extras: "" },
    { name: "Alto Elfo", bonuses: "+2Des/+1Int", languages: "Común/Élfico", skills: "Percepción", tools: "", spells: "Truco de mago a elección", extras: "" },
    { name: "Anómalo", bonuses: "+2/+1/+1", languages: "Común/+2", skills: "Intimidar", tools: "", spells: "", extras: "" },
    { name: "Arakne Carmina", bonuses: "+2/+1", languages: "Común/Infra Común", skills: "", tools: "", spells: "Truco de mago a elección car/sab/int, Fuego Feérico Niv-3 car/sab/int, Telaraña Niv-3 car/sab/int", extras: "" },
    { name: "Arakne Manus", bonuses: "+2/+1", languages: "Común/Infra Común", skills: "", tools: "", spells: "Telaraña Niv-3 car/sab/int", extras: "" },
    { name: "Arakne Morsus", bonuses: "+2/+1", languages: "Común/Infra Común", skills: "", tools: "", spells: "Telaraña Niv-3 car/sab/int", extras: "" },
    { name: "Arakne Vultus", bonuses: "+2/+1", languages: "Común/Infra Común", skills: "Percepción", tools: "", spells: "Telaraña Niv-3 car/sab/int", extras: "" },
    { name: "Autognomo", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "+2 Competencias con herramientas a eleccion", spells: "", extras: "" },
    { name: "Aven (Cabeza de Búho)", bonuses: "+2/", languages: "Común/+1", skills: "Sigilo", tools: "", spells: "", extras: "" },
    { name: "Aven (Cabeza de Halcón)", bonuses: "+2/", languages: "Común/+1", skills: "Percepción", tools: "", spells: "", extras: "" },
    { name: "Aven (Cabeza de Serpentario)", bonuses: "+2/", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "" },
    { name: "Búhonido", bonuses: "+2/+1", languages: "Común/+1", skills: "Sigilo", tools: "", spells: "", extras: "" },
    { name: "Cambiante", bonuses: "+2/+1", languages: "Común/+1", skills: "Escoger: Acro/Atle/Inti/Super", tools: "", spells: "", extras: "" },
    { name: "Canido Juguete", bonuses: "+2/+1", languages: "Común/+1", skills: "Percepción", tools: "", spells: "", extras: "Dientes afilados" },
    { name: "Canido Pastor", bonuses: "+2/+1", languages: "Común/+1", skills: "Percepción", tools: "", spells: "", extras: "Dientes afilados" },
    { name: "Cazador Cerúleo", bonuses: "+2/+1", languages: "Común/Silvano", skills: "", tools: "", spells: "Shillelagh int/car/sab, Enmarañar Niv-3 int/car/sab, Piel Robliza Niv-5 int/car/sab", extras: "" },
    { name: "Centauro", bonuses: "+2/+1", languages: "Común/+1", skills: "Escoger: Med/Nat/Super/TratA", tools: "", spells: "", extras: "Cascos" },
    { name: "Decapitado", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "" },
    { name: "Dhampiro", bonuses: "+2/+1", languages: "Común/+1", skills: "+2 a escojer", tools: "", spells: "", extras: "Mordisco Vampírico" },
    { name: "Dracónido", bonuses: "+2Fue/+1Car", languages: "Común/Dracónido", skills: "", tools: "", spells: "", extras: "Aliento de Dragón" },
    { name: "Dracónido Cromático", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "Ataque de Aliento" },
    { name: "Dracónido Gema", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "Ataque de Aliento" },
    { name: "Dracónido Metálico", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "Ataque de Aliento, Ataque de Aliento Metálico Niv-5" },
    { name: "Dracónido Rapaz", bonuses: "+2Fue/+1Con", languages: "Común/Dracónido", skills: "", tools: "", spells: "", extras: "Aliento de Dragón" },
    { name: "Dracónido Sangredraco", bonuses: "+2Int/+1Car", languages: "Común/Dracónido", skills: "", tools: "", spells: "", extras: "Aliento de Dragón" },
    { name: "Duergar", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "Agrandar/Reducir Niv-3 car/sab/int, Invisibilidad Niv-5 car/sab int", extras: "" },
    { name: "Eladrin", bonuses: "+2/+1", languages: "Común/+1", skills: "Percepción", tools: "", spells: "", extras: "" },
    { name: "Elfo Astral", bonuses: "+2/+1", languages: "Común/+1", skills: "Percepción", tools: "", spells: "Luces danzantes, luz o llama sagrada car/int/sab", extras: "" },
    { name: "Elfo de los bosques", bonuses: "+2Des/+1Sab", languages: "Común/Élfico", skills: "Percepción", tools: "", spells: "", extras: "" },
    { name: "Elfo Drow (oscuro)", bonuses: "+2Des/+1Car", languages: "Común/Élfico", skills: "Percepción", tools: "", spells: "Luces danzantes car/int/sab, Fuego Feérico Niv-3 car/int/sab", extras: "" },
    { name: "Elfo Marino", bonuses: "+2/+1", languages: "Común/+1", skills: "Percepción", tools: "", spells: "", extras: "" },
    { name: "Elfo pálido", bonuses: "+2Des/+1Sab", languages: "Común/Élfico", skills: "Percepción", tools: "", spells: "Luz sab, Dormir Niv-3 sab, Invisibilidad Niv-5 sab", extras: "" },
    { name: "Enano de las colinas", bonuses: "+2Con/+1Sab", languages: "Común/Enano", skills: "", tools: "Escoger: H. Armero/H. Cervecero/H. Albañil", spells: "", extras: "" },
    { name: "Enano de las Montañas", bonuses: "+2Con/+2Fue", languages: "Común/Enano", skills: "", tools: "Escoger: H. Armero/H. Cervecero/H. Albañil", spells: "", extras: "" },
    { name: "Enanos grises (Duergar)", bonuses: "+2Con/+1Fue", languages: "Común/Enano/infra común", skills: "", tools: "Escoger: H. Armero/H. Cervecero/H. Albañil", spells: "", extras: "" },
    { name: "Firbolg", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "Detectar Magia int/car/sab, Disfrazarse int/char/int", extras: "" },
    { name: "Forjado de guerra", bonuses: "+2Con/+1", languages: "Común/+1", skills: "+1 a escoger", tools: "+1 Competencia con herramientas a eleccion", spells: "", extras: "" },
    { name: "Genasi de agua", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "Salpicadura ácida int/car/sab, Crear o Destruir agua Niv-3 Int/car/sab, Caminar sobre el agua Niv-5 int/car/sab", extras: "" },
    { name: "Genasi de aire", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "Agarre electrizante int/car/sab, Caída de Pluma agua Niv-3 Int/car/sab, Levitar Niv-5 int/car/sab", extras: "" },
    { name: "Genasi de fuego", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "Crear llamas int/car/sab, Manos ardientes Niv-3 Int/car/sab, Hoja de fuego Niv-5 int/car/sab", extras: "" },
    { name: "Genasi de tierra", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "Guardia de Cuchillas int/car/sab, Pasar sin rastro Niv-5 int/car/sab", extras: "" },
    { name: "Giff", bonuses: "+2/+1", languages: "Común/+1", skills: "Atletismo", tools: "", spells: "", extras: "" },
    { name: "Githyanki", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "Mano de mago int/car/sab, Salto Niv-3 Int/car/sab, Paso brumoso Niv-5 int/car/sab", extras: "" },
    { name: "Githzerai", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "Mano de mag int/car/sab, Escudo Niv-3 Int/car/sab, Detectar Pensamientos Niv-5 int/car/sab", extras: "" },
    { name: "Gnomo de las Profundidades( Svirfneblins)", bonuses: "+2Int/+1Des", languages: "Común/Gnomo/Infra Común", skills: "", tools: "", spells: "", extras: "" },
    { name: "Gnomo de las Profundidades", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "Disfrazarse Niv-3 int/car/sab, Indetectable Niv-5 int/car/sab", extras: "" },
    { name: "Gnomo de las Rocas", bonuses: "+2Int/+1Con", languages: "Común/Gnomo", skills: "", tools: "H. Artesano", spells: "", extras: "" },
    { name: "Gnomo de los Bosques", bonuses: "+2Int/+1Des", languages: "Común/Gnomo", skills: "", tools: "", spells: "Ilusion menor int", extras: "" },
    { name: "Goblin", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "" },
    { name: "Goliat", bonuses: "+2/+1", languages: "Común/+1", skills: "Atletismo", tools: "", spells: "", extras: "" },
    { name: "Hada", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "Saber Druidico int/car/sab, Fuego Feerico Niv-3 Int/car/sab, Agradar/Reducir Niv-5 int/car/sab", extras: "" },
    { name: "Hadozee", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "" },
    { name: "Hobgoblin", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "Don Feerico Niv-3" },
    { name: "Hombre lagarto", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "CA 13+Des sin armadura" },
    { name: "Humano", bonuses: "+1 en todo", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "" },
    { name: "Humano (Alternativo)", bonuses: "+1 en dos caracteristicas", languages: "Común/+1", skills: "+1 Escojer: Entre todos", tools: "", spells: "", extras: "Dote adicional" },
    { name: "Híbrido símico", bonuses: "+2Con/+1", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "" },
    { name: "Kalashtar", bonuses: "+2Sab/+1Car", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "" },
    { name: "Kender", bonuses: "+2/+1", languages: "Común/+1", skills: "Escoger: Perspicacia/Investigacion/Juego de Manos/Sigilo/Supervivencia", tools: "", spells: "", extras: "" },
    { name: "Kenku", bonuses: "+2/+1", languages: "Común/+1", skills: "+2 Escojer: Entre todos", tools: "", spells: "", extras: "" },
    { name: "Kitsune Ártico o Blanco", bonuses: "+2/+1", languages: "Común/+1", skills: "Escoger: Eng/Inter/Inti/Perce/Perspi/Persu", tools: "", spells: "Congelar int/car/sab, Fuego Feérico Niv-3 Int/car/sab, Hielo inmovilizador Niv-5 int/car/sab", extras: "" },
    { name: "Kitsune Común o Rojo", bonuses: "+2/+1", languages: "Común/+1", skills: "Escoger: Eng/Inter/Inti/Perce/Pers/Persu", tools: "", spells: "Luces danzantes int/car/sab, Hechizar persona Niv-3 Int/car/sab, Sugestión Niv-5 int/car/sab", extras: "" },
    { name: "Kitsune Fennec o Amarillo", bonuses: "+2/+1", languages: "Común/+1", skills: "Escoger: Eng/Inter/Inti/Perce/Pers/Persu", tools: "", spells: "Prestidigitación int/car/sab, Retirada Expeditiva Niv-3 Int/car/sab, Pasar sin rastro Niv-5 int/car/sab", extras: "" },
    { name: "Kobold", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "Dote adicional Niv-1" },
    { name: "Leonino", bonuses: "+2Con/+1Fue", languages: "Común/+1", skills: "Escoger: Atletismo/Intimidacion/Percepcion/Supervivencia", tools: "", spells: "", extras: "Garras" },
    { name: "Liebren", bonuses: "+2/+1", languages: "Común/+1", skills: "Percepción", tools: "", spells: "", extras: "" },
    { name: "Loxodonte", bonuses: "+2Con/+1Sab", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "" },
    { name: "Mediano Fornido", bonuses: "+2Dez/+1Car", languages: "Común/Mediano", skills: "", tools: "", spells: "", extras: "" },
    { name: "Mediano Lotusden", bonuses: "+2Des/+1Sab", languages: "Común/Mediano", skills: "", tools: "", spells: "Saber druídico sab, Enredar Niv-3 sab, Crecimiento de espinas Niv-5 sab", extras: "" },
    { name: "Mediano Pies Ligeros", bonuses: "+2Dez/+1Con", languages: "Común/Mediano", skills: "", tools: "", spells: "", extras: "" },
    { name: "Medianos Fantasagaces", bonuses: "+2Dez/+1Sab", languages: "Común/Mediano", skills: "", tools: "", spells: "", extras: "" },
    { name: "Minotauro", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "Cuernos" },
    { name: "Orco", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "" },
    { name: "Osgo", bonuses: "+2/+1", languages: "Común/+1", skills: "Sigilo", tools: "", spells: "", extras: "" },
    { name: "Plasmoide", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "" },
    { name: "Pseudo-Salamander Herencia de mar de llamas", bonuses: "+2/+1", languages: "Común/+1", skills: "Atletismo +1 escoger", tools: "H. Herrero", spells: "", extras: "Cola de Obsidiana" },
    { name: "Pseudo-Salamander Herencia de Rafaga", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "H. Herrero/S. Pintor", spells: "", extras: "Cola de Obsidiana" },
    { name: "Pseudo-Salamander Herencia de Robustez", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "H. Herrero/H. Joyero", spells: "", extras: "Cola de Obsidiana" },
    { name: "Pseudo-Salamander Herencia de Torrente", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "H. Herrero", spells: "Modear Agua", extras: "Cola de Obsidiana" },
    { name: "Rakkun", bonuses: "+2/+1", languages: "Común/+1", skills: "Juego de manos", tools: "Escoger: entre todos", spells: "", extras: "" },
    { name: "Renacido", bonuses: "+2/+1", languages: "Común/+1", skills: "+2 a escojer", tools: "", spells: "", extras: "" },
    { name: "Replicante", bonuses: "+2/+1", languages: "Común/+1", skills: "+2 a escojer: Eng/Inter/Inti/Perspi/Persua", tools: "", spells: "", extras: "" },
    { name: "Sangre Maléfica", bonuses: "+2/+1", languages: "Común/+1", skills: "+2 a escojer", tools: "", spells: "Disfrazarse int/sab/car, Maleficio int/sab/car", extras: "" },
    { name: "Sátiro", bonuses: "+2/+1", languages: "Común/+1", skills: "Interpretación/Persuasión", tools: "", spells: "", extras: "Embestir" },
    { name: "Semielfo", bonuses: "+2Car/+1", languages: "Común/elfico/+1", skills: "+2 a escoger", tools: "", spells: "", extras: "" },
    { name: "Semielfo (zafa)", bonuses: "+2/+1/+1", languages: "Común/elfico/+1", skills: "+2 a escoger", tools: "", spells: "", extras: "" },
    { name: "Semi Elfo de bosque (Máscara de la naturaleza)", bonuses: "+2Car/+1", languages: "Común/elfico/+1", skills: "", tools: "", spells: "", extras: "" },
    { name: "Semi Elfo del bosque (entrenamiento de armas élficas)", bonuses: "+2Car/+1", languages: "Común/elfico/+1", skills: "", tools: "", spells: "", extras: "" },
    { name: "Semi Elfo del bosque (Pies veloces)", bonuses: "+2Car/+1", languages: "Común/elfico/+1", skills: "", tools: "", spells: "", extras: "" },
    { name: "Semielfo del bosque (zafa)", bonuses: "+2/+1/+1", languages: "Común/elfico/+1", skills: "", tools: "", spells: "", extras: "Dote adicional" },
    { name: "Semi Elfo Drow (costa de la espada)", bonuses: "+2Car/+1", languages: "Común/elfico/+1", skills: "", tools: "", spells: "Luces Danzantes int/car/sab, Fuego Feérico Niv-3 Int/car/sab, Oscuridad Niv-5 int/car/sab", extras: "" },
    { name: "Semi Elfo Drow (zafa)", bonuses: "+2/+1/+1", languages: "Común/elfico/+1", skills: "", tools: "", spells: "Luces Danzantes int/car/sab, Fuego Feérico Niv-3 Int/car/sab, Oscuridad Niv-5 int/car/sab", extras: "" },
    { name: "Semielfo Lunar (zafa)", bonuses: "+2/+1", languages: "Común/elfico/+1", skills: "", tools: "", spells: "", extras: "" },
    { name: "Semielfo Marino (costa de la espada)", bonuses: "+2Car/+1", languages: "Común/elfico/+1", skills: "", tools: "", spells: "", extras: "" },
    { name: "Semielfo Marino (zafa)", bonuses: "+2/+1", languages: "Común/elfico/+1", skills: "", tools: "", spells: "", extras: "" },
    { name: "Semielfo Solar (zafa)", bonuses: "+2/+1/+1", languages: "Común/elfico/+1", skills: "", tools: "", spells: "", extras: "" },
    { name: "Semielfo Solar/Lunar (Entrenamiento con armas élficas)", bonuses: "+2Car/+1", languages: "Común/elfico/+1", skills: "", tools: "", spells: "", extras: "" },
    { name: "Semielfo Solar/Lunar (Truco)", bonuses: "+2Car/+1", languages: "Común/elfico/+1", skills: "", tools: "", spells: "Truco de mago a elección int", extras: "" },
    { name: "Semiorco", bonuses: "+2Fue/+1Con", languages: "Común/Orco", skills: "intimidar", tools: "", spells: "", extras: "" },
    { name: "Shadar-Kai", bonuses: "+2/+1", languages: "Común/+1", skills: "Percepción", tools: "", spells: "", extras: "" },
    { name: "Tabaxi", bonuses: "+2/+1", languages: "Común/+1", skills: "Percepción/ Sigilo", tools: "", spells: "", extras: "Garras de gato" },
    { name: "Thri-kreen", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "Garras" },
    { name: "Thyn'kora", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "Dote adicional Niv-1, Dote adicional Niv-2, Dote adicional Niv-3" },
    { name: "Tiefling", bonuses: "+2Car/+1Int", languages: "Común/Infernal", skills: "", tools: "", spells: "Taumaturgia int/car/sab, Represión Infernal Niv-3 Int/car/sab, Oscuridad Niv-5 int/car/sab", extras: "" },
    { name: "Tiefling Asmodeus", bonuses: "+2/+1", languages: "Común/Infernal", skills: "", tools: "", spells: "Taumaturgia int/car/sab, Represión Infernal Niv-3 Int/car/sab, Oscuridad Niv-5 int/car/sab", extras: "" },
    { name: "Tiefling Baalzebul", bonuses: "+2/+1", languages: "Común/Infernal", skills: "", tools: "", spells: "Taumaturgia int/car/sab, Rayo Debilitador Niv-3 Int/car/sab, Corona de la Lectura Niv-5 int/car/sab", extras: "" },
    { name: "Tiefling Dispater", bonuses: "+2/+1", languages: "Común/Infernal", skills: "", tools: "", spells: "Taumaturgia int/car/sab, Disfrazarse Niv-3 Int/car/sab, Detectar pensamientos Niv-5 int/car/sab", extras: "" },
    { name: "Tiefling Fierna", bonuses: "+2/+1", languages: "Común/Infernal", skills: "", tools: "", spells: "Amistad int/car/sab, Hechizar Persona Niv-3 Int/car/sab, Sugestión Niv-5 int/car/sab", extras: "" },
    { name: "Tiefling Glasya", bonuses: "+2/+1", languages: "Común/Infernal", skills: "", tools: "", spells: "Ilusion Menor int/car/sab, Disfrazarse Niv-3 Int/car/sab, Invisibilidad Niv-5 int/car/sab", extras: "" },
    { name: "Tiefling Levintus", bonuses: "+2/+1", languages: "Común/Infernal", skills: "", tools: "", spells: "Rayo de escarcha int/car/sab, Armadura de Agathys Niv-3 Int/car/sab, Oscuridad Niv-5 int/car/sab", extras: "" },
    { name: "Tiefling Mammon", bonuses: "+2/+1", languages: "Común/Infernal", skills: "", tools: "", spells: "Mano de mago int/car/sab, Disco flotante de Tenser Niv-3 Int/car/sab, Cerradura Niv-5 int/car/sab", extras: "" },
    { name: "Tiefling Mefistofeles", bonuses: "+2/+1", languages: "Común/Infernal", skills: "", tools: "", spells: "Mano de mago int/car/sab, Manos Ardientes Niv-3 Int/car/sab, Hoja de Fuego Niv-5 int/car/sab", extras: "" },
    { name: "Tiefling Variante", bonuses: "+2Des/+1Int", languages: "Común/Infernal", skills: "", tools: "", spells: "Dotes adicional", extras: "" },
    { name: "Tiefling Zariel", bonuses: "+2/+1", languages: "Común/Infernal", skills: "", tools: "", spells: "Taumaturgia int/car/sab, Castigo Abrasador Niv-3 Int/car/sab, Castigo Marcador Niv-5 int/car/sab", extras: "" },
    { name: "Tortoga", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "", extras: "CA 17 sin contar Destreza y no puede usar armadura" },
    { name: "Triton", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "Nube de Oscurocimiento int/car/sab, Rafaga de Viento Niv-3 Int/car/sab, Caminar sobre el agua Niv-5 int/car/sab", extras: "" },
    { name: "Vástago Oseo", bonuses: "+2/+1", languages: "Común/Habla Profunda", skills: "", tools: "", spells: "Sirviente Invisible", extras: "" },
    { name: "Vedalken", bonuses: "+2/+1", languages: "Común/+1", skills: "+1 escoger: Arc/His/Inter/Inve/JueM/Med", tools: "Escoger: entre todos", spells: "", extras: "" },
    { name: "Yuan-ti", bonuses: "+2/+1", languages: "Común/+1", skills: "", tools: "", spells: "Rociada Venenosa int/car/sab, Encantar animal Int/car/sab, Sugestión Niv-3 int/car/sab", extras: "" }
  ];

  const BACKGROUNDS = [
    { name: "Acolito", languages: "+2/", skills: "Perspicacia/Religion", tools: "", equipment: "Simbolo Sagrado", extras: "" },
    { name: "Agente de una faccion (Con Arcanos)", languages: "+2/", skills: "Arcanos/Perspicacia", tools: "", equipment: "", extras: "" },
    { name: "Agente de una faccion (Con Engañar)", languages: "+2/", skills: "Engañar/Perpicacia", tools: "", equipment: "", extras: "" },
    { name: "Agente de una faccion (Con Historia)", languages: "+2/", skills: "Historiar/Perpicacia", tools: "", equipment: "", extras: "" },
    { name: "Agente de una faccion (Con Interpretacion)", languages: "+2/", skills: "Interpretacion/Perpicacia", tools: "", equipment: "", extras: "" },
    { name: "Agente de una faccion (Con Intimidar)", languages: "+2/", skills: "Intimidar/Perpicacia", tools: "", equipment: "", extras: "" },
    { name: "Agente de una faccion (Con Investigacion)", languages: "+2/", skills: "Investigacion/Perpicacia", tools: "", equipment: "", extras: "" },
    { name: "Agente de una faccion (Con Medicina)", languages: "+2/", skills: "Medicina/Perpicacia", tools: "", equipment: "", extras: "" },
    { name: "Agente de una faccion (Con Naturalesa)", languages: "+2/", skills: "Naturaleza/Perpicacia", tools: "", equipment: "", extras: "" },
    { name: "Agente de una faccion (Con Percepcion)", languages: "+2/", skills: "Percepcion/Perpicacia", tools: "", equipment: "", extras: "" },
    { name: "Agente de una faccion (Con Persuacion)", languages: "+2/", skills: "Persuacion/Perpicacia", tools: "", equipment: "", extras: "" },
    { name: "Agente de una faccion (Con Religion)", languages: "+2/", skills: "Religion/Perpicacia", tools: "", equipment: "", extras: "" },
    { name: "Agente de una faccion (Con Supervivencia)", languages: "+2/", skills: "Supervivencia/Perpicacia", tools: "", equipment: "", extras: "" },
    { name: "Agente de una faccion (Con Trato con Animales)", languages: "+2/", skills: "Trato con animales/Perpicacia", tools: "", equipment: "", extras: "" },
    { name: "Agente Volstrucker", languages: "+1/", skills: "Engañar/Sigilo", tools: "Útiles de envenenador", equipment: "Ropa común, capa negra con capucha, útiles de envenenador, bolsa con 10 po", extras: "" },
    { name: "Artesano de Clan", languages: "+1/", skills: "Perpicacia/Historia", tools: "H. Artesano", equipment: "H. Artesano", extras: "" },
    { name: "Artesano Gremial", languages: "+1/", skills: "Perpicacia/Persuacion", tools: "H. Artesano", equipment: "H. Artesano", extras: "" },
    { name: "Artista", languages: "", skills: "Acrobacias/Interpretacion", tools: "kit de Disfraz/Intrumento", equipment: "Instrumento", extras: "" },
    { name: "Atormentado", languages: "+2/", skills: "+2 a Elegir: Arca/Inv/Rel/Super", tools: "", equipment: "Equipo de cazador de monstruso, Horror Trinket", extras: "" },
    { name: "Caballero de la Orden (Con Arcanos)", languages: "+1/", skills: "Arcanos/Persuacion", tools: "Instrumento o Set de juego", equipment: "", extras: "" },
    { name: "Caballero de la Orden (Con Historia)", languages: "+1/", skills: "Historia/Persuacion", tools: "Instrumento o Set de juego", equipment: "", extras: "" },
    { name: "Caballero de la Orden (Con Naturalesa)", languages: "+1/", skills: "Naturaleza/Persuacion", tools: "Instrumento o Set de juego", equipment: "", extras: "" },
    { name: "Caballero de la Orden (Con Religion)", languages: "+1/", skills: "Religion/Persuacion", tools: "Instrumento o Set de juego", equipment: "", extras: "" },
    { name: "Caza Recompensas urbano (Con Engañar y Perspicacia)", languages: "", skills: "Engañar/Perpicacia", tools: "H. Ladron/Set de Juego", equipment: "", extras: "" },
    { name: "Caza Recompensas urbano (Con Engañar y Persuacion)", languages: "", skills: "Engañar/Persuacion", tools: "H. Ladron/Set de Juego", equipment: "", extras: "" },
    { name: "Caza Recompensas urbano (Con Engañar y Sigilo)", languages: "", skills: "Engañar/Sigilo", tools: "H. Ladron/Set de Juego", equipment: "", extras: "" },
    { name: "Caza Recompensas urbano (Con Perspicacia y Persuacion)", languages: "", skills: "Perpicacia/Persuacion", tools: "H. Ladron/Set de Juego", equipment: "", extras: "" },
    { name: "Caza Recompensas urbano (Con Perspicacia y Sigilo)", languages: "", skills: "Perpicacia/Sigilo", tools: "H. Ladron/Set de Juego", equipment: "", extras: "" },
    { name: "Caza Recompensas urbano (Con Persuacion y Sigilo)", languages: "", skills: "Persuacion/Sigilo", tools: "H. Ladron/Set de Juego", equipment: "", extras: "" },
    { name: "Charlatan", languages: "", skills: "Engañar/Juego de Manos", tools: "Kit de Disfraz/Kit de Falsificacion", equipment: "Kit de Disfraz, Dado Cargado o Mazo de cartas marcadas", extras: "" },
    { name: "Cortesano", languages: "+2/", skills: "Perpicacis/Persuacion", tools: "", equipment: "", extras: "" },
    { name: "Criado entre gigantes", languages: "Gigante/+1", skills: "Intimidacion/Supervivencia", tools: "", equipment: "Mochila, ropa de viaje, piedra o ramita de tu hogar, bolsa con 10 po", extras: "" },
    { name: "Criminal", languages: "", skills: "Engaño/Sigilo", tools: "Set de Juego/H. Ladron", equipment: "Palanqueta", extras: "" },
    { name: "Ermitaño", languages: "+1/", skills: "Medicina/Religion", tools: "Kit de Herborista", equipment: "Kit de Herborista", extras: "" },
    { name: "Erudito", languages: "+2/", skills: "Arcanos/Historia", tools: "", equipment: "Tinta negra y pluma", extras: "" },
    { name: "Erudito Enclaustado (Con Arcanos)", languages: "+2/", skills: "Arcanos/Historia", tools: "", equipment: "Tinta negra y pluma", extras: "" },
    { name: "Erudito Enclaustado (Con Naturaleza)", languages: "+2/", skills: "Naturaleza/Historia", tools: "", equipment: "Tinta negra y pluma", extras: "" },
    { name: "Erudito Enclaustado (Con Religion)", languages: "+2/", skills: "Religion/Historia", tools: "", equipment: "Tinta negra y pluma", extras: "" },
    { name: "Estudiante de Lorehold", languages: "+2/", skills: "Historia/Religion", tools: "", equipment: "Tinta, pluma, martillo, linterna con capucha, yesquero, uniforme, bolsa con 15 po", extras: "" },
    { name: "Estudiante de Prismari", languages: "+1/", skills: "Acrobacias/Interpretacion", tools: "Un instrumento o herramientas de artesano", equipment: "Tinta, pluma, instrumento o herramientas, uniforme, bolsa con 10 po", extras: "" },
    { name: "Estudiante de Quandrix", languages: "+1/", skills: "Arcanos/Naturaleza", tools: "Herramientas de artesano", equipment: "Tinta, pluma, ábaco, libro de teoría arcana, uniforme, bolsa con 15 po", extras: "" },
    { name: "Estudiante de Silverquill", languages: "+2/", skills: "Intimidacion/Persuasion", tools: "", equipment: "Tinta, pluma, libro de poesía, uniforme, bolsa con 15 po", extras: "" },
    { name: "Estudiante de Witherbloom", languages: "+1/", skills: "Naturaleza/Supervivencia", tools: "Útiles de herboristería", equipment: "Tinta, pluma, libro de plantas, olla de hierro, útiles de herboristería, uniforme, bolsa con 15 po", extras: "" },
    { name: "Forastero Errante", languages: "+1/", skills: "Perpicacia/Percepcion", tools: "Instrumento o Set de Juegos", equipment: "Instrumento o Set de Juegos", extras: "" },
    { name: "Guardia de la Ciudad", languages: "+2/", skills: "Atletismo/Perpicacia", tools: "", equipment: "", extras: "" },
    { name: "Guardia de la Ciudad (Variante Investigador)", languages: "+2/", skills: "Investigacion/Perpicacia", tools: "", equipment: "", extras: "" },
    { name: "Heredero (Con Arcanos)", languages: "+1/", skills: "Arcanos/Supervivencia", tools: "Instrumento o Set de Juegos", equipment: "Instrumento o Set de Juegos", extras: "" },
    { name: "Heredero (Con Historia)", languages: "+1/", skills: "Historia/Supervivencia", tools: "Instrumento o Set de Juegos", equipment: "Instrumento o Set de Juegos", extras: "" },
    { name: "Heredero (Con Religion)", languages: "+1/", skills: "Religion/Supervivencia", tools: "Instrumento o Set de Juegos", equipment: "Instrumento o Set de Juegos", extras: "" },
    { name: "Heroe de Pueblo", languages: "", skills: "Trato con animales/Supervivencia", tools: "H. Artesano/Vehiculos (Terrestres)", equipment: "H. Artesano", extras: "" },
    { name: "Huerfano", languages: "", skills: "Juego de Manos/Sigilo", tools: "Kit de Disfraz/H. Ladron", equipment: "Rata", extras: "" },
    { name: "Investigador", languages: "", skills: "+2 a Elegir: Perspi/Inv/Percep", tools: "Kit de Disfraz/H. Ladron", equipment: "Lupa, Horror Trinket", extras: "" },
    { name: "Marinero", languages: "", skills: "Atletismo/Percepcion", tools: "H. Navegacion/Vehiculo (Acuatico)", equipment: "Garrote, Cuerda de Ceda", extras: "" },
    { name: "Mercenario Veterano", languages: "", skills: "Atletismo/Persuacion", tools: "Set de Juego/Vehiculo (Terrestre)", equipment: "Set de Juego", extras: "" },
    { name: "Miembro de la Tribu Uthgardt", languages: "+1/", skills: "Atletismo/Supervivencia", tools: "Instrumento o H. Artesano", equipment: "Trampa de Caza", extras: "" },
    { name: "Noble", languages: "+1/", skills: "Historia/Persuacion", tools: "Set de Juego", equipment: "", extras: "" },
    { name: "Noble Waterdeep", languages: "+1/", skills: "Historia/Persuacion", tools: "Set de Juego o Instrumento", equipment: "", extras: "" },
    { name: "Oriundo de la Luna", languages: "", skills: "Atletismo/Supervivencia", tools: "H. Navegante/Vehiculo Espacial", equipment: "", extras: "" },
    { name: "Oriundo del Espacio Salvaje", languages: "", skills: "Atletismo/Supervivencia", tools: "Herramientas de navegante, vehículos espaciales", equipment: "Cabilla (garrote), ropa de viaje, gancho de escalada, cuerda de cáñamo, bolsa con 10 po", extras: "" },
    { name: "Salvaje", languages: "+1/", skills: "Atletismo/Supervivencia", tools: "Instrumento", equipment: "Baston, Trampa de Caza", extras: "" },
    { name: "Soldado", languages: "", skills: "Atletismo/Intimidacion", tools: "Set de Juego/Vehiculo (Terrestre)", equipment: "Daga, Dados o Naipes", extras: "" },
    { name: "Sonriente (Grinner)", languages: "", skills: "Engañar/Interpretacion", tools: "Un instrumento, herramientas de ladrón", equipment: "Ropa fina, útiles de disfraz, instrumento, anillo de la sonrisa, herramientas de ladrón, bolsa con 15 po", extras: "" },
    { name: "Tallador de runas", languages: "Gigante", skills: "Historia/Percepcion", tools: "Herramientas de artesano", equipment: "Herramientas de artesano, cuchillo pequeño, piedra de afilar, ropa común, bolsa con 10 po", extras: "" },
    { name: "Vagabundo Astral", languages: "+2/", skills: "Perspicacia/Religion", tools: "", equipment: "", extras: "" }
  ];

  // ─────────────── Clases ───────────────
  // Equipo: texto del asistente (contenido propio). Mecánica: SRD 5.1 salvo Artífice y Pugilista.
  const SIMPLE = 'simple', MARTIAL = 'martial';

  const CLASSES = {
    Artifice: {
      name: 'Artífice', own: true, hitDie: 8, saves: ['CON', 'INT'],
      armor: ['ligera', 'media', 'escudos'], weapons: { categories: [SIMPLE], extra: [] },
      tools: 'Herramientas de ladrón, herramientas de hojalatero y unas herramientas de artesano',
      skills: { count: 2, from: ['arcanos', 'historia', 'investigacion', 'medicina', 'naturaleza', 'percepcion', 'juegoDeManos'] },
      caster: { kind: 'artificer', ability: 'INT', cantrips: [2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4], prepared: 'halfLevel' },
      features: [
        { name: 'Retoques mágicos', text: 'Con herramientas en mano, imbuís un objeto diminuto con una propiedad mágica menor: luz, un mensaje grabado, un sonido o una imagen.' },
        { name: 'Lanzamiento de conjuros', text: 'Preparás conjuros de la lista de artífice con Inteligencia; necesitás herramientas o un objeto infundido como canalizador.' }
      ],
      equipment: "-2 armas sencillas a tu eleccion\n-Una ballesta ligera y 20 virotes\n-Una armadura de cuero tachonado O una cota de malla\n-Herramientas de Ladron Y un paquete de mazmorras"
    },
    Barbaro: {
      name: 'Bárbaro', hitDie: 12, saves: ['FUE', 'CON'],
      armor: ['ligera', 'media', 'escudos'], weapons: { categories: [SIMPLE, MARTIAL], extra: [] },
      skills: { count: 2, from: ['tratoConAnimales', 'atletismo', 'intimidacion', 'naturaleza', 'percepcion', 'supervivencia'] },
      unarmored: 'CON',
      features: [
        { name: 'Furia', text: 'Acción adicional, 2 usos por descanso largo. Durante 1 minuto: ventaja en pruebas y salvaciones de Fuerza, +2 al daño cuerpo a cuerpo con Fuerza y resistencia a daño contundente, cortante y perforante. No podés lanzar conjuros mientras dura.', action: { kind: 'bonus', label: 'Furia (2/descanso largo)' } },
        { name: 'Defensa sin armadura', text: 'Sin armadura, tu CA es 10 + Destreza + Constitución. Podés usar escudo.' }
      ],
      equipment: "-Una hacha a dos manos O cualquier arma cuerpo a cuerpo marcial\n-Dos hachas de manos O cualquier arma sencilla\n-Un paquete de explorador y 4 jabalinas"
    },
    Bardo: {
      name: 'Bardo', hitDie: 8, saves: ['DES', 'CAR'],
      armor: ['ligera'], weapons: { categories: [SIMPLE], extra: ['ballestaDeMano', 'espadaLarga', 'estoque', 'espadaCorta'] },
      tools: 'Tres instrumentos musicales a elección',
      skills: { count: 3, from: null },
      caster: { kind: 'full', ability: 'CAR', cantrips: [2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4], known: [4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 15, 16, 18, 19, 19, 20, 22, 22, 22] },
      features: [
        { name: 'Lanzamiento de conjuros', text: 'Conocés conjuros de la lista de bardo y los lanzás con Carisma. Un instrumento musical te sirve de canalizador.' },
        { name: 'Inspiración bárdica (d6)', text: 'Acción adicional: una criatura que pueda oírte a 60 pies gana un d6 para sumar a una prueba, ataque o salvación en los próximos 10 minutos. Usos: tu modificador de Carisma (mín. 1) por descanso largo.', action: { kind: 'bonus', label: 'Inspiración bárdica (d6)' } }
      ],
      equipment: "-Un estoque O una espada larga O cualquier arma sencilla\n-Un paquete diplomatico O un paquete de artista\n-Un laud O cualquier otro instrumento musical\n-Armadura de cuero Y una daga"
    },
    Brujo: {
      name: 'Brujo', hitDie: 8, saves: ['SAB', 'CAR'],
      armor: ['ligera'], weapons: { categories: [SIMPLE], extra: [] },
      skills: { count: 2, from: ['arcanos', 'engano', 'historia', 'intimidacion', 'investigacion', 'naturaleza', 'religion'] },
      caster: { kind: 'pact', ability: 'CAR', cantrips: [2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4], known: [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15] },
      subclass: { label: 'Patrón de otro mundo', options: ['infernal'] },
      features: [
        { name: 'Patrón de otro mundo', text: 'Pactaste con un ser de otro plano. Tu patrón amplía tu lista de conjuros y te da rasgos propios.' },
        { name: 'Magia del pacto', text: 'Conocés conjuros de la lista de brujo y los lanzás con Carisma. Tus espacios de conjuro se recuperan con un descanso corto o largo y siempre se lanzan al nivel más alto que tengas.' }
      ],
      equipment: "-Una ballesta ligera y 20 virotes O cualquier otra arma sencilla\n-Un saquito de componentes O un canalizador arcano\n-Un paquete de erudito O paquete de explorador de mazmorras\n-Armadura de cuero, cualquier arma sencilla Y dos dagas"
    },
    Clerigo: {
      name: 'Clérigo', hitDie: 8, saves: ['SAB', 'CAR'],
      armor: ['ligera', 'media', 'escudos'], weapons: { categories: [SIMPLE], extra: [] },
      skills: { count: 2, from: ['historia', 'perspicacia', 'medicina', 'persuasion', 'religion'] },
      caster: { kind: 'full', ability: 'SAB', cantrips: [3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5], prepared: 'level' },
      subclass: { label: 'Dominio divino', options: ['vida'] },
      features: [
        { name: 'Lanzamiento de conjuros', text: 'Cada día preparás conjuros de toda la lista de clérigo (Sabiduría + nivel) y los lanzás con Sabiduría. Un símbolo sagrado te sirve de canalizador.' },
        { name: 'Dominio divino', text: 'Elegís un dominio de tu deidad: te da conjuros siempre preparados y rasgos propios.' }
      ],
      equipment: "-Una maza O un martillo de guerra (si eres competente)\n-Una cota de escamas O una armadura de cuero O una cota de malla (si eres competente)\n-Una ballesta ligera y 20 virotes O cualquier arma sencilla\n-Un paquete de sacerdote O un paquete de explorador\n-Un escudo y un simbolo sagrado"
    },
    Druida: {
      name: 'Druida', hitDie: 8, saves: ['INT', 'SAB'],
      armor: ['ligera', 'media', 'escudos (no metálicos)'], weapons: { categories: [], extra: ['garrote', 'daga', 'dardo', 'jabalina', 'maza', 'baston', 'cimitarra', 'hoz', 'honda', 'lanza'] },
      tools: 'Útiles de herborista',
      skills: { count: 2, from: ['arcanos', 'tratoConAnimales', 'perspicacia', 'medicina', 'naturaleza', 'percepcion', 'religion', 'supervivencia'] },
      caster: { kind: 'full', ability: 'SAB', cantrips: [2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4], prepared: 'level' },
      features: [
        { name: 'Druídico', text: 'Hablás la lengua secreta de los druidas y podés dejar mensajes ocultos en ella.' },
        { name: 'Lanzamiento de conjuros', text: 'Cada día preparás conjuros de toda la lista de druida (Sabiduría + nivel) y los lanzás con Sabiduría. Un canalizador druídico te sirve de foco.' }
      ],
      equipment: "-Escudo de madera O cualquier arma sencilla\n-Una cimitarra O cualquier arma cuerpo a cuerpo sencilla\n-Armadura de cuero, paquete de explorador Y canalizador druidico"
    },
    Explorador: {
      name: 'Explorador', hitDie: 10, saves: ['FUE', 'DES'],
      armor: ['ligera', 'media', 'escudos'], weapons: { categories: [SIMPLE, MARTIAL], extra: [] },
      skills: { count: 3, from: ['tratoConAnimales', 'atletismo', 'perspicacia', 'investigacion', 'naturaleza', 'percepcion', 'sigilo', 'supervivencia'] },
      caster: { kind: 'half', ability: 'SAB', cantrips: null, known: [0, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11] },
      features: [
        { name: 'Enemigo predilecto', text: 'Elegís un tipo de enemigo: ventaja en pruebas de Sabiduría (Supervivencia) para rastrearlo y de Inteligencia para recordar información sobre él. Aprendés un idioma que hable.' },
        { name: 'Explorador nato', text: 'Elegís un terreno predilecto: viajando por él, tu grupo no se retrasa por terreno difícil ni se pierde salvo por magia, y vos seguís alerta.' }
      ],
      equipment: "-Una cota de escamas O una armadura de cuero\n-Dos espadas cortas O dos armas cuerpo a cuerpo sencillas\n-Un paquete de explorador de mazmorras O un paquete de explorador\n-Un arco largo y una aljiba con 20 flechas"
    },
    Guerrero: {
      name: 'Guerrero', hitDie: 10, saves: ['FUE', 'CON'],
      armor: ['ligera', 'media', 'pesada', 'escudos'], weapons: { categories: [SIMPLE, MARTIAL], extra: [] },
      skills: { count: 2, from: ['acrobacias', 'tratoConAnimales', 'atletismo', 'historia', 'perspicacia', 'intimidacion', 'percepcion', 'supervivencia'] },
      fightingStyle: true,
      features: [
        { name: 'Estilo de combate', text: 'Adoptás un estilo de combate como especialidad.' },
        { name: 'Tomar aliento', text: 'Acción adicional, 1 vez por descanso corto o largo: recuperás 1d10 + tu nivel de guerrero en puntos de golpe.', action: { kind: 'bonus', label: 'Tomar aliento', roll: '1d10+NIVEL' } }
      ],
      equipment: "A elegir entre: (a) una cota de mallas o (b) una armadura de cuero, un arco largo y 20 flechas.\nA elegir entre: (a) un arma marcial a tu elección y un escudo o (b) dos armas marciales a tu elección.\nA elegir entre: (a) una ballesta ligera y 20 virotes o (b) dos hachas de mano.\nA elegir entre: (a) un paquete de explorador de mazmorras o (b) un paquete de explorador."
    },
    Hechicero: {
      name: 'Hechicero', hitDie: 6, saves: ['CON', 'CAR'],
      armor: [], weapons: { categories: [], extra: ['daga', 'dardo', 'honda', 'baston', 'ballestaLigera'] },
      skills: { count: 2, from: ['arcanos', 'engano', 'perspicacia', 'intimidacion', 'persuasion', 'religion'] },
      caster: { kind: 'full', ability: 'CAR', cantrips: [4, 4, 4, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6], known: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 12, 13, 13, 14, 14, 15, 15, 15, 15] },
      subclass: { label: 'Origen hechicero', options: ['draconico'] },
      features: [
        { name: 'Lanzamiento de conjuros', text: 'Conocés conjuros de la lista de hechicero y los lanzás con Carisma. Un canalizador arcano te sirve de foco.' },
        { name: 'Origen hechicero', text: 'Tu magia innata tiene un origen que te da rasgos propios.' }
      ],
      equipment: "-Una ballesta ligera y 20 virotes O cualquier arma sencilla\n-Un saquito de componentes O un canalizador arcano\n-Un paquete de explorador de mazmorras O un paquete de explorador\n-Dos dagas"
    },
    Mago: {
      name: 'Mago', hitDie: 6, saves: ['INT', 'SAB'],
      armor: [], weapons: { categories: [], extra: ['daga', 'dardo', 'honda', 'baston', 'ballestaLigera'] },
      skills: { count: 2, from: ['arcanos', 'historia', 'perspicacia', 'investigacion', 'medicina', 'religion'] },
      caster: { kind: 'full', ability: 'INT', cantrips: [3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5], prepared: 'level', spellbook: 6 },
      features: [
        { name: 'Lanzamiento de conjuros', text: 'Tenés un libro de conjuros con seis conjuros de nivel 1. Cada día preparás de tu libro Inteligencia + nivel conjuros y los lanzás con Inteligencia. Podés lanzar como ritual los conjuros rituales del libro sin prepararlos.' },
        { name: 'Recuperación arcana', text: 'Una vez al día, al terminar un descanso corto, recuperás espacios de conjuro cuya suma de niveles no supere la mitad de tu nivel de mago (redondeando hacia arriba).' }
      ],
      equipment: "-Un baston O una daga\n-Un saquito de componentes O un canalizador arcano\n-Un paquete de erudito O un paquete de explorador\n-Un libro de conjuros"
    },
    Monje: {
      name: 'Monje', hitDie: 8, saves: ['FUE', 'DES'],
      armor: [], weapons: { categories: [SIMPLE], extra: ['espadaCorta'] },
      tools: 'Unas herramientas de artesano o un instrumento musical',
      skills: { count: 2, from: ['acrobacias', 'atletismo', 'historia', 'perspicacia', 'religion', 'sigilo'] },
      unarmored: 'SAB', martialArts: [4, 4, 4, 4, 6, 6, 6, 6, 6, 6, 8, 8, 8, 8, 8, 8, 10, 10, 10, 10],
      features: [
        { name: 'Defensa sin armadura', text: 'Sin armadura ni escudo, tu CA es 10 + Destreza + Sabiduría.' },
        { name: 'Artes marciales', text: 'Sin armadura ni escudo, con golpes sin armas o armas de monje podés usar Destreza en vez de Fuerza, tu golpe sin armas hace 1d4 y, tras atacar con la acción Atacar, podés dar un golpe sin armas como acción adicional.', action: { kind: 'bonus', label: 'Golpe sin armas extra (Artes marciales)' } }
      ],
      equipment: "A elegir entre: (a) una espada corta o (b) un arma sencilla a tu elección.\nA elegir entre: (a) un paquete de explorador de mazmorras o (b) un paquete de explorador.\n10 dardos."
    },
    Paladin: {
      name: 'Paladín', hitDie: 10, saves: ['SAB', 'CAR'],
      armor: ['ligera', 'media', 'pesada', 'escudos'], weapons: { categories: [SIMPLE, MARTIAL], extra: [] },
      skills: { count: 2, from: ['atletismo', 'perspicacia', 'intimidacion', 'medicina', 'persuasion', 'religion'] },
      caster: { kind: 'half', ability: 'CAR', cantrips: null, prepared: 'halfLevel' },
      features: [
        { name: 'Sentido divino', text: 'Acción: hasta el final de tu próximo turno sabés dónde hay celestiales, infernales o muertos vivientes a 60 pies que no estén tras cobertura total. Usos: 1 + Carisma por descanso largo.', action: { kind: 'action', label: 'Sentido divino' } },
        { name: 'Imposición de manos', text: 'Acción: tenés una reserva de 5 × nivel puntos de golpe para curar por toque; con 5 puntos curás una enfermedad o neutralizás un veneno. Se recupera con un descanso largo.', action: { kind: 'action', label: 'Imposición de manos (reserva 5 × nivel)' } }
      ],
      equipment: "A elegir entre: (a) un arma marcial a tu elección y un escudo o (b) dos armas marciales a tu elección.\nA elegir entre: (a) cinco jabalinas o (b) un arma sencilla cuerpo a cuerpo a tu elección.\nA elegir entre: (a) un paquete de sacerdote o (b) un paquete de explorador.\nCota de mallas y símbolo sagrado (especificar)."
    },
    Picaro: {
      name: 'Pícaro', hitDie: 8, saves: ['DES', 'INT'],
      armor: ['ligera'], weapons: { categories: [SIMPLE], extra: ['ballestaDeMano', 'espadaLarga', 'estoque', 'espadaCorta'] },
      tools: 'Herramientas de ladrón',
      skills: { count: 4, from: ['acrobacias', 'atletismo', 'engano', 'perspicacia', 'intimidacion', 'investigacion', 'percepcion', 'interpretacion', 'persuasion', 'juegoDeManos', 'sigilo'] },
      expertise: 2,
      features: [
        { name: 'Pericia', text: 'Elegís dos habilidades en las que seas competente: tu bonificador de competencia se duplica en ellas.' },
        { name: 'Ataque furtivo (1d6)', text: 'Una vez por turno, sumás 1d6 al daño de un ataque con arma sutil o a distancia si tenés ventaja, o si un aliado está a 5 pies del objetivo y no tenés desventaja.' },
        { name: 'Jerga de ladrones', text: 'Conocés el argot y las señales secretas del hampa.' }
      ],
      equipment: "A elegir entre: (a) una espada corta o (b) un estoque.\nA elegir entre: (a) un arco corto y un carcaj con 20 flechas o (b) una espada corta.\nA elegir entre: (a) un paquete de ladrón, (b) un paquete de explorador de mazmorras o (c) un paquete de explorador.\nArmadura de cuero, dos dagas y herramientas de ladrón."
    },
    Pugilista: {
      name: 'Pugilista', own: true, hitDie: 8, saves: ['FUE', 'CON'],
      armor: ['ligera'], weapons: { categories: [SIMPLE], extra: [] },
      skills: { count: 2, from: ['acrobacias', 'atletismo', 'engano', 'intimidacion', 'juegoDeManos', 'percepcion', 'perspicacia', 'sigilo'] },
      unarmedDie: 6,
      features: [
        { name: 'Puños de pelea', text: 'Tus golpes sin armas hacen 1d6 contundente y podés usar Fuerza o Destreza para atacar con ellos. Tras atacar con la acción Atacar, podés dar un golpe sin armas como acción adicional.', action: { kind: 'bonus', label: 'Golpe sin armas extra (Puños de pelea)' } },
        { name: 'Rasgos de la Cripta', text: 'El Pugilista es una clase propia del servidor: el resto de sus rasgos figura en la guía de la Cripta.' }
      ],
      equipment: "(a) Una armadura de cuero O (b) cualquier arma simple.\n(a) Un pack de explorador O (b) un pack de saqueador de mazmorras."
    }
  };

  // Subclases de nivel 1 del SRD 5.1. "Otra" la revisa un DM y no aplica mecánica automática.
  const SUBCLASSES = {
    vida: {
      name: 'Dominio de la Vida', class: 'Clerigo', armor: ['pesada'],
      features: [
        { name: 'Competencia adicional', text: 'Sos competente con armadura pesada.' },
        { name: 'Discípulo de la vida', text: 'Tus conjuros de curación de nivel 1 o superior curan además 2 + el nivel del conjuro.' }
      ]
    },
    draconico: {
      name: 'Linaje dracónico', class: 'Hechicero', hpPerLevel: 1, unarmoredBase: 13,
      features: [
        { name: 'Ancestro dragón', text: 'Elegís un tipo de dragón: hablás dracónico y duplicás la competencia en pruebas de Carisma al tratar con dragones.' },
        { name: 'Resistencia dracónica', text: 'Tus PG máximos suben 1 por nivel de hechicero y, sin armadura, tu CA es 13 + Destreza.' }
      ]
    },
    infernal: {
      name: 'El Infernal', class: 'Brujo', expandedSpells: ['burning-hands', 'command'],
      features: [
        { name: 'Lista ampliada', text: 'Podés elegir Manos ardientes y Orden imperiosa como conjuros de brujo.' },
        { name: 'Bendición del oscuro', text: 'Cuando dejás a una criatura hostil a 0 PG, ganás PG temporales iguales a tu Carisma + tu nivel de brujo (mín. 1).' }
      ]
    }
  };

  // Conjuros que la subclase deja siempre preparados (PHB, Xanathar y Tasha). No gastan cupo.
  // Clérigo: se ganan a nivel 1, 3, 5, 7 y 9. Paladín: a nivel 3, 5, 9, 13 y 17.
  const GRANT_LEVELS = { Clerigo: [1, 3, 5, 7, 9], Paladin: [3, 5, 9, 13, 17] };
  const GRANTED = {
    Clerigo: {
      vida: 'bless cure-wounds, lesser-restoration spiritual-weapon, beacon-of-hope revivify, death-ward guardian-of-faith, mass-cure-wounds raise-dead',
      conocimiento: 'command identify, augury suggestion, nondetection speak-with-dead, arcane-eye confusion, legend-lore scrying',
      engano: 'charm-person disguise-self, mirror-image pass-without-trace, blink dispel-magic, dimension-door polymorph, dominate-person modify-memory',
      guerra: 'divine-favor shield-of-faith, magic-weapon spiritual-weapon, crusaders-mantle spirit-guardians, freedom-of-movement stoneskin, flame-strike hold-monster',
      luz: 'burning-hands faerie-fire, flaming-sphere scorching-ray, daylight fireball, guardian-of-faith wall-of-fire, flame-strike scrying',
      naturaleza: 'animal-friendship speak-with-animals, barkskin spike-growth, plant-growth wind-wall, dominate-beast grasping-vine, insect-plague tree-stride',
      muerte: 'false-life ray-of-sickness, blindness-deafness ray-of-enfeeblement, animate-dead vampiric-touch, blight death-ward, antilife-shell cloudkill',
      tempestad: 'fog-cloud thunderwave, gust-of-wind shatter, call-lightning sleet-storm, control-water ice-storm, destructive-wave insect-plague',
      forja: 'identify searing-smite, heat-metal magic-weapon, elemental-weapon protection-from-energy, fabricate wall-of-fire, animate-objects creation',
      tumba: 'bane false-life, gentle-repose ray-of-enfeeblement, revivify vampiric-touch, blight death-ward, antilife-shell raise-dead',
      crepusculo: 'faerie-fire sleep, moonbeam see-invisibility, aura-of-vitality tiny-hut, aura-of-life greater-invisibility, circle-of-power mislead',
      orden: 'command heroism, hold-person zone-of-truth, mass-healing-word slow, compulsion locate-creature, commune dominate-person',
      paz: 'heroism sanctuary, aid warding-bond, beacon-of-hope sending, aura-of-purity resilient-sphere, greater-restoration telepathic-bond'
    },
    Paladin: {
      rompejuramentos: 'hellish-rebuke inflict-wounds, crown-of-madness darkness, animate-dead bestow-curse, blight confusion, contagion dominate-person',
      devocion: 'protection-from-evil-and-good sanctuary, lesser-restoration zone-of-truth, beacon-of-hope dispel-magic, freedom-of-movement guardian-of-faith, commune flame-strike',
      antiguos: 'ensnaring-strike speak-with-animals, misty-step moonbeam, plant-growth protection-from-energy, ice-storm stoneskin, commune-with-nature tree-stride',
      venganza: 'bane hunters-mark, hold-person misty-step, haste protection-from-energy, banishment dimension-door, hold-monster scrying',
      corona: 'command compelled-duel, warding-bond zone-of-truth, aura-of-vitality spirit-guardians, banishment guardian-of-faith, circle-of-power geas',
      conquista: 'armor-of-agathys command, hold-person spiritual-weapon, bestow-curse fear, dominate-beast stoneskin, cloudkill dominate-person',
      redencion: 'sanctuary sleep, calm-emotions hold-person, counterspell hypnotic-pattern, resilient-sphere stoneskin, hold-monster wall-of-force',
      gloria: 'guiding-bolt heroism, enhance-ability magic-weapon, haste protection-from-energy, compulsion freedom-of-movement, commune flame-strike',
      vigilantes: 'alarm detect-magic, moonbeam see-invisibility, counterspell nondetection, aura-of-purity banishment, hold-monster scrying'
    }
  };

  /** Ids de los conjuros que da la subclase a ese nivel de esa clase. */
  function grantedSpells(subclass, classKey, level) {
    const list = GRANTED[classKey]?.[subclass];
    if (!list) return [];
    return list.split(',').filter((_, i) => level >= GRANT_LEVELS[classKey][i]).flatMap((g) => g.trim().split(' '));
  }

  // classes: qué clases lo pueden elegir. book: libro que tiene que estar activo (sin book = Manual básico).
  const GPE = ['Guerrero', 'Paladin', 'Explorador'];
  const FIGHTING_STYLES = {
    tiro: { name: 'Combate a distancia', classes: ['Guerrero', 'Explorador'], text: '+2 a las tiradas de ataque con armas a distancia.' },
    defensa: { name: 'Defensa', classes: GPE, text: '+1 a la CA mientras llevás armadura.' },
    duelo: { name: 'Duelo', classes: GPE, text: '+2 al daño con un arma cuerpo a cuerpo en una mano si no empuñás otra arma.' },
    armasGrandes: { name: 'Armas a dos manos', classes: ['Guerrero', 'Paladin'], text: 'Con armas a dos manos o versátiles empuñadas a dos manos, podés volver a tirar los 1 y 2 de daño.' },
    proteccion: { name: 'Protección', classes: ['Guerrero', 'Paladin'], text: 'Con escudo, como reacción imponés desventaja a un ataque contra una criatura a 5 pies de vos.' },
    dosArmas: { name: 'Combate con dos armas', classes: ['Guerrero', 'Explorador'], text: 'Sumás tu modificador de característica al daño del segundo ataque.' },
    ciego: { name: 'Combate a ciegas', classes: GPE, book: 'tasha', text: 'Tenés visión ciega hasta 10 pies.' },
    interceptar: { name: 'Interceptar', classes: ['Guerrero', 'Paladin'], book: 'tasha', text: 'Con escudo o arma, tu reacción reduce el daño que recibe alguien a 5 pies en 1d10 + competencia.' },
    arrojadizas: { name: 'Armas arrojadizas', classes: ['Guerrero', 'Explorador'], book: 'tasha', text: 'Sacás el arma como parte del ataque y sumás +2 al daño al arrojarla.' },
    sinArmas: { name: 'Pelea sin armas', classes: ['Guerrero'], book: 'tasha', text: 'Tus golpes sin armas hacen 1d6 (1d8 con las manos libres) y dañás a quien tengas agarrado.' },
    tecnica: { name: 'Técnica superior', classes: ['Guerrero'], book: 'tasha', text: 'Aprendés una maniobra de Maestro de batalla y ganás un dado de superioridad d6.' },
    druidico: { name: 'Guerrero druídico', classes: ['Explorador'], book: 'tasha', cantrips: 'Druida', text: 'Aprendés dos trucos de druida, que lanzás con Sabiduría.' },
    bendito: { name: 'Guerrero bendito', classes: ['Paladin'], book: 'tasha', cantrips: 'Clerigo', text: 'Aprendés dos trucos de clérigo, que lanzás con Carisma.' }
  };
  const STYLE_LEVEL = { Guerrero: 1, Explorador: 2, Paladin: 2 };

  // Rasgos opcionales del explorador (Caldero de Tasha), resumidos con palabras de La Cripta.
  // replaces: el rasgo del Manual al que sustituye.
  const OPTIONAL_FEATURES = {
    Explorador: [
      { id: 'enemigoSenalado', level: 1, name: 'Enemigo señalado', replaces: 'Enemigo predilecto',
        text: 'Al impactar, marcás al objetivo (concentración): una vez por turno le hacés 1d4 extra (1d6 en nivel 6, 1d8 en 14). Usos: tu competencia por descanso largo.' },
      { id: 'exploradorDiestro', level: 1, name: 'Explorador diestro', replaces: 'Explorador nato',
        text: 'Pericia en una habilidad y dos idiomas. En nivel 6: +5 pies de velocidad y velocidad de trepar y nadar. En nivel 10: puntos de golpe temporales y menos agotamiento.' },
      { id: 'conscienciaPrimordial', level: 3, name: 'Consciencia primordial', replaces: 'Consciencia primigenia',
        text: 'Aprendés conjuros extra que no cuentan entre los conocidos y lanzás cada uno una vez por descanso largo sin gastar espacio.',
        spells: [[3, 'speak-with-animals'], [5, 'beast-sense'], [9, 'speak-with-plants'], [13, 'locate-creature'], [17, 'commune-with-nature']] },
      { id: 'veloNaturaleza', level: 10, name: 'Velo de la naturaleza', replaces: 'Ocultarse a plena vista',
        text: 'Acción adicional: sos invisible hasta el inicio de tu próximo turno. Usos: tu competencia por descanso largo.' }
    ]
  };

  // Compañero primigenio del Señor de las Bestias (alternativa de Tasha al compañero del Manual).
  const PRIMAL_COMPANIONS = {
    tierra: { name: 'Bestia de la tierra', hp: 5, dice: '1d8', bonus: 2, attack: 'Zarpazo', speed: '40 pies, trepar 40' },
    mar: { name: 'Bestia del mar', hp: 5, dice: '1d6', bonus: 2, attack: 'Apresar', speed: '5 pies, nadar 60' },
    aire: { name: 'Bestia del cielo', hp: 4, dice: '1d4', bonus: 3, attack: 'Desgarrar', speed: '10 pies, volar 60' }
  };

  // ─────────────── Armas y armaduras (SRD 5.1) ───────────────
  // match: expresión sobre el texto del equipo en minúsculas y sin tildes.
  const WEAPONS = [
    { id: 'garrote', name: 'Garrote', cat: SIMPLE, ranged: false, dice: '1d4', type: 'contundente', props: ['ligera'], match: 'garrote' },
    { id: 'daga', name: 'Daga', cat: SIMPLE, ranged: false, dice: '1d4', type: 'perforante', props: ['sutil', 'ligera', 'arrojadiza (20/60 pies)'], finesse: true, match: 'dagas?\\b' },
    { id: 'granClava', name: 'Gran clava', cat: SIMPLE, ranged: false, dice: '1d8', type: 'contundente', props: ['a dos manos'], match: 'gran clava' },
    { id: 'hachaDeMano', name: 'Hacha de mano', cat: SIMPLE, ranged: false, dice: '1d6', type: 'cortante', props: ['ligera', 'arrojadiza (20/60 pies)'], match: 'hachas? de manos?' },
    { id: 'jabalina', name: 'Jabalina', cat: SIMPLE, ranged: false, dice: '1d6', type: 'perforante', props: ['arrojadiza (30/120 pies)'], match: 'jabalinas?' },
    { id: 'martilloLigero', name: 'Martillo ligero', cat: SIMPLE, ranged: false, dice: '1d4', type: 'contundente', props: ['ligera', 'arrojadiza (20/60 pies)'], match: 'martillos? ligeros?' },
    { id: 'maza', name: 'Maza', cat: SIMPLE, ranged: false, dice: '1d6', type: 'contundente', props: [], match: '\\bmaza\\b(?! de armas)' },
    { id: 'baston', name: 'Bastón', cat: SIMPLE, ranged: false, dice: '1d6', type: 'contundente', props: ['versátil (1d8)'], match: 'baston' },
    { id: 'hoz', name: 'Hoz', cat: SIMPLE, ranged: false, dice: '1d4', type: 'cortante', props: ['ligera'], match: '\\bhoz\\b' },
    { id: 'lanza', name: 'Lanza', cat: SIMPLE, ranged: false, dice: '1d6', type: 'perforante', props: ['arrojadiza (20/60 pies)', 'versátil (1d8)'], match: '\\blanzas?\\b(?! de caballeria)' },
    { id: 'ballestaLigera', name: 'Ballesta ligera', cat: SIMPLE, ranged: true, dice: '1d8', type: 'perforante', props: ['munición (80/320 pies)', 'recarga', 'a dos manos'], match: 'ballestas? ligeras?' },
    { id: 'dardo', name: 'Dardo', cat: SIMPLE, ranged: true, dice: '1d4', type: 'perforante', props: ['sutil', 'arrojadiza (20/60 pies)'], finesse: true, match: 'dardos?' },
    { id: 'arcoCorto', name: 'Arco corto', cat: SIMPLE, ranged: true, dice: '1d6', type: 'perforante', props: ['munición (80/320 pies)', 'a dos manos'], match: 'arcos? cortos?' },
    { id: 'honda', name: 'Honda', cat: SIMPLE, ranged: true, dice: '1d4', type: 'contundente', props: ['munición (30/120 pies)'], match: '\\bhondas?\\b' },
    { id: 'hachaDeBatalla', name: 'Hacha de batalla', cat: MARTIAL, ranged: false, dice: '1d8', type: 'cortante', props: ['versátil (1d10)'], match: 'hachas? de batalla' },
    { id: 'mangual', name: 'Mangual', cat: MARTIAL, ranged: false, dice: '1d8', type: 'contundente', props: [], match: 'mangual' },
    { id: 'hachaADosManos', name: 'Hacha a dos manos', cat: MARTIAL, ranged: false, dice: '1d12', type: 'cortante', props: ['pesada', 'a dos manos'], match: 'hachas? a dos manos' },
    { id: 'espadon', name: 'Espadón', cat: MARTIAL, ranged: false, dice: '2d6', type: 'cortante', props: ['pesada', 'a dos manos'], match: 'espadon' },
    { id: 'alabarda', name: 'Alabarda', cat: MARTIAL, ranged: false, dice: '1d10', type: 'cortante', props: ['pesada', 'alcance', 'a dos manos'], match: 'alabarda' },
    { id: 'espadaLarga', name: 'Espada larga', cat: MARTIAL, ranged: false, dice: '1d8', type: 'cortante', props: ['versátil (1d10)'], match: 'espadas? largas?' },
    { id: 'martilloDeGuerra', name: 'Martillo de guerra', cat: MARTIAL, ranged: false, dice: '1d8', type: 'contundente', props: ['versátil (1d10)'], match: 'martillos? de guerra' },
    { id: 'lucero', name: 'Lucero del alba', cat: MARTIAL, ranged: false, dice: '1d8', type: 'perforante', props: [], match: 'lucero del alba|maza de armas' },
    { id: 'estoque', name: 'Estoque', cat: MARTIAL, ranged: false, dice: '1d8', type: 'perforante', props: ['sutil'], finesse: true, match: 'estoque' },
    { id: 'cimitarra', name: 'Cimitarra', cat: MARTIAL, ranged: false, dice: '1d6', type: 'cortante', props: ['sutil', 'ligera'], finesse: true, match: 'cimitarra' },
    { id: 'espadaCorta', name: 'Espada corta', cat: MARTIAL, ranged: false, dice: '1d6', type: 'perforante', props: ['sutil', 'ligera'], finesse: true, match: 'espadas? cortas?' },
    { id: 'tridente', name: 'Tridente', cat: MARTIAL, ranged: false, dice: '1d6', type: 'perforante', props: ['arrojadiza (20/60 pies)', 'versátil (1d8)'], match: 'tridente' },
    { id: 'picoDeGuerra', name: 'Pico de guerra', cat: MARTIAL, ranged: false, dice: '1d8', type: 'perforante', props: [], match: 'pico de guerra' },
    { id: 'latigo', name: 'Látigo', cat: MARTIAL, ranged: false, dice: '1d4', type: 'cortante', props: ['sutil', 'alcance'], finesse: true, match: 'latigo' },
    { id: 'ballestaDeMano', name: 'Ballesta de mano', cat: MARTIAL, ranged: true, dice: '1d6', type: 'perforante', props: ['munición (30/120 pies)', 'ligera', 'recarga'], match: 'ballestas? de mano' },
    { id: 'ballestaPesada', name: 'Ballesta pesada', cat: MARTIAL, ranged: true, dice: '1d10', type: 'perforante', props: ['munición (100/400 pies)', 'pesada', 'recarga', 'a dos manos'], match: 'ballestas? pesadas?' },
    { id: 'arcoLargo', name: 'Arco largo', cat: MARTIAL, ranged: true, dice: '1d8', type: 'perforante', props: ['munición (150/600 pies)', 'pesada', 'a dos manos'], match: 'arcos? largos?' }
  ];

  // Orden importa: lo más específico primero ("cuero tachonado" antes que "cuero").
  const ARMORS = [
    { id: 'cueroTachonado', name: 'Cuero tachonado', type: 'ligera', base: 12, dexMax: null, match: 'cuero tachonado' },
    { id: 'acolchada', name: 'Acolchada', type: 'ligera', base: 11, dexMax: null, match: 'acolchada' },
    { id: 'cuero', name: 'Armadura de cuero', type: 'ligera', base: 11, dexMax: null, match: 'armadura de cuero|^cuero$' },
    { id: 'pieles', name: 'Pieles', type: 'media', base: 12, dexMax: 2, match: 'armadura de pieles' },
    { id: 'camisote', name: 'Camisote de mallas', type: 'media', base: 13, dexMax: 2, match: 'camisote' },
    { id: 'escamas', name: 'Cota de escamas', type: 'media', base: 14, dexMax: 2, match: 'cota de escamas' },
    { id: 'coraza', name: 'Coraza', type: 'media', base: 14, dexMax: 2, match: 'coraza' },
    { id: 'semiplacas', name: 'Semiplacas', type: 'media', base: 15, dexMax: 2, match: 'semiplacas' },
    { id: 'anillas', name: 'Cota de anillas', type: 'pesada', base: 14, dexMax: 0, match: 'cota de anillas' },
    { id: 'mallas', name: 'Cota de mallas', type: 'pesada', base: 16, dexMax: 0, strength: 13, match: 'cota de mallas?' },
    { id: 'bandas', name: 'Cota de bandas', type: 'pesada', base: 17, dexMax: 0, strength: 15, match: 'cota de bandas' },
    { id: 'placas', name: 'Armadura de placas', type: 'pesada', base: 18, dexMax: 0, strength: 15, match: 'armadura de placas|armadura completa' }
  ];
  const SHIELD = { id: 'escudo', name: 'Escudo', bonus: 2, match: '\\bescudo\\b' };

  // ─────────────── Particularidades de raza ───────────────
  // Velocidad en pies (por defecto 30) y rasgos con efecto en la ficha.
  const RACE_SPEED = [
    [/^mediano/i, 25], [/^gnomo/i, 25], [/^enano/i, 25], [/duergar/i, 25],
    [/^elfo de los bosques/i, 35], [/^leonino/i, 35], [/^centauro/i, 40]
  ];
  const RACE_SPECIAL = {
    'Enano de las colinas': { hpPerLevel: 1, trait: 'Dureza enana: +1 PG máximo por nivel.' },
    'Hombre lagarto': { naturalArmor: 13, trait: 'Armadura natural: sin armadura, CA 13 + Destreza.' },
    'Thri-kreen': { naturalArmor: 13, trait: 'Caparazón camaleónico: sin armadura, CA 13 + Destreza.' },
    'Tortoga': { flatArmor: 17, trait: 'Caparazón: CA 17 fija; no puede usar armadura.' }
  };
  // Armas naturales que aparecen en "extras" de la raza.
  const NATURAL_WEAPONS = [
    { match: /garras de gato/i, name: 'Garras de gato', dice: '1d4', type: 'cortante' },
    { match: /garras/i, name: 'Garras', dice: '1d4', type: 'cortante' },
    { match: /cuernos/i, name: 'Cuernos', dice: '1d6', type: 'perforante' },
    { match: /cascos/i, name: 'Cascos', dice: '1d6', type: 'contundente' },
    { match: /embestir/i, name: 'Embestida', dice: '1d4', type: 'contundente' },
    { match: /dientes afilados/i, name: 'Mordisco', dice: '1d4', type: 'perforante' },
    { match: /mordisco/i, name: 'Mordisco vampírico', dice: '1d4', type: 'perforante' },
    { match: /cola de obsidiana/i, name: 'Cola de obsidiana', dice: '1d6', type: 'contundente' }
  ];


  // ─────────────── Peso del equipo inicial (lb, SRD 5.1) ───────────────
  // Por id de arma o armadura del catálogo; el resto del equipo inicial se busca en GEAR_WEIGHT.
  const ITEM_WEIGHT = {
    garrote: 2, daga: 1, granClava: 10, hachaDeMano: 2, jabalina: 2, martilloLigero: 2, maza: 4, baston: 4, hoz: 2, lanza: 3,
    ballestaLigera: 5, dardo: 0.25, arcoCorto: 2, honda: 0, hachaDeBatalla: 4, mangual: 2, hachaADosManos: 7, espadon: 6,
    alabarda: 6, espadaLarga: 3, martilloDeGuerra: 2, lucero: 4, estoque: 2, cimitarra: 3, espadaCorta: 2, tridente: 4,
    picoDeGuerra: 2, latigo: 3, ballestaDeMano: 3, ballestaPesada: 18, arcoLargo: 2,
    cueroTachonado: 13, acolchada: 8, cuero: 10, pieles: 12, camisote: 20, escamas: 45, coraza: 20, semiplacas: 40,
    anillas: 40, mallas: 55, bandas: 60, placas: 65, escudo: 6
  };
  // [expresión sobre el texto normalizado (sin tildes, minúsculas), lb por unidad]
  const GEAR_WEIGHT = [
    [/paquete de explorador/, 59], [/paquete de mazmorras|paquete de dungeon/, 61.5], [/paquete de sacerdote/, 24],
    [/paquete de erudito/, 10], [/paquete de artista|paquete de animador/, 38], [/paquete de diplomatico/, 36],
    [/paquete de ladron|paquete de asaltante/, 44.5], [/libro de conjuros/, 3], [/saquito de componentes|bolsa de componentes/, 2],
    [/canalizador arcano|foco arcano/, 1], [/canalizador druidico|foco druidico/, 1], [/simbolo sagrado/, 1],
    [/flechas/, 0.05], [/virotes/, 0.075], [/mochila/, 5], [/saco de dormir/, 7], [/cuerda/, 10], [/antorcha/, 1],
    [/raciones/, 2], [/odre|pellejo/, 5], [/ropa/, 3], [/herramientas de ladron/, 1], [/herramientas de artesano/, 5],
    [/instrumento|laud|flauta|tambor/, 3], [/kit de herboristeria|kit de sanador/, 3], [/bolsa|bolsita/, 1],
    [/incienso/, 0], [/pergamino|carta|nota/, 0], [/trampa/, 25]
  ];


  // ─────────────── Rasgos raciales del SRD 5.1 (redactados con nuestras palabras) ───────────────
  // [patrón del nombre de raza, patrón que la excluye o null, rasgos]
  const DARKVISION = { name: 'Visión en la oscuridad', text: 'Ves en luz tenue a 60 pies como si fuera luz brillante, y en la oscuridad como si fuera luz tenue. En la oscuridad no distinguís colores, solo tonos de gris.' };
  const FEY_ANCESTRY = { name: 'Linaje feérico', text: 'Tenés **ventaja** en las salvaciones para no quedar *hechizado*, y la magia no puede dormirte.' };
  const RACE_TRAITS = [
    [/^drac[oó]nido rapaz/i, null, [
      { ...DARKVISION, srd: false },
      { srd: false, name: "Asalto vengativo", text: "Cuando una criatura a tu alcance te hace daño, podés usar tu reacción para atacarla con un arma. Una vez por descanso." },
      { srd: false, name: "Arma de aliento", text: "Como los dracónidos, exhalás energía según tu ascendencia. Este linaje no tiene resistencia al daño." }
    ]],
    [/^drac[oó]nido sangredraco/i, null, [
      { ...DARKVISION, srd: false },
      { srd: false, name: "Presencia contundente", text: "Cuando hacés una prueba de Carisma (Intimidación o Persuasión), podés darte ventaja. Una vez por descanso." },
      { srd: false, name: "Arma de aliento", text: "Como los dracónidos, exhalás energía según tu ascendencia. Este linaje no tiene resistencia al daño." }
    ]],
    [/^elfo p[aá]lido/i, null, [
      { srd: false, name: "Sentido incisivo", text: "Ventaja en las pruebas de Inteligencia (Investigación) y Sabiduría (Perspicacia)." },
      { srd: false, name: "Bendición de la Tejedora de la Luna", text: "Conocés Luz; a nivel 3 lanzás Dormir y a nivel 5 Invisibilidad (sobre vos), cada uno una vez por descanso largo." }
    ]],
    [/^mediano lotusden/i, null, [
      { srd: false, name: "Hijo del bosque", text: "Conocés Saber druídico; a nivel 3 lanzás Enredar y a nivel 5 Crecimiento de espinas, cada uno una vez por descanso largo." },
      { srd: false, name: "Paso del bosque", text: "No se te puede rastrear por medios no mágicos y el terreno difícil de plantas no mágicas no te frena." }
    ]],
    [/^búhonido/i, null, [
      { ...DARKVISION, srd: false, text: DARKVISION.text.replace('60', '120') },
      { srd: false, name: 'Vuelo', text: 'Tenés velocidad de vuelo igual a la de caminar mientras no lleves armadura media ni pesada.' }
    ]],
    [/^forjado de guerra/i, null, [
      { srd: false, name: 'Resistencia artificial', text: 'Ventaja contra envenenamiento y resistencia al daño de veneno. No necesitás comer, beber ni respirar, sos inmune a enfermedades y la magia no puede dormirte.' },
      { srd: false, name: 'Descanso del centinela', text: 'En un descanso largo pasás 6 horas inmóvil pero consciente.' },
      { srd: false, name: 'Protección integrada', text: 'Sumás **+1 a la CA** (anotalo en la ficha). Tu armadura se integra al cuerpo tras 1 hora y no te la pueden quitar sin tu permiso.' }
    ]],
    [/^híbrido símico/i, null, [
      { ...DARKVISION, srd: false, text: DARKVISION.text.replace('60', '60') },
      { srd: false, name: 'Mejora animal', text: 'A nivel 1 elegís una: planeo de mantarraya, trepador ágil (trepás a tu velocidad) o adaptación acuática. A nivel 5 sumás otra: apéndices para agarrar, caparazón (+1 CA sin armadura pesada) o escupir ácido.' }
    ]],
    [/^kalashtar/i, null, [
      { srd: false, name: 'Mente dual', text: 'Ventaja en las salvaciones de Sabiduría.' },
      { srd: false, name: 'Disciplina mental', text: 'Resistencia al daño psíquico.' },
      { srd: false, name: 'Vínculo mental', text: 'Hablás por telepatía con una criatura que veas a 10 pies por nivel.' },
      { srd: false, name: 'Separado de los sueños', text: 'No soñás y sos inmune a efectos que requieran que sueñes.' }
    ]],
    [/^kender/i, null, [
      { srd: false, name: 'Intrépido', text: 'Ventaja contra quedar asustado; una vez por descanso largo podés convertir una salvación fallida contra miedo en éxito.' },
      { srd: false, name: 'Provocación', text: 'Como acción adicional burlás a una criatura a 60 pies: si falla una salvación de Sabiduría, ataca con desventaja a otros que no seas vos hasta tu próximo turno. Usos: tu competencia por descanso largo.' }
    ]],
    [/^leonino/i, null, [
      { ...DARKVISION, srd: false, text: DARKVISION.text.replace('60', '60') },
      { srd: false, name: 'Rugido intimidante', text: 'Como acción adicional asustás a las criaturas que elijas a 10 pies (salvación de Sabiduría CD 8 + competencia + Constitución) hasta el final de tu próximo turno. Una vez por descanso corto o largo.' }
    ]],
    [/^loxodonte/i, null, [
      { srd: false, name: 'Complexión poderosa', text: 'Contás como una talla más para cargar, empujar y arrastrar.' },
      { srd: false, name: 'Serenidad', text: 'Ventaja en las salvaciones contra hechizo y miedo.' },
      { srd: false, name: 'Armadura natural', text: 'Sin armadura, tu CA es 12 + Constitución (anotalo en la ficha).' },
      { srd: false, name: 'Trompa', text: 'Agarrás y manipulás objetos simples con la trompa y la usás como tubo para respirar.' },
      { srd: false, name: 'Olfato agudo', text: 'Ventaja en Percepción, Supervivencia e Investigación que dependan del olfato.' }
    ]],
    [/^thri-kreen/i, null, [
      { ...DARKVISION, srd: false, text: DARKVISION.text.replace('60', '60') },
      { srd: false, name: 'Camuflaje', text: 'Con una acción cambiás el color de tu caparazón y ganás ventaja en Sigilo para esconderte.' },
      { srd: false, name: 'Brazos secundarios', text: 'Dos brazos menores para manipular objetos o usar armas ligeras.' },
      { srd: false, name: 'Sin sueño', text: 'No necesitás dormir.' },
      { srd: false, name: 'Telepatía', text: 'Transmitís pensamientos a criaturas que veas cerca, sin necesidad de hablar.' }
    ]],
    [/^enano|duergar/i, null, [
      DARKVISION,
      { name: 'Resistencia enana', text: 'Tenés **ventaja** en las salvaciones contra veneno y **resistencia** al daño de veneno.' },
      { name: 'Entrenamiento de combate enano', text: 'Sos competente con el hacha de batalla, el hacha de mano, el martillo ligero y el martillo de guerra.' },
      { name: 'Afinidad con la piedra', text: 'Cuando hacés una prueba de Inteligencia (Historia) sobre el origen de un trabajo en piedra, se te considera competente y sumás **el doble** de tu bonificador por competencia.' },
      { name: 'Paso firme', text: 'Tu velocidad no se reduce por llevar armadura pesada.' }
    ]],
    [/^enano de las colinas/i, null, [{ name: 'Dureza enana', text: 'Tus puntos de golpe máximos aumentan en 1, y en 5 piesás cada vez que subís de nivel.' }]],
    [/^enano de las monta/i, null, [{ name: 'Entrenamiento con armaduras', text: 'Sos competente con armaduras ligeras y medias.' }]],
    [/elfo|eladrin|drow|shadar/i, /semi/i, [
      DARKVISION,
      { name: 'Sentidos agudos', text: 'Sos competente en la habilidad **Percepción**.' },
      FEY_ANCESTRY,
      { name: 'Trance', text: 'No necesitás dormir: meditás 4 horas al día en un estado semiconsciente y obtenés el mismo beneficio que un humano con 8 horas de sueño.' }
    ]],
    [/^alto elfo/i, null, [
      { name: 'Entrenamiento con armas élficas', text: 'Sos competente con la espada larga, la espada corta, el arco corto y el arco largo.' },
      { name: 'Truco', text: 'Conocés un truco de la lista del mago. Tu característica para lanzarlo es la **Inteligencia**.' },
      { name: 'Idioma adicional', text: 'Hablás, leés y escribís un idioma más a tu elección.' }
    ]],
    [/^elfo de los bosques/i, null, [
      { name: 'Entrenamiento con armas élficas', text: 'Sos competente con la espada larga, la espada corta, el arco corto y el arco largo.' },
      { name: 'Pies ligeros', text: 'Tu velocidad base a pie es de 35 pies.' },
      { name: 'Máscara de la naturaleza', text: 'Podés intentar esconderte aunque solo te cubra ligeramente el follaje, la lluvia intensa, la nieve, la niebla u otro fenómeno natural.' }
    ]],
    [/mediano/i, null, [
      { name: 'Afortunado', text: 'Cuando sacás un **1** natural en el d20 de un ataque, una prueba de característica o una salvación, podés volver a tirar el dado y quedarte con el nuevo resultado.' },
      { name: 'Valiente', text: 'Tenés **ventaja** en las salvaciones para no quedar *asustado*.' },
      { name: 'Agilidad mediana', text: 'Podés moverte por el espacio de cualquier criatura de un tamaño mayor que el tuyo.' }
    ]],
    [/mediano pies ligeros/i, null, [{ name: 'Sigilo natural', text: 'Podés intentar esconderte aunque solo te tape una criatura al menos un tamaño mayor que vos.' }]],
    [/mediano fornido/i, null, [{ name: 'Resistencia de los fornidos', text: 'Tenés **ventaja** en las salvaciones contra veneno y **resistencia** al daño de veneno.' }]],
    [/^humano$/i, null, [{ name: 'Versatilidad humana', text: 'Todas tus puntuaciones de característica aumentan en 1.' }]],
    [/^drac[oó]nido$/i, null, [
      { name: 'Ascendencia dracónica', text: 'Elegís un tipo de dragón; define el tipo de daño y la forma de tu arma de aliento y tu resistencia.' },
      { name: 'Arma de aliento', text: 'Con tu acción exhalás energía destructiva: cada criatura en el área hace una salvación (CD 8 + Constitución + competencia). Recibe **2d6** de daño si falla y la mitad si la supera; el daño sube a 3d6 en nivel 6, 4d6 en nivel 11 y 5d6 en nivel 16. Se recupera con un descanso corto o largo.' },
      { name: 'Resistencia al daño', text: 'Tenés **resistencia** al tipo de daño de tu ascendencia.' }
    ]],
    [/^gnomo/i, null, [
      DARKVISION,
      { name: 'Astucia gnoma', text: 'Tenés **ventaja** en las salvaciones de Inteligencia, Sabiduría y Carisma contra la magia.' }
    ]],
    [/^gnomo de las rocas/i, null, [
      { name: 'Saber del artífice', text: 'En las pruebas de Inteligencia (Historia) sobre objetos mágicos, alquímicos o tecnológicos sumás **el doble** de tu bonificador por competencia.' },
      { name: 'Manitas', text: 'Con herramientas de artesano y 1 hora de trabajo podés construir un pequeño mecanismo de juguete, un encendedor o una caja de música (CA 5, 1 PG).' }
    ]],
    [/^semi ?elfo/i, null, [
      DARKVISION, FEY_ANCESTRY,
      { name: 'Versatilidad con habilidades', text: 'Ganás competencia en dos habilidades a tu elección.' }
    ]],
    [/^semiorco/i, null, [
      DARKVISION,
      { name: 'Amenazador', text: 'Sos competente en la habilidad **Intimidación**.' },
      { name: 'Aguante incansable', text: 'Cuando quedás a 0 puntos de golpe sin morir en el acto, podés quedar con **1 PG**. Una vez por descanso largo.' },
      { name: 'Ataques salvajes', text: 'Cuando hacés un crítico con un ataque cuerpo a cuerpo con arma, tirás uno de los dados de daño del arma una vez más y lo sumás al daño del crítico.' }
    ]],
    [/^tiefling/i, null, [
      DARKVISION,
      { name: 'Resistencia infernal', text: 'Tenés **resistencia** al daño de fuego.' },
      { name: 'Legado infernal', text: 'Conocés conjuros innatos que se desbloquean con el nivel (ver *Conjuros raciales*). Se lanzan sin componentes materiales y se recuperan con un descanso largo.' }
    ]]
  ];

  // Rasgo del único trasfondo del SRD 5.1 (Acólito), con nuestras palabras
  // ─────────────── Progresión por nivel (SRD 5.1, nombres de rasgos) ───────────────
  // Una entrada por nivel (1–20), rasgos separados por " · ". "MC" = Mejora de característica.
  // cols: columnas propias de la clase, en función del nivel.
  const MC = 'Mejora de característica';
  const ceilHalf = (l) => Math.ceil(l / 2);
  const step = (l, table) => table.filter(([from]) => l >= from).pop()?.[1] ?? '—';
  const CLASS_PROGRESSION = {
    'Bárbaro': {
      cols: [['Furias', (l) => (l >= 20 ? 'ilimitadas' : step(l, [[1, 2], [3, 3], [6, 4], [12, 5], [17, 6]]))], ['Daño de furia', (l) => step(l, [[1, '+2'], [9, '+3'], [16, '+4']])]],
      levels: ['Furia · Defensa sin armadura', 'Ataque temerario · Sentido del peligro', 'Senda primaria', MC, 'Ataque adicional · Movimiento rápido',
        'Rasgo de senda', 'Instinto salvaje', MC, 'Crítico brutal (1 dado)', 'Rasgo de senda', 'Furia implacable', MC, 'Crítico brutal (2 dados)',
        'Rasgo de senda', 'Furia persistente', MC, 'Crítico brutal (3 dados)', 'Fuerza indómita', MC, 'Campeón primigenio']
    },
    'Bardo': {
      cols: [['Inspiración', (l) => step(l, [[1, 'd6'], [5, 'd8'], [10, 'd10'], [15, 'd12']])]],
      levels: ['Lanzamiento de conjuros · Inspiración bárdica', 'Aprendiz de mucho · Canción de descanso (d6)', 'Colegio de bardo · Pericia', MC,
        'Fuente de inspiración', 'Contraencanto · Rasgo de colegio', '', MC, 'Canción de descanso (d8)', 'Pericia · Secretos mágicos', '', MC,
        'Canción de descanso (d10)', 'Secretos mágicos · Rasgo de colegio', '', MC, 'Canción de descanso (d12)', 'Secretos mágicos', MC, 'Inspiración superior']
    },
    'Brujo': {
      cols: [['Invocaciones', (l) => step(l, [[1, 0], [2, 2], [5, 3], [7, 4], [9, 5], [12, 6], [15, 7], [18, 8]])], ['Nivel de espacios', (l) => `${Math.min(5, ceilHalf(l))}.º`]],
      levels: ['Patrón de otro mundo · Magia del pacto', 'Invocaciones sobrenaturales', 'Don del pacto', MC, '', 'Rasgo de patrón', '', MC, '',
        'Rasgo de patrón', 'Arcano místico (6.º)', MC, 'Arcano místico (7.º)', 'Rasgo de patrón', 'Arcano místico (8.º)', MC, 'Arcano místico (9.º)', '', MC, 'Maestro sobrenatural']
    },
    'Clérigo': {
      cols: [['Canalizar divinidad', (l) => step(l, [[1, '—'], [2, '1/descanso'], [6, '2/descanso'], [18, '3/descanso']])]],
      levels: ['Lanzamiento de conjuros · Dominio divino', 'Canalizar divinidad · Rasgo de dominio', '', MC, 'Destruir muertos vivientes (VD 1/2)',
        'Rasgo de dominio', '', `${MC} · Destruir muertos vivientes (VD 1) · Rasgo de dominio`, '', 'Intervención divina', 'Destruir muertos vivientes (VD 2)', MC, '',
        'Destruir muertos vivientes (VD 3)', '', MC, 'Destruir muertos vivientes (VD 4) · Rasgo de dominio', '', MC, 'Intervención divina mejorada']
    },
    'Druida': {
      cols: [['Forma salvaje (VD máx.)', (l) => step(l, [[1, '—'], [2, '1/4'], [4, '1/2'], [8, '1']])]],
      levels: ['Druídico · Lanzamiento de conjuros', 'Forma salvaje · Círculo druídico', '', `Mejora de Forma salvaje · ${MC}`, '', 'Rasgo de círculo', '',
        `Mejora de Forma salvaje · ${MC}`, '', 'Rasgo de círculo', '', MC, '', 'Rasgo de círculo', '', MC, '', 'Cuerpo intemporal · Conjuros bestiales', MC, 'Archidruida']
    },
    'Explorador': {
      cols: [],
      levels: ['Enemigo predilecto · Explorador nato', 'Estilo de combate · Lanzamiento de conjuros', 'Arquetipo de explorador · Consciencia primigenia', MC,
        'Ataque adicional', 'Mejoras de Enemigo predilecto y Explorador nato', 'Rasgo de arquetipo', `${MC} · Zancada por la tierra`, '',
        'Mejora de Explorador nato · Ocultarse a plena vista', 'Rasgo de arquetipo', MC, '', 'Mejora de Enemigo predilecto · Desvanecerse', 'Rasgo de arquetipo', MC, '',
        'Sentidos salvajes', MC, 'Asesino de enemigos']
    },
    'Guerrero': {
      cols: [['Ataques', (l) => step(l, [[1, 1], [5, 2], [11, 3], [20, 4]])]],
      levels: ['Estilo de combate · Tomar aliento', 'Oleada de acción (1 uso)', 'Arquetipo marcial', MC, 'Ataque adicional', MC, 'Rasgo de arquetipo', MC,
        'Indomable (1 uso)', 'Rasgo de arquetipo', 'Ataque adicional (2)', MC, 'Indomable (2 usos)', MC, 'Rasgo de arquetipo', MC,
        'Oleada de acción (2 usos) · Indomable (3 usos)', 'Rasgo de arquetipo', MC, 'Ataque adicional (3)']
    },
    'Hechicero': {
      cols: [['Puntos de hechicería', (l) => (l >= 2 ? l : '—')]],
      levels: ['Lanzamiento de conjuros · Origen hechicero', 'Fuente de magia', 'Metamagia', MC, '', 'Rasgo de origen', '', MC, '', 'Metamagia', '', MC, '',
        'Rasgo de origen', '', MC, 'Metamagia', 'Rasgo de origen', MC, 'Restauración hechicera']
    },
    'Mago': {
      cols: [],
      levels: ['Lanzamiento de conjuros · Recuperación arcana', 'Tradición arcana', '', MC, '', 'Rasgo de tradición', '', MC, '', 'Rasgo de tradición', '', MC, '',
        'Rasgo de tradición', '', MC, '', 'Dominio de conjuros', MC, 'Conjuros distintivos']
    },
    'Monje': {
      cols: [['Artes marciales', (l) => step(l, [[1, 'd4'], [5, 'd6'], [11, 'd8'], [17, 'd10']])], ['Ki', (l) => (l >= 2 ? l : '—')],
        ['Movimiento sin armadura', (l) => step(l, [[1, '—'], [2, '+10 pies'], [6, '+15 pies'], [10, '+20 pies'], [14, '+25 pies'], [18, '+30 pies']])]],
      levels: ['Defensa sin armadura · Artes marciales', 'Ki · Movimiento sin armadura', 'Tradición monástica · Desviar proyectiles', `${MC} · Caída lenta`,
        'Ataque adicional · Golpe aturdidor', 'Golpes potenciados con ki · Rasgo de tradición', 'Evasión · Mente tranquila', MC, 'Mejora de Movimiento sin armadura',
        'Pureza corporal', 'Rasgo de tradición', MC, 'Lengua del sol y la luna', 'Alma de diamante', 'Cuerpo intemporal', MC, 'Rasgo de tradición', 'Cuerpo vacío', MC,
        'Perfección del ser']
    },
    'Paladín': {
      cols: [],
      levels: ['Sentido divino · Imposición de manos', 'Estilo de combate · Lanzamiento de conjuros · Castigo divino', 'Salud divina · Juramento sagrado', MC,
        'Ataque adicional', 'Aura de protección', 'Rasgo de juramento', MC, '', 'Aura de valor', 'Castigo divino mejorado', MC, '', 'Toque purificador',
        'Rasgo de juramento', MC, '', 'Mejora de auras', MC, 'Rasgo de juramento']
    },
    'Pícaro': {
      cols: [['Ataque furtivo', (l) => `${ceilHalf(l)}d6`]],
      levels: ['Pericia · Ataque furtivo · Jerga de ladrones', 'Acción astuta', 'Arquetipo de pícaro', MC, 'Esquiva asombrosa', 'Pericia', 'Evasión', MC,
        'Rasgo de arquetipo', MC, 'Talento fiable', MC, 'Rasgo de arquetipo', 'Sentido ciego', 'Mente escurridiza', MC, 'Rasgo de arquetipo', 'Escurridizo', MC, 'Golpe de suerte']
    }
  };

  const BACKGROUND_FEATURES = {
    "Oriundo del Espacio Salvaje": { name: "Adaptado al espacio", text: "Te da la dote **Duro**. Además te movés con soltura en gravedad cero." },
    "Estudiante de Lorehold": { name: "Iniciado de Strixhaven", text: "Te da la dote **Iniciado de Strixhaven** (colegio Lorehold) y suma sus conjuros de colegio si lanzás conjuros." },
    "Estudiante de Prismari": { name: "Iniciado de Strixhaven", text: "Te da la dote **Iniciado de Strixhaven** (colegio Prismari) y suma sus conjuros de colegio si lanzás conjuros." },
    "Estudiante de Quandrix": { name: "Iniciado de Strixhaven", text: "Te da la dote **Iniciado de Strixhaven** (colegio Quandrix) y suma sus conjuros de colegio si lanzás conjuros." },
    "Estudiante de Silverquill": { name: "Iniciado de Strixhaven", text: "Te da la dote **Iniciado de Strixhaven** (colegio Silverquill) y suma sus conjuros de colegio si lanzás conjuros." },
    "Estudiante de Witherbloom": { name: "Iniciado de Strixhaven", text: "Te da la dote **Iniciado de Strixhaven** (colegio Witherbloom) y suma sus conjuros de colegio si lanzás conjuros." },
    "Sonriente (Grinner)": { name: "Balada del bufón sonriente", text: "Conocés las canciones en clave de los Sonrientes: podés pedir refugio y ayuda a sus agentes." },
    "Agente Volstrucker": { name: "Red de sombras", text: "Podés comunicarte y pedir apoyo a la red de agentes Volstrucker del Imperio Dwendaliano." },
    "Criado entre gigantes": { name: "Golpe de los gigantes", text: "Te da la dote **Golpe de los gigantes**." },
    "Tallador de runas": { name: "Formador de runas", text: "Te da la dote **Formador de runas**." },
    Acolito: { name: 'Refugio de los fieles', text: 'Tus compañeros y vos podés recibir curación y atención gratuitas en templos, santuarios u otros lugares de tu fe (los componentes materiales de los conjuros los pagan ustedes). Quienes comparten tu religión te ayudan con un estilo de vida modesto.' }
  };

  // ─────────────── Compañeros sugeridos (SRD 5.1, Encontrar familiar) ───────────────
  const FAMILIARS = ['Búho', 'Cuervo', 'Gato', 'Halcón', 'Murciélago', 'Rana', 'Rata', 'Comadreja', 'Araña', 'Cangrejo', 'Lagarto', 'Pulpo', 'Caballito de mar', 'Serpiente venenosa'];

  return {
    ABILITIES, ABILITY_NAMES, SKILLS, ALL_SKILLS, SKILL_ALIASES,
    RACES, BACKGROUNDS, CLASSES, SUBCLASSES, grantedSpells, FIGHTING_STYLES, STYLE_LEVEL, OPTIONAL_FEATURES, PRIMAL_COMPANIONS,
    WEAPONS, ARMORS, SHIELD, ITEM_WEIGHT, GEAR_WEIGHT, RACE_SPEED, RACE_SPECIAL, NATURAL_WEAPONS, FAMILIARS, RACE_TRAITS, BACKGROUND_FEATURES, CLASS_PROGRESSION,
    LANGUAGES: ['Común', 'Élfico', 'Enano', 'Dracónido', 'Infernal', 'Orco', 'Gnomo', 'Silvano', 'Infra Común',
      'Habla Profunda', 'Primordial', 'Gigante', 'Auran', 'Ignan', 'Terran', 'Aquán', 'Suelo', 'Celestial', 'Abyssal']
  };
});
