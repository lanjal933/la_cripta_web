// Razas con subrazas: agrupa las entradas del catálogo (CriptaCatalog.RACES) por raza madre.
// La ficha guarda la subraza (el nombre exacto del catálogo); esto solo ordena el asistente.
(function () {
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  // [raza madre, patrón sobre el nombre normalizado] — gana la primera que coincide
  const FAMILIES = [
    ['Semielfo', /^semi ?elfo/],
    ['Elfo', /^(alto elfo|elfo|eladrin|shadar-kai)/],
    ['Enano', /^(enano|duergar)/],
    ['Gnomo', /^gnomo/],
    ['Mediano', /^mediano/],
    ['Humano', /^humano/],
    ['Dracónido', /^draconido/],
    ['Tiefling', /^tiefling/],
    ['Genasi', /^genasi/],
    ['Aven', /^aven/],
    ['Arakne', /^arakne/],
    ['Kitsune', /^kitsune/],
    ['Cánido', /^canido/],
    ['Pseudo-Salamander', /^pseudo-salamander/],
    ['Gith', /^gith/]
  ];

  /** Raza madre de una entrada del catálogo (si no tiene, la propia entrada). */
  function familyOf(name) {
    const n = norm(name);
    const hit = FAMILIES.find(([, re]) => re.test(n));
    return hit ? hit[0] : name;
  }

  const PREFIX = /^(semi ?elfos?|elfos?|enanos?|gnomos?|medianos?|humanos?|draconidos?|tieflings?|genasi|aven|arakne|kitsune|canidos?|pseudo-salamander)\b/;
  /** Nombre de la subraza dentro de su familia: "Tiefling Asmodeus" → "Asmodeus", "Humano" → "Común". */
  function subraceLabel(name) {
    const fam = familyOf(name);
    if (norm(name) === norm(fam)) return 'Común';
    const pre = norm(name).match(PREFIX);
    if (fam === 'Gith' || !pre) return name; // Githyanki, Alto Elfo, Eladrin, Shadar-Kai: nombre propio
    const rest = name.slice(pre[0].length).trim().replace(/^(de las|de los|del|de)\s+/i, '')
      .replace(/^\((.*)\)$/, '$1').replace(/\(\s+/g, '(').replace(/(\S)\(/g, '$1 (');
    return rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : 'Común';
  }

  window.CriptaRaceFamilies = { familyOf, subraceLabel };
})();
