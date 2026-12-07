// Atomicità reale (F1.2.1): director + host + gestore dei salvataggi + GameState vero (N6, N7, G8, G11, G12).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mgr, memoryStorage, KEYS, newState } from './helpers.mjs';
import { GameState } from '../../game/src/state.js';
import { createStoryHost } from '../../game/src/storyhost.js';
import { Director } from '../../game/src/story/core/director.js';
import { makeRegistry, basePack, run } from '../story/helpers.mjs';

function world({ quota, pack } = {}) {
  const st = memoryStorage({ quota }), saves = mgr(st), boot = saves.load();
  const events = [], gs = new GameState((ev, d) => events.push(ev), saves, boot);
  gs.save();
  const fails = [], host = createStoryHost({ gs, saves, onFail: (f) => fails.push(f) });
  const registry = makeRegistry(pack || basePack());
  const dir = new Director({ registry, port: host, state: gs.story, now: () => 1 });
  return { st, saves, gs, dir, events, fails, registry };
}
const reload = (st, registry) => {
  const saves = mgr(st), boot = saves.load(), gs = new GameState(() => {}, saves, boot);
  return { gs, dir: new Director({ registry, port: createStoryHost({ gs, saves }), state: gs.story, now: () => 2 }) };
};

test('N6 ricompensa: risorse, ledger e storia nella stessa scrittura; notifiche solo dopo la verifica', () => {
  const { st, gs, dir, events } = world();
  const coins = gs.s.coins;
  dir.start('q1'); run(dir, 5);
  assert.equal(gs.s.coins, coins + 100);
  const p = JSON.parse(JSON.parse(st.get(KEYS.slot(gs.saves.latest))).payload);
  assert.equal(p.game.coins, coins + 100); assert.ok(p.story.completed.includes('q1'));
  assert.ok(p.story.ledger['R|mission:q1#premio']);
  assert.ok(events.includes('save'));
});

test('commit narrativo rifiutato DOPO il calcolo delle ricompense: niente in memoria, niente notifiche, poi una sola ricompensa', () => {
  const pack = basePack(); pack.missions[0].onComplete = [{ id: 'premio', type: 'grant', reward: { coins: 100, xp: 100000 } }];
  const { st, gs, dir, events, fails } = world({ pack });
  dir.start('q1'); run(dir, 4);
  const coins = gs.s.coins, level = gs.s.level, n = events.length;
  st.hooks.beforeSet = () => { const e = new Error('q'); e.name = 'QuotaExceededError'; throw e; };
  run(dir, 3);
  assert.equal(gs.s.coins, coins); assert.equal(gs.s.level, level); assert.equal(events.length, n, 'nessuna notifica di livello');
  assert.equal(dir.state.active.stepId, 'due'); assert.ok(!dir.state.completed.includes('q1'));
  assert.equal(fails.at(-1).error, 'quota');
  st.hooks.beforeSet = undefined; run(dir, 1);
  const after = gs.s.coins; // +100 monete più i premi dei livelli guadagnati con i PE
  assert.ok(after >= coins + 100); assert.ok(gs.s.level > level); assert.ok(events.includes('levelup'));
  run(dir, 5); assert.equal(gs.s.coins, after, 'nessuna seconda ricompensa');
});

test('scrittura riuscita ma rilettura fallita durante una transazione: nessuna adozione, nessuna ricompensa doppia', () => {
  const { st, gs, dir, registry } = world();
  dir.start('q1'); run(dir, 4);
  const coins = gs.s.coins, target = gs.saves.latest === 'a' ? 'b' : 'a';
  st.hooks.get = (k, v) => (k === KEYS.slot(target) ? null : v);
  run(dir, 1);
  assert.equal(gs.s.coins, coins, 'in memoria non adottato');
  st.hooks.get = undefined;
  // caso 1: il gioco si chiude ora → al riavvio il dato scritto è integro: ricompensa presente UNA volta
  const r1 = reload(st, registry);
  assert.equal(r1.gs.s.coins, coins + 100); assert.ok(r1.gs.story.completed.includes('q1'));
  // caso 2: il gioco continua → il director ripete partendo dalla memoria: sempre una sola ricompensa
  run(dir, 1);
  assert.equal(gs.s.coins, coins + 100);
  assert.equal(reload(st, registry).gs.s.coins, coins + 100);
});

test('G8 crash dopo il calcolo e prima della scrittura: al riavvio stato precedente, ricompensa assegnata una volta', () => {
  const { st, gs, dir, registry } = world();
  dir.start('q1'); run(dir, 4); const coins = gs.s.coins;
  st.hooks.beforeSet = () => { throw new Error('crash'); }; // da qui in poi nulla raggiunge l'archivio
  run(dir, 1);
  st.hooks.beforeSet = undefined;
  const r = reload(st, registry); r.dir.resume();
  assert.equal(r.gs.s.coins, coins); assert.equal(r.dir.state.active.stepId, 'due');
  run(r.dir, 5); assert.equal(r.gs.s.coins, coins + 100);
});

test('N7/G12 checkpoint a metà passo, chiusura e riapertura: si riprende dallo stato salvato', () => {
  const { st, dir, registry } = world();
  dir.start('q1'); run(dir, 2); run(dir, 1); dir.checkpoint();
  const r = reload(st, registry); r.dir.resume();
  assert.equal(r.dir.state.active.stepId, 'due'); assert.equal(r.dir.live.stepState.n, 1);
});

test('G11 morte → checkpoint → riavvio: nessun effetto incrementale né ricompensa doppi', () => {
  const pack = basePack(); pack.missions[0].steps[1] = { id: 'due', type: 'test.wait', frames: 5, onFail: 'checkpoint' };
  const { st, gs, dir, registry } = world({ pack });
  dir.start('q1'); run(dir, 2); assert.equal(dir.state.vars.trust, 5);
  run(dir, 2); dir.playerDown();
  const r = reload(st, registry); r.dir.resume(); run(r.dir, 9);
  assert.equal(r.dir.state.vars.trust, 5); assert.ok(r.dir.state.completed.includes('q1'));
  const coins = r.gs.s.coins; run(r.dir, 9); assert.equal(r.gs.s.coins, coins);
  assert.equal(gs.s.coins, newState().coins, 'la sessione precedente non ha ricevuto nulla dopo la morte');
});

test('autosalvataggio fallito ≠ transazione fallita', () => {
  const { st, gs, dir, fails } = world();
  st.hooks.beforeSet = () => { const e = new Error('q'); e.name = 'QuotaExceededError'; throw e; };
  assert.equal(gs.save().kind, 'autosave'); assert.equal(fails.length, 0);
  dir.start('q1'); assert.equal(fails.length, 1); assert.equal(dir.state.active, null, 'avvio non adottato');
});
