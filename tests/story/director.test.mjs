// Ciclo di vita, atomicità, ricompense non duplicate, checkpoint, morte, operazioni asincrone obsolete.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDirector, run, basePack } from './helpers.mjs';
import { serializeStory, deserializeStory, createStoryState } from '../../game/src/story/core/state.js';
import { repairStory } from '../../game/src/story/core/repair.js';
import { Director } from '../../game/src/story/core/director.js';

test('missione completa: passi in ordine per id, effetti, ricompensa una sola volta, sblocco della successiva', () => {
  const { dir, port } = makeDirector();
  assert.equal(dir.status('q2'), 'locked');
  assert.ok(dir.start('q1'));
  assert.equal(dir.state.active.stepId, 'uno');
  assert.equal(dir.state.flags['f.a'], true);
  run(dir, 2);
  assert.equal(dir.state.active.stepId, 'due');
  assert.equal(dir.state.vars.trust, 5);
  run(dir, 3);
  assert.equal(dir.state.active, null);
  assert.deepEqual(dir.state.completed, ['q1']);
  assert.equal(dir.status('q2'), 'available');
  assert.deepEqual(port.granted.map((g) => g.reward), [{ coins: 100 }]);
  run(dir, 10); // nessuna missione attiva: nulla accade
  assert.equal(port.granted.length, 1);
});

test('transizioni vietate: completata non si riavvia, bloccata non si avvia', () => {
  const { dir } = makeDirector();
  assert.throws(() => dir.start('q2'), /locked → active/);
  dir.start('q1'); run(dir, 5);
  assert.throws(() => dir.start('q1'), /completed → active/);
});

test('commit rifiutato: stato invariato, ricompensa non assegnata, il passo riprova', () => {
  let refuse = false;
  const { dir, port } = makeDirector({ reject: () => refuse });
  dir.start('q1'); run(dir, 2);
  const before = serializeStory(dir.state);
  refuse = true; run(dir, 3);
  assert.equal(serializeStory(dir.state), before, 'stato invariato');
  assert.equal(port.granted.length, 0);
  refuse = false; run(dir, 1);
  assert.deepEqual(dir.state.completed, ['q1']);
  assert.equal(port.granted.length, 1);
});

test('ledger, avanzamento e outbox nello stesso commit (atomicità)', () => {
  const { dir, port } = makeDirector();
  dir.start('q1'); run(dir, 5);
  const last = port.commits.at(-1);
  assert.match(last.reason, /^complete:q1/);
  assert.ok(last.story.completed.includes('q1'));
  assert.equal(last.outbox.length, 1);
  assert.ok(last.story.ledger[last.outbox[0].key], 'la chiave della ricompensa è nel ledger dello stesso stato');
});

test('interruzione e riavvio: si riprende dal passo salvato (id) con il suo stato', () => {
  const { dir } = makeDirector();
  dir.start('q1'); run(dir, 2); run(dir, 1);
  dir.checkpoint();
  const saved = serializeStory(dir.state);
  const again = makeDirector({ state: deserializeStory(saved) }).dir;
  again.resume();
  assert.equal(again.state.active.stepId, 'due');
  assert.equal(again.live.stepState.n, 1);
  run(again, 2);
  assert.deepEqual(again.state.completed, ['q1']);
});

test('morte: politica retryStep azzera il passo; checkpoint riporta al checkpoint; none ignora', () => {
  const pack = basePack();
  pack.missions[0].steps[1] = { id: 'due', type: 'test.wait', frames: 5, onFail: 'checkpoint' };
  const { dir } = makeDirector({ pack });
  dir.start('q1'); run(dir, 2); run(dir, 2);
  dir.checkpoint(); run(dir, 1);
  assert.equal(dir.live.stepState.n, 3);
  dir.playerDown();
  assert.equal(dir.state.active.stepId, 'due');
  assert.equal(dir.live.stepState.n, 2, 'tornato al checkpoint');

  const p2 = basePack(); p2.missions[0].steps[0] = { ...p2.missions[0].steps[0], frames: 5 };
  const d2 = makeDirector({ pack: p2 }).dir;
  d2.start('q1'); run(d2, 3); d2.playerDown();
  assert.equal(d2.live.stepState.n, 0, 'passo ripetuto da capo');

  const p3 = basePack(); p3.missions[0].steps[0] = { ...p3.missions[0].steps[0], frames: 5, onFail: 'none' };
  const d3 = makeDirector({ pack: p3 }).dir;
  d3.start('q1'); run(d3, 3);
  assert.equal(d3.playerDown(), false); assert.equal(d3.live.stepState.n, 3);
});

