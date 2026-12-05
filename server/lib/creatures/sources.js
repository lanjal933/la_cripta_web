// Etapa 7 · Procedencia del contenido (16): fuentes, licencias, etiquetas y validación antes de publicar.
'use strict';

const { HttpError } = require('../httpError');

const SRD_ATTRIBUTION = 'Este contenido incluye material del System Reference Document 5.1 («SRD 5.1») de Wizards of the Coast LLC, disponible en https://dnd.wizards.com/resources/systems-reference-document. El SRD 5.1 tiene licencia Creative Commons Attribution 4.0 International (https://creativecommons.org/licenses/by/4.0/legalcode). Traducción y textos de ambientación: La Cripta.';

const KIND_LABEL = {
  SRD_5_1: 'SRD 5.1',
  SRD_5_2_1: 'SRD 5.2.1',
  CRIPTA_ORIGINAL: 'Cripta20 Original',
  DM_CUSTOM: 'Personalizado por DM',
  EXTERNAL_AUTHORIZED: 'Fuente externa autorizada'
};
const PENDING_LABEL = 'Pendiente de revisión';
const REVIEW_LABEL = { PENDING: 'Pendiente de revisión', APPROVED: 'Aprobada', REJECTED: 'Rechazada' };
// Fuentes que se cargan desde el panel (DM_CUSTOM no: es lo que crea cada DM en su campaña)
const SOURCE_KINDS = ['SRD_5_1', 'SRD_5_2_1', 'CRIPTA_ORIGINAL', 'EXTERNAL_AUTHORIZED'];
// Lo que viene de estas fuentes pasa por revisión antes de verse en las campañas
const REVIEWED_KINDS = ['SRD_5_2_1', 'EXTERNAL_AUTHORIZED'];

/** Fuentes que viven en el código: siempre aprobadas. */
const BUILTIN_SOURCES = [
  { id: 'builtin:srd-5.1', key: 'srd-5.1', builtin: true, name: 'System Reference Document 5.1', kind: 'SRD_5_1', author: 'Wizards of the Coast LLC', license: 'CC BY 4.0', attribution: SRD_ATTRIBUTION, url: 'https://dnd.wizards.com/resources/systems-reference-document', version: '5.1', status: 'APPROVED', notes: 'Bestiario traducido; los textos de ambientación son de La Cripta.' },
  { id: 'builtin:cripta-original', key: 'cripta-original', builtin: true, name: 'Cripta20 Original', kind: 'CRIPTA_ORIGINAL', author: 'La Cripta', license: 'Original de La Cripta', attribution: null, url: null, version: null, status: 'APPROVED', notes: 'Criaturas y textos creados para La Cripta.' }
];

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const needsAttribution = (license) => /\bCC\s*BY\b|creative commons|atribuci[oó]n/i.test(license || '');

/** Limpia y valida los datos de una fuente. partial = edición (solo lo que vino). */
function cleanSource(body = {}, partial = false) {
  const out = {};
  const has = (k) => !partial || body[k] !== undefined;
  if (has('name')) { out.name = str(body.name, 120); if (out.name.length < 2) throw new HttpError(400, 'La fuente necesita un nombre.'); }
  if (has('kind')) { if (!SOURCE_KINDS.includes(body.kind)) throw new HttpError(400, 'Tipo de fuente desconocido.'); out.kind = body.kind; }
  if (has('license')) { out.license = str(body.license, 120); if (out.license.length < 2) throw new HttpError(400, 'Indicá la licencia o el permiso de uso.'); }
  for (const [k, max] of [['author', 120], ['attribution', 2000], ['version', 40], ['notes', 2000]]) if (has(k)) out[k] = str(body[k], max) || null;
  if (has('url')) {
    const u = str(body.url, 500);
    if (u && !/^https:\/\/[^\s]+$/i.test(u)) throw new HttpError(400, 'El enlace tiene que empezar con https://');
    out.url = u || null;
  }
  if (!partial) out.key = slug(str(body.key, 60) || out.name) || `fuente-${Date.now()}`;
  return out;
}

/** Problemas que impiden publicar (errors) y cosas a revisar (warnings) de una criatura. */
function validateCreature(data, source) {
  const errors = [], warnings = [];
  if (!data || !data.name || data.name.length < 2) errors.push('Falta el nombre.');
  if (!data?.actions?.length) errors.push('La ficha no tiene acciones.');
  if (!source) errors.push('Falta indicar de qué fuente sale.');
  else {
    if (source.status !== 'APPROVED') errors.push(`La fuente «${source.name}» todavía no está aprobada.`);
    if (!source.license) errors.push('La fuente no tiene licencia registrada.');
    if (needsAttribution(source.license) && !source.attribution) errors.push('La licencia exige atribución y la fuente no la tiene cargada.');
    if (source.kind === 'EXTERNAL_AUTHORIZED' && !source.url) warnings.push('La fuente externa no tiene enlace para comprobar el permiso.');
    if (data?.image && source.kind !== 'CRIPTA_ORIGINAL') warnings.push('Tiene imagen: confirmá que la licencia de la fuente también cubre la ilustración.');
  }
  if (!data?.description) warnings.push('Falta la descripción.');
  if (!data?.behavior) warnings.push('Falta el comportamiento.');
  if (!data?.habitat?.length) warnings.push('Falta el hábitat.');
  if (!data?.image) warnings.push('No tiene imagen.');
  if (data?.actions?.some((a) => a.attack && !a.damage?.length && !a.text)) warnings.push('Hay ataques sin daño ni texto.');
  return { errors, warnings, ok: errors.length === 0 };
}

/** Etiqueta (clave y texto) de una entrada de la biblioteca. */
function labelOf({ origin, review, sourceKind }) {
  if (origin === 'srd') return { key: 'SRD_5_1', text: KIND_LABEL.SRD_5_1 };
  if (origin === 'cripta') return { key: 'CRIPTA_ORIGINAL', text: KIND_LABEL.CRIPTA_ORIGINAL };
  if (origin === 'campaign' || origin === 'shared') return { key: 'DM_CUSTOM', text: KIND_LABEL.DM_CUSTOM };
  if (review && review !== 'APPROVED') return { key: 'PENDING', text: REVIEW_LABEL[review] || PENDING_LABEL };
  const k = sourceKind || 'CRIPTA_ORIGINAL';
  return { key: k, text: KIND_LABEL[k] };
}

module.exports = { SRD_ATTRIBUTION, KIND_LABEL, PENDING_LABEL, REVIEW_LABEL, SOURCE_KINDS, REVIEWED_KINDS, BUILTIN_SOURCES, cleanSource, validateCreature, labelOf, needsAttribution, slug };
