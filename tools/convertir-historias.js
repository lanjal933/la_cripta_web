// Arma content/aventuras/<id>/historia.json (lo que juegan las salas) a partir de las
// aventuras escritas en HTML. Volver a correrlo si se edita una: node tools/convertir-historias.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', 'content', 'aventuras');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const meta = (id) => JSON.parse(read('index.json')).items.find((i) => i.id === id);
const plain = (h) => String(h || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
// Las historias se muestran desde pages/, no desde su carpeta
// Las imágenes que no existen en el repo se sacan (si no, se ven rotas en la sala)
const hasImg = (tag) => { const m = /src="\.\.\/(images\/[^"]+)"/.exec(tag); return !m || fs.existsSync(path.join(__dirname, '..', m[1])); };
const clean = (h) => String(h || '').replace(/(\.\.\/){3}images\//g, '../images/').replace(/\s+on\w+="[^"]*"/g, '').replace(/<img[^>]*>/g, (tag) => (hasImg(tag) ? tag : '')).replace(/<div class="image-container">\s*<\/div>/g, '').replace(/[ \t]*\r?\n\s*/g, '\n').trim();

// ───────────── Prisión Moorgön: las escenas son un objeto de JavaScript ─────────────
function moorgon() {
  const html = read('escape-prision-moorgon', 'index.html');
  const script = html.slice(html.indexOf('<script>') + 8, html.indexOf('</script>', html.indexOf('<script>')));
  const ctx = { document: { getElementById: () => null, createElement: () => ({}), addEventListener() {} }, window: { addEventListener() {} }, setTimeout() {}, console };
  vm.createContext(ctx);
  vm.runInContext(script + `
    ;globalThis.__scenes = scenes;
    globalThis.__run = (fn) => {
      let fin = null;
      adventureState = { currentScene: '', suspicion: 0, secretsFound: [], inventory: [], flags: {}, npcsMet: [], choicesMade: [], rollsMade: {} };
      showEnding = (k) => { fin = k; };
      fn();
      return { s: adventureState, fin };
    };
    globalThis.__text = (rollEvent, flags) => { adventureState.flags = flags; return getRollResultText(rollEvent); };
  `, ctx);

  const effects = (fn) => {
    if (!fn) return { efectos: null, fin: null };
    const { s, fin } = ctx.__run(fn);
    const src = String(fn);
    const e = {};
    if (s.suspicion) e.sospecha = s.suspicion;
    if (s.inventory.length) e.agrega = [...s.inventory];
    if (s.secretsFound.length) e.secretos = [...s.secretsFound];
    if (Object.keys(s.flags).length) e.flags = Object.keys(s.flags);
    const quita = [...src.matchAll(/item !== "([^"]+)"/g)].map((m) => m[1]);
    if (quita.length) e.quita = quita;
    if (src.includes('itemToRemove')) e.quitaValioso = true;
    return { efectos: Object.keys(e).length ? e : null, fin };
  };

  const escenas = {};
  for (const [id, sc] of Object.entries(ctx.__scenes)) {
    const { efectos, fin } = effects(sc.onEnter);
    const out = { titulo: sc.location, capitulo: sc.chapter, html: clean(sc.text), debate: sc.discussion || '' };
    if (efectos) out.alEntrar = efectos;
    const mapa = /mapInfo\.innerHTML = `([^`]+)`/.exec(String(sc.onEnter || ''));
    if (mapa) out.siMapa = clean(mapa[1]);
    if (sc.rollEvent) {
      const r = sc.rollEvent;
      const rama = (fn) => {
        const e = effects(fn).efectos || {};
        return { efectos: e, texto: clean(ctx.__text(r, Object.fromEntries((e.flags || []).map((f) => [f, true])))) };
      };
      out.tirada = { titulo: r.title, motivo: r.description, habilidad: r.type, cd: r.dc, ventaja: !!r.advantage, desventaja: !!r.disadvantage, si: rama(r.onSuccess), no: rama(r.onFailure) };
    }
    if (sc.ending || fin) out.final = { titulo: sc.location, clave: sc.endingType || fin };
    else out.opciones = sc.choices.map((c) => ({ texto: c.text, tipo: c.type, ...(c.requires ? { requiere: c.requires } : {}), va: c.action }));
    escenas[id] = out;
  }
  const m = meta('escape-prision-moorgon');
  return { id: m.id, titulo: m.title, resumen: m.description, inicio: 'start', sospecha: true, escenas };
}

// ───────────── Cetro de Vilmoor: una página por escena ─────────────
function vilmoor() {
  const dir = 'cetro-vilmoor';
  const escenas = {};
  const pages = fs.readdirSync(path.join(ROOT, dir)).filter((f) => /^(escenario-\d+|final-[a-z]+)\.html$/.test(f));
  const target = (file) => {
    const combat = /^(camara-combate-[a-z-]+)\//.exec(file);
    if (combat) return 'combate:' + /data-scenario="([a-z-]+)"/.exec(read(dir, combat[1], 'index.html'))[1];
    return file.replace(/\.html$/, '');
  };
  for (const file of pages) {
    const html = read(dir, file);
    const body = html.slice(html.indexOf('<body'), html.indexOf('<script', html.indexOf('<body')));
    const parts = body.split(/<div class="section"[^>]*>/).slice(1);
    let narr = '';
    let debate = '';
    const image = /<div class="image-container">\s*(<img[^>]+>)/.exec(body);
    if (image) narr += image[1];
    for (const part of parts) {
      const title = plain((/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(part) || [])[1]);
      if (/Opciones|Tirada|Consecuencia$/.test(title)) continue;
      // quita el </div> que cierra la sección (y lo que venga después)
      let inner = part.replace(/<h2[^>]*>[\s\S]*?<\/h2>/, '');
      let depth = 1;
      const tags = /<div\b[^>]*>|<\/div>/g;
      for (let t; (t = tags.exec(inner));) {
        depth += t[0] === '</div>' ? -1 : 1;
        if (!depth) { inner = inner.slice(0, t.index); break; }
      }
      if (/Roleo/.test(title)) debate = plain(inner);
      else narr += (/Narración/.test(title) ? '' : `<h3>${title}</h3>`) + inner.replace(/<div class="narrative-text">([\s\S]*)<\/div>/, '$1');
    }
    const h1 = plain((/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(body) || [])[1]);
    const script = html.slice(html.indexOf('<script', html.indexOf('<body')));
    const literal = /const choices = (\{[\s\S]*?\n\s*\});/.exec(script);
    const data = literal ? vm.runInNewContext('(' + literal[1] + ')') : null;
    const opciones = [];
    for (const m of body.matchAll(/<div class="choice[^"]*" onclick="selectChoice\('([^']+)'\)">\s*<strong>([\s\S]*?)<\/strong>(?:<br>\s*<small>([\s\S]*?)<\/small>)?/g)) {
      const [, key, label, detail] = m;
      const o = { texto: plain(label), detalle: plain(detail) };
      if (data) {
        const c = data[key];
        if (!c) throw new Error(`${file}: opción ${key} sin datos`);
        if (c.dc > 0 && c.skill) Object.assign(o, { tirada: { habilidad: c.skill, cd: c.dc }, si: c.success, no: c.failure });
        else o.si = c.text || (c.dc === 0 && c.failure) || c.success || '';
        o.va = target(c.next);
      } else {
        if (!/^(escenario|final)-/.test(key)) continue;
        o.va = target(key);
      }
      opciones.push(o);
    }
    const id = file.replace(/\.html$/, '');
    const out = { titulo: h1, html: clean(narr), debate };
    if (opciones.length) out.opciones = opciones;
    else out.final = { titulo: h1 };
    escenas[id] = out;
  }
  const m = meta(dir);
  return { id: m.id, titulo: m.title, resumen: m.description, inicio: 'escenario-01', escenas };
}

for (const story of [moorgon(), vilmoor()]) {
  // Ningún camino puede quedar cortado
  const seen = new Set();
  const queue = [story.inicio];
  const scenarios = require('../js/combat/scenarios.js').SCENARIOS;
  while (queue.length) {
    const id = queue.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    const sc = story.escenas[id];
    if (!sc) throw new Error(`${story.id}: falta la escena ${id}`);
    for (const o of sc.opciones || []) {
      if (o.va.startsWith('combate:')) queue.push(/(escenario-\d+)\.html/.exec(scenarios[o.va.slice(8)].next)[1]);
      else queue.push(o.va);
    }
  }
  const finals = [...seen].filter((i) => story.escenas[i].final);
  console.log(`${story.id}: ${Object.keys(story.escenas).length} escenas, ${seen.size} alcanzables, ${finals.length} finales`);
  fs.writeFileSync(path.join(ROOT, story.id, 'historia.json'), JSON.stringify(story));
}