test('fallimento dell\'obiettivo segnalato dal passo', () => {
  const p = basePack(); p.missions[0].steps[0] = { id: 'uno', type: 'test.wait', frames: 9, failAt: 2 };
  const { dir, port } = makeDirector({ pack: p });
  dir.start('q1'); run(dir, 2);
  assert.ok(port.commits.some((c) => /^fail:q1\/uno/.test(c.reason)));
  assert.equal(dir.live.stepState.n, 0);
});

test('effetti incrementali di un passo non si duplicano se il passo viene ripetuto dopo un fallimento', () => {
  const { dir } = makeDirector();
  dir.start('q1'); run(dir, 2); // 'uno' completato: trust +5
  assert.equal(dir.state.vars.trust, 5);
  dir.abandon(); dir.start('q1'); run(dir, 2); // stesso passo rigiocato
  assert.equal(dir.state.vars.trust, 5);
});

test('operazione asincrona obsoleta: ignorata dopo abbandono o cambio di passo', async () => {
  const { dir, port } = makeDirector();
  dir.start('q1');
  let release; const gate = new Promise((r) => { release = r; });
  let aborted = false;
  const p = dir.runOp('dialogue', (signal) => { signal.addEventListener('abort', () => { aborted = true; }); return gate; },
    (d) => { d.flags['f.c'] = true; });
  dir.abandon();
  release({ scelta: 'x' });
  const r = await p;
  assert.equal(r.status, 'stale'); assert.ok(aborted, 'l\'operazione ha ricevuto l\'annullamento');
  assert.equal(dir.state.flags['f.c'], undefined);
  assert.ok(!port.commits.some((c) => /^dialogue:/.test(c.reason)));

  dir.start('q1');
  let rel2; const g2 = new Promise((r) => { rel2 = r; });
  const p2 = dir.runOp('cutscene', () => g2, (d) => { d.flags['f.c'] = true; });
  run(dir, 2); // il passo cambia da 'uno' a 'due'
  rel2(); assert.equal((await p2).status, 'stale');
  assert.equal(dir.state.flags['f.c'], undefined);

  const p3 = dir.runOp('dialogue', async () => 'ok', (d) => { d.flags['f.c'] = true; });
  assert.equal((await p3).status, 'ok'); assert.equal(dir.state.flags['f.c'], true);
});

test('cambio di missione mentre un\'altra è attiva: la precedente torna disponibile, il plugin giusto riceve exit', () => {
  const exits = [];
  const pack = basePack();
  pack.missions.push({ id: 'q9', kind: 'side', act: 1, requires: null, steps: [{ id: 'a', type: 'test.wait', frames: 1 }], onComplete: [] });
  const { dir, registry } = makeDirector({ pack });
  const orig = registry.stepTypes.get('test.wait');
  registry.stepTypes.set('test.wait', { ...orig, exit: (ctx) => exits.push(`${ctx.mission.id}/${ctx.step.id}`) });
  dir.start('q1'); dir.start('q9');
  assert.deepEqual(exits, ['q1/uno']);
  assert.equal(dir.status('q1'), 'available'); assert.equal(dir.status('q9'), 'active');
});

test('riparazione: ricostruisce i flag anche con ledger pieno, senza ricompense né sovrascritture', () => {
  const { dir, registry } = makeDirector();
  dir.start('q1'); run(dir, 5);
  const broken = structuredClone(dir.state);
  delete broken.flags['f.a']; delete broken.flags['f.b'];
  broken.vars.trust = 42; // valore cambiato dal giocatore: non va toccato
  broken.completed.push('q1', 'futura');
  const { state, notes } = repairStory(broken, registry);
  assert.equal(state.flags['f.a'], true); assert.equal(state.flags['f.b'], true);
  assert.equal(state.vars.trust, 42);
  assert.deepEqual(state.completed, ['q1', 'futura'], 'duplicato rimosso, id sconosciuto conservato');
  assert.deepEqual(state.ledger, broken.ledger, 'ledger intatto');
  assert.ok(notes.length >= 3);
  // un nuovo director sullo stato riparato non assegna di nuovo la ricompensa
  const d2 = new Director({ registry, port: dir.port, state, now: () => 2 });
  const granted = dir.port.granted.length;
  d2.resume(); run(d2, 5);
  assert.equal(dir.port.granted.length, granted);
});

test('riparazione: flag spento da clearFlag non viene ripristinato', () => {
  const pack = basePack();
  pack.missions[1].onComplete = [{ id: 'spegni', type: 'clearFlag', flag: 'f.b' }];
  const { dir, registry } = makeDirector({ pack });
  dir.start('q1'); run(dir, 5); dir.start('q2'); run(dir, 1);
  assert.equal(dir.state.flags['f.b'], false);
  assert.equal(repairStory(dir.state, registry).state.flags['f.b'], false);
});

