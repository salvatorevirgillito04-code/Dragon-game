// F1.5 — fonte di verità unica del progresso delle missioni: lo stato narrativo (story.completed / story.active).
// game.completed / game.active restano nel salvataggio come SPECCHIO derivato (scritto solo da qui e da storyhost),
// così una versione precedente dell'app legge ancora il salvataggio (migrazione recuperabile, nessun dato tolto).
import { clone } from '../story/core/tx.js';
import { repairStory } from '../story/core/repair.js';
import { syncLegacyToStory } from './sync.js';

export const mirrorOf = (story) => ({ completed: [...story.completed], active: story.active?.missionId ?? null });

// Scrive lo specchio nello stato di gioco (sul posto). game.completed non perde mai voci (story.completed ⊇ game.completed).
export function mirrorStoryToGame(game, story) {
  const m = mirrorOf(story);
  for (const id of game.completed || []) if (!m.completed.includes(id)) m.completed.push(id);
  game.completed = m.completed; game.active = m.active;
  return game;
}

// Avvio: porta le missioni sotto l'autorità dello stato narrativo. Pura (copie), idempotente, rieseguibile.
//  1. completate: unione dal motore storico (sync, con ricompense segnate nel ledger, decisione A);
//  2. missione attiva: se game.active non coincide con lo specchio di story.active, viene da un salvataggio
//     precedente al F1.5 (o da una versione precedente dell'app) → importata dal primo passo;
//  3. riparazione (missione inesistente, completata, bloccata o non giocabile → annullata; passo rimosso → checkpoint);
//  4. riavvio = ripresa dal checkpoint (le missioni storiche hanno il checkpoint solo sul primo passo, come prima);
//  5. specchio. Tutti gli altri dati (flag, variabili, ledger, dialoghi visti, run) restano invariati.
export function adoptStoryAuthority(game0, story0, reg) {
  const game = clone(game0), notes = [];
  let story = syncLegacyToStory(game, clone(story0)).story;
  if (game.active !== mirrorOf(story).active) {
    const m = typeof game.active === 'string' ? reg.mission(game.active) : null;
    if (m?.steps.length && !story.completed.includes(m.id)) {
      const first = m.steps[0].id;
      story.active = { missionId: m.id, stepId: first, stepState: {}, checkpoint: { stepId: first, stepState: {} } };
      notes.push(`missione attiva importata dal motore storico: ${m.id}`);
    } else if (game.active === null) story.active = null; // in un salvataggio storico l'assenza di missione è un dato valido
    else notes.push(`missione attiva del motore storico non importabile: ${game.active}`);
  }
  const rep = repairStory(story, reg);
  story = rep.state; notes.push(...rep.notes);
  const a = story.active;
  if (a?.checkpoint && reg.step(a.missionId, a.checkpoint.stepId) && (a.stepId !== a.checkpoint.stepId || JSON.stringify(a.stepState || {}) !== JSON.stringify(a.checkpoint.stepState || {}))) {
    story.active = { ...a, stepId: a.checkpoint.stepId, stepState: clone(a.checkpoint.stepState || {}) };
  }
  mirrorStoryToGame(game, story);
  return { game, story, notes };
}
