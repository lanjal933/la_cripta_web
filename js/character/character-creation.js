// Asistente de creación de personaje - La Cripta
// Pasos: raza → clase → trasfondo → características → competencias → conjuros → idiomas → equipo → resumen.
// Los datos y las reglas vienen del módulo compartido con el backend (js/character/sheet/*):
// CriptaCatalog (razas, clases, trasfondos), CriptaSpells (SRD 5.1) y CriptaSheet (reglas).
// En modo Cripta el asistente no deja terminar una ficha ilegal; el backend valida lo mismo.

const CAT = window.CriptaCatalog;
const SPELLS = window.CriptaSpells;
const RULES = window.CriptaSheet;
const STORAGE_KEY = 'characterCreationState.v2';

const PHASES = [
    { id: 'phase1', label: 'Raza' },
    { id: 'phase2', label: 'Clase' },
    { id: 'phase3', label: 'Trasfondo' },
    { id: 'phaseAbilities', label: 'Características' },
    { id: 'phaseSkills', label: 'Competencias' },
    { id: 'phaseSpells', label: 'Conjuros' },
    { id: 'phase4', label: 'Idiomas' },
    { id: 'phase5', label: 'Equipo' },
    { id: 'phase6', label: 'Resumen' }
];

const freshState = () => ({
    mode: 'CRIPTA',
    race: null,          // nombre de la raza
    class: null,         // clave de la clase (p. ej. "Mago")
    background: null,    // nombre del trasfondo
    abilities: { method: 'pointbuy', base: allAbilities(8), racial: {}, racialPicks: [], rolls: null },
    skills: { class: [], race: [], background: [], replacement: [], expertise: [] },
    subclass: null,
    subclassName: '',
    fightingStyle: null,
    spells: { cantrips: [], known: [], spellbook: [], prepared: [], racialCantrip: null },
    languages: [],
    additionalLanguages: [],
    equipmentChoices: {},
    weaponPicks: {},
    currentPhase: 0
});

function allAbilities(v) { return Object.fromEntries(CAT.ABILITIES.map((a) => [a, v])); }

let characterState = freshState();

// Modo edición (creacion-personaje.html?editar=CR-XXXXXX): se reabre el asistente con un PJ sin verificar.
const EDIT_REF = new URLSearchParams(location.search).get('editar');
let editing = null; // el personaje que se está editando
// Edición de un PJ ya aprobado que un guía verificado habilitó: conserva lo ganado al subir de nivel
const unlockedEdit = () => !!editing && editing.status === 'APROBADO' && !!editing.editUnlockedUntil;
// Sin cambios de clase ni trasfondo y sin elegir equipo de nuevo, se conserva el equipo que ya tiene.
const keepsEquipment = () => !!editing && characterState.class === editing.class && characterState.background === editing.background
    && !Object.keys(characterState.equipmentChoices).length && !Object.keys(characterState.weaponPicks).length;

async function loadForEdit() {
    const fail = (msg) => { CriptaUI.toast(msg, 'error'); setTimeout(() => { location.href = 'mis-personajes.html'; }, 2500); };
    let c;
    try { c = await apiClient.getCharacter(EDIT_REF); } catch (e) { return fail(e.message); }
    const unverified = c.mode === 'CRIPTA' || c.mode === 'COMUNIDAD' ? ['BORRADOR', 'SIN_APROBAR', 'PENDIENTE'].includes(c.status) : c.mode === 'LIBRE' && !['ARCHIVADO', 'SUSPENDIDO'].includes(c.status);
    const build = c.sheet?.build;
    const unlocked = c.mode === 'CRIPTA' && c.status === 'APROBADO' && !!c.editUnlockedUntil;
    if (!c.isMine || !(unverified || unlocked)) return fail('Este personaje ya no se puede editar.');
    if (!build || (!unlocked && (c.level > 1 || build.multiclass?.length))) return fail('El asistente solo edita personajes de nivel 1 creados con él.');
    editing = c;

    const base = freshState();
    const ab = { ...base.abilities, ...build.abilities };
    ab.racial = { ...(ab.racial || {}) };
    ab.racialPicks = Object.keys(ab.racial).sort((x, y) => ab.racial[y] - ab.racial[x]);
    characterState = {
        ...base, mode: c.mode === 'COMUNIDAD' ? 'CRIPTA' : c.mode, race: c.race, class: c.class, background: c.background, abilities: ab,
        skills: { ...base.skills, ...build.skills }, spells: { ...base.spells, ...build.spells },
        subclass: build.subclass || null, subclassName: build.subclassName || '', fightingStyle: build.fightingStyle || null
    };
    const fixed = parseLanguages().languages;
    characterState.additionalLanguages = (c.sheet.languages || []).filter((l) => !fixed.includes(l));

    $('charName').value = c.name;
    $('restartButton').classList.add('hidden');
    document.querySelectorAll('input[name="wizardMode"]').forEach((r) => { r.disabled = true; });
    startWizard();
    CriptaUI.toast(`Editando a ${c.name}. Los cambios se guardan en el último paso.`);
}

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sign = (n) => (n >= 0 ? `+${n}` : `${n}`);
const raceObj = () => RULES.findRace(characterState.race);
const classObj = () => RULES.findClass(characterState.class);
const bgObj = () => RULES.findBackground(characterState.background);
const cripta = () => characterState.mode === 'CRIPTA';

// Libros de contenido: un admin los activa o desactiva; lo que sale de un libro apagado no se ofrece.
const BOOKS = window.CriptaBooks || null;
let enabledBooks = null; // null = todavía no se sabe: se muestra todo
// Lo que la comunidad de ?comunidad= vetó o reservó para otros (el servidor lo valida igual al guardar)
let blocked = new Set();
const notBlocked = (kind, value) => !blocked.has(`${kind}:${value && typeof value === 'object' ? value.id : value}`);
const bookOk = (kind, value) => notBlocked(kind, value) && (!BOOKS || !enabledBooks || BOOKS.allowed(kind, value, enabledBooks));
// Agrupa las tarjetas por libro (en el orden del panel de libros), con un título por grupo.
function groupedByBook(kind, items, nameOf, cardOf) {
    if (!BOOKS) return items.map(cardOf).join('');
    const groups = new Map(BOOKS.BOOKS.map((b) => [b.id, []]));
    for (const it of items) {
        const id = BOOKS.bookOf(kind, nameOf(it));
        (groups.get(id) || groups.set(id, []).get(id)).push(it);
    }
    const out = [];
    for (const [id, list] of groups) {
        if (!list.length) continue;
        const b = BOOKS.byId[id];
        out.push(`<div class="book-group-head col-span-full"><span class="book-group-head__name">${esc(b ? b.name : id)}</span>${b && b.srd ? '<span class="book-tag book-tag--srd">SRD · uso libre</span>' : ''}<span class="book-group-head__count">${list.length}</span></div>`);
        out.push(...list.map(cardOf));
    }
    return out.join('') || '<p class="text-silver-soft col-span-full">No hay resultados.</p>';
}
const HI = window.CriptaHeritageIcons || null;

async function loadBooks() {
    const community = new URLSearchParams(location.search).get('comunidad');
    if (community && apiClient.isLoggedIn()) {
        blocked = new Set((await apiClient.request(`/communities/${encodeURIComponent(community)}/content`, {}).catch(() => null))?.blocked || []);
    }
    if (!BOOKS) return;
    try {
        const res = await fetch(`${API_BASE_URL}/public/books`, { cache: 'no-store' });
        if (!res.ok) return;
        const list = await res.json();
        enabledBooks = new Set(list.filter((b) => b.enabled).map((b) => b.id));
        const moved = await fetch(`${API_BASE_URL}/public/content-overrides`, { cache: 'no-store' });
        if (moved.ok) BOOKS.setOverrides(await moved.json());
    } catch (e) {
        return; // sin conexión: el servidor igual valida al guardar
    }
    // Si lo elegido salía de un libro que se apagó, se vuelve a elegir.
    for (const kind of ['race', 'class', 'background']) {
        if (characterState[kind] && !bookOk(kind, characterState[kind])) characterState[kind] = null;
    }
    const sp = characterState.spells;
    const spellOk = (id) => !SPELLS.BY_ID[id] || bookOk('spell', SPELLS.BY_ID[id]);
    for (const group of ['cantrips', 'known', 'spellbook', 'prepared']) sp[group] = (sp[group] || []).filter(spellOk);
    if (sp.racialCantrip && !spellOk(sp.racialCantrip)) sp.racialCantrip = null;
    renderCurrentPhase();
}

const CARD = 'bg-bg-card border border-violet-primary/20 rounded-lg p-4 cursor-pointer hover:border-violet-primary/50 transition-all text-left w-full';
const CARD_ON = ['border-violet-primary', 'bg-violet-primary/10'];

// ─────────────── Arranque y navegación ───────────────

document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    loadProgress();
    loadBooks();
});

