// F1.3: moduli puri dei personaggi (registro, presenza, interruttore, autorità, attività, navigazione, interazione).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROSTER, checkRoster, charById, isSpawnable } from '../../game/src/chars/registry.js';
import { presentIds, displayName, PRESENCE } from '../../game/src/chars/presence.js';
import { devCharsEnabled } from '../../game/src/chars/devflag.js';
import { Brain, PRIORITY } from '../../game/src/chars/brain.js';
import { SCHEDULES, SPOTS, resolveSpots, ActivityRunner } from '../../game/src/chars/activities.js';
import { createNav } from '../../game/src/chars/nav.js';
import { classifyGesture, pickAt, interactBlock, TALK } from '../../game/src/chars/interact.js';
import { CHARACTERS } from '../../game/src/story/content/characters.js';

test('registro: 10 personaggi, id unici e stabili, tipi distinti', () => {
  assert.deepEqual(checkRoster(), []);
  assert.deepEqual(ROSTER.map((c) => c.id), CHARACTERS.map((c) => c.id));
  assert.equal(charById('arin').kind, 'protagonist'); assert.equal(charById('brace').kind, 'dragon');
  assert.equal(charById('ytharis').kind, 'creature'); assert.equal(charById('gunnar').kind, 'human');
  assert.deepEqual(ROSTER.filter((c) => isSpawnable(c.id)).map((c) => c.id).sort(), ['dagna', 'gunnar', 'hakon', 'ilse']);
  assert.equal(isSpawnable('arin'), false); assert.equal(isSpawnable('brace'), false); assert.equal(isSpawnable('nessuno'), false);
  assert.ok(checkRoster([...ROSTER, ROSTER[2]]).some((e) => e.includes('duplicato')));
});

test('interruttore: spento di default, mai nelle build reali, acceso solo con ?dev=chars in sviluppo', () => {
  assert.equal(devCharsEnabled(), false);
  assert.equal(devCharsEnabled({ build: 'dev', search: '' }), false);
  assert.equal(devCharsEnabled({ build: 'dev', search: '?dev=chars' }), true);
  assert.equal(devCharsEnabled({ build: 'dev', search: '?dev=1' }), false);
  assert.equal(devCharsEnabled({ build: '0.8.3-f1.3', search: '?dev=chars' }), false);
});

test('presenza: nessuno senza interruttore; i 4 con interruttore; Edric, Morven, Seren, Ytharis mai', () => {
  assert.deepEqual(presentIds(null), []);
  assert.deepEqual(presentIds({ flags: { 'met.gunnar': true }, completed: [] }), []);
  assert.deepEqual(presentIds(null, { dev: true }).sort(), ['dagna', 'gunnar', 'hakon', 'ilse']);
  for (const id of ['edric', 'morven', 'seren', 'ytharis', 'arin', 'brace']) assert.equal(id in PRESENCE, false);
});

test('nomi senza spoiler: vuoti finché manca met.<id>; in prova etichetta esplicita', () => {
  const g = charById('gunnar');
  assert.equal(displayName(g, { flags: {} }), '');
  assert.equal(displayName(g, { flags: { 'met.gunnar': true } }), 'Gunnar');
  assert.equal(displayName(g, null, { dev: true }), '[prova] Gunnar');
});

test('autorità: un solo proprietario, gerarchia scripted > safety > interact > activity > idle', () => {
  const b = new Brain();
  assert.equal(b.owner, 'idle');
  assert.equal(b.claim('activity'), true);
  assert.equal(b.claim('interact'), true); assert.equal(b.owner, 'interact');
  assert.equal(b.claim('safety'), true); assert.equal(b.owner, 'safety');
  assert.equal(b.claim('scripted'), true); assert.equal(b.owner, 'scripted');
  b.release('scripted'); assert.equal(b.owner, 'safety');
  b.release('safety'); assert.equal(b.owner, 'interact');
  b.release('interact'); assert.equal(b.owner, 'activity');
  assert.equal(b.wouldWin('interact'), true); assert.equal(b.wouldWin('activity'), false);
  assert.throws(() => b.claim('volare'));
  assert.ok(PRIORITY.scripted > PRIORITY.safety && PRIORITY.safety > PRIORITY.interact && PRIORITY.interact > PRIORITY.activity);
});

