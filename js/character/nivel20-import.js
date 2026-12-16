// Importar un PDF de Nivel20 en el asistente: arma el borrador, marca lo dudoso y muestra la comparación
// PDF ↔ Cripta20 para que el jugador revise antes de guardar. Depende de nivel20-pdf.js y character-creation.js.
(function () {
  const PDF = window.Nivel20Pdf;
  const norm = PDF.norm;

  // Nombres que Nivel20 escribe distinto (docs/LEER-PDF-NIVEL20.md, sección 5)
  const SKILL_TO_CRIPTA = { enganar: 'engano', intimidar: 'intimidacion', 'juego de manos': 'juegoDeManos', 'trato con animales': 'tratoConAnimales' };
  const ITEM_ALIASES = { 'cota de malla': 'cota de mallas', jabalina: 'cinco jabalinas' };

  const skillKeyOf = (n) => SKILL_TO_CRIPTA[n] || n;
  const cleanItem = (s) => norm(String(s).replace(/\([^)]*\)/g, ' ').replace(/\bCA\s*\d+/gi, ' ')).replace(/^\d+ /, '');
  const singular = (s) => s.split(' ').map((w) => (w.length > 3 ? w.replace(/(es|s)$/, '') : w)).join(' ');
  const itemKey = (s) => { const c = cleanItem(s); return singular(ITEM_ALIASES[c] || c); };
  const sameItem = (a, b) => { const x = itemKey(a); const y = itemKey(b); return !!x && !!y && (x === y || x.includes(y) || y.includes(x)); };

  // Parecido entre nombres de conjuros (las traducciones cambian)
  function similarity(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    return 1 - d[a.length][b.length] / (Math.max(a.length, b.length) || 1);
  }

  function matchByName(list, value, nameOf) {
    const v = norm(value);
    if (!v) return null;
    return list.find((x) => norm(nameOf(x)) === v)
      || list.map((x) => ({ x, s: similarity(v, norm(nameOf(x))) })).filter((o) => o.s >= 0.85).sort((p, q) => q.s - p.s)[0]?.x
      || null;
  }

  // Características base = final − bono racial. Se prueban todos los repartos a elección.
  function solveAbilities(race, final) {
    const { fixed, choices } = RULES.parseRaceBonuses(race?.bonuses);
    const free = CAT.ABILITIES.filter((a) => !fixed[a]);
    const assigns = [];
    const walk = (i, chosen) => {
      if (i === choices.length) return assigns.push({ ...chosen });
      for (const a of free) {
        if (a in chosen) continue;
        chosen[a] = choices[i];
        walk(i + 1, chosen);
        delete chosen[a];
      }
    };
    walk(0, {});
    const options = [];
    const seen = new Set();
    for (const racial of assigns) {
      const bonus = RULES.racialBonuses(race, racial);
      const base = Object.fromEntries(CAT.ABILITIES.map((a) => [a, (final[a] ?? 10) - bonus[a]]));
      const key = JSON.stringify([base, CAT.ABILITIES.map((a) => racial[a] || 0)]);
      if (seen.has(key)) continue;
      seen.add(key);
      const sorted = CAT.ABILITIES.map((a) => base[a]).sort((x, y) => y - x).join();
      const cost = RULES.pointBuyCost(base);
      if (sorted === RULES.STANDARD_ARRAY.join()) options.push({ method: 'standard', base, racial, rank: 0 });
      else if (cost !== null && cost <= RULES.POINT_BUY_BUDGET) options.push({ method: 'pointbuy', base, racial, rank: 1 + RULES.POINT_BUY_BUDGET - cost });
    }
    options.sort((a, b) => a.rank - b.rank);
    if (options.length) return { ...options[0], alternatives: options.length, legal: true };
    const racial = assigns[0] || {};
    const bonus = RULES.racialBonuses(race, racial);
    return { method: 'pointbuy', base: Object.fromEntries(CAT.ABILITIES.map((a) => [a, (final[a] ?? 10) - bonus[a]])), racial, legal: false };
  }

  // Reparte las habilidades marcadas entre raza, trasfondo, clase y reemplazos
  function assignSkills(marked, race, background, classKey, warnings) {
    const src = RULES.skillSources(race, background, classKey);
    const out = { class: [], race: [], background: [], replacement: [], expertise: [] };
    let pending = marked.filter((k) => !src.fixed.includes(k));
    const take = (bucket, count, from) => {
      for (const k of pending.slice()) {
        if (count <= 0) break;
        if (from && !from.includes(k)) continue;
        out[bucket].push(k);
        pending = pending.filter((x) => x !== k);
        count--;
      }
    };
    // Primero las elecciones con lista restringida, después las libres
    const groups = [['race', src.race.choose], ['background', src.background.choose]]
      .flatMap(([b, list]) => list.map((g) => ({ b, ...g })));
    groups.filter((g) => g.from).forEach((g) => take(g.b, g.count, g.from));
    take('class', src.class.count, src.class.from);
    groups.filter((g) => !g.from).forEach((g) => take(g.b, g.count, null));
    take('replacement', src.replacements, null);
    if (pending.length) warnings.push(`Habilidades del PDF que tu raza, clase y trasfondo no permiten: ${pending.map((k) => CAT.SKILLS[k]?.name || k).join(', ')}.`);
    return out;
  }

  // Equipo: se eligen las opciones del equipo inicial que coinciden con lo que trae el PDF
  function chooseEquipment(pdfItems, warnings) {
    const has = (name) => pdfItems.some((p) => sameItem(p, name));
    const { choices } = parseEquipment();
    choices.forEach((c, i) => {
      const scores = c.options.map((opt) => splitItems(opt).reduce((t, item) => {
        const g = genericWeapon(item);
        return t + ((g ? weaponOptions(g).some((w) => has(w.name)) : has(item)) ? 1 : 0);
      }, 0) / Math.max(1, splitItems(opt).length));
      const best = scores.indexOf(Math.max(...scores));
      if (scores[best] > 0) characterState.equipmentChoices[i] = best;
      else warnings.push(`No pude saber qué opción de equipo elegiste entre: ${c.options.join(' / ')}. Elegila en el paso Equipo.`);
    });
    const used = [];
    const { slots, picks } = resolvedEquipment();
    for (const slot of slots) {
      const w = weaponOptions(slot.g).find((x) => !used.includes(x.id) && has(x.name)) || weaponOptions(slot.g).find((x) => has(x.name));
      if (w) { picks[slot.key] = w.id; used.push(w.id); }
    }
    const final = buildFinalEquipment().map((e) => e.item);
    const extra = pdfItems.filter((p) => !final.some((f) => sameItem(p, f)));
    if (extra.length) warnings.push(`Del PDF no se importó (no es equipo inicial de tu clase o trasfondo): ${extra.join(', ')}.`);
  }

  function chooseSpells(pdfSpells, classKey, warnings) {
    if (!pdfSpells.length) return;
    const list = RULES.classSpells(classKey, characterState.subclass);
    const caster = RULES.findClass(classKey)?.caster;
    if (!caster) { warnings.push('El PDF trae conjuros pero tu clase no lanza conjuros a nivel 1.'); return; }
    const sp = characterState.spells;
    const missing = [];
    const level1 = [];
    for (const s of pdfSpells) {
      if (s.level > 1) continue;
      const spell = matchByName(list.filter((x) => x.level === s.level), s.name, (x) => x.name);
      if (!spell) { missing.push(s.name); continue; }
      if (s.level === 0) { if (!sp.cantrips.includes(spell.id)) sp.cantrips.push(spell.id); }
      else if (!level1.some((x) => x.id === spell.id)) level1.push({ id: spell.id, prepared: s.prepared });
    }
    const anyPrepared = level1.some((s) => s.prepared);
    const prepared = level1.filter((s) => s.prepared || !anyPrepared).map((s) => s.id);
    if (caster.spellbook) { sp.spellbook = level1.map((s) => s.id); sp.prepared = anyPrepared ? prepared : []; }
    else if (caster.known) sp.known = level1.map((s) => s.id);
    else sp.prepared = prepared;
    if (missing.length) warnings.push(`Conjuros que no encontré en la lista de tu clase: ${missing.join(', ')}. Elegilos en el paso Conjuros.`);
  }

  /** Arma characterState a partir de los datos del PDF. Devuelve los avisos para el jugador. */
  function applyPdf(data) {
    const warnings = [];
    if (data.level > 1 || data.classes.length > 1) {
      throw new Error(`Cripta20 empieza en nivel 1 y el PDF es de nivel ${data.level}. Sacá el PDF de tu personaje a nivel 1.`);
    }
    const classEntry = Object.entries(CAT.CLASSES);
    const cls = matchByName(classEntry, data.classes[0].name, ([, c]) => c.name)?.[0]
      || matchByName(classEntry, data.classes[0].name, ([k]) => k)?.[0];
    const raceName = data.race.replace(/\s*\(.*\)\s*/, '');
    const race = matchByName(CAT.RACES, data.race, (r) => r.name) || matchByName(CAT.RACES, raceName, (r) => r.name);
    const background = matchByName(CAT.BACKGROUNDS, data.background, (b) => b.name);
    if (!cls) warnings.push(`No encontré la clase «${data.classes[0].name}». Elegila en el paso Clase.`);
    if (!race) warnings.push(`No encontré la raza «${data.race}». Elegila en el paso Raza.`);
    if (!background) warnings.push(`No encontré el trasfondo «${data.background}». Elegilo en el paso Trasfondo.`);

    characterState = { ...freshState(), mode: 'CRIPTA', race: race?.name || null, class: cls || null, background: background?.name || null };

    const ab = solveAbilities(race, data.abilities);
    characterState.abilities = { method: ab.method, base: ab.base, racial: ab.racial, racialPicks: Object.keys(ab.racial).sort((a, b) => ab.racial[b] - ab.racial[a]), rolls: null };
    if (!ab.legal) warnings.push('Las características del PDF no se pueden armar con compra de puntos ni arreglo estándar. Corregilas en el paso Características.');
    else if (ab.alternatives > 1) warnings.push('Hay más de una forma de repartir tus bonos raciales. Revisá el paso Características.');

    const marked = Object.entries(data.skills).filter(([, s]) => s.proficient).map(([n]) => skillKeyOf(n)).filter((k) => CAT.SKILLS[k]);
    characterState.skills = assignSkills(marked, characterState.race, characterState.background, cls, warnings);
    // Pericia: el bono es modificador + 2 × competencia
    const scores = RULES.finalAbilities(currentBuild(), raceObj());
    characterState.skills.expertise = Object.entries(data.skills)
      .filter(([n, s]) => s.proficient && CAT.SKILLS[skillKeyOf(n)]
        && s.bonus >= Math.floor((scores[CAT.SKILLS[skillKeyOf(n)].ability] - 10) / 2) + 2 * (data.proficiencyBonus || 2))
      .map(([n]) => skillKeyOf(n));

    const fixed = parseLanguages();
    const named = [];
    const unknown = [];
    for (const l of data.languages) {
      const found = CAT.LANGUAGES.find((x) => norm(x) === norm(l) || norm(x) === norm(l).replace('draconido', 'draconido'));
      if (found) named.push(found); else unknown.push(l);
    }
    characterState.languages = fixed.languages;
    characterState.additionalLanguages = named.filter((l) => !fixed.languages.some((f) => norm(f) === norm(l))).slice(0, fixed.additionalCount);
    if (unknown.length) warnings.push(`Idiomas que no reconocí: ${unknown.join(', ')}.`);

    const items = [...data.equipment, ...data.attacks.filter((a) => !data.equipment.some((e) => sameItem(e, a)))];
    if (cls) { chooseEquipment(items, warnings); chooseSpells(data.spells, cls, warnings); }

    characterState.narrative = {
      ...(data.alignment ? { alineamiento: data.alignment.slice(0, 300) } : {}),
      ...(data.appearance ? { apariencia: data.appearance.slice(0, 4000) } : {})
    };
    characterState.importName = data.name.slice(0, 60);
    characterState.importPdf = data;
    characterState.importWarnings = warnings;
    return warnings;
  }

  // ─────────────── Panel de revisión ───────────────

  function comparison(pdf) {
    const d = RULES.deriveSheet({ level: 1, sheet: buildCharacterSheet() });
    const rows = [['Raza', pdf.race, d.race], ['Clase', pdf.classes.map((c) => c.name).join(' / '), d.className], ['Trasfondo', pdf.background, d.background]];
    for (const a of d.abilities) rows.push([a.name, pdf.abilities[a.key], a.score]);
    rows.push(['CA', pdf.armorClass, d.armorClass.ac], ['Puntos de golpe', pdf.hpMax, d.hp], ['Iniciativa', pdf.initiative, d.initiative],
      ['Velocidad (pies)', pdf.speed, d.speed], ['Competencia', pdf.proficiencyBonus, d.proficiencyBonus],
      ['Percepción pasiva', pdf.passivePerception, d.passivePerception ?? 10 + d.skills.find((s) => s.key === 'percepcion').bonus]);
    const profPdf = Object.entries(pdf.skills).filter(([, s]) => s.proficient).map(([n]) => CAT.SKILLS[skillKeyOf(n)]?.name || n).sort().join(', ');
    const profCripta = d.skills.filter((s) => s.proficient).map((s) => s.name).sort().join(', ');
    rows.push(['Habilidades', profPdf, profCripta]);
    return rows.filter((r) => r[1] !== null && r[1] !== undefined && r[1] !== '')
      .map(([label, a, b]) => ({ label, pdf: a, cripta: b, ok: norm(String(a)) === norm(String(b)) && (typeof a !== 'number' || a === Number(b)) }));
  }

  function renderReport() {
    const box = $('importReport');
    const pdf = characterState.importPdf;
    if (!pdf) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    let rows;
    try { rows = comparison(pdf); } catch (e) { console.error(e); rows = []; }
    const bad = rows.filter((r) => !r.ok).length;
    const warnings = characterState.importWarnings || [];
    box.classList.remove('hidden');
    box.innerHTML = `<div class="border border-violet-primary/40 bg-bg-panel p-4">
      <h2 class="font-title text-xl text-violet-soft mb-1">Revisá lo que vino del PDF</h2>
      <p class="text-sm text-silver-soft">Se completó solo. Recorré los pasos, corregí lo que esté mal y guardá en el último.</p>
      ${warnings.length ? `<ul class="list-disc list-inside text-sm text-amber-200 mt-3 space-y-1">${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
      <details class="mt-3" ${bad ? 'open' : ''}>
        <summary class="cursor-pointer text-sm ${bad ? 'text-red-200' : 'text-silver-soft'}">PDF contra Cripta20: ${bad ? `${bad} diferencia${bad > 1 ? 's' : ''}` : 'todo coincide'}</summary>
        <div class="overflow-x-auto mt-2"><table class="w-full text-sm text-left">
          <thead><tr class="text-silver-muted"><th class="py-1 pr-3">Dato</th><th class="py-1 pr-3">PDF</th><th class="py-1 pr-3">Cripta20</th><th class="py-1">Estado</th></tr></thead>
          <tbody>${rows.map((r) => `<tr class="border-t border-violet-primary/20 ${r.ok ? '' : 'text-red-200'}"><th class="py-1 pr-3 font-normal">${esc(r.label)}</th><td class="py-1 pr-3">${esc(r.pdf)}</td><td class="py-1 pr-3">${esc(r.cripta)}</td><td class="py-1">${r.ok ? 'igual' : 'revisar'}</td></tr>`).join('')}</tbody>
        </table></div>
      </details></div>`;
  }

  async function importFile(file) {
    const status = $('importStatus');
    const say = (msg, error) => { status.textContent = msg; status.classList.toggle('text-red-300', !!error); };
    say('Leyendo el PDF…');
    try {
      const data = await PDF.read(file);
      const previous = characterState;
      try { applyPdf(data); } catch (e) { characterState = previous; throw e; }
      say('');
      $('charName').value = characterState.importName;
      startWizard();
      goToPhase(PHASES.length);
      renderReport();
    } catch (e) {
      console.error(e);
      say(e.message || 'No se pudo importar el PDF.', true);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('importPdf').addEventListener('change', (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (file) importFile(file);
    });
    document.addEventListener('cripta:summary', renderReport);
    $('restartButton').addEventListener('click', renderReport);
    if (characterState.importPdf) { $('charName').value = characterState.importName || ''; renderReport(); }
  });
})();