function setupEventListeners() {
    $('startButton').addEventListener('click', startWizard);
    $('raceSearch').addEventListener('input', (e) => renderRaces(e.target.value));
    $('backgroundSearch').addEventListener('input', (e) => renderBackgrounds(e.target.value));
    $('classSearch')?.addEventListener('input', () => renderClasses());
    document.querySelectorAll('[data-nav]').forEach((btn) => {
        btn.addEventListener('click', () => goToPhase(characterState.currentPhase + Number(btn.dataset.nav)));
    });
    $('restartButton').addEventListener('click', restartWizard);
    document.querySelectorAll('input[name="wizardMode"]').forEach((r) => r.addEventListener('change', () => setMode(r.value)));
}

function setMode(mode) {
    characterState.mode = mode === 'LIBRE' ? 'LIBRE' : 'CRIPTA';
    // En Cripta no se tiran dados: se vuelve a compra de puntos.
    if (cripta() && characterState.abilities.method === 'roll') setAbilityMethod('pointbuy');
    syncModeUI();
    renderCurrentPhase();
    saveProgress();
}

function syncModeUI() {
    document.querySelectorAll('input[name="wizardMode"]').forEach((r) => { r.checked = r.value === characterState.mode; });
    $('modeHint').textContent = cripta()
        ? 'Cripta: ficha legal de nivel 1 para el West Marches. Compra de puntos o arreglo estándar; la revisa un DM.'
        : 'Libre: para partidas externas. Podés tirar 4d6 y no pasa revisión.';
}

function startWizard() {
    $('heroSection').classList.add('hidden');
    $('wizardContainer').classList.remove('hidden');
    syncModeUI();
    goToPhase(1);
}

