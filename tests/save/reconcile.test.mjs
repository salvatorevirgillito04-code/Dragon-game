// C1 — transazioni ambigue: scrittura riuscita ma esito non verificabile. Riconciliazione deterministica,
// blocco delle scritture finché l'esito non è noto, nessuna ricompensa doppia, nessun progresso confermato perso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mgr, memoryStorage, KEYS } from './helpers.mjs';
import { GameState } from '../../game/src/state.js';
import { createStoryHost } from '../../game/src/storyhost.js';
import { Director } from '../../game/src/story/core/director.js';
import { makeRegistry, basePack, run } from '../story/helpers.mjs';

const KEY = 'R|mission:q1#premio';
function world() {
  const st = memoryStorage(), saves = mgr(st), boot = saves.load();
  const events = [], gs = new GameState((ev) => events.push(ev), saves, boot);
  gs.save();
  const fails = [], host = createStoryHost({ gs, saves, onFail: (f) => fails.push(f) });
  const registry = makeRegistry(basePack());
  const dir = new Director({ registry, port: host, state: gs.story, now: () => 1 });
  dir.start('q1'); run(dir, 4); // un passo prima del completamento (ricompensa: 100 monete)
  const target = saves.latest === 'a' ? 'b' : 'a';
  return { st, saves, gs, host, dir, events, fails, registry, target, coins: gs.s.coins };
}
const reload = (st, registry) => {
  const saves = mgr(st), boot = saves.load(), gs = new GameState(() => {}, saves, boot);
  const dir = new Director({ registry, port: createStoryHost({ gs, saves }), state: gs.story, now: () => 2 });
  dir.resume();
  return { saves, gs, dir };
};
const readFails = (st, slot) => { st.hooks.get = (k, v) => { if (k === KEYS.slot(slot)) throw new Error('lettura interrotta'); return v; }; };
const persisted = (st, slot) => JSON.parse(JSON.parse(st.map.get(KEYS.slot(slot))).payload);

test('C1.1 scrittura riuscita, rilettura fallita e riavvio: il riavvio carica la transazione una sola volta', () => {
  const w = world();
  readFails(w.st, w.target); run(w.dir, 1);
  assert.equal(w.gs.s.coins, w.coins, 'non adottata in memoria');
  assert.equal(w.saves.pending.op, 'transaction'); assert.equal(w.fails.at(-1).error, 'ambiguous');
  w.st.hooks.get = undefined;
  const r = reload(w.st, w.registry);
  assert.equal(r.gs.s.coins, w.coins + 100); assert.ok(r.gs.story.completed.includes('q1'));
  run(r.dir, 10); assert.equal(r.gs.s.coins, w.coins + 100, 'nessuna seconda ricompensa dopo il riavvio');
  // variante: la scrittura in realtà NON è avvenuta → al riavvio stato precedente, il director la rifà una volta
  const v = world();
  v.st.hooks.beforeSet = (k) => (k === KEYS.slot(v.target) ? 'skip' : undefined); readFails(v.st, v.target);
  run(v.dir, 1); v.st.hooks.beforeSet = undefined; v.st.hooks.get = undefined;
  const r2 = reload(v.st, v.registry);
  assert.equal(r2.gs.s.coins, v.coins); assert.ok(!r2.gs.story.completed.includes('q1'));
  run(r2.dir, 5); assert.equal(r2.gs.s.coins, v.coins + 100);
  assert.equal(reload(v.st, v.registry).gs.s.coins, v.coins + 100);
});

