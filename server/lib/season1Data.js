// Datos de la primera tanda de la Temporada 1 (materiales, recetas, facciones y números ajustables).
// Se leen de server/data/season1/*.json; los números están en tuning.json para cambiarlos sin tocar código.
const materialsFile = require('../data/season1/materials.json');
const recipesFile = require('../data/season1/recipes.json');
const factionsFile = require('../data/season1/factions.json');
const tuning = require('../data/season1/tuning.json');
const market = require('../data/market-seed.json');
const potionsFile = require('../data/season1/potions.json');

// "grupo" = lo que el documento llama tipo de materia prima
const GROUPS = ['herbolaria', 'minerales', 'animales', 'magicos'];
const RARITIES = ['comun', 'poco comun', 'raro', 'muy raro', 'legendario', 'artefacto'];

const materials = materialsFile.materials;
const materialBySlug = new Map(materials.map((m) => [m.slug, m]));
const recipes = recipesFile.recipes;
const recipeByMarketId = new Map(recipes.map((r) => [r.marketId, r]));
const factions = factionsFile.factions;
const factionBySlug = new Map(factions.map((f) => [f.slug, f]));
const shopByMarketId = new Map(market.items.map((i) => [i.id, i]));
const potions = potionsFile.items;

module.exports = {
  GROUPS, RARITIES, tuning, materials, materialBySlug, recipes, recipeByMarketId, factions, factionBySlug, shopByMarketId, potions, potionsFile
};
