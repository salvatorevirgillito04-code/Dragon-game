// Controllo qualità dei dati di gioco: anelli raggiungibili, ritmo dei PE, durata delle missioni.
// Uso: node game/tools/validate.mjs
import { heightAt, WORLD } from '../src/terrain.js';
import { COURSES, FLOATING_ISLANDS, ISLAND_TOP, islandBottom, EGGS, TOWERS } from '../src/data/layout.js';
import { MAIN_QUESTS, SIDE_QUESTS, totalMinutes } from '../src/data/quests.js';
import { totalXpForLevel } from '../src/data/progression.js';

let errors = 0;
const fail = (m) => { errors++; console.log('ERRORE:', m); };
const insideIsland = ([x, y, z]) => FLOATING_ISLANDS.find((i) => Math.hypot(x - i.x, z - i.z) < i.r + 4 && y < i.y + ISLAND_TOP + 2 && y > islandBottom(i));

for (const [name, pts] of Object.entries(COURSES)) {
  pts.forEach((p, i) => {
    const floor = Math.max(heightAt(p[0], p[2]), WORLD.water);
    if (p[1] < floor + 5) fail(`${name}[${i}] a ${p[1].toFixed(0)} m, terreno a ${floor.toFixed(0)} m`);
    if (insideIsland(p)) fail(`${name}[${i}] dentro un'isola volante`);
    if (Math.hypot(p[0], p[2]) > 4500) fail(`${name}[${i}] fuori dai confini`);
  });
}
EGGS.forEach((p, i) => { if (Math.hypot(p[0], p[2]) > 4500) fail(`uovo ${i} fuori dai confini`); });
TOWERS.forEach((p, i) => { if (p[1] < 1) fail(`torre ${i} in acqua`); });

const main = totalMinutes(MAIN_QUESTS), side = totalMinutes(SIDE_QUESTS);
const lv = (x) => { let l = 1; while (l < 100 && totalXpForLevel(l + 1) <= x) l++; return l; };
const xm = MAIN_QUESTS.reduce((a, q) => a + q.xp, 0), xs = SIDE_QUESTS.reduce((a, q) => a + q.xp, 0);
console.log(`Storia: ${MAIN_QUESTS.length} missioni, ${(main / 60).toFixed(1)} h · Secondarie: ${SIDE_QUESTS.length}, ${(side / 60).toFixed(1)} h · Totale ${((main + side) / 60).toFixed(1)} h`);
console.log(`Livello a fine storia (solo principali): ${lv(xm)} · con tutte le secondarie e attività: ${lv((xm + xs) / 0.85)} · PE per il 100: ${totalXpForLevel(100)}`);
if (Math.abs(main / 60 - 10) > 0.5) fail('la storia non dura ~10 ore');
if (Math.abs((main + side) / 60 - 25) > 1) fail('il totale non è ~25 ore');
console.log(errors ? `${errors} errori` : 'OK: nessun errore');
process.exit(errors ? 1 : 0);
