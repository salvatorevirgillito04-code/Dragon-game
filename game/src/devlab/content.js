// Contenuti del laboratorio di prova (F1.6) — SOLO con ?dev=chars, fuori dal manifest normale: il registro del
// gioco, CONTENT_VERSION, le 9 missioni e i salvataggi normali non cambiano. Testi provvisori.
// Una sola missione tecnica: raggiungi la fucina (reach) → parla con Gunnar (talk, dialogo pilota F1.4, nessun
// effetto) → torna alla Sala Grande (reach). Ogni passo è un checkpoint. Ricompensa di prova una sola volta (ledger),
// assegnata allo stato di gioco DEL LABORATORIO, mai a quello della partita.
import { ACTS } from '../story/content/acts.js';
import { CHARACTERS } from '../story/content/characters.js';
import { FLAGS, VARS } from '../story/content/flags.js';
import { PILOT_PACK } from '../dialogue/pilot.js';
import { CITY_BUILDINGS } from '../data/progression.js';

export const LAB_VERSION = 'lab-f1.6';
export const LAB_MISSION = 'lab.f16';
export const LAB_DIALOGUE = 'pilot.gunnar.fucina';
export const LAB_REWARD = { coins: 25, label: '[prova] Missione tecnica' };

const at = (id, h) => { const p = CITY_BUILDINGS.find((b) => b.id === id).pos; return [p[0], h(p[0], p[2]), p[2]]; };

// h(x, z): altezza del terreno (nel gioco terrain.heightAt; nei test una funzione qualsiasi)
export function labMission(h = () => 0) {
  const forge = at('fucina', h), hall = at('sala', h);
  return {
    id: LAB_MISSION, kind: 'side', act: 1, title: '[prova] Missione tecnica', region: 'Corvaldo', summary: 'Prova del passo Parla (solo ambiente di prova).',
    characters: ['gunnar'], requires: null,
    steps: [
      { id: 'fucina', type: 'reach', pos: forge, radius: 24, label: 'Raggiungi la fucina di Gunnar' },
      { id: 'parla', type: 'talk', character: 'gunnar', dialogue: LAB_DIALOGUE, label: 'Parla con Gunnar fino alla fine' },
      { id: 'sala', type: 'reach', pos: hall, radius: 24, label: 'Torna alla Sala Grande' },
    ],
    onStart: [], onComplete: [{ id: 'ricompensa-prova', type: 'grant', reward: LAB_REWARD }],
  };
}

export function labManifest(h) {
  return {
    contentVersion: LAB_VERSION,
    packs: [{ id: 'lab-f16', acts: ACTS, characters: CHARACTERS, flags: FLAGS, vars: VARS, missions: [labMission(h)], dialogues: PILOT_PACK.dialogues.filter((d) => d.id === LAB_DIALOGUE), cutscenes: [] }],
  };
}
