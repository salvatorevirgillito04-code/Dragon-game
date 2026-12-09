// Passo "talk" — Parla (F1.6). NON è tra i tipi storici: oggi è registrato solo dal laboratorio di prova (devlab/).
// Avanza soltanto quando il dialogo indicato, con il personaggio indicato, si conclude normalmente (ultima battuta
// o scelta finale) ed è stato APERTO dopo l'ingresso nel passo. Non contano: annullamento, chiusura (✕, Esc,
// Indietro, focus perso, pausa, volo, distanza), un errore del dialogo, la morte (il passo ricomincia),
// un altro personaggio o un altro dialogo, una conversazione aperta prima del passo e conclusa dopo.
// Nessun effetto dei dialoghi: il passo legge solo il registro delle conversazioni (port.talk).
// port.talk: { mark() → numero, finishedSince(mark, character, dialogue) → boolean }
import { isVec3, markerId } from './common.js';
import { isId } from '../core/ids.js';

const since = (ctx) => { ctx.data.since = ctx.port.talk?.mark() ?? 0; };

export const talk = {
  type: 'talk',
  validate: (s) => [
    ...(isId(s.character) ? [] : ['character non valido']),
    ...(isId(s.dialogue) ? [] : ['dialogue non valido']),
    ...(s.pos === undefined || isVec3(s.pos) ? [] : ['pos non valida']),
    ...(s.timeLimit === undefined ? [] : ['timeLimit non ammesso']),
  ],
  enter(ctx) {
    since(ctx);
    if (ctx.step.pos) ctx.port.marker?.add(markerId(ctx, 'beacon'), { kind: 'beacon', pos: ctx.step.pos, radius: ctx.step.radius || 8 });
  },
  // ripresa (checkpoint o riavvio): conta solo una conversazione aperta da adesso in poi
  restore(ctx) { since(ctx); },
  update(ctx) {
    const t = ctx.port.talk;
    return t && t.finishedSince(ctx.data.since, ctx.step.character, ctx.step.dialogue) ? 'done' : 'running';
  },
  exit(ctx) { if (ctx.step.pos) ctx.port.marker?.remove(markerId(ctx, 'beacon')); },
  objective: (ctx) => ({ label: ctx.step.label, target: ctx.step.pos || null, progress: '' }),
};
