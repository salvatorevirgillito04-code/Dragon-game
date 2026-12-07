// Riparazione dello stato al caricamento. Pura (non tocca il gioco) e senza ledger:
//  - ricostruisce SOLO gli effetti 'state' (flag e variabili impostati) delle missioni completate
//    e dell'avvio della missione attiva, e solo dove il valore manca (mai sovrascritture);
//  - non riapplica mai effetti incrementali né ricompense (nessuna outbox);
//  - rende coerente la missione attiva (inesistente, completata, bloccata, passo rimosso dai contenuti).
import { clone } from './tx.js';
import { repairEffect } from './effects.js';
import { evalCondition } from './conditions.js';

export function repairStory(state, reg) {
  const s = clone(state), notes = [];
  const seen = new Set();
  s.completed = s.completed.filter((id) => (seen.has(id) ? (notes.push(`completata duplicata rimossa: ${id}`), false) : (seen.add(id), true)));

  const fill = (m, list) => { for (const e of list) if (repairEffect(s, e, reg.vars)) notes.push(`ricostruito ${e.type} ${e.flag || e.name} da ${m.id}`); };
  for (const id of s.completed) {
    const m = reg.mission(id);
    if (!m) { notes.push(`missione completata sconosciuta, conservata: ${id}`); continue; }
    fill(m, [...(m.onStart || []), ...m.steps.flatMap((st) => st.effects || []), ...(m.onComplete || [])]);
  }

  if (s.active) {
    const m = reg.mission(s.active.missionId);
    const clear = (why) => { notes.push(`missione attiva annullata (${why}): ${s.active.missionId}`); s.active = null; };
    if (!m) clear('inesistente');
    else if (s.completed.includes(m.id)) clear('già completata');
    else if (!m.steps.length) clear('non giocabile nel nuovo motore');
    else if (!evalCondition(m.requires, s)) clear('requisiti non soddisfatti');
    else {
      fill(m, m.onStart || []);
      if (!m.steps.some((x) => x.id === s.active.stepId)) {
        const cp = s.active.checkpoint?.stepId;
        const to = m.steps.some((x) => x.id === cp) ? cp : m.steps[0].id;
        notes.push(`passo "${s.active.stepId}" non più presente in ${m.id}: ripreso da "${to}"`);
        s.active = { ...s.active, stepId: to, stepState: {}, checkpoint: { stepId: to, stepState: {} } };
      }
    }
  }
  return { state: s, notes };
}