test('riparazione: missione attiva incoerente o passo rimosso dai contenuti', () => {
  const { dir, registry } = makeDirector();
  const mk = (active, extra = {}) => repairStory({ ...dir.state, ...extra, active }, registry).state.active;
  assert.equal(mk({ missionId: 'sparita', stepId: 'x', stepState: {}, checkpoint: null }), null);
  assert.equal(mk({ missionId: 'q2', stepId: 'solo', stepState: {}, checkpoint: null }), null, 'bloccata');
  assert.equal(mk({ missionId: 'q1', stepId: 'uno', stepState: {}, checkpoint: null }, { completed: ['q1'] }), null, 'già completata');
  const a = mk({ missionId: 'q1', stepId: 'rimosso', stepState: { n: 9 }, checkpoint: { stepId: 'due', stepState: {} } });
  assert.equal(a.stepId, 'due'); assert.deepEqual(a.stepState, {});
  assert.equal(mk({ missionId: 'q1', stepId: 'rimosso', stepState: {}, checkpoint: null }).stepId, 'uno');
});

test('lo stato salvato usa id e mai indici', () => {
  const { dir } = makeDirector();
  dir.start('q1'); run(dir, 2);
  const a = dir.state.active;
  assert.equal(typeof a.stepId, 'string'); assert.equal(typeof a.checkpoint.stepId, 'string');
  assert.ok(!('stepIdx' in a) && !('stepIndex' in a));
  assert.ok(Object.keys(dir.state.ledger).every((k) => /#[a-z]/i.test(k)));
});

test('F1.5 dialogo saltato o interrotto dalla morte: nessun effetto, nessuna transazione, il passo continua', async () => {
  const { dir, port } = makeDirector();
  dir.start('q1');
  // saltato: il dialogo si chiude senza scelte → il risultato dice "saltato" e l'applicazione non cambia nulla
  const before = JSON.stringify(dir.state), n = port.commits.length;
  const r1 = await dir.runOp('dialogue', async () => ({ skipped: true }), (d, tx, res) => { if (!res.skipped) d.flags['f.c'] = true; });
  assert.equal(r1.status, 'ok'); assert.equal(dir.state.flags['f.c'], undefined);
  assert.equal(JSON.stringify({ ...dir.state, rev: 0 }), JSON.stringify({ ...JSON.parse(before), rev: 0 }));
  assert.equal(port.commits.length, n + 1, 'una transazione senza effetti (nessuna ricompensa)'); assert.deepEqual(port.commits.at(-1).outbox, []);
  // morte durante il dialogo: il passo riparte e il risultato arrivato dopo è scartato
  let release; const gate = new Promise((r) => { release = r; });
  const p = dir.runOp('dialogue', () => gate, (d) => { d.flags['f.c'] = true; });
  assert.ok(dir.playerDown());
  release({ scelta: 'x' });
  assert.equal((await p).status, 'stale'); assert.equal(dir.state.flags['f.c'], undefined);
  run(dir, 5); assert.ok(dir.state.completed.includes('q1'), 'il passo prosegue normalmente');
});

test('F1.5 DT-6: adozione di uno stato di un\'altra transazione → eventi ricavati dalla differenza', () => {
  const { dir } = makeDirector();
  const seen = []; for (const ev of ['stepDone', 'missionComplete', 'missionStart', 'missionAbandon']) dir.bus.on(ev, (e) => seen.push([ev, e.missionId, !!e.adopted]));
  dir.start('q1'); seen.length = 0;
  const other = structuredClone(dir.state); other.completed.push('q1');
  other.active = { missionId: 'q2', stepId: 'solo', stepState: {}, checkpoint: { stepId: 'solo', stepState: {} } };
  dir.adopt(other);
  assert.deepEqual(seen, [['missionComplete', 'q1', true], ['missionStart', 'q2', true]]);
  assert.equal(dir.phase, 'run'); assert.equal(dir.activeStep().id, 'solo');
  seen.length = 0; const ab = structuredClone(dir.state); ab.active = null; dir.adopt(ab);
  assert.deepEqual(seen, [['missionAbandon', 'q2', true]]); assert.equal(dir.phase, null);
});

test('F1.5 completamento e avvio della successiva nello stesso commit (chain)', () => {
  const { registry } = makeDirector(); const port = { commits: [], commit(r) { this.commits.push(r); return true; } };
  const dir = new Director({ registry, port, state: createStoryState({ contentVersion: 't' }), now: () => 1, chain: (d) => (d.completed.includes('q2') ? null : 'q2') });
  dir.start('q1'); run(dir, 5);
  const c = port.commits.find((x) => x.reason === 'complete:q1');
  assert.deepEqual(c.story.completed, ['q1']); assert.equal(c.story.active.missionId, 'q2', 'stesso documento');
  assert.equal(dir.phase, 'run'); run(dir, 2); assert.ok(dir.state.completed.includes('q2')); assert.equal(dir.state.active, null);
});
