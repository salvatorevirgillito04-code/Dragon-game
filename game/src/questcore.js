// F1.5 — adattatore delle missioni sul director (logica, senza grafica: i segnalini 3D sono iniettati come `view`).
// Interfaccia pubblica invariata rispetto al motore storico: start, abandon, isDone, isUnlocked, isPlayable,
// objective, update, checkGlobal, complete, beginStep, quest, step, st, byId. Fonte di verità: lo stato narrativo
// (gs.story); gs.s.completed / gs.s.active ne sono lo specchio (save/authority.js).
import { ALL_QUESTS, MAIN_QUESTS, SIDE_QUESTS } from './data/quests.js';
import { createStoryRegistry } from './story/index.js';
import { Director } from './story/core/director.js';
import { evalCondition } from './story/core/conditions.js';
import { createStoryHost } from './storyhost.js';
import { adoptStoryAuthority } from './save/authority.js';

const arr = (v) => (v.toArray ? v.toArray() : [v.x, v.y, v.z]);
const near = (p, q, r) => { const dx = p.x - q.x, dy = p.y - q.y, dz = p.z - q.z; return Math.sqrt(dx * dx + dy * dy + dz * dz) < r; };

export class QuestCore {
  // world: { eggs: [Object3D], targets: [{ group, alive, pos }] } · gs: GameState · hooks: { toast, sound, egg, ring }
  // view: segnalini { add(id, spec), update(id, patch), remove(id), tick(dt, time) } · registry: per i test
  constructor({ world, gs, hooks, view = null, registry = null, retryMs = 0 }) {
    this.world = world; this.gs = gs; this.hooks = hooks; this.view = view;
    this.reg = registry || createStoryRegistry().registry;
    this.time = 0; this.pos = { x: 0, y: 0, z: 0 };
    this.busy = 0; this.queue = [];
    // Avvio: le missioni passano sotto l'autorità dello stato narrativo (idempotente, nessun dato tolto)
    const boot = adoptStoryAuthority(gs.s, gs.story, this.reg);
    gs.s.completed = boot.game.completed; gs.s.active = boot.game.active; gs.story = boot.story;
    this.bootNotes = boot.notes;
    this.host = createStoryHost({
      gs, saves: gs.saves, retryMs,
      onFail: (f) => gs.bus('save', { ok: false, error: f.error, kind: 'transaction' }),
      onReward: (d) => this._onReward(d),
      onAdopt: (story) => this._later(() => this.dir.adopt(story)),
    });
    // dopo un completamento, la prossima principale giocabile parte nello stesso commit (come il motore storico,
    // che completava, avviava la successiva e salvava una volta sola)
    const chain = (d) => { const next = MAIN_QUESTS.find((m) => !d.completed.includes(m.id) && this._unlockedIn(m, d)); return next && this.isPlayable(next) ? next.id : null; };
    this.dir = new Director({ registry: this.reg, port: this._port(), state: gs.story, chain });
    this.dir.bus.on('stepDone', (e) => this._onStepDone(e));
    this.dir.bus.on('missionComplete', (e) => this._later(() => this._afterComplete(QuestCore.byId(e.missionId))));
    this.dir.bus.on('missionStart', (e) => { if (e.adopted || e.chained) this._toastStart(QuestCore.byId(e.missionId)); });
    this._run(() => this.dir.resume());
  }

  static byId(id) { return ALL_QUESTS.find((q) => q.id === id); }

  // Lettura ----------------------------------------------------------------------------------------------
  get story() { return this.dir.state; }
  get quest() { const a = this.story.active; return a ? QuestCore.byId(a.missionId) || null : null; }
  get step() { return this.dir.activeStep() || null; }
  get stepIdx() { const a = this.story.active; return a ? this.reg.mission(a.missionId).steps.findIndex((s) => s.id === a.stepId) : 0; }
  get st() { return this.dir.live?.stepState || {}; }
  isPlayable(q) { return this.dir.isPlayable(q.id); }
  isDone(id) { return this.story.completed.includes(id); }
  // Stesse regole del motore storico (principali in sequenza, secondarie col proprio atto), lette dal registro
  isUnlocked(q) { return this._unlockedIn(q, this.story); }
  _unlockedIn(q, state) { const m = this.reg.mission(q.id); return !!m && evalCondition(m.requires, state); }

  objective() {
    const q = this.quest, st = this.step; if (!q || !st) return null;
    const o = (this.dir.live && this.dir.phase === 'run' ? this.dir.objective() : null) || { label: st.label };
    const { label, target = null, progress = '', ...rest } = o;
    return { title: q.title, label, kind: q.kind, target, progress, ...rest };
  }

