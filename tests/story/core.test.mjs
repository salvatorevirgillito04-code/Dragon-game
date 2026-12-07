// Condizioni, effetti, transazioni, stato, capacità, transizioni.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCondition, evalCondition } from '../../game/src/story/core/conditions.js';
import { applyEffect, checkEffect, effectClass } from '../../game/src/story/core/effects.js';
import { transact } from '../../game/src/story/core/tx.js';
import { createStoryState, serializeStory, deserializeStory, migrateStoryState, STORY_SCHEMA } from '../../game/src/story/core/state.js';
import { capabilities } from '../../game/src/story/core/capabilities.js';
import { MISSION_TRANSITIONS, STEP_TRANSITIONS, assertTransition } from '../../game/src/story/core/transitions.js';
import { OpTracker } from '../../game/src/story/core/ops.js';

const st = (o = {}) => ({ ...createStoryState(), ...o });

test('condizioni: valutazione', () => {
  const s = st({ flags: { a: true, z: false }, completed: ['m1.1'], vars: { trust: 30 } });
  assert.equal(evalCondition(null, s), true);
  assert.equal(evalCondition({ flag: 'a' }, s), true);
  assert.equal(evalCondition({ flag: 'z' }, s), false);
  assert.equal(evalCondition({ not: { flag: 'b' } }, s), true);
  assert.equal(evalCondition({ completed: 'm1.1' }, s), true);
  assert.equal(evalCondition({ var: { name: 'trust', gte: 30, lte: 40 } }, s), true);
  assert.equal(evalCondition({ var: { name: 'altro', eq: 0 } }, s), true);
  assert.equal(evalCondition({ all: [{ flag: 'a' }, { completed: 'm1.2' }] }, s), false);
  assert.equal(evalCondition({ any: [{ flag: 'b' }, { completed: 'm1.1' }] }, s), true);
});

test('condizioni: strutture non valide rilevate', () => {
  for (const bad of [[], 'x', { flag: 'a', completed: 'b' }, { boh: 1 }, { all: [] }, { any: 'x' }, { not: null },
    { var: { name: 'trust' } }, { var: { name: 'trust', gt: 3 } }, { var: { name: 'trust', gte: '3' } }, { flag: 'id con spazi' }, { all: [{ flag: 'a' }, null] }])
    assert.ok(checkCondition(bad).length > 0, JSON.stringify(bad));
  assert.deepEqual(checkCondition({ all: [{ flag: 'a' }, { not: { var: { name: 'trust', gte: 1 } } }] }), []);
});

test('effetti: classi e controlli', () => {
  assert.equal(effectClass({ type: 'setFlag' }), 'state');
  assert.equal(effectClass({ type: 'addVar' }), 'incremental');
  assert.equal(effectClass({ type: 'grant' }), 'reward');
  assert.ok(checkEffect({ type: 'setFlag', flag: 'a' }).length > 0, 'senza id');
  assert.ok(checkEffect({ id: 'x', type: 'boh' }).length > 0);
  assert.ok(checkEffect({ id: 'x', type: 'addVar', name: 'trust' }).length > 0);
});

test('ricompense e incrementi: una sola volta grazie al ledger; stato senza ledger', () => {
  let s = createStoryState();
  const eff = [{ id: 'f', type: 'setFlag', flag: 'a' }, { id: 'p', type: 'grant', reward: { coins: 5 } }, { id: 't', type: 'addVar', name: 'trust', delta: 5 }];
  const once = () => transact(s, (d, tx) => eff.forEach((e) => applyEffect(d, e, 'mission:x', tx)));
  const r1 = once(); s = r1.state;
  const r2 = once(); s = r2.state;
  assert.equal(r1.outbox.length, 1); assert.equal(r2.outbox.length, 0);
  assert.equal(s.vars.trust, 5); assert.equal(s.flags.a, true);
  assert.ok(Object.keys(s.ledger).every((k) => !k.includes('#f')), 'gli effetti di stato non usano il ledger');
});

