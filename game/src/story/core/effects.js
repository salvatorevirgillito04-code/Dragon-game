// Effetti dichiarativi, divisi in tre classi:
//  - 'state'       ricostruibili (setFlag, clearFlag, setVar): applicati senza ledger, la riparazione li può ricostruire;
//  - 'incremental' non idempotenti (addVar): una volta per chiave e per run, registrati nel ledger;
//  - 'reward'      ricompense non ripetibili (grant): una volta per chiave per sempre, registrate nel ledger
//                  e consegnate al gioco tramite l'outbox della transazione.
import { isId, rewardKey, incrementKey } from './ids.js';

export const EFFECT_TYPES = {
  setFlag: { cls: 'state', check: (e) => (isId(e.flag) ? [] : ['flag non valido']) },
  clearFlag: { cls: 'state', check: (e) => (isId(e.flag) ? [] : ['flag non valido']) },
  setVar: { cls: 'state', check: (e) => (isId(e.name) && Number.isFinite(e.value) ? [] : ['setVar richiede name e value numerico']) },
  addVar: { cls: 'incremental', check: (e) => (isId(e.name) && Number.isFinite(e.delta) ? [] : ['addVar richiede name e delta numerico']) },
  grant: { cls: 'reward', check: (e) => (e.reward && typeof e.reward === 'object' ? [] : ['grant richiede reward']) },
};
export const effectClass = (e) => EFFECT_TYPES[e.type]?.cls;

export function checkEffect(e, path = 'effetto') {
  if (!e || typeof e !== 'object') return [`${path}: deve essere un oggetto`];
  const errs = [];
  if (!isId(e.id)) errs.push(`${path}: id mancante o non valido`);
  const t = EFFECT_TYPES[e.type];
  if (!t) return [...errs, `${path}: tipo sconosciuto "${e.type}"`];
  return [...errs, ...t.check(e).map((m) => `${path} (${e.id}): ${m}`)];
}

// Limiti delle variabili dichiarate (vars: Map id → {min, max})
const clampVar = (vars, name, x) => { const d = vars?.get(name); return d ? Math.min(d.max ?? Infinity, Math.max(d.min ?? -Infinity, x)) : x; };

function applyState(draft, e, vars) {
  if (e.type === 'setFlag') draft.flags[e.flag] = e.value === undefined ? true : !!e.value;
  else if (e.type === 'clearFlag') draft.flags[e.flag] = false; // resta registrato: la riparazione non lo ripristina
  else if (e.type === 'setVar') draft.vars[e.name] = clampVar(vars, e.name, e.value);
}

// Applica un effetto dentro una transazione. Ritorna true se ha avuto effetto.
export function applyEffect(draft, e, scope, tx, vars) {
  const cls = effectClass(e);
  if (cls === 'state') { applyState(draft, e, vars); return true; }
  const key = cls === 'reward' ? rewardKey(scope, e.id) : incrementKey(draft.run.id, scope, e.id);
  if (draft.ledger[key]) return false;
  draft.ledger[key] = { t: tx.now, run: draft.run.id };
  if (cls === 'incremental') draft.vars[e.name] = clampVar(vars, e.name, (draft.vars[e.name] ?? 0) + e.delta);
  else tx.outbox.push({ key, reward: e.reward });
  return true;
}

// Riparazione: solo effetti 'state', senza ledger, e solo per riempire valori mancanti (mai sovrascrivere).
export function repairEffect(draft, e, vars) {
  if (e.type === 'setFlag' && !(e.flag in draft.flags)) { applyState(draft, e, vars); return true; }
  if (e.type === 'setVar' && !(e.name in draft.vars)) { applyState(draft, e, vars); return true; }
  return false;
}