function goToPhase(n) {
    n = Math.max(1, Math.min(PHASES.length, n));
    document.querySelectorAll('.phase-section').forEach((s) => s.classList.add('hidden'));
    $(PHASES[n - 1].id).classList.remove('hidden');
    $('progressBar').style.width = `${(n / PHASES.length) * 100}%`;
    $('progressText').textContent = `Paso ${n} de ${PHASES.length}: ${PHASES[n - 1].label}`;
    characterState.currentPhase = n;
    renderCurrentPhase();
    saveProgress();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderCurrentPhase() {
    const id = PHASES[characterState.currentPhase - 1]?.id;
    const render = {
        phase1: () => { renderRaces($('raceSearch').value); renderRaceDetails(); },
        phase2: () => { renderClasses(); renderClassDetails(); },
        phase3: () => { renderBackgrounds($('backgroundSearch').value); renderBackgroundDetails(); },
        phaseAbilities: renderAbilities,
        phaseSkills: renderSkills,
        phaseSpells: renderSpells,
        phase4: renderLanguages,
        phase5: renderEquipment,
        phase6: renderFinalSummary
    }[id];
    if (render) render();
}

// Bloquea "Siguiente" con el motivo a la vista.
function setNextState(phaseId, errors, { blocking = true } = {}) {
    const next = document.querySelector(`#${phaseId} [data-nav="1"]`);
    const box = document.querySelector(`#${phaseId} .step-errors`);
    const block = blocking && errors.length > 0;
    if (next) next.disabled = block;
    if (box) {
        box.innerHTML = errors.length
            ? `<p class="font-semibold mb-1">${block ? 'Para seguir:' : 'Ojo (en modo Libre no bloquea):'}</p><ul class="list-disc list-inside space-y-0.5">${errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>`
            : '';
        box.classList.toggle('hidden', !errors.length);
    }
}

// ─────────────── Paso 1: raza ───────────────

// Razas: una tarjeta por raza madre; si tiene subrazas, se abren debajo para elegir una.
const FAM = window.CriptaRaceFamilies || { familyOf: (n) => n, subraceLabel: (n) => n };
let openFamily = null;

function renderRaces(filter = '') {
    const grid = $('raceGrid');
    const f = RULES.norm(filter);
    const allowed = CAT.RACES.filter((r) => bookOk('race', r.name));
    // Familias en el orden del catálogo; el buscador mira la familia y cada subraza.
    const fams = new Map();
    for (const r of allowed) {
        const fam = FAM.familyOf(r.name);
        (fams.get(fam) || fams.set(fam, []).get(fam)).push(r);
    }
    const list = [...fams.entries()]
        .map(([name, variants]) => ({ name, variants, hits: RULES.norm(name).includes(f) ? variants : variants.filter((v) => RULES.norm(v.name).includes(f)) }))
        .filter((fam) => fam.hits.length);
    // Cada familia va en el grupo del primer libro (en el orden del panel) que tenga alguna de sus subrazas.
    const order = BOOKS ? BOOKS.BOOK_IDS : [];
    const bookFor = (fam) => fam.variants.map((v) => BOOKS.bookOf('race', v.name)).sort((x, y) => order.indexOf(x) - order.indexOf(y))[0];
    const selectedFam = characterState.race ? FAM.familyOf(characterState.race) : null;
    const card = (fam) => {
        const on = selectedFam === fam.name;
        const multi = fam.variants.length > 1;
        const open = multi && (openFamily === fam.name || (f && fam.hits.length < fam.variants.length) || (on && openFamily === null));
        const sub = on && multi ? FAM.subraceLabel(characterState.race) : '';
        return `
        <button type="button" class="${CARD} heritage-card ${on ? CARD_ON.join(' ') : ''}" data-family="${esc(fam.name)}" aria-pressed="${on}" ${multi ? `aria-expanded="${open}"` : ''}>
            ${HI ? HI.raceIcon(fam.variants[0].name) : ''}
            <span class="heritage-card__body">
                <h3 class="font-title text-lg text-violet-soft mb-1">${esc(fam.name)}</h3>
                <p class="text-sm text-silver-soft">${multi ? (sub ? `Subraza: ${esc(sub)}` : `${fam.variants.length} subrazas`) : esc(fam.variants[0].bonuses)}</p>
            </span>
        </button>${open ? subracePanel(fam) : ''}`;
    };
    grid.innerHTML = groupedByBook('race', list, (fam) => (BOOKS ? fam.variants.find((v) => BOOKS.bookOf('race', v.name) === bookFor(fam)).name : fam.name), card);
    grid.querySelectorAll('[data-family]').forEach((b) => b.addEventListener('click', () => {
        const fam = list.find((x) => x.name === b.dataset.family);
        if (fam.variants.length === 1) { openFamily = null; selectRace(fam.variants[0].name); return; }
        openFamily = openFamily === fam.name ? '' : fam.name;
        renderRaces($('raceSearch').value);
    }));
    grid.querySelectorAll('[data-race]').forEach((b) => b.addEventListener('click', () => { openFamily = FAM.familyOf(b.dataset.race); selectRace(b.dataset.race); }));
}

function subracePanel(fam) {
    const tag = (name) => {
        const b = BOOKS && BOOKS.byId[BOOKS.bookOf('race', name)];
        return b ? `<span class="book-tag ${b.srd ? 'book-tag--srd' : ''}">${esc(b.name)}</span>` : '';
    };
    return `
        <div class="subrace-panel col-span-full" role="group" aria-label="Subrazas de ${esc(fam.name)}">
            <p class="subrace-panel__title">Elegí la subraza de ${esc(fam.name)}</p>
            <div class="subrace-panel__grid">${fam.variants.map((v) => {
                const on = characterState.race === v.name;
                return `<button type="button" class="subrace-option ${on ? 'is-on' : ''}" data-race="${esc(v.name)}" aria-pressed="${on}">
                    <span class="subrace-option__name">${esc(FAM.subraceLabel(v.name))}</span>
                    <span class="subrace-option__meta">${esc(v.bonuses)}</span>
                    ${tag(v.name)}
                </button>`;
            }).join('')}</div>
        </div>`;
}

function selectRace(name) {
    if (characterState.race !== name) {
        characterState.race = name;
        // Bonos raciales, habilidades raciales e idiomas dependen de la raza.
        characterState.abilities.racial = {};
        characterState.abilities.racialPicks = [];
        characterState.skills.race = [];
        characterState.skills.replacement = [];
        characterState.spells.racialCantrip = null;
        characterState.additionalLanguages = [];
    }
    renderRaces($('raceSearch').value);
    renderRaceDetails();
    saveProgress();
}

function infoBlock(title, body) {
    return body ? `
        <div class="bg-bg-card rounded-lg p-4">
            <h4 class="font-title text-lg text-violet-bright mb-1">${esc(title)}</h4>
            <p class="text-silver-soft whitespace-pre-line">${esc(body)}</p>
        </div>` : '';
}

function renderRaceDetails() {
    const race = raceObj();
    $('raceDetails').classList.toggle('hidden', !race);
    $('phase1Next').disabled = !race;
    if (!race) return;
    $('selectedRaceName').textContent = race.name;
    $('raceInfo').innerHTML = [
        infoBlock('Bonificadores', race.bonuses),
        infoBlock('Idiomas', race.languages),
        infoBlock('Competencias de habilidad', race.skills),
        infoBlock('Competencias de herramientas', race.tools),
        infoBlock('Conjuros raciales', race.spells),
        infoBlock('Extras', race.extras)
    ].join('');
}

// ─────────────── Paso 2: clase ───────────────

function casterSummary(cls) {
    const c = cls.caster;
    if (!c) return 'Sin conjuros';
    const lim = RULES.spellLimits(Object.keys(CAT.CLASSES).find((k) => CAT.CLASSES[k] === cls), 1, allAbilities(10));
    if (!lim.cantrips && !lim.known && !lim.prepared && !lim.spellbook) return 'Conjuros desde nivel 2';
    const parts = [];
    if (lim.cantrips) parts.push(`${lim.cantrips} trucos`);
    if (lim.known) parts.push(`${lim.known} conocidos`);
    if (lim.spellbook) parts.push(`libro con ${lim.spellbook}`);
    if (c.prepared) parts.push(`prepara ${CAT.ABILITY_NAMES[c.ability]} + ${c.prepared === 'level' ? 'nivel' : 'mitad del nivel'}`);
    return parts.join(' · ');
}

function renderClasses() {
    const f = RULES.norm($('classSearch')?.value || '');
    const list = Object.entries(CAT.CLASSES).filter(([key, cls]) => bookOk('class', key) && RULES.norm(cls.name).includes(f));
    $('classGrid').innerHTML = groupedByBook('class', list, ([key]) => key, ([key, cls]) => `
        <button type="button" class="${CARD} heritage-card ${characterState.class === key ? CARD_ON.join(' ') : ''}" data-class="${key}" aria-pressed="${characterState.class === key}">
            ${HI ? HI.classIcon(key) : ''}
            <span class="heritage-card__body">
                <h3 class="font-title text-lg text-violet-soft mb-1">${esc(cls.name)}</h3>
                <p class="text-sm text-silver-soft">d${cls.hitDie} · ${esc(casterSummary(cls))}</p>
            </span>
        </button>`);
    $('classGrid').querySelectorAll('[data-class]').forEach((b) => b.addEventListener('click', () => selectClass(b.dataset.class)));
}

function selectClass(key) {
    if (characterState.class !== key) {
        characterState.class = key;
        characterState.skills.class = [];
        characterState.skills.expertise = [];
        characterState.skills.replacement = [];
        characterState.subclass = null;
        characterState.subclassName = '';
        characterState.fightingStyle = null;
        characterState.spells = { cantrips: [], known: [], spellbook: [], prepared: [], racialCantrip: characterState.spells.racialCantrip };
        characterState.equipmentChoices = {};
        characterState.weaponPicks = {};
    }
    renderClasses();
    renderClassDetails();
    saveProgress();
}

function renderClassDetails() {
    const cls = classObj();
    $('classDetails').classList.toggle('hidden', !cls);
    $('phase2Next').disabled = !cls;
    if (!cls) return;
    $('selectedClassName').textContent = cls.name;
    const skills = cls.skills.from ? cls.skills.from.map((k) => CAT.SKILLS[k].name).join(', ') : 'cualquiera';
    $('classInfo').innerHTML = [
        infoBlock('Dado de golpe', `d${cls.hitDie} (nivel 1: ${cls.hitDie} + Constitución)`),
        infoBlock('Salvaciones', cls.saves.map((a) => CAT.ABILITY_NAMES[a]).join(' y ')),
        infoBlock('Habilidades', `Elegí ${cls.skills.count} de: ${skills}`),
        infoBlock('Armaduras', cls.armor.length ? cls.armor.join(', ') : 'ninguna'),
        infoBlock('Conjuros', casterSummary(cls)),
        infoBlock('Rasgos de nivel 1', cls.features.map((f) => `${f.name}: ${f.text}`).join('\n')),
        infoBlock('Equipo inicial', cls.equipment)
    ].join('');
}

// ─────────────── Paso 3: trasfondo ───────────────

function renderBackgrounds(filter = '') {
    const f = RULES.norm(filter);
    const list = CAT.BACKGROUNDS.filter((b) => bookOk('background', b.name) && RULES.norm(b.name).includes(f));
    $('backgroundGrid').innerHTML = groupedByBook('background', list, (b) => b.name, (b) => `
        <button type="button" class="${CARD} ${characterState.background === b.name ? CARD_ON.join(' ') : ''}" data-bg="${esc(b.name)}" aria-pressed="${characterState.background === b.name}">
            <h3 class="font-title text-lg text-violet-soft mb-1">${esc(b.name)}</h3>
            <p class="text-sm text-silver-soft">${esc(b.skills)}</p>
        </button>`);
    $('backgroundGrid').querySelectorAll('[data-bg]').forEach((b) => b.addEventListener('click', () => selectBackground(b.dataset.bg)));
}

function selectBackground(name) {
    if (characterState.background !== name) {
        characterState.background = name;
        characterState.skills.background = [];
        characterState.skills.replacement = [];
        characterState.additionalLanguages = [];
    }
    renderBackgrounds($('backgroundSearch').value);
    renderBackgroundDetails();
    saveProgress();
}

function renderBackgroundDetails() {
    const bg = bgObj();
    $('backgroundDetails').classList.toggle('hidden', !bg);
    $('phase3Next').disabled = !bg;
    if (!bg) return;
    $('selectedBackgroundName').textContent = bg.name;
    $('backgroundInfo').innerHTML = [
        infoBlock('Competencias de habilidad', bg.skills),
        infoBlock('Competencias de herramientas', bg.tools),
        infoBlock('Equipo añadido', bg.equipment),
        infoBlock('Idiomas', bg.languages)
    ].join('');
}

// ─────────────── Paso 4: características ───────────────

function setAbilityMethod(method) {
    if (method === 'roll' && cripta()) return;
    const ab = characterState.abilities;
    ab.method = method;
    ab.base = method === 'pointbuy' ? allAbilities(8) : allAbilities(null);
    ab.rolls = method === 'roll' ? ab.rolls : null;
}

function roll4d6() {
    const d6 = () => 1 + Math.floor(crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32 * 6);
    return Array.from({ length: 6 }, () => {
        const dice = [d6(), d6(), d6(), d6()];
        const total = dice.reduce((s, d) => s + d, 0) - Math.min(...dice);
        return { dice, total };
    });
}

function currentBuild() {
    const s = characterState;
    return {
        level: 1, race: s.race, class: s.class, background: s.background,
        abilities: { method: s.abilities.method, base: { ...s.abilities.base }, racial: { ...s.abilities.racial }, ...(s.abilities.rolls ? { rolls: s.abilities.rolls } : {}) },
        skills: JSON.parse(JSON.stringify(s.skills)),
        subclass: s.subclass, ...(s.subclass === 'otra' ? { subclassName: s.subclassName.trim() } : {}),
        fightingStyle: s.fightingStyle,
        spells: JSON.parse(JSON.stringify(s.spells))
    };
}

const finalScores = () => RULES.finalAbilities(currentBuild(), raceObj());

function abilityErrors() {
    const ab = characterState.abilities;
    const errors = [];
    if (CAT.ABILITIES.some((a) => !Number.isInteger(ab.base[a]))) errors.push('Asigná un valor a cada característica');
    if (ab.method === 'pointbuy') {
        const cost = RULES.pointBuyCost(ab.base);
        if (cost !== null && cost > RULES.POINT_BUY_BUDGET) errors.push(`Gastaste ${cost} de ${RULES.POINT_BUY_BUDGET} puntos`);
    }
    errors.push(...RULES.racialChoiceErrors(raceObj(), ab.racial));
    // En una ficha nueva no queda compra de puntos a medias (las ya creadas se editan igual que antes)
    if (!editing && ab.method === 'pointbuy') {
        const spent = RULES.pointBuyCost(ab.base);
        if (spent !== null && spent < RULES.POINT_BUY_BUDGET) errors.push(`Te faltan ${RULES.POINT_BUY_BUDGET - spent} puntos por repartir`);
    }
    return errors;
}

// Al crear, ningún paso se saltea vacío (ni en modo Libre). Al editar valen las reglas de siempre.
const mustComplete = () => cripta() || !editing;

function renderAbilities() {
    const ab = characterState.abilities;
    const race = raceObj();
    const { fixed, choices } = RULES.parseRaceBonuses(race?.bonuses);
    const bonus = RULES.racialBonuses(race, ab.racial);
    const scores = finalScores();

    // Métodos
    const methods = [['pointbuy', 'Compra de puntos (27)'], ['standard', 'Arreglo estándar'], ['roll', 'Tirada 4d6']];
    $('abilityMethods').innerHTML = methods.map(([m, label]) => {
        const off = m === 'roll' && cripta();
        return `<button type="button" role="tab" aria-selected="${ab.method === m}" data-method="${m}" ${off ? 'disabled title="Solo en modo Libre"' : ''}
            class="px-4 py-2 rounded-md text-sm font-semibold transition-colors ${ab.method === m ? 'bg-violet-primary/25 text-violet-bright' : 'text-silver-soft hover:text-white-warm'}">${label}${off ? ' · solo Libre' : ''}</button>`;
    }).join('');
    $('abilityMethods').querySelectorAll('[data-method]').forEach((b) => b.addEventListener('click', () => {
        setAbilityMethod(b.dataset.method); renderAbilities(); saveProgress();
    }));

    // Cabecera del método
    let head = '';
    if (ab.method === 'pointbuy') {
        const cost = RULES.pointBuyCost(ab.base) ?? 0;
        const left = RULES.POINT_BUY_BUDGET - cost;
        head = `<p class="text-silver-soft">Cada característica va de 8 a 15. Puntos restantes: <strong class="tabular text-lg ${left < 0 ? 'text-red-300' : 'text-violet-bright'}">${left}</strong> / ${RULES.POINT_BUY_BUDGET}</p>
            <p class="text-xs text-silver-muted mt-1">Costo: 8→0 · 9→1 · 10→2 · 11→3 · 12→4 · 13→5 · 14→7 · 15→9</p>`;
    } else if (ab.method === 'standard') {
        head = `<p class="text-silver-soft">Repartí ${RULES.STANDARD_ARRAY.join(', ')}: cada valor una sola vez.</p>`;
    } else {
        head = `<div class="flex flex-wrap items-center gap-3">
            <button type="button" id="rollBtn" class="btn-secondary !py-2 !px-4 text-sm">${ab.rolls ? 'Volver a tirar' : 'Tirar 4d6 seis veces'}</button>
            ${ab.rolls ? `<span class="text-silver-soft text-sm">Resultados (se descarta el dado más bajo): ${ab.rolls.map((r) => `<strong class="tabular text-violet-bright">${r.total}</strong> <span class="text-silver-muted">[${r.dice.join(' ')}]</span>`).join(' · ')}</span>` : ''}
        </div>`;
    }
    $('abilityMethodHead').innerHTML = head;
    $('rollBtn')?.addEventListener('click', () => {
        ab.rolls = roll4d6();
        ab.base = allAbilities(null);
        renderAbilities(); saveProgress();
    });

    // Tabla
    const pool = ab.method === 'standard' ? RULES.STANDARD_ARRAY : ab.method === 'roll' ? (ab.rolls || []).map((r) => r.total) : [];
    const usedIdx = (exceptAbility) => {
        // Qué posiciones del conjunto ya se usaron (permite valores repetidos en tiradas).
        const taken = [];
        for (const a of CAT.ABILITIES) {
            if (a === exceptAbility || ab.base[a] == null) continue;
            const i = pool.findIndex((v, idx) => v === ab.base[a] && !taken.includes(idx));
            if (i !== -1) taken.push(i);
        }
        return taken;
    };
    $('abilityRows').innerHTML = CAT.ABILITIES.map((a) => {
        let control;
        if (ab.method === 'pointbuy') {
            control = `<div class="inline-flex items-center gap-2">
                <button type="button" class="ab-step w-9 h-9 rounded border border-violet-primary/30 hover:bg-violet-primary/10" data-ab="${a}" data-d="-1" aria-label="Bajar ${CAT.ABILITY_NAMES[a]}" ${ab.base[a] <= 8 ? 'disabled' : ''}>−</button>
                <span class="tabular w-7 text-center text-lg">${ab.base[a]}</span>
                <button type="button" class="ab-step w-9 h-9 rounded border border-violet-primary/30 hover:bg-violet-primary/10" data-ab="${a}" data-d="1" aria-label="Subir ${CAT.ABILITY_NAMES[a]}" ${ab.base[a] >= 15 ? 'disabled' : ''}>+</button>
            </div>`;
        } else {
            const taken = usedIdx(a);
            const opts = pool.map((v, i) => `<option value="${v}" ${taken.includes(i) ? 'disabled' : ''} ${ab.base[a] === v && !taken.includes(i) ? 'selected' : ''}>${v}</option>`).join('');
            control = `<select class="ab-pick bg-bg-panel border border-violet-primary/30 rounded px-2 py-1.5 tabular" data-ab="${a}" aria-label="Valor de ${CAT.ABILITY_NAMES[a]}" ${pool.length ? '' : 'disabled'}>
                <option value="">—</option>${opts}</select>`;
        }
        const total = Number.isInteger(ab.base[a]) ? scores[a] : null;
        return `<tr class="border-t border-violet-primary/15">
            <th scope="row" class="py-2 pr-3 text-left font-normal"><span class="text-white-warm">${CAT.ABILITY_NAMES[a]}</span> <span class="text-xs text-silver-muted">${a}</span></th>
            <td class="py-2 pr-3">${control}</td>
            <td class="py-2 pr-3 tabular text-center ${bonus[a] ? 'text-violet-bright' : 'text-silver-muted'}">${bonus[a] ? sign(bonus[a]) : '—'}</td>
            <td class="py-2 pr-3 tabular text-center text-lg">${total ?? '—'}</td>
            <td class="py-2 tabular text-center text-silver-soft">${total === null ? '—' : sign(RULES.mod(total))}</td>
        </tr>`;
    }).join('');
    $('abilityRows').querySelectorAll('.ab-step').forEach((b) => b.addEventListener('click', () => {
        const a = b.dataset.ab;
        ab.base[a] = Math.max(8, Math.min(15, ab.base[a] + Number(b.dataset.d)));
        renderAbilities(); saveProgress();
    }));
    $('abilityRows').querySelectorAll('.ab-pick').forEach((s) => s.addEventListener('change', () => {
        ab.base[s.dataset.ab] = s.value === '' ? null : Number(s.value);
        renderAbilities(); saveProgress();
    }));

    // Bonos raciales a elección
    const fixedText = Object.entries(fixed).map(([a, v]) => `${sign(v)} ${CAT.ABILITY_NAMES[a]}`).join(', ');
    let racialHtml = `<p class="text-silver-soft text-sm">Raza: <strong class="text-white-warm">${esc(race?.name || '—')}</strong> (${esc(race?.bonuses || 'sin bonos')})${fixedText ? ` · fijos: ${fixedText}` : ''}</p>`;
    if (choices.length) {
        const picks = ab.racialPicks || [];
        racialHtml += `<div class="flex flex-wrap gap-3 mt-3">${choices.map((v, i) => {
            const current = picks[i] || '';
            const usedByOthers = picks.filter((k, j) => j !== i && k);
            return `<label class="text-sm text-silver-soft">Bono ${sign(v)} a
                <select class="racial-pick ml-1 bg-bg-panel border border-violet-primary/30 rounded px-2 py-1.5" data-i="${i}" data-v="${v}">
                    <option value="">—</option>
                    ${CAT.ABILITIES.filter((a) => !fixed[a]).map((a) => `<option value="${a}" ${current === a ? 'selected' : ''} ${usedByOthers.includes(a) ? 'disabled' : ''}>${CAT.ABILITY_NAMES[a]}</option>`).join('')}
                </select></label>`;
        }).join('')}</div>`;
    }
    $('racialBonuses').innerHTML = racialHtml;
    $('racialBonuses').querySelectorAll('.racial-pick').forEach((s) => s.addEventListener('change', () => {
        // Una característica por bono: racialPicks[i] recibe el bono choices[i].
        ab.racialPicks = choices.map((_, i) => (ab.racialPicks || [])[i] || null);
        ab.racialPicks[Number(s.dataset.i)] = s.value || null;
        ab.racial = {};
        ab.racialPicks.forEach((a, i) => { if (a) ab.racial[a] = choices[i]; });
        renderAbilities(); saveProgress();
    }));

    const errors = abilityErrors();
    if (cripta() && Object.values(scores).some((v) => v > 20)) errors.push('Ninguna característica puede pasar de 20');
    setNextState('phaseAbilities', errors, { blocking: mustComplete() || errors.some((e) => /Asigná/.test(e)) });
}

// ─────────────── Paso 5: competencias ───────────────

function skillChips(keys, note) {
    return keys.map((k) => `<span class="inline-flex items-center gap-1 rounded bg-bg-panel px-2 py-1 text-sm text-silver-soft">${esc(CAT.SKILLS[k].name)}${note ? ` <span class="text-xs text-silver-muted">${esc(note)}</span>` : ''}</span>`).join(' ');
}

// Grilla de casillas para elegir `count` habilidades de `from` (null = cualquiera).
function skillPicker(group, count, from, taken) {
    const picks = characterState.skills[group];
    const options = (from || CAT.ALL_SKILLS).slice().sort((a, b) => CAT.SKILLS[a].name.localeCompare(CAT.SKILLS[b].name, 'es'));
    return `<div class="flex flex-wrap gap-2" role="group">
        ${options.map((k) => {
            const on = picks.includes(k);
            const blocked = !on && (taken.includes(k) || picks.length >= count);
            return `<label class="skill-opt inline-flex items-center gap-2 rounded border px-3 py-1.5 text-sm cursor-pointer ${on ? 'border-violet-primary bg-violet-primary/10 text-white-warm' : 'border-violet-primary/20 text-silver-soft'} ${blocked ? 'opacity-40 cursor-not-allowed' : ''}">
                <input type="checkbox" class="accent-violet-500" data-group="${group}" value="${k}" ${on ? 'checked' : ''} ${blocked ? 'disabled' : ''}>
                ${esc(CAT.SKILLS[k].name)} <span class="text-xs text-silver-muted">${CAT.SKILLS[k].ability}</span></label>`;
        }).join('')}
    </div><p class="text-xs text-silver-muted mt-1 tabular">${picks.length} / ${count}</p>`;
}

function renderSkills() {
    const s = characterState;
    const cls = classObj();
    const src = RULES.skillSources(s.race, s.background, s.class);
    const picked = (except) => ['class', 'race', 'background', 'replacement'].filter((g) => g !== except).flatMap((g) => s.skills[g]);
    const takenFor = (g) => [...src.fixed, ...picked(g)];
    let html = '';

    html += `<div class="bg-bg-card rounded-lg p-5">
        <h3 class="font-title text-xl text-violet-soft mb-2">Competencias fijas</h3>
        <div class="flex flex-wrap gap-2">${src.fixed.length ? skillChips(src.race.fixed, 'raza') + ' ' + skillChips(src.background.fixed.filter((k) => !src.race.fixed.includes(k)), 'trasfondo') : '<span class="text-silver-muted text-sm">Ninguna de raza ni trasfondo.</span>'}</div>
        ${src.replacements ? `<p class="text-sm text-amber-200 mt-3">Tu raza y tu trasfondo repiten ${src.replacements === 1 ? 'una habilidad' : `${src.replacements} habilidades`}: elegí ${src.replacements === 1 ? 'otra' : 'otras'} abajo.</p>` : ''}
    </div>`;

    const section = (title, group, count, from) => count ? `<div class="bg-bg-card rounded-lg p-5">
        <h3 class="font-title text-xl text-violet-soft mb-3">${title}</h3>${skillPicker(group, count, from, takenFor(group))}</div>` : '';
    if (cls) html += section(`Habilidades de ${cls.name}`, 'class', cls.skills.count, cls.skills.from);
    for (const g of src.race.choose) html += section('Habilidades de tu raza', 'race', g.count, g.from);
    for (const g of src.background.choose) html += section('Habilidades de tu trasfondo', 'background', g.count, g.from);
    if (src.replacements) html += section('Reemplazo por competencia repetida', 'replacement', src.replacements, null);

    if (cls?.expertise) {
        const prof = [...src.fixed, ...picked(null)];
        html += `<div class="bg-bg-card rounded-lg p-5">
            <h3 class="font-title text-xl text-violet-soft mb-1">Pericia</h3>
            <p class="text-sm text-silver-soft mb-3">Duplicás tu competencia en ${cls.expertise} habilidades en las que ya seas competente.</p>
            ${prof.length ? skillPicker('expertise', cls.expertise, prof, []) : '<p class="text-sm text-silver-muted">Elegí primero tus habilidades.</p>'}</div>`;
    }

    if (cls?.subclass) {
        const FT = window.CriptaFeatures;
        const list = FT.subclassesOf(s.class).filter((o) => notBlocked('subclass', o) && (!BOOKS || !enabledBooks || enabledBooks.has(BOOKS.bookOf('subclass', o))))
            .filter((o) => !BOOKS?.retired('subclass', o) || s.subclass === o.id);
        const paid = (o) => (cripta() && BOOKS?.PAID_SUBCLASS[o.id] ? ` · ${BOOKS.PLAN_LABEL[BOOKS.PAID_SUBCLASS[o.id]]}` : '');
        const opts = list.map((o) => `<option value="${o.id}" ${s.subclass === o.id ? 'selected' : ''}>${esc(o.name)}${o.srd ? ' (SRD)' : BOOKS?.byId[o.book] ? ` · ${esc(BOOKS.byId[o.book].name)}` : ''}${esc(paid(o))}</option>`).join('');
        const sc = CAT.SUBCLASSES[s.subclass] || (FT.SUBCLASSES[s.subclass]?.features.length ? { features: FT.SUBCLASSES[s.subclass].features.filter((f) => f.level <= 1) } : null);
        html += `<div class="bg-bg-card rounded-lg p-5">
            <h3 class="font-title text-xl text-violet-soft mb-3">${esc(cls.subclass.label)}</h3>
            <select id="subclassSelect" class="bg-bg-panel border border-violet-primary/30 rounded px-3 py-2 w-full sm:w-auto">
                <option value="">Elegí…</option>${opts}<option value="otra" ${s.subclass === 'otra' ? 'selected' : ''}>Otra (subclase propia)</option>
            </select>
            ${s.subclass === 'otra' ? `<input id="subclassName" maxlength="60" value="${esc(s.subclassName)}" placeholder="Nombre de la subclase" class="mt-3 w-full bg-bg-panel border border-violet-primary/30 rounded px-3 py-2">
                <p class="text-xs text-silver-muted mt-1">Sin efectos automáticos en la ficha: anotá sus rasgos en tus notas.</p>` : ''}
            ${sc ? `<ul class="mt-3 space-y-1 text-sm text-silver-soft">${sc.features.map((f) => `<li><strong class="text-white-warm">${esc(f.name)}.</strong> ${esc(f.text)}</li>`).join('')}</ul>` : ''}
        </div>`;
    }

    if (cls?.fightingStyle) {
        html += `<div class="bg-bg-card rounded-lg p-5">
            <h3 class="font-title text-xl text-violet-soft mb-3">Estilo de combate</h3>
            <div class="grid sm:grid-cols-2 gap-2">${Object.entries(CAT.FIGHTING_STYLES).filter(([, f]) => f.classes.includes(s.class) && (!f.book || !enabledBooks || enabledBooks.has(f.book))).map(([id, fs]) => `
                <label class="flex gap-2 items-start rounded border px-3 py-2 cursor-pointer ${s.fightingStyle === id ? 'border-violet-primary bg-violet-primary/10' : 'border-violet-primary/20'}">
                    <input type="radio" name="fightingStyle" value="${id}" class="mt-1 accent-violet-500" ${s.fightingStyle === id ? 'checked' : ''}>
                    <span><span class="block text-white-warm">${esc(fs.name)}</span><span class="block text-sm text-silver-soft">${esc(fs.text)}</span></span>
                </label>`).join('')}</div></div>`;
    }

    const proficiencies = cls ? `<div class="bg-bg-card rounded-lg p-5 text-sm text-silver-soft space-y-1">
        <h3 class="font-title text-xl text-violet-soft mb-2">Otras competencias</h3>
        <p><span class="text-violet-soft">Salvaciones:</span> ${cls.saves.map((a) => CAT.ABILITY_NAMES[a]).join(', ')}</p>
        <p><span class="text-violet-soft">Armaduras:</span> ${cls.armor.join(', ') || 'ninguna'}</p>
        <p><span class="text-violet-soft">Armas:</span> ${[...cls.weapons.categories.map((c) => (c === 'simple' ? 'sencillas' : 'marciales')), ...cls.weapons.extra.map((id) => CAT.WEAPONS.find((w) => w.id === id)?.name)].filter(Boolean).join(', ') || '—'}</p>
        ${[cls.tools, raceObj()?.tools, bgObj()?.tools].filter(Boolean).length ? `<p><span class="text-violet-soft">Herramientas:</span> ${esc([cls.tools, raceObj()?.tools, bgObj()?.tools].filter(Boolean).join(' · '))}</p>` : ''}
    </div>` : '';
    $('skillsContent').innerHTML = html + proficiencies;

    $('skillsContent').querySelectorAll('input[type="checkbox"][data-group]').forEach((cb) => cb.addEventListener('change', () => {
        const list = s.skills[cb.dataset.group];
        if (cb.checked) { if (!list.includes(cb.value)) list.push(cb.value); } else list.splice(list.indexOf(cb.value), 1);
        // La pericia solo sobre competencias que siguen elegidas
        const prof = [...src.fixed, ...picked(null)];
        s.skills.expertise = s.skills.expertise.filter((k) => prof.includes(k));
        renderSkills(); saveProgress();
    }));
    $('subclassSelect')?.addEventListener('change', (e) => {
        s.subclass = e.target.value || null;
        // Los conjuros dependen de la lista ampliada del patrón.
        if (s.class === 'Brujo') s.spells.known = [];
        renderSkills(); saveProgress();
    });
    $('subclassName')?.addEventListener('input', (e) => { s.subclassName = e.target.value; saveProgress(); setNextState('phaseSkills', skillStepErrors()); });
    $('skillsContent').querySelectorAll('input[name="fightingStyle"]').forEach((r) => r.addEventListener('change', () => {
        s.fightingStyle = r.value; renderSkills(); saveProgress();
    }));

    setNextState('phaseSkills', skillStepErrors(), { blocking: mustComplete() });
}

function skillStepErrors() {
    const b = currentBuild();
    const cls = classObj();
    const errors = RULES.skillErrors(b);
    if (cls?.subclass && !b.subclass) errors.push(`Elegí ${cls.subclass.label.toLowerCase()}`);
    if (b.subclass === 'otra' && (b.subclassName || '').length < 3) errors.push('Escribí el nombre de tu subclase');
    if (cls?.fightingStyle && !b.fightingStyle) errors.push('Elegí un estilo de combate');
    return errors;
}

// ─────────────── Paso 6: conjuros ───────────────

function spellCard(sp, group, on, disabled, locked) {
    const time = { action: '1 acción', bonus: '1 acción adicional', reaction: '1 reacción' }[sp.time] || sp.time;
    const tags = [sp.conc && 'concentración', sp.ritual && 'ritual'].filter(Boolean).join(' · ');
    return `<label class="spell-opt flex gap-3 items-start rounded-lg border p-3 ${locked ? '' : 'cursor-pointer'} ${on ? 'border-violet-primary bg-violet-primary/10' : 'border-violet-primary/20'} ${disabled ? 'opacity-40' : ''}">
        <input type="checkbox" class="mt-1 accent-violet-500" data-sgroup="${group}" value="${sp.id}" ${on ? 'checked' : ''} ${disabled || locked ? 'disabled' : ''}>
        <span class="min-w-0">
            <span class="block text-white-warm">${esc(sp.name)}${locked ? ' <span class="text-xs text-violet-bright">siempre preparado</span>' : ''}</span>
            <span class="block text-xs text-silver-muted">${esc(sp.school)} · ${esc(time)} · ${esc(sp.range)}${tags ? ` · ${tags}` : ''}</span>
            <span class="block text-sm text-silver-soft mt-1">${esc(sp.text)}</span>
        </span>
    </label>`;
}

function spellGroup(title, hint, group, pool, count, { locked = [] } = {}) {
    const picks = group === 'racialCantrip'
        ? (characterState.spells.racialCantrip ? [characterState.spells.racialCantrip] : [])
        : characterState.spells[group];
    const full = picks.length >= count;
    return `<div class="bg-bg-card rounded-lg p-5">
        <div class="flex flex-wrap items-baseline justify-between gap-2 mb-1">
            <h3 class="font-title text-xl text-violet-soft">${title}</h3>
            <span class="tabular text-sm ${picks.length > count ? 'text-red-300' : 'text-violet-bright'}">${picks.length} / ${count}</span>
        </div>
        ${hint ? `<p class="text-sm text-silver-soft mb-3">${hint}</p>` : ''}
        <div class="grid md:grid-cols-2 gap-2">
            ${locked.map((sp) => spellCard(sp, group, true, false, true)).join('')}
            ${pool.map((sp) => spellCard(sp, group, picks.includes(sp.id), !picks.includes(sp.id) && full, false)).join('')}
        </div>
    </div>`;
}

function renderSpells() {
    const s = characterState;
    const cls = classObj();
    const scores = finalScores();
    const lim = RULES.spellLimits(s.class, 1, scores);
    const tashaOn = !enabledBooks || enabledBooks.has('tasha');
    const list = RULES.classSpells(s.class, s.subclass).filter((sp) => bookOk('spell', sp) && (tashaOn || !sp.optional));
    const cantripPool = list.filter((sp) => sp.level === 0);
    const levelPool = list.filter((sp) => sp.level === 1);
    const always = CAT.grantedSpells(s.subclass, s.class, 1).map((id) => SPELLS.BY_ID[id]);
    const racial = RULES.raceGrantsCantrip(raceObj());
    let html = '';

    if (lim.caster && (lim.cantrips || lim.known || lim.prepared || lim.spellbook)) {
        const castMod = RULES.mod(scores[lim.caster.ability]);
        const prof = RULES.profBonus(1);
        const slots = RULES.spellSlots(lim.caster, 1).slots;
        html += `<div class="bg-bg-panel rounded-lg p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div><div class="col-label">característica</div><div class="text-lg">${CAT.ABILITY_NAMES[lim.caster.ability]}</div></div>
            <div><div class="col-label">CD de salvación</div><div class="text-2xl tabular">${8 + prof + castMod}</div></div>
            <div><div class="col-label">ataque de conjuro</div><div class="text-2xl tabular">${sign(prof + castMod)}</div></div>
            <div><div class="col-label">espacios</div><div class="text-lg tabular">${slots.map((x) => `${x.total} × nivel ${x.level}${lim.caster.kind === 'pact' ? ' (pacto)' : ''}`).join(', ')}</div></div>
        </div>`;
        if (lim.cantrips) html += spellGroup('Trucos', `Elegí ${lim.cantrips} de la lista de ${cls.name.toLowerCase()}.`, 'cantrips', cantripPool, lim.cantrips);
        if (lim.known) html += spellGroup('Conjuros conocidos', `Elegí ${lim.known} de nivel 1.`, 'known', levelPool, lim.known);
        if (lim.spellbook) {
            html += spellGroup('Libro de conjuros', `Tu libro empieza con ${lim.spellbook} conjuros de nivel 1.`, 'spellbook', levelPool, lim.spellbook);
            const book = levelPool.filter((sp) => s.spells.spellbook.includes(sp.id));
            html += spellGroup('Preparados hoy', `Preparás hasta ${lim.prepared} (Inteligencia ${sign(castMod)} + nivel 1) de tu libro.`, 'prepared', book, lim.prepared);
        } else if (lim.prepared) {
            const pool = levelPool.filter((sp) => !always.some((a) => a.id === sp.id));
            html += spellGroup('Preparados hoy', `Preparás hasta ${lim.prepared} (${CAT.ABILITY_NAMES[lim.caster.ability]} ${sign(castMod)} + ${lim.caster.prepared === 'level' ? 'nivel' : 'mitad del nivel'}, mínimo 1). Podés cambiarlos tras un descanso largo.`, 'prepared', pool, lim.prepared, { locked: always });
        }
    } else if (cls?.caster) {
        html += `<div class="bg-bg-card rounded-lg p-5 text-silver-soft">${esc(cls.name)}: los conjuros llegan en nivel 2.</div>`;
    }
    if (racial) {
        const wiz = RULES.classSpells('Mago').filter((sp) => sp.level === 0 && bookOk('spell', sp) && !s.spells.cantrips.includes(sp.id));
        html += spellGroup('Truco racial', 'Tu raza te da un truco de mago a elección.', 'racialCantrip', wiz, 1);
    }
    if (raceObj()?.spells && !racial) {
        html += `<div class="bg-bg-card rounded-lg p-5"><h3 class="font-title text-xl text-violet-soft mb-1">Conjuros raciales</h3><p class="text-silver-soft">${esc(raceObj().spells)}</p></div>`;
    }
    if (!html) html = '<div class="bg-bg-card rounded-lg p-5 text-silver-soft">Tu personaje no lanza conjuros a nivel 1. Podés seguir.</div>';
    html += `<p class="text-xs text-silver-muted">${esc(SPELLS.ATTRIBUTION)}</p>`;
    $('spellsContent').innerHTML = html;

    $('spellsContent').querySelectorAll('input[data-sgroup]').forEach((cb) => cb.addEventListener('change', () => {
        const g = cb.dataset.sgroup;
        if (g === 'racialCantrip') {
            s.spells.racialCantrip = cb.checked ? cb.value : null;
        } else {
            const arr = s.spells[g];
            if (cb.checked) { if (!arr.includes(cb.value)) arr.push(cb.value); } else arr.splice(arr.indexOf(cb.value), 1);
            if (g === 'spellbook') s.spells.prepared = s.spells.prepared.filter((id) => s.spells.spellbook.includes(id));
        }
        renderSpells(); saveProgress();
    }));

    setNextState('phaseSpells', RULES.spellErrors(currentBuild(), scores), { blocking: mustComplete() });
}

// ─────────────── Paso 7: idiomas ───────────────

function parseLanguages() {
    const languages = [];
    let additionalCount = 0;
    const read = (text, keepNamed) => {
        String(text || '').split('/').forEach((part) => {
            const p = part.trim();
            if (!p) return;
            if (p.includes('+')) additionalCount += parseInt(p.replace('+', ''), 10) || 0;
            else if (keepNamed) languages.push(p);
        });
    };
    read(raceObj()?.languages, true);
    read(bgObj()?.languages, false);
    return { languages: [...new Set(languages)], additionalCount };
}

function renderLanguages() {
    const { languages, additionalCount } = parseLanguages();
    characterState.languages = languages;
    characterState.additionalLanguages = characterState.additionalLanguages.filter((l) => !languages.includes(l)).slice(0, additionalCount);

    $('languagesSummary').innerHTML = `
        <div class="bg-bg-card rounded-lg p-6">
            <h3 class="font-title text-xl text-violet-soft mb-4">Idiomas obtenidos</h3>
            <div class="flex flex-wrap gap-2">${languages.map((l) => `<span class="bg-bg-panel rounded px-3 py-1 text-silver-soft">${esc(l)}</span>`).join('')}</div>
            <p class="text-sm text-silver-muted mt-3">Raza: ${esc(raceObj()?.languages || '—')}${bgObj()?.languages ? ` · Trasfondo: ${esc(bgObj().languages)}` : ''}</p>
        </div>`;

    $('additionalLanguagesSection').classList.toggle('hidden', !additionalCount);
    $('additionalLanguagesCount').textContent = additionalCount;
    const picks = characterState.additionalLanguages;
    $('additionalLanguagesGrid').innerHTML = CAT.LANGUAGES.filter((l) => !languages.includes(l)).map((l) => {
        const on = picks.includes(l);
        return `<button type="button" data-lang="${esc(l)}" aria-pressed="${on}" ${!on && picks.length >= additionalCount ? 'disabled' : ''}
            class="bg-bg-card border rounded-lg p-3 text-silver-soft transition-all ${on ? 'border-violet-primary bg-violet-primary/10' : 'border-violet-primary/20 hover:border-violet-primary'}">${esc(l)}</button>`;
    }).join('');
    $('additionalLanguagesGrid').querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => {
        const l = b.dataset.lang;
        const i = picks.indexOf(l);
        if (i > -1) picks.splice(i, 1); else if (picks.length < additionalCount) picks.push(l);
        renderLanguages(); saveProgress();
    }));
    setNextState('phase4', languageErrors(), { blocking: !editing });
}

