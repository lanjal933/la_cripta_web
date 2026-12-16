// Lector del PDF que exporta Nivel20 (ícono de impresora de la ficha): convierte el texto en datos.
// Port de bot/services/pdf_sheet.py (repo benjaroccoar-tech/backend). Ver docs/LEER-PDF-NIVEL20.md.
// Es el único archivo que depende del diseño del PDF. Funciona en el navegador y en Node (tests).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Nivel20Pdf = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MAX_BYTES = 5000000;
  const MAX_PAGES = 12;
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/';

  const ABILITY_BY_NAME = { fuerza: 'FUE', destreza: 'DES', constitucion: 'CON', inteligencia: 'INT', sabiduria: 'SAB', carisma: 'CAR' };
  const SKILL_NAMES = ['acrobacias', 'arcanos', 'atletismo', 'enganar', 'historia', 'interpretacion', 'intimidar', 'investigacion',
    'juego de manos', 'medicina', 'naturaleza', 'percepcion', 'perspicacia', 'persuasion', 'religion', 'sigilo', 'supervivencia', 'trato con animales'];
  const SKILL_ALIASES = { 'conoc arcano': 'arcanos', engano: 'enganar', intimidacion: 'intimidar' };
  const SCHOOLS = 'Abjuración|Adivinación|Conjuración|Encantamiento|Evocación|Ilusión|Nigromancia|Transmutación';
  const CHECK_BOX = '';
  const EMPTY_BOX = '';

  const norm = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}_\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  const plain = (line) => line.replace(/[-]/g, '');
  const lines = (text) => text.split('\n').map((l) => l.replace(/\s+$/, ''));
  const int = (t) => { const s = String(t ?? '').replace(/\+/g, '').trim(); return /^-?\d+$/.test(s) ? Number(s) : null; };
  const first = (re, text) => int(re.exec(text)?.[1]);

  // El PDF repite el nombre pegado ('DormirDormir'): deja uno solo.
  function dedupe(text) {
    const t = text.trim();
    const half = t.length / 2;
    return t.length % 2 === 0 && half && t.slice(0, half) === t.slice(half) ? t.slice(0, half) : t;
  }

  const fail = (message) => Object.assign(new Error(message), { isPdfError: true });

  // ───────────────────────── Lectura del archivo (solo navegador) ─────────────────────────

  async function extractPages(file) {
    if (file.size > MAX_BYTES) throw fail('El PDF pesa demasiado. La ficha de Nivel20 normalmente pesa menos de 2 MB.');
    const data = new Uint8Array(await file.arrayBuffer());
    if (String.fromCharCode(...data.slice(0, 4)) !== '%PDF') throw fail('Ese archivo no es un PDF. Tiene que ser el que sale del ícono de la impresora de tu personaje en Nivel20.');
    let pdfjs;
    try {
      pdfjs = await import(PDFJS + 'pdf.min.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
    } catch { throw fail('No se pudo cargar el lector de PDF. Revisá tu conexión y probá de nuevo.'); }
    let doc;
    try { doc = await pdfjs.getDocument({ data }).promise; }
    catch (e) {
      throw fail(e?.name === 'PasswordException' ? 'El PDF está protegido con contraseña.' : 'No pude abrir ese PDF. Probá volver a generarlo desde Nivel20.');
    }
    if (doc.numPages > MAX_PAGES) throw fail('El PDF tiene demasiadas páginas para ser una ficha.');
    const pages = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const content = await (await doc.getPage(p)).getTextContent();
      pages.push(content.items.map((i) => (i.str || '') + (i.hasEOL ? '\n' : '')).join(''));
    }
    return pages;
  }

  // ───────────────────────── Hoja clásica ─────────────────────────

  function before(p1, label) {
    const i = p1.findIndex((l) => l.trim().startsWith(label));
    return i > 0 ? p1[i - 1].trim() : '';
  }

  function parseClassic(sheet, p1) {
    p1.forEach((ln, i) => {
      const t = ln.trim();
      const key = t === t.toUpperCase() ? ABILITY_BY_NAME[norm(t)] : null;
      if (key && !(key in sheet.abilities) && int(p1[i + 2]) !== null) sheet.abilities[key] = int(p1[i + 2]);
    });

    const row = /^\s*(x*)\s*([A-Za-zÁÉÍÓÚÑáéíóúñ ]+?)\s+([+-]?\d+)\s*$/;
    let saves = 0;
    for (const ln of p1) {
      const m = row.exec(plain(ln));
      if (!m) continue;
      const [, mark, name, bonus] = m;
      const n = norm(name);
      if (saves < 6 && ABILITY_BY_NAME[n] && !(ABILITY_BY_NAME[n] in sheet.saves)) {
        sheet.saves[ABILITY_BY_NAME[n]] = { proficient: !!mark, bonus: int(bonus) };
        saves++;
      } else if (SKILL_NAMES.includes(n) && !(n in sheet.skills)) {
        sheet.skills[n] = { proficient: !!mark, bonus: int(bonus) };
      }
    }

    const text = p1.join('\n');
    sheet.passivePerception = first(/^(\d+)\s+SABIDUR[ÍI]A \(PERCEPCI/m, text);
    sheet.proficiencyBonus = first(/([+-]\d+)\s*BONIFICADOR DE COMPETENCIA/, text);
    sheet.armorClass = first(/^(\d+)\nCA\n/m, text);
    sheet.initiative = first(/^([+-]?\d+)\nINICIATIVA/m, text);
    sheet.speed = first(/^(\d+)\nVELOCIDAD/m, text);
    sheet.hpMax = first(/Puntos de Golpe M[áa]ximos\s+(\d+)/, text);
    sheet.hitDice = /Total\s+(\d+d\d+)/.exec(text)?.[1] || '';

    if (text.includes('Idiomas:Idiomas:')) {
      const rest = text.split('Idiomas:Idiomas:')[1].split('\n');
      const line = rest.find((x) => x.trim()) || '';
      sheet.languages = line.split(',').map((x) => x.trim()).filter(Boolean);
    }

    const block = text.split('ATAQUES Y LANZAMIENTO DE CONJUROS').slice(1).join('ATAQUES Y LANZAMIENTO DE CONJUROS') || text;
    for (const raw of block.split('\nEQUIPO')[0].split('\n')) {
      const ln = raw.trim();
      if (!ln.startsWith('- ')) continue;
      const item = ln.slice(2).trim();
      if (!/\(CA\)(\s+CA\s+\d+)?$/.test(item)) sheet.equipment.push(item); // "Nombre(CA)" es un efecto, no un objeto
    }

    const attacks = text.split('DAÑO/TIPO').slice(1).join('DAÑO/TIPO') || text;
    for (const m of attacks.matchAll(/^([A-Za-zÁÉÍÓÚÑáéíóúñ ]+?)\s+([+-]\d+)\s+\d+d\d+/gm)) sheet.attacks.push(m[1].trim());
  }

  // ───────── Hoja nueva (2024): etiquetas en otro orden y casillas en líneas aparte ─────────

  const after = (text, label) => new RegExp('^' + label + '[ \\t]*\\n[ \\t]*(.+?)[ \\t]*$', 'm').exec(text)?.[1] || '';

  function splitItems(text) {
    return text.split(/(?:[,;.]|\sy\s(?=\d))(?![^()]*\))/).map((x) => x.replace(/^[\s-]+|[\s-]+$/g, ''))
      .filter((x) => x && !/^\d+\s*(po|pp|pe|pc|ppt)$/i.test(x));
  }

  function equipment2024(block) {
    const bullets = [];
    const loose = [];
    let open = false;
    for (const ln of block.map((x) => x.trim())) {
      if (ln.startsWith('- ')) bullets.push(ln.slice(2));
      else if (open) bullets[bullets.length - 1] += ' ' + ln;
      else if (ln) loose.push(ln);
      const last = bullets[bullets.length - 1] || '';
      open = bullets.length > 0 && !loose.length && last.split('(').length > last.split(')').length;
    }
    const items = bullets.map((b) => b.replace(/\s+CA\s+\d+$|\s*\(variable\)/g, '').trim()).filter(Boolean);
    return items.concat(splitItems(loose.join(' ')));
  }

  function parse2024(sheet, p1) {
    const text = p1.join('\n');
    const dragon = /^drag[óo]n \S+$/i.exec(sheet.race);
    if (dragon) sheet.race = `Dracónido (${dragon[0]})`;

    let i = p1.findIndex((l) => l.trim() === 'FUERZA');
    if (i < 0) i = p1.length;
    const names = [];
    const saves = [];
    const scores = [];
    for (; i < p1.length && scores.length < 6; i++) {
      const ln = p1[i].trim();
      let m;
      if (ln === ln.toUpperCase() && ABILITY_BY_NAME[norm(ln)]) names.push(ABILITY_BY_NAME[norm(ln)]);
      else if ((m = /^([+-]?\d+)\s+Salvación$/.exec(ln))) saves.push(Number(m[1]));
      else if (/^\d+$/.test(ln)) scores.push({ score: Number(ln), marked: (p1[i + 1] || '').includes('xx') });
    }
    names.slice(0, scores.length).forEach((key, n) => {
      sheet.abilities[key] = scores[n].score;
      if (n < saves.length) sheet.saves[key] = { proficient: scores[n].marked, bonus: saves[n] };
    });

    let group = [];
    let boxes = [];
    const close = () => {
      group.forEach((g, n) => { sheet.skills[g.key] = { proficient: !!boxes[n], bonus: g.bonus }; });
      group = [];
      boxes = [];
    };
    for (; i < p1.length; i++) {
      const s = p1[i].trim();
      if (s.startsWith('ATAQUES')) break;
      const m = /^([+-]?\d+)\s+(.+)$/.exec(s);
      const key = m ? (SKILL_ALIASES[norm(m[2])] || norm(m[2])) : '';
      if (SKILL_NAMES.includes(key)) {
        if (boxes.length) close();
        group.push({ key, bonus: Number(m[1]) });
      } else if (group.length && (s.startsWith(CHECK_BOX) || !s)) boxes.push(s.includes('xx'));
    }
    close();

    sheet.passivePerception = int(after(text, 'PERCEPCIÓN PASIVA'));
    sheet.proficiencyBonus = int(after(text, 'BONO COMPETENCIA'));
    sheet.armorClass = int(after(text, 'CLASE\\nARMADURA'));
    sheet.initiative = int(after(text, 'INICIATIVA'));
    const speed = after(text, 'VELOCIDAD');
    const meters = /^([\d.,]+)\s*metros/.exec(speed);
    sheet.speed = meters ? Math.round(Number(meters[1].replace(',', '.')) / 1.5) * 5 : int(speed); // Cripta20 usa pies
    sheet.hpMax = int(after(text, 'ACTUALES'));
    sheet.hitDice = /^GASTADOS\n\s*(\d+d\d+)/m.exec(text)?.[1] || '';

    if (text.includes('Idiomas:')) {
      const line = text.split('Idiomas:').pop().split('\n').find((x) => x.trim()) || '';
      sheet.languages = line.split(/,|\sy\s/).map((x) => x.trim()).filter(Boolean);
    }
    const attacks = text.split('Daño/Tipo').slice(1).join('Daño/Tipo') || text;
    for (const m of attacks.split('\nEQUIPO')[0].matchAll(/([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ ]*?)\s+([+-]\d+)\s+\d+d\d+/g)) sheet.attacks.push(m[1].trim());
    const eq = text.includes('\nEQUIPO\n') ? text.split('\nEQUIPO\n').slice(1).join('\nEQUIPO\n').split('RASGOS Y ATRIBUTOS')[0] : '';
    sheet.equipment = equipment2024(eq.split('\n'));
  }

  // ───────────────────────── Ficha completa ─────────────────────────

  /** Convierte el texto de las páginas en datos. Falla si no parece una ficha de Nivel20. */
  function parse(pages) {
    const full = pages.join('\n');
    if (!full.includes('NOMBRE DEL PERSONAJE') || !full.includes('FUERZA')) {
      throw fail('Ese PDF no parece una ficha de Nivel20. Sacalo desde tu personaje con el ícono de la impresora.');
    }
    const p1 = lines(pages[0]);
    const sheet = {
      name: '', level: 0, classes: [], background: '', race: '', alignment: '', abilities: {}, saves: {}, skills: {},
      passivePerception: null, proficiencyBonus: null, armorClass: null, initiative: null, speed: null, hpMax: null, hitDice: '',
      languages: [], equipment: [], attacks: [], appearance: '', spells: []
    };
    const head = (p1[0] || '').trim();
    const lv = /^(.*?)\s*\(lv\s*(\d+)\)\s*$/.exec(head);
    sheet.name = lv ? lv[1].trim() : head;
    sheet.classes = [...before(p1, 'CLASE Y NIVEL').matchAll(/([^\d/,]+?)\s+(\d{1,2})(?=\s*(?:[/,]|$))/g)]
      .map((m) => ({ name: m[1].trim(), level: Number(m[2]) }));
    sheet.background = before(p1, 'TRASFONDO');
    sheet.race = before(p1, 'ESPECIE');
    sheet.alignment = before(p1, 'ALINEAMIENTO');
    sheet.level = sheet.classes.reduce((t, c) => t + c.level, 0) || (lv ? Number(lv[2]) : 0);

    const newLayout = pages[0].includes('BONO COMPETENCIA');
    if (newLayout) parse2024(sheet, p1);
    else parseClassic(sheet, p1);

    // Apariencia: lo que el jugador escribió antes de la etiqueta APARIENCIA de la página 2
    const p2 = lines(pages[1] || '');
    const start = p2.findIndex((l) => l.trim() === 'NOMBRE DEL PERSONAJE APARIENCIA');
    if (start >= 0) {
      const end = p2.findIndex((l, i) => i > start && l.trim() === 'APARIENCIA');
      if (end > start) sheet.appearance = p2.slice(start + 1, end).join(' ').trim();
    }

    for (const page of pages) {
      if (!page.includes('ESPACIOS DE CONJURO')) continue;
      for (const ln of lines(page)) {
        const m = new RegExp('^\\s*([\\ue000-\\uf8ff]?)\\s*(Truco|[1-9])\\s+(.+?)(?:\\s+(' + SCHOOLS + ')(?![\\p{L}])|$)', 'u').exec(ln);
        if (m) sheet.spells.push({ name: dedupe(m[3]), level: m[2] === 'Truco' ? 0 : Number(m[2]), prepared: !!m[1] && m[1] !== EMPTY_BOX });
      }
    }

    if (!Object.keys(sheet.abilities).length || !sheet.classes.length) {
      throw fail('No pude leer los datos de ese PDF. Tiene que ser la ficha completa de Nivel20, sin recortar páginas.');
    }
    return sheet;
  }

  const read = async (file) => parse(await extractPages(file));

  return { parse, read, extractPages, norm };
});
