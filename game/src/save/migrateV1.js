// Migrazione v1 → v2: funzione PURA e deterministica (nessun orologio, nessun caso):
// lo stesso salvataggio v1 produce sempre lo stesso payload v2.
import { createStoryState } from '../story/core/state.js';
import { syncLegacyToStory } from './sync.js';

const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

// Lettura del testo grezzo v1, con le stesse regole del vecchio GameState.load (v === 1).
export function parseV1(raw) {
  if (raw === null || raw === undefined) return { status: 'empty' };
  let j; try { j = JSON.parse(raw); } catch { return { status: 'corrupt', reason: 'JSON illeggibile' }; }
  if (!isObj(j)) return { status: 'corrupt', reason: 'non è un oggetto' };
  if (j.v !== 1) return { status: 'corrupt', reason: `versione v1 non riconosciuta (${JSON.stringify(j.v)})` };
  return { status: 'ok', value: j };
}

export function migrateV1(v1, { defaults, contentVersion }) {
  const game = { ...defaults(), ...JSON.parse(JSON.stringify(v1)), v: 2 }; // come il vecchio load: valori di default + v1
  const { story } = syncLegacyToStory(game, createStoryState({ contentVersion, now: 0 }));
  return { game, story };
}