test('autorità: sequenze casuali di richieste/rilasci non producono stati incoerenti', () => {
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const layers = ['scripted', 'safety', 'interact', 'activity'];
  for (let run = 0; run < 200; run++) {
    const b = new Brain(), held = new Set();
    for (let i = 0; i < 50; i++) {
      const l = layers[Math.floor(rnd() * 4)];
      if (rnd() < 0.5) { b.claim(l); held.add(l); } else { b.release(l); held.delete(l); }
      const exp = [...held].sort((x, y) => PRIORITY[y] - PRIORITY[x])[0] || 'idle';
      assert.equal(b.owner, exp);
    }
  }
});

test('attività: sospensione (interazione), annullamento (passo impossibile) e ripresa senza perdere il programma', () => {
  const steps = SCHEDULES.gunnar, r = new ActivityRunner(steps, () => 0);
  r.arrived(); assert.equal(r.phase, 'perform'); assert.equal(r.t, 18);
  r.tick(10); assert.equal(r.phase, 'perform');
  // durante l'interazione il gestore non chiama tick(): il tempo resta fermo
  const frozen = r.t; assert.equal(frozen, 8);
  r.tick(8); assert.equal(r.phase, 'travel'); assert.equal(r.i, 1);
  r.skip(); assert.equal(r.i, 2); assert.equal(r.phase, 'travel');
  for (let k = 0; k < steps.length; k++) r.skip();
  assert.equal(r.waiting, true); r.tick(10); assert.equal(r.waiting, false);
  for (const [id, s] of Object.entries(SCHEDULES)) for (const st of s) {
    assert.ok(SPOTS[st.to], `${id}: spot ${st.to}`); assert.ok(['work', 'idle', 'patrol'].includes(st.act));
    assert.ok(st.dur[0] > 0 && st.dur[1] >= st.dur[0]);
  }
});

// terreno sintetico: piano a 20 m con un lago (h 0) a x > 100 e un muro ripido a z > 150
const flatH = (x, z) => (x > 100 ? 0 : z > 150 ? 20 + (z - 150) * 3 : 20);
const house = { x: 0, z: 0, r: 10 };

test('navigazione: aggira gli edifici, mai acqua, mai dentro gli ostacoli', () => {
  const nav = createNav({ heightAt: flatH, colliders: [house], area: { x: 0, z: 0, r: 400 } });
  assert.equal(nav.walkable(0, 0), false); assert.equal(nav.walkable(150, 0), false); assert.equal(nav.walkable(30, 30), true);
  const a = { x: -30, z: 0 }, b = { x: 30, z: 0 };
  assert.equal(nav.segmentClear(a, b), false);
  const p = nav.plan(a, b);
  assert.ok(p && p.length >= 2);
  let q = a;
  for (const w of p) { assert.ok(nav.segmentClear(q, w), 'ogni tratto è percorribile'); q = w; }
  assert.deepEqual(p.at(-1), b);
});

test('navigazione: percorso impossibile → null (niente garanzia di sblocco)', () => {
  const nav = createNav({ heightAt: flatH, colliders: [house], area: { x: 0, z: 0, r: 400 } });
  assert.equal(nav.plan({ x: 50, z: 0 }, { x: 150, z: 0 }), null);  // destinazione in acqua
  assert.equal(nav.plan({ x: 50, z: 100 }, { x: 50, z: 200 }), null); // pendenza
  // isola circondata d'acqua: nessuna deviazione possibile
  const island = (x, z) => (Math.hypot(x - 200, z) < 15 ? 20 : 0);
  const nav2 = createNav({ heightAt: island, colliders: [], area: null });
  assert.equal(nav2.plan({ x: 200, z: 0 }, { x: 0, z: 0 }), null);
  assert.equal(nav.plan({ x: 0, z: 300 }, { x: 0, z: 0 }), null); // partenza fuori area con muro in mezzo
});