test('C1.2 scrittura riuscita, rilettura fallita e nuova transazione: bloccata finché indeterminata, poi adozione senza duplicati', () => {
  const w = world();
  readFails(w.st, w.target); run(w.dir, 1);
  const writes = w.st.writes.length;
  run(w.dir, 3); // il director ritenta: la riconciliazione non può leggere → nessuna scrittura
  assert.equal(w.st.writes.length, writes, 'nessuna scrittura mentre l\'esito è ignoto');
  assert.equal(w.fails.at(-1).error, 'pending'); assert.equal(w.gs.s.coins, w.coins);
  w.st.hooks.get = undefined; run(w.dir, 1);
  assert.equal(w.gs.s.coins, w.coins + 100); assert.ok(w.dir.state.completed.includes('q1'));
  assert.ok(w.dir.state.ledger[KEY]); assert.equal(w.saves.pending, null);
  assert.equal(w.st.writes.length, writes, 'adottata senza riscrivere');
  // transazione successiva (missione q2) e riavvio: tutto coerente, una sola ricompensa
  assert.equal(w.dir.start('q2'), true); run(w.dir, 5);
  assert.ok(w.dir.state.completed.includes('q2'));
  const r = reload(w.st, w.registry);
  assert.equal(r.gs.s.coins, w.coins + 100); assert.deepEqual(r.gs.story.completed.filter((m) => m.startsWith('q')), ['q1', 'q2']);
});

test('C1.3 scrittura riuscita, rilettura fallita e autosalvataggio: nessuna sovrascrittura, poi fusione con i progressi in memoria', () => {
  const w = world();
  readFails(w.st, w.target); run(w.dir, 1);
  const before = w.st.snapshot();
  w.gs.addCoins(7); const r1 = w.gs.save();
  assert.equal(r1.ok, false); assert.equal(r1.error, 'pending');
  assert.deepEqual(w.st.snapshot(), before, 'lo stato forse più avanzato non è stato toccato');
  w.st.hooks.get = undefined;
  const r2 = w.gs.save(); // riconcilia (persistita), adotta, poi salva
  assert.equal(r2.ok, true);
  assert.equal(w.gs.s.coins, w.coins + 107, 'ricompensa + progressi fatti nel frattempo');
  assert.equal(persisted(w.st, w.saves.latest).game.coins, w.coins + 107);
  run(w.dir, 5); // il director riceve lo stato adottato: nessuna seconda applicazione
  assert.equal(w.gs.s.coins, w.coins + 107); assert.ok(w.dir.state.completed.includes('q1'));
  assert.equal(reload(w.st, w.registry).gs.s.coins, w.coins + 107);
  // autosalvataggio ambiguo (non transazione): riconciliato e sbloccato al salvataggio successivo
  const t = w.saves.latest === 'a' ? 'b' : 'a';
  readFails(w.st, t); assert.equal(w.gs.save().error, 'ambiguous'); assert.equal(w.saves.pending.op, 'autosave');
  w.st.hooks.get = undefined; w.gs.addCoins(1);
  assert.equal(w.gs.save().ok, true); assert.equal(w.saves.pending, null);
  assert.equal(reload(w.st, w.registry).gs.s.coins, w.coins + 108);
});

test('C1.4 riconciliazione con ricompensa già persistita', () => {
  const w = world();
  readFails(w.st, w.target); run(w.dir, 1);
  w.gs.addCoins(3); w.st.hooks.get = undefined;
  assert.equal(w.host.settle().state, 'adopted');
  assert.equal(w.gs.s.coins, w.coins + 103); assert.ok(w.gs.story.ledger[KEY]);
  assert.equal(w.host.settle().state, 'clear', 'idempotente');
  assert.equal(w.gs.s.coins, w.coins + 103);
  run(w.dir, 5); assert.equal(w.gs.s.coins, w.coins + 103);
  assert.equal(Object.keys(w.dir.state.ledger).filter((k) => k === KEY).length, 1);
});

