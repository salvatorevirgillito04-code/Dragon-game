// Implementazione di GamePort.commit per il nuovo motore (il director NON è ancora collegato al gioco: F1.5).
// Atomicità (F1.2.1): le ricompense si applicano a una COPIA dello stato di gioco; le notifiche vengono raccolte
// e inviate solo dopo che la scrittura è stata verificata. Se la scrittura fallisce, nulla cambia in memoria:
// director, ledger, risorse e checkpoint restano coerenti e il director potrà ripetere la transazione,
// sempre partendo dallo stato in memoria (quindi una ricompensa non può sommarsi due volte).
import { GameState } from './state.js';
import { syncLegacyToStory } from './save/sync.js';

const clone = (o) => JSON.parse(JSON.stringify(o));

// Stesso ordine e stesse funzioni di questsys.complete(): monete, materiali, PE drago, PE.
export function applyReward(g, r) {
  if (r.coins) g.addCoins(r.coins);
  if (r.materials) g.addMaterials(r.materials);
  if (r.dragonXp) g.addDragonXp(r.dragonXp);
  if (r.xp) g.addXp(r.xp, r.label || '');
}

// Applica le ricompense a una copia di gs.s raccogliendo le notifiche (nessun salvataggio intermedio possibile).
function shadowApply(gs, outbox) {
  const events = [], shadow = Object.create(GameState.prototype);
  shadow.s = clone(gs.s); shadow.bus = (ev, d) => events.push([ev, d]); shadow.saves = null;
  for (const { reward } of outbox) applyReward(shadow, reward);
  return { s: shadow.s, events };
}

// C1 — transazioni ambigue: se la scrittura di una transazione non è verificabile, l'host la tiene in sospeso
// (pending) e il SaveManager blocca ogni altra scrittura. settle() riconcilia:
//  · persistita → le ricompense della transazione si applicano allo stato CORRENTE in memoria (si conservano i
//    progressi fatti nel frattempo), la storia diventa quella scritta, la transazione è confermata (ackPending);
//    il director riceve lo stato adottato al suo prossimo commit (mai una seconda applicazione).
//  · non persistita → si scarta: memoria e director sono rimasti allo stato precedente, il director la ripeterà.
//  · indeterminabile → tutto resta bloccato, nulla viene scritto.
export function createStoryHost({ gs, saves, onFail = () => {} }) {
  let pending = null; // { tx, txKey, outbox, story }
  let adopted = null; // { txKey, story } in attesa di essere consegnato al director
  const host = {
    settle() {
      const c = saves.reconcile();
      if (c.state === 'unknown') return { state: 'blocked' };
      if (pending && c.state === 'persisted' && c.tx === pending.tx) {
        const sh = shadowApply(gs, pending.outbox);
        gs.s = sh.s; gs.story = syncLegacyToStory(gs.s, pending.story).story;
        saves.ackPending(pending.tx);
        adopted = { txKey: pending.txKey, story: gs.story }; pending = null;
        for (const [ev, d] of sh.events) gs.bus(ev, d);
        return { state: 'adopted' };
      }
      if (pending) { pending = null; return { state: 'dropped' }; }
      return { state: c.state === 'persisted' ? 'clear' : c.state };
    },
    // true: adottata · { ok, adopt }: il director deve adottare `adopt` (ok = era proprio questa transazione) · false: ritentare
    commit({ story, outbox, reason }) {
      const txKey = `${reason}@${story.rev}`;
      if (pending && host.settle().state === 'blocked') { onFail({ reason, error: 'pending', persisted: 'unknown' }); return false; }
      if (adopted) { const a = adopted; adopted = null; return { ok: a.txKey === txKey, adopt: a.story }; }
      const sh = shadowApply(gs, outbox);
      const next = syncLegacyToStory(sh.s, story).story;
      let r = saves.commit({ game: sh.s, story: next });
      if (!r.ok && r.error === 'pending' && host.settle().state !== 'blocked') return host.commit({ story, outbox, reason });
      if (!r.ok) {
        if (r.error === 'ambiguous') pending = { tx: r.tx, txKey, outbox, story: next };
        onFail({ reason, error: r.error, persisted: r.persisted }); return false;
      }
      gs.s = sh.s; gs.story = next;
      for (const [ev, d] of sh.events) gs.bus(ev, d);
      return true;
    },
  };
  gs.onPending = () => host.settle().state !== 'blocked';
  return host;
}
