// Esecuzione di un dialogo (logica pura, nessuna grafica, nessuna scrittura).
// Formato: quello del registro narrativo e del validatore (core/validate.js):
//   { id, start, nodes: { <nodo>: { speaker?, text, next? | choices?: [{ id, text, next, condition? }] } } }
// F1.4: il director è scollegato, quindi nessun effetto. Un dialogo con `effects` viene rifiutato
// (niente avanzamenti né ricompense, tantomeno duplicati).
import { evalCondition } from '../story/core/conditions.js';

export function dialogueEffectsCount(d) {
  let n = 0;
  for (const node of Object.values(d?.nodes || {})) {
    n += (node.effects || []).length;
    for (const c of node.choices || []) n += (c.effects || []).length;
  }
  return n;
}

const EMPTY = { flags: {}, completed: [], vars: {} };
const freeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) freeze(v); } return o; };

export class DialogueRunner {
  // state: stato narrativo, solo lettura (se ne usa una copia congelata per le condizioni)
  constructor(dialogue, state = null) {
    if (!dialogue?.nodes?.[dialogue.start]) throw new Error(`dialogo non valido: ${dialogue?.id}`);
    if (dialogueEffectsCount(dialogue)) throw new Error(`dialogo ${dialogue.id}: effetti non ammessi con il director scollegato`);
    this.d = dialogue;
    this.state = freeze(JSON.parse(JSON.stringify({ ...EMPTY, ...(state || {}) })));
    this.nodeId = dialogue.start;
    this.step = 0;          // numero di avanzamenti: identifica la battuta corrente
    this.done = false;
    this.endedBy = null;    // 'fine' | 'scelta'
  }
  get node() { return this.done ? null : this.d.nodes[this.nodeId]; }
  get speaker() { return this.node?.speaker || null; }
  get text() { return this.node?.text || ''; }
  // scelte disponibili (condizioni valutate sullo stato in sola lettura)
  get choices() { return (this.node?.choices || []).filter((c) => evalCondition(c.condition, this.state)); }
  get hasChoices() { return this.choices.length > 0; }
  get isLast() { const n = this.node; return !!n && !n.choices?.length && (n.next === null || n.next === undefined); }

  // Avanza alla battuta successiva. `expectStep` (facoltativo) evita doppi avanzamenti per lo stesso input:
  // se la battuta è già cambiata, l'azione viene ignorata.
  advance(expectStep = this.step) {
    if (this.done || expectStep !== this.step) return { ok: false, why: this.done ? 'finito' : 'già avanzato' };
    if (this.node.choices?.length) return { ok: false, why: 'serve una scelta' };
    return this._go(this.node.next, 'fine');
  }
  choose(choiceId, expectStep = this.step) {
    if (this.done || expectStep !== this.step) return { ok: false, why: this.done ? 'finito' : 'già avanzato' };
    const c = this.choices.find((x) => x.id === choiceId);
    if (!c) return { ok: false, why: 'scelta non disponibile' };
    return this._go(c.next, 'scelta');
  }
  _go(next, how) {
    this.step++;
    if (next === null || next === undefined) { this.done = true; this.endedBy = how; return { ok: true, done: true }; }
    if (!this.d.nodes[next]) { this.done = true; this.endedBy = 'errore'; return { ok: false, why: `nodo inesistente ${next}`, done: true }; }
    this.nodeId = next;
    return { ok: true, done: false };
  }
}