test('C1.5 riconciliazione con ricompensa non persistita', () => {
  const w = world();
  w.st.hooks.beforeSet = (k) => (k === KEYS.slot(w.target) ? 'skip' : undefined); readFails(w.st, w.target);
  run(w.dir, 1); w.st.hooks.beforeSet = undefined; w.st.hooks.get = undefined;
  assert.equal(w.host.settle().state, 'dropped');
  assert.equal(w.saves.pending, null); assert.equal(w.gs.s.coins, w.coins); assert.ok(!w.dir.state.completed.includes('q1'));
  assert.equal(w.saves.quarantineKeys().length, 0, 'la nostra versione più vecchia non va in quarantena');
  run(w.dir, 1); assert.equal(w.gs.s.coins, w.coins + 100);
  run(w.dir, 5); assert.equal(w.gs.s.coins, w.coins + 100);
  assert.equal(reload(w.st, w.registry).gs.s.coins, w.coins + 100);
});

test('C1.6 interruzioni durante la riconciliazione', () => {
  // a) lettura interrotta a metà riconciliazione: resta bloccato, nulla scritto; si conclude al tentativo successivo
  const a = world();
  readFails(a.st, a.target); run(a.dir, 1);
  assert.equal(a.host.settle().state, 'blocked'); assert.equal(a.host.settle().state, 'blocked');
  a.st.hooks.get = undefined; assert.equal(a.host.settle().state, 'adopted'); assert.equal(a.gs.s.coins, a.coins + 100);
  // b) chiusura dopo che il gestore ha stabilito "persistita" ma prima dell'adozione → al riavvio una sola ricompensa
  const b = world();
  readFails(b.st, b.target); run(b.dir, 1); b.st.hooks.get = undefined;
  assert.equal(b.saves.reconcile().state, 'persisted'); assert.ok(b.saves.pending, 'resta in sospeso fino all\'adozione');
  assert.equal(b.gs.save().ok, true, 'l\'autosalvataggio adotta prima di scrivere');
  assert.equal(b.gs.s.coins, b.coins + 100);
  const b2 = world();
  readFails(b2.st, b2.target); run(b2.dir, 1); b2.st.hooks.get = undefined; b2.saves.reconcile();
  const r = reload(b2.st, b2.registry); // chiusura qui
  assert.equal(r.gs.s.coins, b2.coins + 100); run(r.dir, 5); assert.equal(r.gs.s.coins, b2.coins + 100);
  // c) un'altra scrittura ambigua durante l'adozione dell'autosalvataggio: la prima resta adottata, la seconda in sospeso
  const c = world();
  readFails(c.st, c.target); run(c.dir, 1);
  const next = c.target === 'a' ? 'b' : 'a';
  c.st.hooks.get = (k, v) => { if (k === KEYS.slot(next)) throw new Error('x'); return v; };
  const s = c.gs.save(); assert.equal(s.error, 'ambiguous'); assert.equal(c.gs.s.coins, c.coins + 100);
  c.st.hooks.get = undefined; run(c.dir, 5); assert.equal(c.gs.s.coins, c.coins + 100);
  assert.equal(reload(c.st, c.registry).gs.s.coins, c.coins + 100);
});

test('C1.7 impossibilità temporanea di determinare lo stato persistente: tutto bloccato, nessuna scrittura, poi ripresa', () => {
  const w = world();
  readFails(w.st, w.target); run(w.dir, 1);
  const snap = w.st.snapshot(), writes = w.st.writes.length;
  for (let i = 0; i < 5; i++) {
    assert.equal(w.gs.save().error, 'pending');
    run(w.dir, 1);
    assert.equal(w.gs.reset().error, 'pending');
  }
  assert.equal(w.saves.reset({}).error, 'pending'); assert.equal(w.saves.restore('x', {}).error, 'pending');
  assert.equal(w.st.writes.length, writes); assert.deepEqual(w.st.snapshot(), snap);
  assert.match(w.saves.describe({ error: 'pending' }), /Verifica/);
  w.st.hooks.get = undefined;
  assert.equal(w.gs.save().ok, true); assert.equal(w.gs.s.coins, w.coins + 100);
  run(w.dir, 5); assert.equal(w.gs.s.coins, w.coins + 100);
  assert.equal(reload(w.st, w.registry).gs.s.coins, w.coins + 100);
});
