// Registro dei personaggi: identità (story/content/characters.js) + tipo + dati di runtime provvisori.
// Puro: nessuna dipendenza da Three.js. Ogni id è unico e stabile.
import { CHARACTERS } from '../story/content/characters.js';

export const KINDS = ['protagonist', 'dragon', 'human', 'creature'];
const KIND = { arin: 'protagonist', brace: 'dragon', ytharis: 'creature' };
// managed: 'ground' = vista e movimento restano in ground.js (meccaniche attuali invariate)
// model: modello già presente nel gioco, usato in modo PROVVISORIO (nessun asset nuovo)
const RUNTIME = {
  arin: { managed: 'ground' },
  brace: { managed: 'ground' },
  gunnar: { model: 'npc_smith', height: 3.4, speed: 1.8, schedule: 'gunnar' },
  dagna: { model: 'npc_guard', height: 3.25, speed: 2.3, schedule: 'dagna' },
  hakon: { model: 'npc_merchant', height: 3.45, speed: 1.7, schedule: 'hakon' },
  ilse: { model: 'npc_elder', height: 2.95, speed: 1.3, schedule: 'ilse' },
};

export const ROSTER = CHARACTERS.map((c) => Object.freeze({ ...c, kind: KIND[c.id] || 'human', ...(RUNTIME[c.id] || {}) }));
const BY_ID = new Map(ROSTER.map((c) => [c.id, c]));
export const charById = (id) => BY_ID.get(id) || null;
// può essere generato dal gestore dei personaggi (non Arin/Brace, non senza modello)
export const isSpawnable = (id) => { const c = BY_ID.get(id); return !!c && !c.managed && !!c.model && !!c.schedule; };

export function checkRoster(roster = ROSTER) {
  const errs = [], seen = new Set();
  for (const c of roster) {
    if (seen.has(c.id)) errs.push(`id duplicato: ${c.id}`); seen.add(c.id);
    if (!KINDS.includes(c.kind)) errs.push(`${c.id}: tipo sconosciuto ${c.kind}`);
    if (!c.name || !c.role) errs.push(`${c.id}: nome o ruolo mancante`);
    if (c.model && !(c.height > 0 && c.speed > 0)) errs.push(`${c.id}: altezza o velocità non valida`);
  }
  return errs;
}
