// Títulos del Panteón (planes de Patreon). Las habilidades se describen en la web (js/core/pantheon.js).
const TITLES = { mision: 'Líder de Misión', ejercito: 'Líder de Ejército', region: 'Líder de Región' };
const isTitle = (id) => typeof id === 'string' && Object.hasOwn(TITLES, id);
module.exports = { TITLES, isTitle };
