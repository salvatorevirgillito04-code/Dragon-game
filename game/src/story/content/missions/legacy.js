// Le 96 missioni esistenti (36 principali + 60 secondarie) convertite SOLO come metadati, con gli stessi id.
// Fonte: data/quests.js (ancora usato dal gioco tramite questsys.js, invariato).
// - F1.5: le 9 missioni giocabili di oggi girano nel nuovo motore con gli stessi passi (stessi dati, id stabili).
//   Solo il primo passo è un checkpoint: al riavvio la missione riprende dall'inizio, come nel motore storico.
//   Le altre 87 restano senza passi (non giocabili) finché non vengono progettate.
// - legacySteps: il materiale giocabile originale, conservato con id stabili per il riuso narrativo (decisione B).
// - Ricompense: le stesse che il motore storico assegnava, come effetto 'grant' con id stabile (label = motivo dei PE).
import { MAIN_QUESTS, SIDE_QUESTS } from '../../../data/quests.js';

// Id stabili dei passi storici (mai indici di array). Il validatore e i test controllano che il numero coincida.
export const LEGACY_STEP_IDS = {
  'm1.1': ['anelli-faro'],
  'm1.2': ['sorgente', 'fiume', 'scaglie'],
  'm1.3': ['rocca', 'sopra-nubi'],
  'm2.1': ['baliste-galeone'],
  's.corsa1': ['corsa'],
  's.corsa2': ['corsa'],
  's.corsa3': ['quota', 'corsa'],
  's.uova': ['uova'],
  's.torri': ['torri'],
};

const legacyReward = (q) => ({
  id: 'ricompensa', type: 'grant',
  reward: {
    xp: q.xp, coins: q.coins, dragonXp: q.dragonXp, label: q.title,
    materials: { legno: 15 + q.act * 6, ferro: 8 + q.act * 4, cristalli: q.act >= 2 ? 3 + q.act : 0 },
  },
});

function convert(q, requires) {
  const ids = LEGACY_STEP_IDS[q.id];
  if (!!ids !== !!q.steps || (ids && ids.length !== q.steps.length)) throw new Error(`Passi storici non allineati per ${q.id}`);
  const legacySteps = ids ? q.steps.map((s, i) => ({ id: ids[i], ...s })) : null;
  return {
    id: q.id, kind: q.kind, act: q.act, cat: q.cat || null, title: q.title, region: q.region, minutes: q.minutes, summary: q.summary,
    requires, steps: legacySteps ? legacySteps.map((s, i) => (i ? { ...s, checkpoint: false } : { ...s })) : [], onStart: [], onComplete: [legacyReward(q)],
    ...(q.id === 's.uova' || q.id === 's.torri' ? { globalCompletion: true } : {}),
    ...(legacySteps ? { legacySteps } : {}),
  };
}

// Stesse regole di sblocco di questsys.isUnlocked(): principali in sequenza; secondarie dell'atto N
// quando è stata completata almeno una principale dell'atto N-1 (equivale alla prima, essendo in sequenza).
export const LEGACY_MISSIONS = [
  ...MAIN_QUESTS.map((q, i) => convert(q, i === 0 ? null : { completed: MAIN_QUESTS[i - 1].id })),
  ...SIDE_QUESTS.map((q) => convert(q, q.act <= 1 ? null : { completed: `m${q.act - 1}.1` })),
];
