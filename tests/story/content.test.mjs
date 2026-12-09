// Contenuti reali: id identici a oggi, validazione pulita, versioni separate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAIN_QUESTS, SIDE_QUESTS } from '../../game/src/data/quests.js';
import { createStoryRegistry } from '../../game/src/story/index.js';
import { CONTENT_VERSION } from '../../game/src/story/content/manifest.js';
import { STORY_SCHEMA } from '../../game/src/story/core/state.js';
import { LEGACY_STEP_IDS } from '../../game/src/story/content/missions/legacy.js';

const { registry, report } = createStoryRegistry();

test('validazione dei contenuti reali: zero errori', () => assert.deepEqual(report.errors, []));

test('36 principali e 60 secondarie con gli stessi id e lo stesso ordine', () => {
  const ms = registry.missionList();
  assert.deepEqual(ms.filter((m) => m.kind === 'main').map((m) => m.id), MAIN_QUESTS.map((q) => q.id));
  assert.deepEqual(ms.filter((m) => m.kind === 'side').map((m) => m.id), SIDE_QUESTS.map((q) => q.id));
  assert.equal(MAIN_QUESTS.length, 36); assert.equal(SIDE_QUESTS.length, 60);
});

test('12 atti con i nuovi titoli e 600 minuti obiettivo', () => {
  const acts = [...registry.acts.values()];
  assert.equal(acts.length, 12);
  assert.equal(acts[0].title, 'La notte delle ali'); assert.equal(acts[11].title, 'Il patto delle ali');
  assert.equal(acts.reduce((a, x) => a + x.targetMinutes, 0), 600);
});

test('10 personaggi richiesti presenti', () => {
  assert.deepEqual([...registry.characters.keys()], ['arin', 'brace', 'dagna', 'gunnar', 'ilse', 'hakon', 'edric', 'seren', 'morven', 'ytharis']);
});

test('materiale giocabile storico conservato con id stabili (decisione B)', () => {
  const withSteps = [...MAIN_QUESTS, ...SIDE_QUESTS].filter((q) => q.steps).map((q) => q.id);
  assert.deepEqual(Object.keys(LEGACY_STEP_IDS).sort(), withSteps.sort());
  for (const id of withSteps) {
    const m = registry.mission(id);
    assert.equal(m.legacySteps.length, MAIN_QUESTS.concat(SIDE_QUESTS).find((q) => q.id === id).steps.length);
    // F1.5: gli stessi passi girano nel nuovo motore (stessi dati e id); solo il primo è un checkpoint
    assert.deepEqual(m.steps.map(({ checkpoint, ...s }) => s), m.legacySteps, `${id}: passi uguali al materiale storico`);
    assert.deepEqual(m.steps.map((s) => s.checkpoint !== false), m.steps.map((s, i) => i === 0));
  }
  assert.equal(registry.missionList().filter((m) => m.steps.length).length, 9, 'solo le 9 missioni giocabili di oggi');
});

test('ricompense uguali a quelle assegnate oggi da questsys', () => {
  const q = MAIN_QUESTS.find((x) => x.id === 'm2.1'), r = registry.mission('m2.1').onComplete[0].reward;
  assert.deepEqual(r, { xp: q.xp, coins: q.coins, dragonXp: q.dragonXp, label: q.title, materials: { legno: 27, ferro: 16, cristalli: 5 } });
});

test('versione schema e versione contenuti separate', () => {
  assert.equal(typeof STORY_SCHEMA, 'number'); assert.equal(typeof CONTENT_VERSION, 'string');
  assert.equal(registry.contentVersion, CONTENT_VERSION);
});
