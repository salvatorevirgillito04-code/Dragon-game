// Director: ciclo di vita delle missioni nel nuovo motore. Dal F1.5 guida le missioni del gioco tramite questsys.js.
// Ogni avanzamento passa da una transazione: stato narrativo, effetti, ledger e outbox delle ricompense
// vengono consegnati insieme a port.commit(); lo stato viene adottato solo se il commit è accettato.
import { Bus } from './bus.js';
import { evalCondition } from './conditions.js';
import { applyEffect } from './effects.js';
import { transact, clone } from './tx.js';
import { MISSION_TRANSITIONS, STEP_TRANSITIONS, assertTransition } from './transitions.js';
import { OpTracker } from './ops.js';
import { missionScope } from './ids.js';
import { capabilities } from './capabilities.js';

export class Director {
  // chain(draft) → id della missione da avviare NELLO STESSO commit di un completamento (quando non resta una
  // missione attiva), oppure null. Completamento e avvio della successiva sono così un'unica transazione.
  constructor({ registry, port, state, now = () => Date.now(), chain = null }) {
    this.reg = registry; this.port = port; this.state = state; this.now = now; this.chain = chain;
    this.bus = new Bus(); this.ops = new OpTracker();
    this.phase = null; // fase del passo attivo (STEP_TRANSITIONS)
    this.live = null;  // { stepState } in memoria
  }

  // Lettura -------------------------------------------------------------------
  status(id) {
    const s = this.state;
    if (s.completed.includes(id)) return 'completed';
    if (s.active?.missionId === id) return 'active';
    const m = this.reg.mission(id);
    return m && evalCondition(m.requires, s) ? 'available' : 'locked';
  }
  isPlayable(id) { return (this.reg.mission(id)?.steps.length || 0) > 0; }
  activeMission() { return this.state.active ? this.reg.mission(this.state.active.missionId) : null; }
  activeStep() { const a = this.state.active; return a ? this.reg.step(a.missionId, a.stepId) : null; }
  capabilities() { return capabilities(this.state.flags, { stepAllowsFlight: !!this.activeStep()?.allowsFlight }); }
  objective() { const st = this.activeStep(); return st ? this._plugin(st).objective?.(this._ctx()) ?? { label: st.label || '' } : null; }

  // Commit atomico --------------------------------------------------------------
  _commit(reason, fn) {
    const res = transact(this.state, fn, this.now());
    const r = this.port.commit({ story: res.state, outbox: res.outbox, reason });
    if (r && typeof r === 'object' && r.adopt) {
      // Il porto ha riconciliato una transazione ambigua già persistita: si adotta lo stato persistito.
      if (r.ok) { this.state = r.adopt; for (const e of res.events) this.bus.emit(e.type, e); return true; }
      this.adopt(r.adopt); return false;
    }
    if (r !== true) return false;
    this.state = res.state;
    for (const e of res.events) this.bus.emit(e.type, e);
    return true;
  }
  _apply(draft, tx, effects, scope) { for (const e of effects || []) applyEffect(draft, e, scope, tx, this.reg.vars); }
  _plugin(step) { const p = this.reg.stepTypes.get(step.type); if (!p) throw new Error(`Tipo di passo non registrato: ${step.type}`); return p; }
  _ctx() {
    const a = this.state.active;
    return {
      mission: this.reg.mission(a.missionId), step: this.reg.step(a.missionId, a.stepId), data: this.live.stepState,
      port: this.port, flags: this.state.flags, vars: this.state.vars,
      runOp: (kind, starter, apply) => this.runOp(kind, starter, apply),
      checkpoint: () => this.checkpoint(),
    };
  }

  // Missioni --------------------------------------------------------------------
  // restart: true → avviare la missione già attiva la fa ripartire dal primo passo (stesso commit, come il motore storico)
  start(id, { restart = false } = {}) {
    const m = this.reg.mission(id);
    if (!m) throw new Error(`Missione inesistente: ${id}`);
    if (!this.isPlayable(id)) return false;
    const st = this.status(id);
    if (!(restart && st === 'active')) assertTransition(MISSION_TRANSITIONS, st, 'active', id);
    const prev = this.state.active;
    if (prev) assertTransition(MISSION_TRANSITIONS, 'active', 'available', prev.missionId);
    const first = m.steps[0].id, leaving = this._snapshotExit();
    const ok = this._commit(`start:${id}`, (d, tx) => {
      d.active = { missionId: id, stepId: first, stepState: {}, checkpoint: { stepId: first, stepState: {} } };
      this._apply(d, tx, m.onStart, missionScope(id));
      tx.events.push({ type: 'missionStart', missionId: id, replaced: prev?.missionId || null });
    });
    if (!ok) return false;
    this._leave(leaving); this._enterStep();
    return true;
  }

  abandon() {
    const a = this.state.active; if (!a) return false;
    assertTransition(MISSION_TRANSITIONS, 'active', 'available', a.missionId);
    const leaving = this._snapshotExit();
    if (!this._commit(`abandon:${a.missionId}`, (d, tx) => { d.active = null; tx.events.push({ type: 'missionAbandon', missionId: a.missionId }); })) return false;
    this._leave(leaving);
    return true;
  }

