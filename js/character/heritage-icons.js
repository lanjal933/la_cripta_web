// Íconos de razas y clases para el asistente y la ficha (images/heritage/, game-icons.net, CC BY 3.0).
(function () {
  const BASE = '../images/heritage/';
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  const CLASS = {
    Barbaro: 'barbaro', Bardo: 'bardo', Brujo: 'brujo', Clerigo: 'clerigo', Druida: 'druida', Explorador: 'explorador',
    Guerrero: 'guerrero', Hechicero: 'hechicero', Mago: 'mago', Monje: 'monje', Paladin: 'paladin', Picaro: 'picaro',
    Artifice: 'artifice', Pugilista: 'pugilista'
  };

  // Palabra en el nombre de la raza → ícono (gana la primera que coincide)
  const RACE = [
    [/semiorco|orco/, 'orco'], [/drac/, 'draconido'], [/tiefling|sangre malefica/, 'tiefling'], [/aasimar/, 'aasimar'],
    [/duergar|enano/, 'enano'], [/autognomo/, 'golem'], [/gnomo/, 'gnomo'], [/mediano/, 'mediano'],
    [/eladrin|elf|shadar/, 'elfo'], [/humano/, 'humano'], [/hobgoblin|goblin|osgo/, 'goblin'], [/kenku/, 'kenku'],
    [/aarakocra|aven/, 'ave'], [/tabaxi/, 'felino'], [/tortoga/, 'tortuga'], [/lagarto/, 'lagarto'], [/yuan-ti/, 'serpiente'],
    [/triton/, 'triton'], [/minotauro/, 'minotauro'], [/centauro/, 'caballo'], [/hada|satiro/, 'hada'], [/firbolg|goliat/, 'gigante'],
    [/genasi/, 'genasi'], [/kitsune/, 'zorro'], [/canido/, 'perro'], [/liebren/, 'conejo'], [/arakne/, 'arana'],
    [/vastago|oseo/, 'calavera'], [/dhampir/, 'murcielago'], [/renacido/, 'momia'], [/decapitado/, 'fantasma'],
    [/cambiante|replicante/, 'mascara'], [/gith/, 'gith'], [/plasmoide|anomalo/, 'tentaculo'], [/hadozee/, 'mono'],
    [/kobold/, 'kobold'], [/vedalken/, 'cerebro'], [/salamander/, 'salamandra'], [/rakkun/, 'oso'], [/cazador/, 'cazador'],
    [/giff/, 'hipopotamo'], [/thyn/, 'mantis']
  ];

  const img = (file, cls) => `<img class="${cls || 'heritage-icon'}" src="${BASE}${file}.svg" alt="" loading="lazy" decoding="async">`;

  function raceIcon(name, cls) {
    const n = norm(name);
    const hit = RACE.find(([re]) => re.test(n));
    return img(hit ? hit[1] : 'figura', cls);
  }
  function classIcon(key, cls) {
    return img(CLASS[key] || 'figura', cls);
  }

  window.CriptaHeritageIcons = { raceIcon, classIcon };
})();