function languageErrors() {
    if (editing) return [];
    const missing = parseLanguages().additionalCount - characterState.additionalLanguages.length;
    return missing > 0 ? [`Elegí ${missing === 1 ? 'un idioma más' : `${missing} idiomas más`}`] : [];
}

// ─────────────── Paso 8: equipo ───────────────

// Una opción elegida ("Una ballesta ligera y 20 virotes") queda como objetos sueltos.
const splitItems = (text) => String(text || '').replace(/^\s*-\s*/, '').replace(/[.;]\s*$/, '')
    .split(/\s*,\s*|\s+[yY]\s+/).map((x) => x.trim()).filter(Boolean).map((x) => x.charAt(0).toUpperCase() + x.slice(1));

function parseEquipment() {
    const equipment = [];
    const choices = [];
    const cls = classObj();
    if (cls?.equipment) {
        cls.equipment.split('\n').map((l) => l.trim()).filter(Boolean).forEach((line) => {
            const abc = RULES.equipmentOptions(line); // "A elegir entre: (a) … o (b) …"
            if (abc) {
                choices.push({ source: 'Clase', options: abc });
            } else if (/\sO\s/.test(line)) {
                choices.push({ source: 'Clase', options: line.split(/\sO\s/).map((p) => p.replace(/^-/, '').trim()) });
            } else {
                splitItems(line).forEach((item) => equipment.push({ item, source: 'Clase' }));
            }
        });
    }
    const bgText = String(bgObj()?.equipment || '');
    if (/\(a\)/i.test(bgText)) {
        const { fixed, choices: abc } = RULES.splitEquipmentText(bgText);
        fixed.forEach((item) => equipment.push({ item, source: 'Trasfondo' }));
        abc.forEach((options) => choices.push({ source: 'Trasfondo', options }));
    } else {
        bgText.split(',').map((i) => i.trim()).filter(Boolean).forEach((item) => equipment.push({ item, source: 'Trasfondo' }));
    }
    // Van al final de la lista para no correr las elecciones ya guardadas en un borrador
    const fixed = equipment.filter((e) => {
        const options = e.item.split(/\s+[oO]\s+/).map((x) => x.trim()).filter(Boolean);
        if (options.length < 2) return true;
        choices.push({ source: e.source, options: options.map((x) => x.charAt(0).toUpperCase() + x.slice(1)) });
        return false;
    });
    return { equipment: fixed, choices };
}

