// Genera docs/TABELLE.md dai dati di gioco (livelli 1–100, missioni, edifici): un'unica fonte di verità.
// Uso: node game/tools/gen-tables.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { xpToNext, totalXpForLevel, rewardFor, MAX_LEVEL, DRAGON_SPECIES, CITY_BUILDINGS, buildingCost, dragonXpToNext } from '../src/data/progression.js';
import { MAIN_QUESTS, SIDE_QUESTS, ACTS, totalMinutes } from '../src/data/quests.js';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const h = (m) => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
let md = `# Vaelmar — Tabelle di gioco\n\n> File generato da \`game/tools/gen-tables.mjs\` a partire dai dati del gioco. Non modificarlo a mano.\n\n`;

md += `## Durata\n\n| Contenuto | Missioni | Durata |\n|---|---:|---:|\n| Storia principale | ${MAIN_QUESTS.length} | ${h(totalMinutes(MAIN_QUESTS))} |\n| Secondarie | ${SIDE_QUESTS.length} | ${h(totalMinutes(SIDE_QUESTS))} |\n| **Totale** | **${MAIN_QUESTS.length + SIDE_QUESTS.length}** | **${h(totalMinutes(MAIN_QUESTS) + totalMinutes(SIDE_QUESTS))}** |\n\n`;

md += `## Storia principale\n\n`;
ACTS.forEach((a, i) => {
  const qs = MAIN_QUESTS.filter((q) => q.act === i + 1);
  md += `### Atto ${ROMAN[i]} — ${a} (${h(totalMinutes(qs))})\n\n| # | Missione | Regione | Min | PE | Stato prototipo | Trama |\n|---|---|---|---:|---:|---|---|\n`;
  for (const q of qs) md += `| ${q.id} | ${q.title} | ${q.region} | ${q.minutes} | ${q.xp} | ${q.steps ? '**giocabile**' : 'progettata'} | ${q.summary} |\n`;
  md += '\n';
});

md += `## Missioni secondarie\n\n| ID | Categoria | Missione | Regione | Atto | Min | PE | Stato |\n|---|---|---|---|---:|---:|---:|---|\n`;
for (const q of SIDE_QUESTS) md += `| ${q.id} | ${q.cat} | ${q.title} | ${q.region} | ${ROMAN[q.act - 1]} | ${q.minutes} | ${q.xp} | ${q.steps ? '**giocabile**' : 'progettata'} |\n`;

md += `\n## Livelli del giocatore (1–${MAX_LEVEL}) e premi\n\nPE per salire = 180 + 42 × livello^1,55. Ogni livello: monete e 1 punto abilità. Ogni 10: uovo di drago e un punto extra. Ogni 5: progetto per la città.\n\n| Liv. | PE per il successivo | PE totali | Monete | Punti | Premi |\n|---:|---:|---:|---:|---:|---|\n`;
md += `| 1 | ${xpToNext(1)} | 0 | — | — | Brace, il tuo Ombravento |\n`;
for (let L = 2; L <= MAX_LEVEL; L++) {
  const r = rewardFor(L);
  md += `| ${L} | ${L === MAX_LEVEL ? '—' : xpToNext(L)} | ${totalXpForLevel(L)} | ${r.coins} | ${r.skillPoints} | ${r.items.map((i) => i.label).join(' · ')} |\n`;
}

md += `\n## Specie di draghi\n\n| Specie | Elemento | Si schiude al livello | Descrizione |\n|---|---|---:|---|\n`;
for (const s of DRAGON_SPECIES) md += `| ${s.name} | ${s.element} | ${s.unlock} | ${s.desc} |\n`;

md += `\n## Livelli del drago (1–50)\n\n| Liv. drago | PE drago per il successivo |\n|---:|---:|\n`;
for (const L of [1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 49]) md += `| ${L} | ${dragonXpToNext(L)} |\n`;

md += `\n## Città di Corvaldo — edifici\n\n| Edificio | Effetto |\n|---|---|\n`;
for (const b of CITY_BUILDINGS) md += `| ${b.name} | ${b.effect} |\n`;
md += `\n| Da grado → a | Monete | Legno | Ferro | Cristalli |\n|---|---:|---:|---:|---:|\n`;
for (let g = 1; g < 20; g++) { const c = buildingCost(g); md += `| ${g} → ${g + 1}${g >= 10 ? ' (post-finale)' : ''} | ${c.coins} | ${c.legno} | ${c.ferro} | ${c.cristalli} |\n`; }

const out = fileURLToPath(new URL('../../docs/TABELLE.md', import.meta.url));
writeFileSync(out, md);
console.log('Scritto', out);
