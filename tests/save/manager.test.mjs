// Slot A/B, rilettura, quarantena, conflitti, formati futuri, recupero (N4, L5–L9, G1–G4, G7, G9, G10, F1.2.6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mgr, withV1, memoryStorage, KEYS, V1_VET, newState } from './helpers.mjs';
import { createStoryState } from '../../game/src/story/core/state.js';
import { encode } from '../../game/src/save/envelope.js';

const doc = (coins) => ({ game: { ...newState(), coins }, story: createStoryState({ contentVersion: '0.1.0' }) });
const seeded = (n = 2) => { const st = memoryStorage(), m = mgr(st); m.load(); for (let i = 1; i <= n; i++) m.save(doc(i * 100)); return { st, m }; };
const qkeys = (st) => st.keys().filter((k) => k.startsWith(KEYS.quarantinePrefix));

test('N4 salvataggi alternati A/B, seq crescente, vince il più recente', () => {
  const { st, m } = seeded(5);
  assert.deepEqual(st.writes, ['vaelmar-save-v2.a', 'vaelmar-save-v2.b', 'vaelmar-save-v2.a', 'vaelmar-save-v2.b', 'vaelmar-save-v2.a']);
  assert.equal(m.seq, 5);
  const b = mgr(st).load(); assert.equal(b.game.coins, 500);
});

test('G1/G2 scrittura troncata o bit alterato: si carica l\'altro slot; il danneggiato va in quarantena prima del riuso', () => {
  for (const damage of [(s) => s.slice(0, s.length / 2), (s) => { const t = s.replace('\\"coins\\":400', '\\"coins\\":401'); assert.notEqual(t, s); return t; }]) {
    const { st } = seeded(4); // a=300, b=400 (ultimo)
    st.map.set(KEYS.slot('b'), damage(st.get(KEYS.slot('b'))));
    const raw = st.get(KEYS.slot('b')), m = mgr(st), b = m.load();
    assert.equal(b.status, 'ok'); assert.equal(b.game.coins, 300); assert.match(b.notes.join(), /danneggiato/);
    assert.ok(m.save(doc(999)).ok);
    assert.equal(qkeys(st).length, 1); assert.equal(st.get(qkeys(st)[0]), raw, 'copia esatta del danneggiato');
    assert.equal(mgr(st).load().game.coins, 999);
  }
});

test('G9 quarantena impossibile: lo slot danneggiato NON viene sovrascritto e il salvataggio non avviene', () => {
  const { st } = seeded(2);
  st.map.set(KEYS.slot('a'), 'rotto');
  const m = mgr(st, { maxQuarantine: 0 }); m.load();
  const r = m.save(doc(5));
  assert.equal(r.ok, false); assert.equal(r.error, 'blocked'); assert.equal(st.get(KEYS.slot('a')), 'rotto');
  assert.equal(m.status, 'unsaved');
});

test('G3 entrambi gli slot danneggiati: il giocatore sceglie PRIMA di ripristinare dati più vecchi', () => {
  const st = withV1(V1_VET); mgr(st).load(); const m0 = mgr(st); m0.load(); m0.save(doc(1));
  st.map.set(KEYS.slot('a'), 'x'); st.map.set(KEYS.slot('b'), '{"format":"vaelmar-save"');
  const w = st.writes.length, m = mgr(st), b = m.load();
  assert.equal(b.status, 'needsChoice'); assert.equal(st.writes.length, w, 'nessuna scrittura prima della scelta');
  assert.deepEqual(b.options.map((o) => o.id), ['v1', 'new', 'cancel'], 'archivio identico alla v1: non proposto due volte');
  const r = m.resolve('v1');
  assert.equal(r.status, 'migrated'); assert.equal(r.game.coins, 1923);
  assert.equal(qkeys(st).length, 1, 'il primo slot riusato è stato messo in quarantena');
});

test('recupero annullato dal giocatore: nessun dato modificato, gioco solo in memoria', () => {
  const st = memoryStorage(); st.map.set(KEYS.slot('a'), 'x'); st.map.set(KEYS.slot('b'), 'y');
  const before = JSON.stringify(st.snapshot()), m = mgr(st);
  assert.equal(m.load().status, 'needsChoice');
  assert.equal(m.resolve('cancel').status, 'memory');
  assert.equal(m.save(doc(1)).error, 'memory');
  assert.equal(JSON.stringify(st.snapshot()), before);
});

test('G4 slot danneggiati e nessuna v1: archivio o nuova partita, nulla cancellato', () => {
  const st = memoryStorage(); st.map.set(KEYS.slot('a'), 'x');
  const m = mgr(st), b = m.load();
  assert.deepEqual(b.options.map((o) => o.id), ['new', 'cancel']);
  const r = m.resolve('new'); assert.equal(r.status, 'new');
  assert.equal(st.get(qkeys(st)[0]), 'x');
});