// "Un arma marcial a tu elección", "dos armas sencillas", "cualquier arma cuerpo a cuerpo marcial"…
const GENERIC_WEAPON = /^(?:(un|una|dos|2|cualquier|cualquier otra)\s+)?armas?\s+(?:(cuerpo a cuerpo)\s+)?(marcial(?:es)?|sencillas?|simples?)(?:\s+(cuerpo a cuerpo))?/i;
function genericWeapon(text) {
    const m = RULES.norm(text).match(GENERIC_WEAPON);
    if (!m) return null;
    return {
        count: /^(dos|2)$/.test(m[1] || '') ? 2 : 1,
        cat: /^marcial/.test(m[3]) ? 'martial' : 'simple',
        melee: !!(m[2] || m[4])
    };
}
const weaponOptions = (g) => CAT.WEAPONS.filter((w) => w.cat === g.cat && (!g.melee || !w.ranged));

/** Equipo resuelto con lo elegido hasta ahora: objetos sueltos, más las armas genéricas por elegir. */
function resolvedEquipment() {
    const { equipment, choices } = parseEquipment();
    const items = [...equipment];
    const pending = [];
    choices.forEach((choice, i) => {
        const o = characterState.equipmentChoices[i];
        if (o !== undefined && choice.options[o]) splitItems(choice.options[o]).forEach((item) => items.push({ item, source: `${choice.source} (elección)` }));
        else pending.push(i);
    });
    const picks = characterState.weaponPicks || (characterState.weaponPicks = {});
    const slots = [];
    items.forEach((it, i) => {
        const g = genericWeapon(it.item);
        if (!g) return;
        for (let k = 0; k < g.count; k++) slots.push({ key: `${it.source}|${it.item}|${k}`, index: i, label: it.item, g });
    });
    return { items, choices, pending, slots, picks };
}

