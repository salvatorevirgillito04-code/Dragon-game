// Migrazione v1 → v2 (N1–N3, N5, L1–L4, G6) e sincronizzazione dopo la migrazione (F1.2.2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mgr, withV1, memoryStorage, KEYS, V1_NEW, V1_MID, V1_VET, V1_OLD, payloadOf, newState } from './helpers.mjs';
import { migrateV1, parseV1 } from '../../game/src/save/migrateV1.js';
import { syncLegacyToStory } from '../../game/src/save/sync.js';
import { fnv1a } from '../../game/src/save/envelope.js';

const v1Untouched = (st, raw) => { assert.equal(st.get(KEYS.v1), raw, 'v1 identica'); assert.ok(!st.writes.includes(KEYS.v1) && !st.writes.includes(`-${KEYS.v1}`), 'v1 mai scritta né cancellata'); };

test('N1 prima installazione: partita nuova, nessuna scrittura finché non si salva', () => {
  const st = memoryStorage(), m = mgr(st), b = m.load();
  assert.equal(b.status, 'new'); assert.equal(st.writes.length, 0);
  assert.ok(m.save({ game: b.game, story: b.story }).ok); assert.ok(st.get(KEYS.slot('a')));
});

test('N2 v1 senza m1.1: storia nuova senza Brace, risorse e livelli identici, v1 intatta, archivio creato', () => {
  const st = withV1(V1_MID), b = mgr(st).load(), src = JSON.parse(V1_MID);
  assert.equal(b.status, 'migrated');
  for (const k of ['level', 'xp', 'coins', 'materials', 'completed', 'active', 'city', 'dragon']) assert.deepEqual(b.game[k], src[k], k);
  assert.equal(b.story.flags['legacy.veteran'], undefined);
  assert.deepEqual(b.story.completed, ['s.corsa1']);
  assert.ok(b.story.ledger['R|mission:s.corsa1#ricompensa'], 'ricompensa già assegnata registrata');
  v1Untouched(st, V1_MID);
  const arc = JSON.parse(st.get(KEYS.archive)); assert.equal(arc.raw, V1_MID); assert.equal(arc.checksum, fnv1a(V1_MID));
  assert.deepEqual(payloadOf({ st }, 'a').game, b.game);
});

test('N3 v1 veterana: capacità conservate, completate identiche, ledger precompilato', () => {
  const b = mgr(withV1(V1_VET)).load();
  for (const f of ['legacy.veteran', 'brace.met', 'brace.bonded', 'cap.flight.scripted', 'cap.flight.free']) assert.equal(b.story.flags[f], true, f);
  assert.deepEqual(b.story.completed, JSON.parse(V1_VET).completed);
  assert.equal(Object.keys(b.story.ledger).length, 9);
  assert.deepEqual(b.game.pos, [10, 200, -30]); assert.equal(b.game.dragon.species, 'scagliamare');
});

test('N5 riavvio dopo la migrazione: nessuna seconda migrazione; L4 migrazione ripetibile e deterministica', () => {
  const st = withV1(V1_VET); mgr(st).load();
  const w = st.writes.length, b2 = mgr(st).load();
  assert.equal(b2.status, 'ok'); assert.equal(st.writes.length, w, 'nessuna scrittura al secondo avvio');
  const o = { defaults: newState, contentVersion: '0.1.0' }, v = parseV1(V1_VET).value;
  assert.equal(JSON.stringify(migrateV1(v, o)), JSON.stringify(migrateV1(v, o)));
  const p1 = payloadOf({ st }, 'a'), st2 = withV1(V1_VET); mgr(st2).load();
  assert.equal(JSON.stringify(p1), JSON.stringify(payloadOf({ st: st2 }, 'a')), 'stesso payload su due dispositivi');
});

test('L1 v1 vecchia con campi mancanti; L2 id duplicati e sconosciuti', () => {
  const b = mgr(withV1(V1_OLD)).load();
  assert.equal(b.status, 'migrated');
  assert.deepEqual(b.game.towers, []); assert.ok(b.game.stats); assert.equal(b.game.coins, 300);
  assert.deepEqual(b.story.completed, ['m1.1', 'zz.sconosciuta']);
  assert.deepEqual(b.game.completed, ['m1.1', 'm1.1', 'zz.sconosciuta'], 'lo stato del motore storico non viene toccato');
});

test('L3 v1 illeggibile o con versione sconosciuta: intatta, partita nuova con avviso', () => {
  for (const raw of ['{rotto', JSON.stringify({ ...newState(), v: 7 }), JSON.stringify({ settings: { quality: 'bassa' } })]) {
    const st = withV1(raw), b = mgr(st).load();
    assert.equal(b.status, 'new'); assert.match(b.notes.join(), /illeggibile/);
    v1Untouched(st, raw); assert.equal(st.get(KEYS.archive), null);
  }
});

test('G6 memoria piena durante la migrazione: v1 intatta, gioco in memoria, al riavvio migrazione identica', () => {
  const st = withV1(V1_VET, { quota: V1_VET.length + 100 });
  const b = mgr(st).load();
  assert.equal(b.status, 'migrated'); assert.match(b.notes.join(), /Spazio insufficiente/);
  assert.equal(st.get(KEYS.slot('a')), null); assert.equal(st.get(KEYS.archive), null, 'archivio solo dopo un v2 verificato');
  v1Untouched(st, V1_VET);
  st.hooks.beforeSet = undefined;
  const big = withV1(V1_VET); big.map.set('x', ''); const b2 = mgr(big).load();
  assert.deepEqual(b2.story, b.story); assert.deepEqual(b2.game, b.game);
});

test('migrazione interrotta dopo il v2 e prima dell\'archivio: archivio creato al riavvio', () => {
  const st = withV1(V1_MID, { hooks: { beforeSet: (k) => { if (k === KEYS.archive) throw new Error('crash'); } } });
  try { mgr(st).load(); } catch { /* crash simulato */ }
  assert.equal(st.get(KEYS.archive), null);
  st.hooks.beforeSet = undefined;
  assert.equal(mgr(st).load().status, 'ok');
  assert.equal(JSON.parse(st.get(KEYS.archive)).raw, V1_MID);
});

test('F1.2.2 missioni completate DOPO la migrazione: trasferite al nuovo stato con la ricompensa registrata', () => {
  const st = withV1(V1_MID), m = mgr(st), b = m.load();
  b.game.completed.push('m1.1', 'm1.2'); b.game.coins += 500; // il motore storico completa e paga
  const { story, added } = syncLegacyToStory(b.game, b.story);
  assert.deepEqual(added, ['m1.1', 'm1.2']);
  assert.ok(story.ledger['R|mission:m1.2#ricompensa']);
  assert.equal(story.flags['legacy.veteran'], true, 'm1.1 completata nel motore storico: capacità conservate');
  m.save({ game: b.game, story });
  const again = mgr(st).load();
  assert.deepEqual(again.story.completed, ['s.corsa1', 'm1.1', 'm1.2']); assert.equal(again.game.coins, 777 + 500);
  assert.equal(syncLegacyToStory(again.game, again.story).story, again.story, 'idempotente: nessuna copia se già sincronizzato');
});