test('clearFlag lascia traccia (false) e i limiti delle variabili sono rispettati', () => {
  const vars = new Map([['trust', { min: 0, max: 100 }]]);
  const { state } = transact(createStoryState(), (d, tx) => {
    applyEffect(d, { id: 'a', type: 'setFlag', flag: 'x' }, 's', tx, vars);
    applyEffect(d, { id: 'b', type: 'clearFlag', flag: 'x' }, 's', tx, vars);
    applyEffect(d, { id: 'c', type: 'addVar', name: 'trust', delta: 500 }, 's', tx, vars);
  });
  assert.equal(state.flags.x, false); assert.equal(state.vars.trust, 100);
});

test('transazione: un errore a metà non lascia modifiche (atomicità)', () => {
  const s = createStoryState();
  assert.throws(() => transact(s, (d, tx) => { applyEffect(d, { id: 'p', type: 'grant', reward: {} }, 'x', tx); d.flags.a = true; throw new Error('boom'); }));
  assert.deepEqual(s.ledger, {}); assert.deepEqual(s.flags, {});
});

test('stato: serializza/deserializza identico', () => {
  const s = createStoryState({ contentVersion: '0.1.0' });
  s.flags.a = true; s.completed.push('m1.1'); s.ledger['R|x#y'] = { t: 1, run: 1 };
  s.active = { missionId: 'm1.2', stepId: 'fiume', stepState: { n: 2 }, checkpoint: { stepId: 'fiume', stepState: {} } };
  assert.deepEqual(deserializeStory(serializeStory(s)), s);
});

test('stato: migrazioni di schema a catena, schema futuro rifiutato, forma non valida rifiutata', () => {
  const migs = [{ from: 1, to: 2, migrate: (s) => ({ ...s, nuovo: 1 }) }, { from: 2, to: 3, migrate: (s) => ({ ...s, nuovo: s.nuovo + 1 }) }];
  const m = migrateStoryState(createStoryState(), migs, 3);
  assert.equal(m.schema, 3); assert.equal(m.nuovo, 2);
  assert.throws(() => migrateStoryState({ ...createStoryState(), schema: STORY_SCHEMA + 1 }), /più recente/);
  assert.throws(() => migrateStoryState(createStoryState(), [], 2), /Manca la migrazione/);
  assert.throws(() => deserializeStory(JSON.stringify({ ...createStoryState(), flags: [] })), /non valido/);
});

test('capacità: nuovo giocatore senza Brace, veterano con tutto, volo guidato solo nei passi che lo consentono', () => {
  assert.deepEqual(capabilities({}), { veteran: false, braceVisible: false, hasBrace: false, freeFlight: false, canFly: false });
  const v = capabilities({ 'legacy.veteran': true });
  assert.ok(v.hasBrace && v.freeFlight && v.canFly && v.braceVisible);
  const f = { 'brace.met': true, 'brace.bonded': true, 'cap.flight.scripted': true };
  assert.equal(capabilities(f).canFly, false);
  assert.equal(capabilities(f, { stepAllowsFlight: true }).canFly, true);
  assert.equal(capabilities({ 'cap.flight.free': true }).canFly, false, 'senza Brace non si vola');
});

test('transizioni consentite e vietate', () => {
  assertTransition(MISSION_TRANSITIONS, 'available', 'active');
  assertTransition(MISSION_TRANSITIONS, 'active', 'completed');
  for (const [a, b] of [['locked', 'active'], ['completed', 'active'], ['completed', 'available'], ['available', 'completed']])
    assert.throws(() => assertTransition(MISSION_TRANSITIONS, a, b), /non consentita/);
  assert.throws(() => assertTransition(STEP_TRANSITIONS, 'done', 'run'));
});

test('operazioni asincrone: identità e annullamento', () => {
  const t = new OpTracker();
  const a = t.begin('dialogue', {}), b = t.begin('cutscene', {});
  assert.notEqual(a.id, b.id); assert.ok(t.isCurrent(a));
  t.bump();
  assert.ok(!t.isCurrent(a) && a.signal.aborted && b.signal.aborted);
});
