// Schema dello stato di gioco salvato. v1 = salvataggio storico; v2 = gli stessi campi dentro l'involucro v2.
// Fino a F1.5 game.completed / game.active restano la fonte di verità del motore missioni storico.
export const GAME_SCHEMA = 2;
export const GAME_MIGRATIONS = []; // [{ from, to, migrate(game) }]

export function migrateGame(g, from, migrations = GAME_MIGRATIONS, target = GAME_SCHEMA) {
  if (from > target) throw new Error(`Schema di gioco ${from} più recente di ${target}`);
  let x = g, v = from;
  while (v < target) {
    const m = migrations.find((y) => y.from === v);
    if (!m) throw new Error(`Manca la migrazione dello schema di gioco da ${v}`);
    x = m.migrate(x); v = m.to;
  }
  return { ...x, v: target };
}

const num = (x) => typeof x === 'number' && Number.isFinite(x);
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const strArr = (x) => Array.isArray(x) && x.every((y) => typeof y === 'string');

export function checkGame(g) {
  const e = [];
  if (!isObj(g)) return ['stato di gioco mancante'];
  if (!Number.isInteger(g.level) || g.level < 1) e.push('level');
  for (const k of ['xp', 'coins', 'skillPoints']) if (!num(g[k])) e.push(k);
  if (!isObj(g.materials) || !Object.values(g.materials).every(num)) e.push('materials');
  if (!isObj(g.dragon) || typeof g.dragon.species !== 'string' || !Number.isInteger(g.dragon.level) || !strArr(g.dragon.unlocked)) e.push('dragon');
  if (!isObj(g.city) || !Object.values(g.city).every(num)) e.push('city');
  if (!strArr(g.completed)) e.push('completed');
  if (g.active !== null && typeof g.active !== 'string') e.push('active');
  for (const k of ['eggs', 'towers', 'regions', 'inventory', 'cosmetics', 'titles', 'abilities']) if (!Array.isArray(g[k])) e.push(k);
  if (!isObj(g.stats) || !isObj(g.settings)) e.push('stats/settings');
  if (g.pos != null && !(Array.isArray(g.pos) && g.pos.length === 3 && g.pos.every(num))) e.push('pos');
  return e.map((k) => `campo non valido: ${k}`);
}