  // Missioni "sempre attive" (globalCompletion: uova, torri): completate dal gioco anche senza essere la missione
  // attiva e anche prima dello sblocco, come nel motore storico. La missione attiva non cambia.
  completeGlobal(id) {
    const m = this.reg.mission(id);
    if (!m?.globalCompletion) throw new Error(`Missione senza completamento globale: ${id}`);
    if (this.state.active?.missionId === id) return false;
    return this.completeMission(id);
  }

  // Completamento diretto (contratto storico di QuestSystem.complete): qualsiasi missione registrata e non ancora
  // completata, attiva o no, anche bloccata o senza passi. Ricompensa una sola volta (completed + ledger), un solo
  // commit. Se era la missione attiva, o se non c'era missione attiva, nello stesso commit parte la successiva (chain);
  // se ne è attiva un'altra, quella resta com'è.
  completeMission(id) {
    const m = this.reg.mission(id);
    if (!m) throw new Error(`Missione inesistente: ${id}`);
    if (this.state.completed.includes(id)) return false;
    const wasActive = this.state.active?.missionId === id, idle = !this.state.active;
    if (wasActive) assertTransition(MISSION_TRANSITIONS, 'active', 'completed', id);
    const leaving = wasActive ? this._snapshotExit() : null;
    const ok = this._commit(`complete:${id}`, (d, tx) => {
      if (d.active?.missionId === id) d.active = null;
      d.completed.push(id);
      this._apply(d, tx, m.onComplete, missionScope(id));
      tx.events.push({ type: 'missionComplete', missionId: id, direct: true, ...(m.globalCompletion ? { global: true } : {}) });
      if (!d.active) this._chain(d, tx);
    });
    if (!ok) return false;
    if (wasActive) { this._leave(leaving); if (this.state.active) this._enterStep(); }
    else if (idle && this.state.active && !this.phase) this._enterStep();
    return true;
  }

  // Avvio concatenato (vedi chain): solo una missione giocabile, non completata e con i requisiti soddisfatti.
  _chain(d, tx) {
    const id = this.chain?.(d), m = id && this.reg.mission(id);
    if (!m?.steps.length || d.completed.includes(id) || !evalCondition(m.requires, d)) return;
    const first = m.steps[0].id;
    d.active = { missionId: id, stepId: first, stepState: {}, checkpoint: { stepId: first, stepState: {} } };
    this._apply(d, tx, m.onStart, missionScope(id));
    tx.events.push({ type: 'missionStart', missionId: id, replaced: null, chained: true });
  }

  // Adozione di uno stato persistito da una transazione diversa da quella in corso (riconciliazione C1).
  // DT-6: gli eventi narrativi vengono ricavati dalla differenza tra lo stato precedente e quello adottato
  // (completamenti, cambio di missione o di passo, abbandono), marcati `adopted: true`, così il gioco non li perde.
  adopt(story) {
    const prev = this.state, snap = this._snapshotExit();
    this.state = story; this._leave(snap); this.resume();
    for (const e of diffEvents(prev, story)) this.bus.emit(e.type, e);
  }

  // Riprende la missione attiva dopo il caricamento (lo stato deve essere già riparato).
  resume() { if (this.state.active && this.reg.step(this.state.active.missionId, this.state.active.stepId)) this._enterStep(); }

  // Passi -------------------------------------------------------------------------
  _enterStep() {
    const a = this.state.active, step = this.reg.step(a.missionId, a.stepId), p = this._plugin(step);
    this.phase = 'enter';
    this.live = { stepState: clone(a.stepState || {}) };
    const ctx = this._ctx();
    p.enter?.(ctx);
    if (Object.keys(a.stepState || {}).length) p.restore?.(ctx, clone(a.stepState));
    assertTransition(STEP_TRANSITIONS, this.phase, 'run'); this.phase = 'run';
  }
  // Fotografa plugin e contesto del passo in corso PRIMA di un commit che cambia missione o passo.
  _snapshotExit() {
    if (!this.phase || !this.live || !this.state.active) return null;
    const st = this.activeStep();
    return st ? { p: this._plugin(st), ctx: this._ctx() } : null;
  }
  _leave(snap) { this.ops.bump(); snap?.p.exit?.(snap.ctx); this.phase = null; this.live = null; }

  update(dt) {
    if (!this.state.active || this.phase !== 'run') return;
    const r = this._plugin(this.activeStep()).update?.(this._ctx(), dt) ?? 'running';
    if (r === 'done') this._finishStep();
    else if (r === 'fail') this.fail('obiettivo fallito');
  }