function renderEquipment() {
    const { items, choices, slots, picks } = resolvedEquipment();
    let html = '';
    choices.forEach((choice, index) => {
        html += `<div class="bg-bg-card rounded-lg p-6">
            <h3 class="font-title text-xl text-violet-soft mb-3">Elegí uno (${esc(choice.source)})</h3>
            <div class="space-y-2">${choice.options.map((opt, o) => {
                const on = characterState.equipmentChoices[index] === o;
                return `<button type="button" class="equipment-choice-btn w-full bg-bg-panel border rounded-lg p-3 text-left transition-all ${on ? 'border-violet-primary bg-violet-primary/10' : 'border-violet-primary/20 hover:border-violet-primary'}" data-choice="${index}" data-option="${o}" aria-pressed="${on}">
                    <span class="font-bold text-violet-bright">${String.fromCharCode(65 + o)}.</span> <span class="text-silver-soft">${esc(opt)}</span></button>`;
            }).join('')}</div></div>`;
    });
    if (slots.length) {
        html += `<div class="bg-bg-card rounded-lg p-6">
            <h3 class="font-title text-xl text-violet-soft mb-3">Elegí tus armas</h3>
            <div class="space-y-3">${slots.map((sl) => `
                <label class="block">
                    <span class="block text-sm text-silver-soft mb-1">${esc(sl.label)}</span>
                    <select class="weapon-pick w-full bg-bg-panel border border-violet-primary/30 rounded-lg px-3 py-2 text-white-warm" data-slot="${esc(sl.key)}">
                        <option value="">Elegí un arma…</option>
                        ${weaponOptions(sl.g).map((w) => `<option value="${w.id}" ${picks[sl.key] === w.id ? 'selected' : ''}>${esc(w.name)} (${w.dice} ${esc(w.type)})</option>`).join('')}
                    </select>
                </label>`).join('')}</div></div>`;
    }
    const finals = buildFinalEquipment();
    if (finals.length) {
        html += `<div class="bg-bg-card rounded-lg p-6">
            <h3 class="font-title text-xl text-violet-soft mb-4">Tu equipo</h3>
            <div class="space-y-2">${finals.map((eq) => `<div class="bg-bg-panel rounded-lg p-3 flex justify-between items-center gap-3"><span class="text-silver-soft">${esc(eq.item)}</span><span class="text-xs text-violet-bright">${esc(eq.source)}</span></div>`).join('')}</div>
        </div>`;
    }
    $('equipmentSummary').innerHTML = html || '<div class="bg-bg-card rounded-lg p-6"><p class="text-silver-soft">No hay equipo especificado para esta combinación.</p></div>';
    $('equipmentSummary').querySelectorAll('.equipment-choice-btn').forEach((b) => b.addEventListener('click', () => {
        characterState.equipmentChoices[Number(b.dataset.choice)] = Number(b.dataset.option);
        renderEquipment(); saveProgress();
    }));
    $('equipmentSummary').querySelectorAll('.weapon-pick').forEach((sel) => sel.addEventListener('change', () => {
        if (sel.value) characterState.weaponPicks[sel.dataset.slot] = sel.value;
        else delete characterState.weaponPicks[sel.dataset.slot];
        renderEquipment(); saveProgress();
    }));
    setNextState('phase5', equipmentErrors(), { blocking: mustComplete() });
}

