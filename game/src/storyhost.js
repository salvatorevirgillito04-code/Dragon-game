// Implementazione di GamePort.commit per il nuovo motore (collegato al gioco dal F1.5 tramite questsys.js).
// Atomicità (F1.2.1): le ricompense si applicano a una COPIA dello stato di gioco; le notifiche vengono raccolte
// e inviate solo dopo che la scrittura è stata verificata. Se la scrittura fallisce, nulla cambia in memoria:
// director, ledger, risorse e checkpoint restano coerenti e il director potrà ripetere la transazione,
// sempre partendo dallo stato in memoria (quindi una ricompensa non può sommarsi due volte).
import { GameState } from './state.js';
import { syncLegacyToStory } from './save/sync.js';
import { mirrorStoryToGame } from './save/authority.js';

const clone = (o) => JSON.parse(JSON.stringify(o));

// Stesso ordine e stesse funzioni del motore storico: monete, materiali, PE drago, [avviso], PE.
// onGranted({ coins, materials }) riceve gli importi effettivi (moltiplicatori della città) prima dei PE,
// nello stesso punto in cui il motore storico mostrava "Completata" (prima di un eventuale passaggio di livello).
export function applyReward(g, r, onGranted = null) {
  const coins = r.coins ? g.addCoins(r.coins) : 0;
  const materials = r.materials ? g.addMaterials(r.materials) : {};
  if (r.dragonXp) g.addDragonXp(r.dragonXp);
  onGranted?.({ coins, materials });
  if (r.xp) g.addXp(r.xp, r.label || '');
  return { coins, materials };
}

// Applica le ricompense a una copia di gs.s raccogliendo le notifiche (nessun salvataggio intermedio possibile).
function shadowApply(gs, outbox) {
  const events = [], shadow = Object.create(GameState.prototype);
  shadow.s = clone(gs.s); shadow.bus = (ev, d) => events.push([ev, d]); shadow.saves = null;
  for (const { key, reward } of outbox) applyReward(shadow, reward, (got) => events.push([REWARD, { key, reward, ...got }]));
  return { s: shadow.s, events };
}
const REWARD = '@reward';

// C1 — transazioni ambigue: se la scrittura di una transazione non è verificabile, l'host la tiene in sospeso
// (pending) e il SaveManager blocca ogni altra scrittura. settle() riconcilia:
//  · persistita → le ricompense della transazione si applicano allo stato CORRENTE in memoria (si conservano i
//    progressi fatti nel frattempo), la storia diventa quella scritta, la transazione è confermata (ackPending);
//    il director riceve lo stato adottato al suo prossimo commit (mai una seconda applicazione).
//  · non persistita → si scarta: memoria e director sono rimasti allo stato precedente, il director la ripeterà.
//  · indeterminabile → tutto resta bloccato, nulla viene scritto.
//
// F1.5: lo stato narrativo è la fonte di verità delle missioni; a ogni adozione game.completed/active ne diventano
// lo specchio (save/authority.js). Opzioni:
//  · onReward(info): ricompensa adottata (importi effettivi), chiamata prima delle notifiche successive (PE, livello);
//  · onAdopt(story): stato adottato fuori da un commit del director (riconciliazione durante un autosalvataggio);
//  · senza archivio (memoria) o con salvataggio di una versione più recente (sola lettura) nessuna scrittura è
//    possibile: lo stato si adotta in memoria (come prima del F1.5 il gioco continua, senza salvare);
//  · retryMs: dopo un errore di scrittura, i commit successivi falliscono senza scrivere per retryMs (niente
//    tentativi a ogni fotogramma).
export function createStoryHost({ gs, saves, onFail = () => {}, onReward = null, onAdopt = null, retryMs = 0, now = () => Date.now() }) {
  let pending = null; // { tx, txKey, outbox, story }
  let adopted = null; // { txKey, story } in attesa di essere consegnato al director
  let failedAt = -Infinity;
  const emit = (events) => { for (const [ev, d] of events) if (ev === REWARD) host.onReward?.(d); else gs.bus(ev, d); };
  const adoptInMemory = (sh, next) => { gs.s = sh.s; gs.story = next; emit(sh.events); };
  const host = {
    onReward, onAdopt,
    settle() {
      const c = saves.reconcile();
      if (c.state === 'unknown') return { state: 'blocked' };
      if (pending && c.state === 'persisted' && c.tx === pending.tx) {
        const sh = shadowApply(gs, pending.outbox);
        gs.s = sh.s; gs.story = syncLegacyToStory(gs.s, pending.story).story; mirrorStoryToGame(gs.s, gs.story);
        saves.ackPending(pending.tx);
        adopted = { txKey: pending.txKey, story: gs.story }; pending = null;
        emit(sh.events);
        return { state: 'adopted' };
      }
      if (pending) { pending = null; return { state: 'dropped' }; }
      return { state: c.state === 'persisted' ? 'clear' : c.state };
    },
    // true: adottata · { ok, adopt }: il director deve adottare `adopt` (ok = era proprio questa transazione, eventuali
    // aggiunte della sincronizzazione comprese) · false: ritentare
    commit({ story, outbox, reason }) {
      const txKey = `${reason}@${story.rev}`;
      if (!adopted && now() - failedAt < retryMs) return false;
      if (pending && host.settle().state === 'blocked') { failedAt = now(); onFail({ reason, error: 'pending', persisted: 'unknown' }); return false; }
      if (adopted) { const a = adopted; adopted = null; return { ok: a.txKey === txKey, adopt: a.story }; }
      const sh = shadowApply(gs, outbox);
      const next = syncLegacyToStory(mirrorStoryToGame(sh.s, story), story).story;
      mirrorStoryToGame(sh.s, next);
      let r = saves.commit({ game: sh.s, story: next });
      if (!r.ok && r.error === 'pending' && host.settle().state !== 'blocked') return host.commit({ story, outbox, reason });
      if (!r.ok && (r.error === 'memory' || r.error === 'readonly')) {
        onFail({ reason, error: r.error, persisted: false });
        adoptInMemory(sh, next); return next === story ? true : { ok: true, adopt: next };
      }
      if (!r.ok) {
        if (r.error === 'ambiguous') pending = { tx: r.tx, txKey, outbox, story: next };
        failedAt = now();
        onFail({ reason, error: r.error, persisted: r.persisted }); return false;
      }
      failedAt = -Infinity;
      adoptInMemory(sh, next);
      // se la sincronizzazione ha aggiunto qualcosa (es. flag della decisione A) il director adotta lo stesso oggetto
      return next === story ? true : { ok: true, adopt: next };
    },
    // Consegna al director (onAdopt) uno stato adottato durante un autosalvataggio, senza attendere il suo commit.
    flushAdopted() { if (adopted && host.onAdopt) { const a = adopted; adopted = null; host.onAdopt(a.story); return true; } return false; },
  };
  gs.onPending = () => { const st = host.settle().state; host.flushAdopted(); return st !== 'blocked'; };
  return host;
}
