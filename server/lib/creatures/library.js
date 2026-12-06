// Mesa virtual · Etapa 5: biblioteca de criaturas (bestiario SRD + criaturas propias de la campaña).
// Referencias: "srd:<slug>", "cripta:<slug>" (en código) y "db:<id>" (tabla Creature).
'use strict';

const F = require('./format');
const { SRD_CREATURES, CRIPTA_CREATURES, META } = require('./srd-bestiary');
const S = require('./sources');

const { SRD_ATTRIBUTION } = S;

const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function build(map, prefix, meta, attribution) {
  return Object.entries(map).map(([slug, raw]) => {
    const { data, errors } = F.normalize(raw);
    if (errors.length) throw new Error(`Bestiario ${prefix}:${slug}: ${errors.join(' ')}`);
    return { ref: `${prefix}:${slug}`, origin: prefix, data, source: meta.source, license: meta.license, attribution, editable: false, shared: false, label: S.labelOf({ origin: prefix }) };
  });
}
const BUILTIN = [...build(SRD_CREATURES, 'srd', META.srd, SRD_ATTRIBUTION), ...build(CRIPTA_CREATURES, 'cripta', META.cripta, null)];
const BY_REF = new Map(BUILTIN.map((e) => [e.ref, e]));

/** Entrada de la biblioteca a partir de una fila de la tabla Creature. */
function fromRow(row, campaignId) {
  const { data } = F.normalize(row.data);
  const origin = row.bookEntries?.length ? 'shared' : row.campaignId == null ? 'global' : row.campaignId === campaignId ? 'campaign' : 'shared';
  const src = row.sourceRef || null;
  return {
    ref: `db:${row.id}`, origin, data,
    source: src?.name || row.source, license: src?.license || row.license,
    attribution: src?.attribution || (row.basedOn && row.basedOn.startsWith('srd:') ? SRD_ATTRIBUTION : null),
    editable: campaignId != null && row.campaignId === campaignId, shared: row.shared, basedOn: row.basedOn, author: row.author?.username, updatedAt: row.updatedAt,
    review: row.review, reviewNote: row.reviewNote, version: row.version, sourceId: row.sourceId,
    label: S.labelOf({ origin, review: row.review, sourceKind: src?.kind || (row.basedOn?.startsWith('srd:') || /^S(RD 5\.1|ystem Reference Document 5\.1)/.test(row.source || '') ? 'SRD_5_1' : null) })
  };
}

/** Columnas de búsqueda que se guardan junto a la ficha. */
const columnsOf = (data) => ({ name: data.name, type: data.type, size: data.size, cr: data.cr, crValue: F.crValue(data.cr), environment: data.habitat });

/** Filtros de la lista (texto, tipo, tamaño, entorno, rango de desafío, origen). */
function cleanFilters(q = {}) {
  const num = (v) => (v === undefined || v === '' ? null : F.crValue(v));
  return {
    q: fold(q.q).trim().slice(0, 60),
    type: F.TYPES.includes(q.type) ? q.type : null,
    size: F.SIZES.includes(q.size) ? q.size : null,
    env: F.ENVIRONMENTS[q.env] ? q.env : null,
    crMin: num(q.crMin), crMax: num(q.crMax),
    origin: ['srd', 'cripta', 'campaign', 'shared', 'global'].includes(q.origin) ? q.origin : null,
    label: [...Object.keys(S.KIND_LABEL), 'PENDING'].includes(q.label) ? q.label : null
  };
}
function matches(e, f) {
  const d = e.data;
  if (f.origin && e.origin !== f.origin) return false;
  if (f.label && e.label?.key !== f.label) return false;
  if (f.q && !fold(`${d.name} ${d.type} ${d.subtype || ''}`).includes(f.q)) return false;
  if (f.type && d.type !== f.type) return false;
  if (f.size && d.size !== f.size) return false;
  if (f.env && !d.habitat.includes(f.env)) return false;
  const cr = F.crValue(d.cr);
  if (f.crMin != null && cr < f.crMin) return false;
  if (f.crMax != null && cr > f.crMax) return false;
  return true;
}
const sortEntries = (a, b) => F.crValue(a.data.cr) - F.crValue(b.data.cr) || a.data.name.localeCompare(b.data.name, 'es');

/** Resumen para la lista. */
const listItem = (e) => F.summary(e.ref, e.data, { origin: e.origin, source: e.source, editable: e.editable, shared: e.shared, label: e.label, review: e.review });

module.exports = { BUILTIN, BY_REF, SRD_ATTRIBUTION, fromRow, columnsOf, cleanFilters, matches, sortEntries, listItem, fold };