  _finishStep() {
    assertTransition(STEP_TRANSITIONS, 'run', 'done');
    const a = this.state.active, m = this.reg.mission(a.missionId), step = this.activeStep();
    const next = this.reg.nextStep(a.missionId, a.stepId);
    if (!next) assertTransition(MISSION_TRANSITIONS, 'active', 'completed', m.id);
    const leaving = this._snapshotExit();
    const ok = this._commit(next ? `step:${m.id}/${next.id}` : `complete:${m.id}`, (d, tx) => {
      this._apply(d, tx, step.effects, missionScope(m.id, step.id));
      if (next) {
        const cp = next.checkpoint === false ? d.active.checkpoint : { stepId: next.id, stepState: {} };
        d.active = { missionId: m.id, stepId: next.id, stepState: {}, checkpoint: cp };
        tx.events.push({ type: 'stepDone', missionId: m.id, stepId: step.id, next: next.id });
      } else {
        if (!d.completed.includes(m.id)) d.completed.push(m.id);
        d.active = null;
        this._apply(d, tx, m.onComplete, missionScope(m.id));
        tx.events.push({ type: 'missionComplete', missionId: m.id });
        this._chain(d, tx);
      }
    });
    if (!ok) return false; // il passo resta in corso: riprova al prossimo aggiornamento
    this._leave(leaving);
    if (this.state.active) this._enterStep();
    return true;
  }

  // Fallimento (anche morte del giocatore): applica la politica del passo.
  fail(reason) {
    if (!this.state.active || this.phase !== 'run') return false;
    const step = this.activeStep(), p = this._plugin(step);
    const policy = step.onFail ?? p.failPolicy;
    if (policy === 'none') return false;
    assertTransition(STEP_TRANSITIONS, 'run', 'failed');
    p.exit?.(this._ctx());
    this.ops.bump(); this.phase = 'failed';
    const a = this.state.active, cp = a.checkpoint;
    const toCp = policy === 'checkpoint' && cp && this.reg.step(a.missionId, cp.stepId);
    const ok = this._commit(`fail:${a.missionId}/${a.stepId}`, (d, tx) => {
      d.active = toCp
        ? { ...d.active, stepId: cp.stepId, stepState: clone(cp.stepState || {}) }
        : { ...d.active, stepState: {} };
      tx.events.push({ type: 'stepFailed', missionId: a.missionId, stepId: a.stepId, reason, policy: toCp ? 'checkpoint' : 'retryStep' });
    });
    assertTransition(STEP_TRANSITIONS, 'failed', 'enter');
    if (!ok) { if (this.phase === 'failed') this._enterStep(); return false; } // commit rifiutato: si riprende lo stesso passo (se il porto ha fatto adottare un altro stato, il director è già riallineato)
    this._enterStep();
    return true;
  }
  playerDown() { return this.fail('morte del giocatore'); }

  // Checkpoint dentro un passo: salva lo stato del passo (plugin.save o dati vivi).
  checkpoint() {
    if (!this.state.active || this.phase !== 'run') return false;
    const st = this.activeStep(), data = clone(this._plugin(st).save?.(this._ctx()) ?? this.live.stepState);
    return this._commit(`checkpoint:${this.state.active.missionId}/${st.id}`, (d) => {
      d.active = { ...d.active, stepState: data, checkpoint: { stepId: st.id, stepState: clone(data) } };
    });
  }

  // Operazioni asincrone (dialoghi, cinematiche): il risultato viene applicato solo se l'operazione
  // è ancora quella corrente e la missione/passo non sono cambiati nel frattempo.
  async runOp(kind, starter, apply) {
    const a = this.state.active;
    if (!a) return { status: 'no-mission' };
    const op = this.ops.begin(kind, { missionId: a.missionId, stepId: a.stepId });
    const stale = () => !this.ops.isCurrent(op) || this.state.active?.missionId !== op.scope.missionId || this.state.active?.stepId !== op.scope.stepId;
    let result;
    try { result = await starter(op.signal, op); }
    catch (e) { if (stale()) return { status: 'stale', op }; this.ops.end(op); throw e; }
    if (stale()) return { status: 'stale', op };
    this.ops.end(op);
    if (apply && !this._commit(`${kind}:${op.id}`, (d, tx) => apply(d, tx, result))) return { status: 'rejected', op };
    return { status: 'ok', op, result };
  }
}

// Eventi equivalenti al passaggio da `a` a `b` (stati narrativi), nell'ordine in cui il director li emetterebbe.
export function diffEvents(a, b) {
  const out = [], pa = a.active, na = b.active;
  if (pa && pa.missionId === na?.missionId && pa.stepId !== na.stepId) out.push({ type: 'stepDone', missionId: pa.missionId, stepId: pa.stepId, next: na.stepId, adopted: true });
  for (const id of b.completed) if (!a.completed.includes(id)) out.push({ type: 'missionComplete', missionId: id, adopted: true });
  if (pa && pa.missionId !== na?.missionId && !b.completed.includes(pa.missionId)) out.push({ type: 'missionAbandon', missionId: pa.missionId, adopted: true });
  if (na && na.missionId !== pa?.missionId) out.push({ type: 'missionStart', missionId: na.missionId, replaced: pa?.missionId || null, adopted: true });
  return out;
}