test('v2 sparito ma archivio presente: scelta del giocatore, non migrazione silenziosa di dati vecchi', () => {
  const st = withV1(V1_VET); mgr(st).load();
  st.map.delete(KEYS.slot('a'));
  assert.equal(mgr(st).load().status, 'needsChoice');
});

test('L6 salvataggio di una versione futura: incompatibile (non assente), sola lettura, zero scritture', () => {
  const { st } = seeded(2);
  const fut = JSON.parse(st.get(KEYS.slot('b'))); fut.fmt = 3; st.map.set(KEYS.slot('b'), JSON.stringify(fut));
  const w = st.writes.length, m = mgr(st), b = m.load();
  assert.equal(b.status, 'incompatible'); assert.equal(b.game.coins, 100, 'si mostra il dato compatibile, ma non si scrive');
  assert.equal(m.save(doc(9)).error, 'readonly'); assert.equal(m.reset(doc(9)).error, 'readonly');
  assert.equal(st.writes.length, w);
  const st2 = memoryStorage(); st2.map.set(KEYS.slot('a'), encode({ seq: 1, savedAt: 1, app: 'x', schemas: { game: 9, story: 1 } }, '{}'));
  assert.equal(mgr(st2).load().status, 'incompatible');
});

test('L7 conflitto: stesso seq e contenuti diversi → scelta deterministica, il perdente va in quarantena prima del riuso', () => {
  const { st } = seeded(1);
  const a = JSON.parse(st.get(KEYS.slot('a')));
  st.map.set(KEYS.slot('b'), encode({ ...a.meta, savedAt: a.meta.savedAt + 5 }, JSON.stringify(doc(42))));
  const m = mgr(st), b = m.load();
  assert.equal(b.game.coins, 42); assert.match(b.notes.join(), /stesso numero/);
  m.save(doc(1));
  assert.equal(qkeys(st).length, 1); assert.equal(JSON.parse(JSON.parse(st.get(qkeys(st)[0])).payload).game.coins, 100);
});

test('G10 scrittura riuscita ma rilettura diversa: fallita, nessun avanzamento; G7 crash prima della rilettura', () => {
  const { st, m } = seeded(1);
  st.hooks.get = (k, v) => (k === KEYS.slot('b') ? 'altro' : v);
  const r = m.save(doc(7)); assert.equal(r.ok, false); assert.equal(r.error, 'ambiguous'); assert.equal(m.seq, 1);
  st.hooks.get = undefined;
  assert.equal(mgr(st).load().game.coins, 7, 'G7: il dato era comunque integro e viene caricato');
  st.hooks.get = (k, v) => (k === KEYS.slot('a') ? null : v);
  const m2 = mgr(st); m2.load(); const r2 = m2.save(doc(8)); assert.equal(r2.ok, false);
  st.hooks.get = undefined; assert.ok(m2.save(doc(9)).ok, 'lo slot ambiguo è nostro: si riprova senza quarantena');
  assert.equal(qkeys(st).length, 0);
});

test('G5 memoria piena in autosalvataggio: errore segnalato, nessuna perdita, il tentativo successivo riesce', () => {
  const { st, m } = seeded(1);
  st.hooks.beforeSet = () => { const e = new Error('q'); e.name = 'QuotaExceededError'; throw e; };
  const r = m.save(doc(5)); assert.equal(r.error, 'quota'); assert.equal(m.status, 'unsaved'); assert.equal(r.kind, 'autosave');
  st.hooks.beforeSet = undefined;
  assert.ok(m.save(doc(6)).ok); assert.equal(m.status, 'ok'); assert.equal(mgr(st).load().game.coins, 6);
});

test('L8 archivio non disponibile: modalità memoria', () => {
  const m = mgr(null); assert.equal(m.load().status, 'memory'); assert.equal(m.save(doc(1)).error, 'memory');
});

test('L5 contenuti di un\'altra versione: caricati senza perdite; L9 ledger molto grande', () => {
  const { st, m } = seeded(1);
  const d = doc(1); d.story.contentVersion = '9.9.9';
  for (let i = 0; i < 10000; i++) d.story.ledger[`R|mission:x${i}#ricompensa`] = { t: i, run: 1 };
  const r = m.save(d); assert.ok(r.ok); assert.ok(r.timing.bytes > 300000);
  const b = mgr(st).load(); assert.equal(b.story.contentVersion, '9.9.9'); assert.equal(Object.keys(b.story.ledger).length, 10000);
});

test('stato di gioco con campi di tipo errato: trattato come danneggiato', () => {
  const st = memoryStorage(), bad = doc(1); bad.game.level = 'dieci';
  st.map.set(KEYS.slot('a'), encode({ seq: 1, savedAt: 1, app: 'x', schemas: { game: 2, story: 1 } }, JSON.stringify(bad)));
  const b = mgr(st).load(); assert.equal(b.status, 'needsChoice'); assert.match(b.notes.join(), /level/);
});