function equipmentErrors() {
    if (keepsEquipment()) return [];
    const { pending, slots, picks } = resolvedEquipment();
    const errors = [];
    if (pending.length) errors.push(`Elegí una opción en cada grupo de equipo (faltan ${pending.length}).`);
    const missing = slots.filter((sl) => !picks[sl.key]).length;
    if (missing) errors.push(`Elegí qué arma concreta llevás (faltan ${missing}).`);
    return errors;
}

/** Equipo final: cada elección queda como un solo objeto y cada arma genérica como el arma elegida. */
function buildFinalEquipment() {
    const { items, choices, pending, slots, picks } = resolvedEquipment();
    const byIndex = new Map();
    slots.forEach((sl) => (byIndex.get(sl.index) || byIndex.set(sl.index, []).get(sl.index)).push(sl));
    const out = [];
    items.forEach((it, i) => {
        const sl = byIndex.get(i);
        if (!sl) return out.push(it);
        sl.forEach((one) => {
            const w = CAT.WEAPONS.find((x) => x.id === picks[one.key]);
            out.push({ item: w ? w.name : it.item, source: it.source });
        });
    });
    // Sin elegir (modo Libre): queda la elección entera y se resuelve después desde la ficha.
    pending.forEach((i) => out.push({
        item: choices[i].options.map((opt, k) => `(${String.fromCharCode(97 + k)}) ${opt}`).join(' o '),
        source: `${choices[i].source} (elección)`
    }));
    return out;
}

