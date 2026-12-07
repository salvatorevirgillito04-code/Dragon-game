// Presenza dei personaggi in base allo stato narrativo (solo lettura, nessuna scrittura di flag).
// Fino all'introduzione narrativa ufficiale (F1.4+) i quattro personaggi esistono SOLO con l'interruttore di sviluppo.
// Edric, Morven, Seren e Ytharis non hanno presenza in questa fase.
import { evalCondition } from '../story/core/conditions.js';
import { isSpawnable } from './registry.js';

export const PRESENCE = {
  gunnar: { region: 'Corvaldo', when: null, devOnly: true },
  dagna: { region: 'Corvaldo', when: null, devOnly: true },
  hakon: { region: 'Corvaldo', when: null, devOnly: true },
  ilse: { region: 'Corvaldo', when: null, devOnly: true },
};

const EMPTY = { flags: {}, completed: [], vars: {} };
export function presentIds(story, { dev = false } = {}) {
  const st = { ...EMPTY, ...(story || {}) };
  return Object.entries(PRESENCE)
    .filter(([id, p]) => isSpawnable(id) && (!p.devOnly || dev) && evalCondition(p.when, st))
    .map(([id]) => id);
}
// Nome mostrato: nessuno spoiler finché il personaggio non è stato incontrato (flag met.<id>, scritta da F1.4+).
export function displayName(c, story, { dev = false } = {}) {
  if (dev) return `[prova] ${c.name}`;
  return story?.flags?.[`met.${c.id}`] ? c.name : '';
}