  // Comandi ------------------------------------------------------------------------------------------------
  start(id, silent = false) {
    const q = QuestCore.byId(id);
    if (!q || !this.isPlayable(q) || this.isDone(id)) { this.abandon(); return false; } // come prima: annulla la missione attiva
    if (!this.isUnlocked(q)) return false; // non raggiungibile dall'interfaccia (mostra "Traccia" solo se sbloccata)
    let ok = false;
    this._run(() => { ok = this.dir.start(id, { restart: true }); }); // stessa missione: riparte dall'inizio (un solo commit)
    if (ok && !silent) this._toastStart(q);
    return ok;
  }
  abandon() { let ok = false; this._run(() => { ok = this.story.active ? this.dir.abandon() : true; }); return ok; }
  // Morte del giocatore (e ripetizione del passo corrente): politica del passo, per le storiche "riprova il passo"
  beginStep() { let ok = false; this._run(() => { ok = this.dir.playerDown(); }); return ok; }

  update(dt, pos) {
    this.time += dt; this.pos = pos;
    this.view?.tick(dt, this.time);
    // Uova e torri sono collezionabili sempre, anche senza missione attiva (gioco, non narrativa)
    // (gs.s riletto a ogni uovo: un commit nel frattempo lo sostituisce con la copia adottata)
    this.world.eggs.forEach((e, i) => {
      e.rotation.y += dt;
      if (!e.visible || this.gs.s.eggs.includes(i)) { e.visible = false; return; }
      if (near(pos, e.position, 16)) { e.visible = false; this.gs.s.eggs.push(i); this.hooks.egg(i); this.checkGlobal(); }
    });
    // uova/torri: se il completamento non è stato salvato (errore di scrittura) si ritenta, invece di perderlo
    this.checkGlobal();
    if (!this.quest) return;
    this._run(() => this.dir.update(dt));
  }

  // Missioni "sempre attive" completate fuori dal tracciamento (stesse condizioni di prima)
  checkGlobal() {
    const g = [['s.uova', () => this.gs.s.eggs.length >= this.world.eggs.length], ['s.torri', () => this.gs.s.towers.length >= 5]];
    for (const [id, cond] of g) if (!this.isDone(id) && cond() && (!this.quest || this.quest.id !== id)) this.complete(QuestCore.byId(id));
  }
  // Completamento diretto (contratto storico): qualsiasi missione non completata, ricompensa una sola volta.
  // Se era la missione tracciata (o nessuna lo era) parte la successiva principale giocabile, come prima.
  complete(q) {
    if (!q || this.isDone(q.id) || !this.reg.mission(q.id)) return false;
    let ok = false; this._run(() => { ok = this.dir.completeMission(q.id); }); return ok;
  }

  // Interni ------------------------------------------------------------------------------------------------
  _port() {
    const w = this.world, gs = this.gs;
    return {
      commit: (res) => this.host.commit(res),
      playerPos: () => this.pos,
      sound: (n) => this.hooks.sound(n),
      toast: (t, x, k) => this.hooks.toast(t, x, k),
      fx: (name, d) => { if (name === 'ring') this.hooks.ring?.(d); },
      marker: this.view,
      world: {
        eggs: () => ({ taken: gs.s.eggs.length, total: w.eggs.length, left: w.eggs.filter((e, i) => !gs.s.eggs.includes(i)).map((e) => arr(e.position)) }),
        targets: (group) => w.targets.filter((t) => t.group === group).map((t) => ({ alive: t.alive, pos: arr(t.pos) })),
      },
    };
  }
  // Le reazioni che chiamano di nuovo il director vengono eseguite dopo che l'operazione in corso è finita
  _run(fn) { this.busy++; try { return fn(); } finally { if (!--this.busy) this._flush(); } }
  _later(fn) { if (this.busy) this.queue.push(fn); else this._run(fn); }
  _flush() { while (this.queue.length) this._run(this.queue.shift()); }

  _toastStart(q) { if (q) this.hooks.toast(`Missione: ${q.title}`, q.summary, 'quest'); }
  _onStepDone(e) {
    this.hooks.sound('pickup');
    this.hooks.toast('Obiettivo completato', this.reg.step(e.missionId, e.next)?.label || '', 'quest');
  }
  _onReward({ key, coins, materials }) {
    const id = /^R\|mission:([^/#]+)#/.exec(key)?.[1], q = id && QuestCore.byId(id);
    if (!q) return;
    this.hooks.sound('questDone');
    this.hooks.toast(`Completata: ${q.title}`, `+${coins} monete · +${materials.legno} legno · +${materials.ferro} ferro${materials.cristalli ? ` · +${materials.cristalli} cristalli` : ''}`, 'done');
  }
  // Dopo un completamento senza missione successiva avviata (vedi chain): stesso avviso del motore storico
  _afterComplete(q) {
    if (!q || this.quest) return;
    const next = MAIN_QUESTS.find((m) => !this.isDone(m.id) && this.isUnlocked(m));
    if (next && this.isPlayable(next)) { this.start(next.id); return; } // solo se il commit concatenato non è stato possibile
    const side = SIDE_QUESTS.find((m) => this.isPlayable(m) && !this.isDone(m.id) && this.isUnlocked(m));
    if (next && !this.isPlayable(next)) this.hooks.toast('Fine del prototipo della storia', `La prossima missione, "${next.title}", è progettata ma ancora in sviluppo.${side ? ` Prova le secondarie: "${side.title}".` : ''}`, 'info');
  }
}
