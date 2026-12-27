/**
 * Reglas de las historias en sala: tiradas, objetos del grupo, hora del día, sospecha y vida.
 * Sin pantalla ni red. Todos los navegadores llegan a los mismos números.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CriptaReglas = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var HABILIDADES = {
    acrobacias: ['Acrobacias', 'des'], arcanos: ['Arcanos', 'int'], atletismo: ['Atletismo', 'fue'], engano: ['Engaño', 'car'],
    interpretacion: ['Interpretación', 'car'], intimidacion: ['Intimidación', 'car'], investigacion: ['Investigación', 'int'],
    juegoDeManos: ['Juego de manos', 'des'], percepcion: ['Percepción', 'sab'], persuasion: ['Persuasión', 'car'],
    sigilo: ['Sigilo', 'des'], supervivencia: ['Supervivencia', 'sab']
  };
  var sin = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); };

  // Qué se tira cuando la historia no lo dice: se deduce de lo que decidieron hacer
  var PISTAS = [
    [/sigil|escond|silenc|infiltr|evad|ocult|desliz|sin ser/, 'sigilo'],
    [/amenaz|intimid|enfrent|exigi/, 'intimidacion'],
    [/menti|engan|disfraz|finge|fingir|distra/, 'engano'],
    [/negoci|comunic|coordin|habla|pregunt|convenc|pedi|ofrec|trato|responde|unir|acepta|dialog/, 'persuasion'],
    [/magi|runa|esfera|arcan|ritual|simbolo|hechiz|amuleto/, 'arcanos'],
    [/investig|examin|revis|busc|estudi|leer|registr|analiz|minucios|celda/, 'investigacion'],
    [/forz|romper|empuj|trepa|escal|golpe|atac|levant|derrib|luchar/, 'atletismo'],
    [/corr|huir|huye|salt|equilibr|esquiv|escapar/, 'acrobacias'],
    [/cerradura|ganzua|llave|robar|abrir/, 'juegoDeManos'],
    [/rastro|camino|seguir|bajar|avanzar|entrar|explor|tunel/, 'supervivencia']
  ];
  function deducir(texto) {
    var t = sin(texto);
    for (var i = 0; i < PISTAS.length; i++) if (PISTAS[i][0].test(t)) return PISTAS[i][1];
    return 'percepcion';
  }
  /** "Sigilo (DES)" o "Salvación de Sabiduría" → clave de habilidad o salvación. */
  function clave(nombre) {
    var t = sin(nombre).replace(/\(.*\)/, '').trim();
    var salv = /salvacion de (\w+)/.exec(t);
    if (salv) return { salvacion: salv[1].slice(0, 3) };
    for (var k in HABILIDADES) if (t.indexOf(sin(HABILIDADES[k][0])) === 0 || t.indexOf(sin(k)) === 0) return { skill: k };
    if (t.indexOf('arcana') === 0) return { skill: 'arcanos' };
    return { skill: 'percepcion' };
  }
  function nombreDe(k) { return k.salvacion ? 'Salvación de ' + k.salvacion.toUpperCase() : HABILIDADES[k.skill][0]; }

  // Objetos del grupo. `mas`: suma fija · `ventaja`: dos dados · una sola bonificación fija (la mejor)
  var OBJETOS = {
    mysterious_orb: { nombre: 'Esfera misteriosa', icono: '🔮', texto: 'Ventaja en Percepción, Investigación y Arcanos: vibra cuando hay algo oculto. En la huida puede cegar a los guardias una vez.', ventaja: ['percepcion', 'investigacion', 'arcanos'] },
    prison_map: { nombre: 'Mapa de la prisión', icono: '🗺️', texto: '+3 a Sigilo, Supervivencia y Percepción.', mas: 3, en: ['sigilo', 'supervivencia', 'percepcion'] },
    partial_map: { nombre: 'Mapa a medias', icono: '🧭', texto: '+2 a Sigilo y Supervivencia.', mas: 2, en: ['sigilo', 'supervivencia'] },
    bronze_key: { nombre: 'Llave de bronce', icono: '🗝️', texto: '+4 a Juego de manos y Atletismo. En la huida abre una puerta.', mas: 4, en: ['juegoDeManos', 'atletismo'] },
    library_key: { nombre: 'Llave de la biblioteca', icono: '🔑', texto: '+4 a Juego de manos. En la huida abre una puerta.', mas: 4, en: ['juegoDeManos'] },
    unusual_key: { nombre: 'Llave rara', icono: '🔐', texto: '+2 a Juego de manos e Investigación.', mas: 2, en: ['juegoDeManos', 'investigacion'] },
    protection_amulet: { nombre: 'Amuleto protector', icono: '📿', texto: 'El daño que recibe el grupo se reduce a la mitad.' },
    resistance_symbol: { nombre: 'Símbolo de la resistencia', icono: '✊', texto: '+3 a Persuasión y Perspicacia: otros presos confían.', mas: 3, en: ['persuasion'] },
    suspicious_document: { nombre: 'Documento sospechoso', icono: '📜', texto: '+3 a Engaño, Intimidación y Persuasión.', mas: 3, en: ['engano', 'intimidacion', 'persuasion'] }
  };
  function objeto(id) { return OBJETOS[id] || { nombre: String(id).replace(/_/g, ' '), icono: '🎒', texto: 'Puede servir más adelante.' }; }

  /** Lo que aportan los objetos del grupo a una habilidad. */
  function ayudaDe(inventario, k) {
    var r = { mas: 0, ventaja: false, por: [] }, mejor = null;
    if (!k.skill) return r;
    inventario.forEach(function (id) {
      var o = OBJETOS[id];
      if (!o) return;
      if (o.ventaja && o.ventaja.indexOf(k.skill) >= 0) { r.ventaja = true; r.por.push(o.icono + ' ' + o.nombre + ': ventaja'); }
      if (o.mas && o.en.indexOf(k.skill) >= 0 && (!mejor || o.mas > mejor.mas)) mejor = o;
    });
    if (mejor) { r.mas = mejor.mas; r.por.push(mejor.icono + ' ' + mejor.nombre + ': +' + mejor.mas); }
    return r;
  }

  /** Modificador del personaje para una tirada (null si juega sin personaje). */
  function modDe(pj, k) {
    if (!pj) return null;
    if (k.salvacion) return (pj.saves && pj.saves[k.salvacion]) || 0;
    var v = pj.skills && pj.skills[k.skill];
    return typeof v === 'number' ? v : 0;
  }

  // ── Tiempo ── La historia empieza el día 1 a las 21:00
  var INICIO = 21 * 60;
  function hora(min) {
    var t = INICIO + min, h = Math.floor(t / 60) % 24, m = t % 60;
    var momento = h >= 6 && h < 9 ? 'amanecer' : h >= 9 && h < 18 ? 'dia' : h >= 18 && h < 21 ? 'tarde' : 'noche';
    return { dia: Math.floor(t / 1440) + 1, hora: (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m, momento: momento,
      nombre: { amanecer: 'Amanecer', dia: 'Día', tarde: 'Atardecer', noche: 'Noche' }[momento] };
  }
  /** Cuántos recuentos (06:00 y 18:00) pasaron hasta ese minuto. */
  function recuentos(min) { return Math.floor((INICIO + min - 6 * 60) / 720); }

  return { HABILIDADES: HABILIDADES, OBJETOS: OBJETOS, deducir: deducir, clave: clave, nombreDe: nombreDe, objeto: objeto, ayudaDe: ayudaDe, modDe: modDe, hora: hora, recuentos: recuentos };
}));
