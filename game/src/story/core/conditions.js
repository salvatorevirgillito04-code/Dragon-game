// Condizioni dichiarative. null/undefined = sempre vera.
// { flag: 'id' } · { not: C } · { completed: 'missionId' } · { var: { name, gte?, lte?, eq? } } · { all: [C…] } · { any: [C…] }
import { isId } from './ids.js';

export const COND_OPS = ['flag', 'not', 'completed', 'var', 'all', 'any'];
const CMP = ['gte', 'lte', 'eq'];

// Errori di struttura (array vuoto = valida)
export function checkCondition(c, path = 'condizione') {
  if (c === null || c === undefined) return [];
  if (typeof c !== 'object' || Array.isArray(c)) return [`${path}: deve essere un oggetto`];
  const keys = Object.keys(c);
  if (keys.length !== 1 || !COND_OPS.includes(keys[0])) return [`${path}: serve esattamente un operatore tra ${COND_OPS.join(', ')}`];
  const [op] = keys, v = c[op];
  switch (op) {
    case 'flag': case 'completed': return isId(v) ? [] : [`${path}.${op}: id non valido`];
    case 'not': return v == null ? [`${path}.not: condizione mancante`] : checkCondition(v, `${path}.not`);
    case 'all': case 'any':
      if (!Array.isArray(v) || !v.length) return [`${path}.${op}: serve un elenco non vuoto`];
      return v.flatMap((x, i) => (x == null ? [`${path}.${op}[${i}]: condizione mancante`] : checkCondition(x, `${path}.${op}[${i}]`)));
    case 'var': {
      if (!v || typeof v !== 'object' || !isId(v.name)) return [`${path}.var: nome non valido`];
      const cmps = Object.keys(v).filter((k) => k !== 'name');
      if (!cmps.length) return [`${path}.var: serve almeno un confronto (${CMP.join(', ')})`];
      return cmps.flatMap((k) => (!CMP.includes(k) ? [`${path}.var: confronto sconosciuto "${k}"`] : typeof v[k] !== 'number' || !Number.isFinite(v[k]) ? [`${path}.var.${k}: deve essere un numero`] : []));
    }
  }
  return [];
}

export function evalCondition(c, st) {
  if (c === null || c === undefined) return true;
  const [op] = Object.keys(c), v = c[op];
  switch (op) {
    case 'flag': return !!st.flags[v];
    case 'not': return !evalCondition(v, st);
    case 'completed': return st.completed.includes(v);
    case 'all': return v.every((x) => evalCondition(x, st));
    case 'any': return v.some((x) => evalCondition(x, st));
    case 'var': {
      const x = st.vars[v.name] ?? 0;
      return (v.gte === undefined || x >= v.gte) && (v.lte === undefined || x <= v.lte) && (v.eq === undefined || x === v.eq);
    }
  }
  throw new Error(`Operatore sconosciuto: ${op}`);
}

// Riferimenti usati (per il validatore). `positive` esclude quelli sotto un `not`.
export function conditionRefs(c, out = { flags: new Set(), completed: new Set(), vars: new Set(), positiveCompleted: new Set() }, neg = false) {
  if (c == null || typeof c !== 'object') return out;
  const [op] = Object.keys(c), v = c[op];
  if (op === 'flag') out.flags.add(v);
  else if (op === 'completed') { out.completed.add(v); if (!neg) out.positiveCompleted.add(v); }
  else if (op === 'var') out.vars.add(v?.name);
  else if (op === 'not') conditionRefs(v, out, !neg);
  else if (op === 'all' || op === 'any') for (const x of v || []) conditionRefs(x, out, neg);
  return out;
}
