// Validatore dei contenuti: id, riferimenti, condizioni, effetti, tipi di passo, dialoghi,
// dipendenze circolari e missioni irraggiungibili. Ritorna { errors, warnings }.
import { isId } from './ids.js';
import { checkCondition, conditionRefs } from './conditions.js';
import { checkEffect } from './effects.js';

const FAIL_POLICIES = ['retryStep', 'checkpoint', 'none'];

export function validateContent(reg) {
  const errors = [...reg.errors], warnings = [];
  const err = (m) => errors.push(m);

  for (const kind of ['acts', 'characters', 'flags', 'vars', 'missions', 'dialogues', 'cutscenes'])
    for (const id of reg[kind].keys()) if (!isId(id)) err(`${kind}: id non valido "${id}"`);

  const checkRefs = (cond, where) => {
    const r = conditionRefs(cond);
    for (const f of r.flags) if (!reg.flags.has(f)) err(`${where}: flag non dichiarato "${f}"`);
    for (const m of r.completed) if (!reg.missions.has(m)) err(`${where}: missione inesistente "${m}"`);
    for (const v of r.vars) if (!reg.vars.has(v)) err(`${where}: variabile non dichiarata "${v}"`);
  };
  const checkEffects = (list, where, ids) => {
    if (list === undefined) return;
    if (!Array.isArray(list)) return err(`${where}: gli effetti devono essere un elenco`);
    list.forEach((e, i) => {
      for (const m of checkEffect(e, `${where}[${i}]`)) err(m);
      if (e?.id && ids) { if (ids.has(e.id)) err(`${where}: id effetto duplicato "${e.id}"`); ids.add(e.id); }
      if ((e?.type === 'setFlag' || e?.type === 'clearFlag') && isId(e.flag) && !reg.flags.has(e.flag)) err(`${where} (${e.id}): flag non dichiarato "${e.flag}"`);
      if ((e?.type === 'setVar' || e?.type === 'addVar') && isId(e.name) && !reg.vars.has(e.name)) err(`${where} (${e.id}): variabile non dichiarata "${e.name}"`);
    });
  };

  // Missioni ------------------------------------------------------------------
  for (const m of reg.missions.values()) {
    const w = `missione ${m.id}`;
    if (!['main', 'side'].includes(m.kind)) err(`${w}: kind deve essere main o side`);
    if (!reg.acts.has(`act${m.act}`)) err(`${w}: atto inesistente ${m.act}`);
    for (const c of checkCondition(m.requires, `${w}.requires`)) err(c);
    checkRefs(m.requires, `${w}.requires`);
    for (const ch of m.characters || []) if (!reg.characters.has(ch)) err(`${w}: personaggio inesistente "${ch}"`);
    const effIds = new Set();
    checkEffects(m.onStart, `${w}.onStart`, effIds);
    checkEffects(m.onComplete, `${w}.onComplete`, effIds);
    if (!Array.isArray(m.steps)) { err(`${w}: steps deve essere un elenco`); continue; }
    if (!m.steps.length) warnings.push(`${w}: nessun passo nel nuovo motore (non giocabile)`);
    const stepIds = new Set();
    m.steps.forEach((s, i) => {
      const sw = `${w}.steps[${i}]`;
      if (!isId(s?.id)) err(`${sw}: id del passo mancante o non valido`);
      else if (stepIds.has(s.id)) err(`${sw}: id del passo duplicato "${s.id}"`);
      stepIds.add(s?.id);
      const def = reg.stepTypes.get(s?.type);
      if (!def) err(`${sw} (${s?.id}): tipo di passo non registrato "${s?.type}"`);
      else for (const m2 of def.validate?.(s) || []) err(`${sw} (${s.id}): ${m2}`);
      if (s?.onFail !== undefined && !FAIL_POLICIES.includes(s.onFail)) err(`${sw} (${s?.id}): onFail non valido "${s.onFail}"`);
      if (s?.dialogue !== undefined && !reg.dialogues.has(s.dialogue)) err(`${sw} (${s?.id}): dialogo inesistente "${s.dialogue}"`);
      if (s?.cutscene !== undefined && !reg.cutscenes.has(s.cutscene)) err(`${sw} (${s?.id}): cinematica inesistente "${s.cutscene}"`);
      checkEffects(s?.effects, `${sw}.effects`, effIds);
    });
    // Materiale storico conservato per il riuso (decisione B): solo controllo degli id
    if (m.legacySteps) {
      const ids = new Set();
      m.legacySteps.forEach((s, i) => {
        if (!isId(s?.id)) err(`${w}.legacySteps[${i}]: id mancante`);
        else if (ids.has(s.id)) err(`${w}.legacySteps[${i}]: id duplicato "${s.id}"`);
        ids.add(s?.id);
      });
    }
  }

  // Dialoghi --------------------------------------------------------------------
  for (const d of reg.dialogues.values()) {
    const w = `dialogo ${d.id}`, nodes = d.nodes || {};
    if (!nodes[d.start]) { err(`${w}: nodo iniziale "${d.start}" inesistente`); continue; }
    const effIds = new Set();
    const nexts = (n) => [n.next, ...(n.choices || []).map((c) => c.next)].filter((x) => x !== null && x !== undefined);
    for (const [nid, n] of Object.entries(nodes)) {
      const nw = `${w}.${nid}`;
      if (!isId(nid)) err(`${nw}: id del nodo non valido`);
      if (n.speaker && !reg.characters.has(n.speaker)) err(`${nw}: personaggio inesistente "${n.speaker}"`);
      if (typeof n.text !== 'string' || !n.text) err(`${nw}: testo mancante`);
      checkEffects(n.effects, `${nw}.effects`, effIds);
      const cids = new Set();
      for (const c of n.choices || []) {
        if (!isId(c.id)) err(`${nw}: scelta senza id valido`);
        else if (cids.has(c.id)) err(`${nw}: id scelta duplicato "${c.id}"`);
        cids.add(c.id);
        for (const m2 of checkCondition(c.condition, `${nw}.${c.id}.condition`)) err(m2);
        checkRefs(c.condition, `${nw}.${c.id}`);
        checkEffects(c.effects, `${nw}.${c.id}.effects`, effIds);
      }
      if (n.choices?.length && n.next !== undefined) err(`${nw}: un nodo con scelte non può avere anche next`);
      for (const x of nexts(n)) if (!nodes[x]) err(`${nw}: rimando a nodo inesistente "${x}"`);
    }
    // raggiungibilità dei nodi e uscita garantita
    const seen = new Set([d.start]), q = [d.start];
    while (q.length) for (const x of nexts(nodes[q.shift()] || {})) if (nodes[x] && !seen.has(x)) { seen.add(x); q.push(x); }
    for (const nid of Object.keys(nodes)) if (!seen.has(nid)) err(`${w}: nodo irraggiungibile "${nid}"`);
    const terminal = (n) => (n.choices?.length ? n.choices.some((c) => c.next == null) : n.next == null);
    const canEnd = new Set(Object.keys(nodes).filter((k) => terminal(nodes[k])));
    for (let ch = true; ch;) { ch = false; for (const k of Object.keys(nodes)) if (!canEnd.has(k) && nexts(nodes[k]).some((x) => canEnd.has(x))) { canEnd.add(k); ch = true; } }
    for (const nid of seen) if (!canEnd.has(nid)) err(`${w}: dal nodo "${nid}" il dialogo non può terminare (ciclo senza uscita)`);
  }

  // Dipendenze circolari tra missioni (solo requisiti positivi)
  const deps = new Map([...reg.missions.values()].map((m) => [m.id, [...conditionRefs(m.requires).positiveCompleted].filter((x) => reg.missions.has(x))]));
  const color = new Map(), stack = [];
  const dfs = (id) => {
    color.set(id, 1); stack.push(id);
    for (const d of deps.get(id)) {
      if (color.get(d) === 1) err(`dipendenza circolare: ${[...stack.slice(stack.indexOf(d)), d].join(' → ')}`);
      else if (!color.get(d)) dfs(d);
    }
    stack.pop(); color.set(id, 2);
  };
  for (const id of deps.keys()) if (!color.get(id)) dfs(id);

  // Missioni irraggiungibili (punto fisso conservativo: `not` considerato soddisfacibile)
  const flagsPossible = new Set([...reg.flags.values()].filter((f) => f.kind === 'legacy' || f.initial).map((f) => f.id));
  const varsTouched = new Set();
  const reachable = new Set();
  const effectsOf = (m) => [
    ...(m.onStart || []), ...(m.onComplete || []),
    ...(m.steps || []).flatMap((s) => [...(s.effects || []), ...dialogueEffects(reg.dialogues.get(s.dialogue))]),
  ];
  const possible = (c) => {
    if (c == null) return true;
    const [op] = Object.keys(c), v = c[op];
    if (op === 'flag') return flagsPossible.has(v);
    if (op === 'not') return true; // DT-1 (docs/ARCHITETTURA_NARRATIVA.md): approssimazione prudente, da rendere precisa
    if (op === 'completed') return reachable.has(v);
    if (op === 'all') return v.every(possible);
    if (op === 'any') return v.some(possible);
    if (op === 'var') { const d = reg.vars.get(v.name); const x = d?.initial ?? 0; return varsTouched.has(v.name) || ((v.gte === undefined || x >= v.gte) && (v.lte === undefined || x <= v.lte) && (v.eq === undefined || x === v.eq)); }
    return false;
  };
  for (let ch = true; ch;) {
    ch = false;
    for (const m of reg.missions.values()) {
      if (reachable.has(m.id) || !possible(m.requires)) continue;
      reachable.add(m.id); ch = true;
      for (const e of effectsOf(m)) { if (e?.type === 'setFlag') flagsPossible.add(e.flag); if (e?.type === 'setVar' || e?.type === 'addVar') varsTouched.add(e.name); }
    }
  }
  for (const m of reg.missions.values()) if (!reachable.has(m.id)) err(`missione ${m.id}: irraggiungibile`);

  return { errors, warnings };
}

function dialogueEffects(d) {
  if (!d) return [];
  return Object.values(d.nodes || {}).flatMap((n) => [...(n.effects || []), ...(n.choices || []).flatMap((c) => c.effects || [])]);
}