test('navigazione: linea di vista bloccata da edifici e rilievi; punto percorribile più vicino', () => {
  const nav = createNav({ heightAt: flatH, colliders: [house], area: null });
  assert.equal(nav.los({ x: -30, z: 0 }, { x: 30, z: 0 }), false);
  assert.equal(nav.los({ x: -30, z: 20 }, { x: 30, z: 20 }), true);
  const n = nav.nearestWalkable({ x: 0, z: 0 });
  assert.ok(n && nav.walkable(n.x, n.z));
});

test('spot: risolti fuori dagli edifici, con correzione d\'angolo se serve', () => {
  const buildings = { fucina: { x: 0, z: 0, r: 11 }, mercato: { x: 60, z: 0, r: 12 }, stalle: { x: -60, z: 0, r: 15 }, torre: { x: 0, z: 60, r: 8 }, porto: { x: 0, z: -60, r: 14 }, sala: { x: 40, z: 40, r: 18 } };
  const nav = createNav({ heightAt: () => 20, colliders: Object.values(buildings), area: null });
  const { spots, issues } = resolveSpots(buildings, (x, z) => nav.walkable(x, z));
  assert.deepEqual(Object.keys(spots).sort(), Object.keys(SPOTS).sort());
  for (const s of Object.values(spots)) assert.ok(nav.walkable(s.x, s.z) && Number.isFinite(s.faceYaw));
  assert.ok(Array.isArray(issues));
  const r2 = resolveSpots({}, () => true); assert.equal(Object.keys(r2.spots).length, 0); assert.ok(r2.issues.length > 0);
});

test('gesti: solo il tocco breve, fermo e con un dito è intenzionale', () => {
  assert.equal(classifyGesture({ ms: 120, dx: 3, dy: 2 }), 'tap');
  assert.equal(classifyGesture({ ms: 120, dx: 40, dy: 0 }), 'drag');
  assert.equal(classifyGesture({ ms: 600, dx: 1, dy: 1 }), 'long');
  assert.equal(classifyGesture({ ms: 100, dx: 0, dy: 0, pointers: 2 }), 'multi');
  assert.equal(classifyGesture({ ms: 100, dx: 0, dy: 0, busy: true }), 'multi');
  assert.equal(pickAt([{ id: 'a', x: 100, y: 100, onScreen: true }, { id: 'b', x: 130, y: 100, onScreen: true }], 125, 100), 'b');
  assert.equal(pickAt([{ id: 'a', x: 100, y: 100, onScreen: false }], 100, 100), null);
  assert.equal(pickAt([{ id: 'a', x: 100, y: 100, onScreen: true }], 300, 100), null);
});

test('interazione: rifiutata in volo, con menu, durante un\'altra, lontano, senza visuale o se non disponibile', () => {
  const ok = { phase: 'walk', uiOpen: false, paused: false, busyId: null, id: 'gunnar', dist: 4, maxDist: TALK.button, los: true, owner: 'activity', suspended: false };
  assert.equal(interactBlock(ok), null);
  assert.equal(interactBlock({ ...ok, phase: 'fly' }), 'non a piedi');
  assert.equal(interactBlock({ ...ok, phase: 'landing' }), 'non a piedi');
  assert.equal(interactBlock({ ...ok, uiOpen: true }), 'menu aperto');
  assert.equal(interactBlock({ ...ok, paused: true }), 'pausa');
  assert.equal(interactBlock({ ...ok, busyId: 'dagna' }), 'altra interazione in corso');
  assert.equal(interactBlock({ ...ok, dist: 7 }), 'troppo lontano');
  assert.equal(interactBlock({ ...ok, dist: NaN }), 'troppo lontano');
  assert.equal(interactBlock({ ...ok, los: false }), 'non visibile');
  assert.equal(interactBlock({ ...ok, owner: 'safety' }), 'non disponibile');
  assert.equal(interactBlock({ ...ok, owner: 'scripted' }), 'non disponibile');
  assert.equal(interactBlock({ ...ok, suspended: true }), 'personaggio sospeso');
});