// ─────────────── Ficha para guardar ───────────────

function buildCharacterSheet() {
    const cls = classObj();
    const sheet = {
        wizardVersion: RULES.WIZARD_VERSION,
        race: raceObj(),
        class: cls ? { name: characterState.class, label: cls.name, hitDie: `d${cls.hitDie}` } : null,
        background: characterState.background ? { name: characterState.background } : null,
        languages: [...characterState.languages, ...characterState.additionalLanguages],
        equipment: buildFinalEquipment(),
        companions: [],
        build: currentBuild()
    };
    if (characterState.narrative && Object.keys(characterState.narrative).length) sheet.narrative = characterState.narrative;
    if (!editing) return sheet;
    // Al editar se conserva lo que el asistente no toca (narrativa, compañeros, equipado, dotes).
    const old = editing.sheet || {};
    const out = { ...old, ...sheet, companions: old.companions || [] };
    const { feats } = old.build || {};
    if (feats && characterState.race === editing.race && characterState.class === editing.class) out.build.feats = feats;
    if (unlockedEdit() && characterState.class === editing.class) {
        for (const k of ['multiclass', 'subclass', 'subclassName', 'fightingStyle']) if (!out.build[k] && old.build?.[k]) out.build[k] = old.build[k];
    }
    if (keepsEquipment()) out.equipment = old.equipment || [];
    else { delete out.equipped; delete out.hands; }
    return out;
}

// Errores que impiden guardar una ficha Cripta (mismas reglas que el backend).
function criptaErrors() {
    return RULES.validateBuild(buildCharacterSheet(), {
        mode: 'CRIPTA', race: characterState.race, class: characterState.class, background: characterState.background,
        level: unlockedEdit() ? editing.level : undefined
    });
}

// Lo que quedó sin elegir en cualquier paso (por ejemplo, al volver atrás y cambiar de raza o clase)
function missingErrors() {
    if (editing) return [];
    const scores = finalScores();
    return [...abilityErrors(), ...skillStepErrors(), ...RULES.spellErrors(currentBuild(), scores), ...languageErrors(), ...equipmentErrors()];
}

// ─────────────── Paso 9: resumen ───────────────

function renderFinalSummary() {
    const sheet = buildCharacterSheet();
    const d = RULES.deriveSheet({ level: 1, sheet });
    const missing = missingErrors();
    const errors = [...new Set([...(cripta() ? criptaErrors() : []), ...missing])];
    const stat = (label, value) => `<div class="rounded bg-bg-panel px-3 py-2 text-center"><div class="col-label">${label}</div><div class="text-2xl tabular">${value}</div></div>`;

    let html = '';
    if (errors.length) {
        html += `<div class="rounded-lg border border-red-400/40 bg-red-400/5 p-5" role="alert">
            <h3 class="font-title text-xl text-red-200 mb-2">${cripta() ? 'La ficha todavía no es legal para la Cripta' : 'A tu ficha le faltan datos'}</h3>
            <ul class="list-disc list-inside text-sm text-red-100 space-y-1">${errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>
            <p class="text-sm text-silver-soft mt-3">Volvé a los pasos anteriores para completarla.</p>
        </div>`;
    }
    html += `<div class="bg-bg-card rounded-lg p-6">
        <p class="text-silver-soft">${esc(d.race)} · ${esc(d.className)}${d.subclass ? ` (${esc(d.subclass)})` : ''} · ${esc(d.background)} · nivel 1</p>
        <div class="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-4">${d.abilities.map((a) => stat(a.key, `${a.score} <span class="text-sm text-silver-soft">${sign(a.mod)}</span>`)).join('')}</div>
        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-2">
            ${stat('CA', d.armorClass.ac)}${stat('PG', d.hp)}${stat('iniciativa', sign(d.initiative))}${stat('velocidad', `${d.speed} pies`)}${stat('competencia', sign(d.proficiencyBonus))}
        </div>
        <p class="text-xs text-silver-muted mt-2">CA: ${esc(d.armorClass.detail)}</p>
    </div>`;
    html += `<div class="bg-bg-card rounded-lg p-6">
        <h3 class="font-title text-xl text-violet-soft mb-2">Competencias</h3>
        <p class="text-silver-soft text-sm"><span class="text-violet-soft">Salvaciones:</span> ${d.saves.filter((x) => x.proficient).map((x) => `${x.name} ${sign(x.bonus)}`).join(', ')}</p>
        <p class="text-silver-soft text-sm mt-1"><span class="text-violet-soft">Habilidades:</span> ${d.skills.filter((x) => x.proficient).map((x) => `${x.name}${x.expert ? ' (pericia)' : ''} ${sign(x.bonus)}`).join(', ') || '—'}</p>
        <p class="text-silver-soft text-sm mt-1"><span class="text-violet-soft">Idiomas:</span> ${esc(sheet.languages.join(', ') || '—')}</p>
    </div>`;
    if (d.spellcasting) {
        html += `<div class="bg-bg-card rounded-lg p-6">
            <h3 class="font-title text-xl text-violet-soft mb-2">Conjuros · CD ${d.spellcasting.dc} · ataque ${sign(d.spellcasting.attack)}</h3>
            ${d.spellcasting.byLevel.map((g) => `<p class="text-silver-soft text-sm"><span class="text-violet-soft">${g.label}:</span> ${g.spells.map((sp) => esc(sp.name) + (g.level && sp.prepared === false ? ' (en el libro)' : '')).join(', ')}</p>`).join('')}
        </div>`;
    }
    html += `<div class="bg-bg-card rounded-lg p-6">
        <h3 class="font-title text-xl text-violet-soft mb-2">Equipo</h3>
        <ul class="list-disc list-inside text-silver-soft text-sm space-y-1">${sheet.equipment.map((e) => `<li>${esc(e.item)} <span class="text-xs text-violet-bright">(${esc(e.source)})</span></li>`).join('')}</ul>
    </div>`;
    $('finalSummary').innerHTML = html;
    $('saveModeLabel').textContent = cripta() ? 'Cripta' : 'Libre';
    document.dispatchEvent(new CustomEvent('cripta:summary', { detail: { errors } }));
}

// ─────────────── Progreso ───────────────

function saveProgress() {
    if (EDIT_REF) return; // editar no pisa el borrador del asistente
    localStorage.setItem(STORAGE_KEY, JSON.stringify(characterState));
}

function loadProgress() {
    localStorage.removeItem('characterCreationState'); // formato del asistente anterior
    if (EDIT_REF) { loadForEdit(); return; }
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    try {
        const parsed = JSON.parse(saved);
        if (parsed.currentPhase > 0) {
            characterState = { ...freshState(), ...parsed };
            $('heroSection').classList.add('hidden');
            $('wizardContainer').classList.remove('hidden');
            syncModeUI();
            goToPhase(characterState.currentPhase);
        }
    } catch (e) {
        console.error('Error al cargar el progreso:', e);
    }
}

function restartWizard() {
    localStorage.removeItem(STORAGE_KEY);
    characterState = freshState();
    $('heroSection').classList.remove('hidden');
    $('wizardContainer').classList.add('hidden');
    window.scrollTo({ top: 0 });
}
