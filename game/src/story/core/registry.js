// Registro dei contenuti (missioni, atti, personaggi, flag, variabili, dialoghi, cinematiche) e dei tipi di passo.
// I contenuti arrivano a "pacchetti" (vedi content/manifest.js): aggiungerne uno non richiede di toccare il motore.
// I duplicati non lanciano errori: vengono annotati e segnalati dal validatore.
const KINDS = ['acts', 'characters', 'flags', 'vars', 'missions', 'dialogues', 'cutscenes'];

export class Registry {
  constructor() {
    for (const k of KINDS) this[k] = new Map();
    this.stepTypes = new Map();
    this.contentVersion = null;
    this.errors = [];
  }
  add(kind, item, pack = '?') {
    const m = this[kind];
    if (!item || typeof item.id !== 'string') { this.errors.push(`${pack}: elemento senza id in ${kind}`); return; }
    if (m.has(item.id)) { this.errors.push(`${pack}: id duplicato in ${kind}: ${item.id}`); return; }
    m.set(item.id, Object.freeze(item));
  }
  loadPack(pack) { for (const k of KINDS) for (const it of pack[k] || []) this.add(k, it, pack.id); return this; }
  load({ contentVersion, packs }) { this.contentVersion = contentVersion; for (const p of packs) this.loadPack(p); return this; }

  // Interfaccia di un tipo di passo (tutti i metodi tranne type sono facoltativi):
  // { type, validate(step) → string[], enter(ctx), update(ctx, dt) → 'running'|'done'|'fail', exit(ctx),
  //   objective(ctx), save(ctx) → json, restore(ctx, json), failPolicy: 'retryStep'|'checkpoint'|'none' }
  registerStepType(def) {
    if (!def?.type) throw new Error('Tipo di passo senza nome');
    if (this.stepTypes.has(def.type)) throw new Error(`Tipo di passo già registrato: ${def.type}`);
    this.stepTypes.set(def.type, Object.freeze({ failPolicy: 'retryStep', ...def }));
    return this;
  }

  mission(id) { return this.missions.get(id); }
  missionList() { return [...this.missions.values()]; }
  step(missionId, stepId) { return this.mission(missionId)?.steps.find((s) => s.id === stepId); }
  nextStep(missionId, stepId) {
    const st = this.mission(missionId).steps, i = st.findIndex((s) => s.id === stepId);
    return i >= 0 ? st[i + 1] || null : null;
  }
  varDefs() { return this.vars; }
}
