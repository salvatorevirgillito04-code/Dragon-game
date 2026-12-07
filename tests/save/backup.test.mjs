// Nuova partita e ripristino non distruttivi (L10, F1.2.3): due reset, limite delle copie, memoria piena, interruzioni.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mgr, memoryStorage, KEYS, newState } from './helpers.mjs';
import { createStoryState } from '../../game/src/story/core/state.js';

const doc = (coins, name = 'Arin') => ({ game: { ...newState(), coins, name }, story: createStoryState({ contentVersion: '0.1.0' }) });
const fresh = (o) => { const st = memoryStorage(o), m = mgr(st); m.load(); m.save(doc(100)); return { st, m }; };
// crash simulato: dalla n-esima scrittura in poi non arriva più nulla all'archivio
const crashOn = (st, n) => { let i = 0; st.hooks.beforeSet = () => { if (++i >= n) throw new Error('crash'); }; };

test('L10 nuova partita: copia verificata dello stato corrente, poi partita nuova; v1 e archivio intatti', () => {
  const { st, m } = fresh(); st.map.set(KEYS.v1, 'v1'); st.map.set(KEYS.archive, 'arc');
  const r = m.reset(doc(555));
  assert.ok(r.ok); assert.equal(r.game.coins, newState().coins);
  const [b] = m.listBackups(); assert.equal(b.status, 'ok'); assert.equal(b.summary.reason, 'nuova partita');
  assert.equal(JSON.parse(JSON.parse(st.get(b.key)).payload).game.coins, 555, 'la copia contiene lo stato corrente, anche se non ancora salvato');
  assert.equal(st.get(KEYS.v1), 'v1'); assert.equal(st.get(KEYS.archive), 'arc');
  assert.equal(mgr(st).load().game.coins, newState().coins);
});

test('due reset consecutivi: il secondo NON sovrascrive la prima copia; limite raggiunto → reset annullato', () => {
  const { st, m } = fresh();
  assert.ok(m.reset(doc(1)).ok); assert.ok(m.reset(doc(2)).ok); assert.ok(m.reset(doc(3)).ok);
  const coins = m.listBackups().map((b) => JSON.parse(JSON.parse(st.get(b.key)).payload).game.coins);
  assert.deepEqual(coins, [1, 2, 3]);
  const w = st.writes.length, r = m.reset(doc(4));
  assert.equal(r.ok, false); assert.equal(r.error, 'full'); assert.equal(st.writes.length, w, 'nessuna scrittura');
  assert.equal(m.listBackups().length, 3, 'nessuna cancellazione automatica');
});

test('reset con memoria insufficiente: annullato, nulla modificato', () => {
  const { st, m } = fresh();
  const before = JSON.stringify(st.snapshot());
  st.hooks.beforeSet = (k) => { if (k.startsWith(KEYS.backupPrefix)) { const e = new Error('q'); e.name = 'QuotaExceededError'; throw e; } };
  const r = m.reset(doc(9)); assert.equal(r.ok, false); assert.equal(r.error, 'backup');
  assert.equal(JSON.stringify(st.snapshot()), before);
});

test('copia non verificabile (rilettura diversa): reset annullato e copia difettosa rimossa', () => {
  const { st, m } = fresh();
  st.hooks.get = (k, v) => (k.startsWith(KEYS.backupPrefix) ? 'x' : v);
  assert.equal(m.reset(doc(9)).error, 'backup'); st.hooks.get = undefined;
  assert.equal(m.listBackups().length, 0); assert.equal(mgr(st).load().game.coins, 100);
});

test('interruzione durante il reset: prima della copia, dopo la copia', () => {
  let { st, m } = fresh(); crashOn(st, 1);
  assert.equal(m.reset(doc(9)).ok, false); st.hooks.beforeSet = undefined;
  assert.equal(mgr(st).load().game.coins, 100); assert.equal(mgr(st).listBackups().length, 0);
  ({ st, m } = fresh()); crashOn(st, 2); // la copia riesce, la partita nuova no
  const r = m.reset(doc(9)); assert.equal(r.ok, false); assert.ok(r.backupKey); st.hooks.beforeSet = undefined;
  const b = mgr(st).load(); assert.equal(b.game.coins, 100, 'la partita attuale resta'); assert.equal(mgr(st).listBackups().length, 1);
});

test('ripristino e successivo riavvio; lo stato corrente viene conservato prima di essere sostituito', () => {
  const { st, m } = fresh(); m.reset(doc(321)); m.save(doc(50, 'Nuovo'));
  const key = m.listBackups()[0].key;
  const r = m.restore(key, doc(50, 'Nuovo'));
  assert.ok(r.ok); assert.equal(r.game.coins, 321); assert.equal(r.moved, false);
  const bs = m.listBackups(); assert.equal(bs.length, 2);
  assert.ok(bs.some((b) => b.summary.reason === 'prima del ripristino' && b.summary.name === 'Nuovo'));
  assert.equal(mgr(st).load().game.coins, 321, 'dopo il riavvio');
});

test('ripristino con copie al limite: la copia ripristinata viene spostata, mai persa', () => {
  const { st, m } = fresh(); m.reset(doc(1)); m.reset(doc(2)); m.reset(doc(3));
  const key = m.listBackups()[0].key;
  const r = m.restore(key, doc(77)); assert.ok(r.ok); assert.equal(r.moved, true);
  assert.equal(m.listBackups().length, 3); assert.equal(st.get(key), null);
  assert.equal(mgr(st).load().game.coins, 1, 'il contenuto spostato è nei salvataggi principali');
});

test('interruzione durante il ripristino: prima della copia, tra copia e scrittura', () => {
  let { st, m } = fresh(); m.reset(doc(5)); m.save(doc(60));
  let key = m.listBackups()[0].key; crashOn(st, 1);
  assert.equal(m.restore(key, doc(60)).ok, false); st.hooks.beforeSet = undefined;
  assert.equal(mgr(st).load().game.coins, 60); assert.equal(mgr(st).listBackups().length, 1);
  ({ st, m } = fresh()); m.reset(doc(5)); m.save(doc(60)); key = m.listBackups()[0].key; crashOn(st, 2);
  const r = m.restore(key, doc(60)); assert.equal(r.ok, false); st.hooks.beforeSet = undefined;
  assert.equal(mgr(st).load().game.coins, 60, 'stato attuale invariato'); assert.equal(mgr(st).listBackups().length, 2, 'entrambe le copie conservate');
});

test('ripristino di una copia danneggiata: rifiutato senza modifiche; eliminazioni solo esplicite e solo sulle copie', () => {
  const { st, m } = fresh(); m.reset(doc(5));
  const key = m.listBackups()[0].key; st.map.set(key, 'rotto');
  const w = st.writes.length; assert.equal(m.restore(key, doc(1)).error, 'damaged'); assert.equal(st.writes.length, w);
  assert.throws(() => m.deleteBackup(KEYS.v1), /non consentita/);
  m.deleteBackup(key); assert.equal(m.listBackups().length, 0);
});
