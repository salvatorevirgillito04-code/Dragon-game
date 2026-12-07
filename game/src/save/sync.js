// Sincronizzazione motore storico → stato narrativo (fino a F1.5 il motore storico è la fonte di verità).
// Ogni missione completata nel motore storico entra in story.completed con la sua ricompensa segnata nel ledger
// (già assegnata da questsys): il nuovo motore non potrà mai assegnarla una seconda volta.
// Decisione A: chi ha completato m1.1 conserva Brace e volo (flag legacy.veteran e capacità).
import { clone } from '../story/core/tx.js';
import { rewardKey, missionScope } from '../story/core/ids.js';
import { CAP_FLAGS } from '../story/core/capabilities.js';

export const VETERAN_FLAGS = [CAP_FLAGS.veteran, CAP_FLAGS.braceMet, CAP_FLAGS.braceBonded, CAP_FLAGS.flightScripted, CAP_FLAGS.flightFree];
export const LEGACY_REWARD_EFFECT = 'ricompensa';

export function syncLegacyToStory(game, story) {
  const ids = [...new Set((game.completed || []).filter((x) => typeof x === 'string'))];
  const add = ids.filter((id) => !story.completed.includes(id));
  const vet = ids.includes('m1.1') && !story.flags[CAP_FLAGS.veteran];
  if (!add.length && !vet) return { story, added: [] };
  const s = clone(story);
  for (const id of add) {
    s.completed.push(id);
    const k = rewardKey(missionScope(id), LEGACY_REWARD_EFFECT);
    if (!s.ledger[k]) s.ledger[k] = { t: 0, run: s.run.id, src: 'legacy' };
  }
  if (vet) for (const f of VETERAN_FLAGS) s.flags[f] = true;
  return { story: s, added: add };
}
