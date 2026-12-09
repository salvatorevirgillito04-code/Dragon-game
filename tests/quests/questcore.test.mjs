// F1.5 — missioni del gioco sul director: parità col motore storico, fonte di verità unica, migrazione,
// riavvii prima e dopo il commit, morte, interruzione, tempo scaduto, riconciliazione (DT-6/DT-7), salvataggi precedenti.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAIN_QUESTS, SIDE_QUESTS, ALL_QUESTS } from '../../game/src/data/quests.js';
import { QuestCore } from '../../game/src/questcore.js';
import { GameState, newState } from '../../game/src/state.js';
import { adoptStoryAuthority, mirrorOf } from '../../game/src/save/authority.js';
import { createStoryHost } from '../../game/src/storyhost.js';
import { createStoryRegistry, createStoryState } from '../../game/src/story/index.js';
import { mgr, memoryStorage, withV1, V1_NEW, V1_MID, V1_VET, KEYS } from '../save/helpers.mjs';

const { registry: REG } = createStoryRegistry();
const v3 = (p) => ({ x: p[0], y: p[1], z: p[2], toArray: () => [...p] });

function fakeWorld() {
  return {
    eggs: Array.from({ length: 10 }, (_, i) => ({ position: v3([5000 + i * 100, 50, 5000]), rotation: { y: 0 }, visible: true })),
    targets: [
      ...[0, 1, 2].map((i) => ({ group: 'galleon', alive: true, pos: v3([i, 0, 0]) })),
      ...[0, 1, 2, 3, 4].map((i) => ({ group: 'towers', alive: true, pos: v3([0, i, 0]) })),
    ],
  };
}
function fakeView() {
  const items = new Map();
  return { items, add: (id, s) => items.set(id, { ...s }), update: (id, p) => items.has(id) && Object.assign(items.get(id), p), remove: (id) => items.delete(id), tick() {} };
}
// Partita su un archivio (memoria): stesso flusso di main.js (caricamento → GameState → QuestSystem)
function boot(st = memoryStorage(), { world = fakeWorld() } = {}) {
  const saves = mgr(st), b = saves.load(), events = [], toasts = [], sounds = [];
  const gs = new GameState((ev, d) => events.push([ev, d]), saves, b);
  const view = fakeView();
  const qs = new QuestCore({ world, gs, view, registry: REG, hooks: { toast: (t, x, k) => toasts.push([k, t, x]), sound: (n) => sounds.push(n), egg() {}, ring() {} } });
  return { st, saves, gs, qs, world, view, events, toasts, sounds, boot: b };
}
const at = (g, p) => g.qs.update(1 / 60, { x: p[0], y: p[1], z: p[2] });
// Percorre il passo attivo come quests.cjs (teletrasporto sugli obiettivi)
function playStep(g) {
  const s = g.qs.step;
  if (s.type === 'rings') for (let i = g.qs.st.ring; i < s.points.length; i++) at(g, s.points[i]);
  else if (s.type === 'reach') at(g, s.pos);
  else if (s.type === 'altitude') at(g, [0, s.y + 5, 0]);
  else if (s.type === 'collect' && !s.group) for (const p of s.points) at(g, p);
  else if (s.type === 'collect') for (const e of g.world.eggs) at(g, [e.position.x, e.position.y, e.position.z]);
  else if (s.type === 'destroy') { for (const t of g.world.targets) if (t.group === s.group) t.alive = false; if (s.group === 'towers') g.gs.s.towers = [0, 1, 2, 3, 4]; at(g, [0, 0, 0]); }
}
function playMission(g) { const q = g.qs.quest; for (let k = 0; k < 10 && g.qs.quest === q; k++) playStep(g); }
const docOf = (st) => { const pick = (s) => { const v = st.map.get(KEYS.slot(s)); return v ? JSON.parse(v) : null; }; const d = [pick('a'), pick('b')].filter(Boolean).sort((x, y) => y.meta.seq - x.meta.seq)[0]; return JSON.parse(d.payload); };
// Ricompensa del motore storico (questsys.complete di 0.8.2), per il confronto
function legacyReward(gs, q) {
  const g = Object.create(GameState.prototype); g.s = structuredClone(gs.s); g.bus = () => {};
  const coins = g.addCoins(q.coins); const mats = g.addMaterials({ legno: 15 + q.act * 6, ferro: 8 + q.act * 4, cristalli: q.act >= 2 ? 3 + q.act : 0 });
  g.addDragonXp(q.dragonXp); g.addXp(q.xp, q.title); return { s: g.s, coins, mats };
}

test('sblocco: stesso risultato della regola storica in tutti gli stati raggiungibili', () => {
  const g = boot();
  const oldRule = (q, done) => q.kind === 'main'
    ? (MAIN_QUESTS.indexOf(q) === 0 || done.includes(MAIN_QUESTS[MAIN_QUESTS.indexOf(q) - 1].id))
    : q.act <= Math.max(1, ...MAIN_QUESTS.filter((m) => done.includes(m.id)).map((m) => m.act + 1));
  for (let k = 0; k <= MAIN_QUESTS.length; k++) {
    const done = MAIN_QUESTS.slice(0, k).map((q) => q.id);
    g.qs.dir.state = { ...g.qs.dir.state, completed: done };
    for (const q of ALL_QUESTS) assert.equal(g.qs.isUnlocked(q), oldRule(q, done), `${q.id} con ${k} principali`);
  }
  assert.deepEqual(ALL_QUESTS.filter((q) => g.qs.isPlayable(q)).map((q) => q.id), ALL_QUESTS.filter((q) => q.steps).map((q) => q.id));
});

test('nuova partita (zero completate): m1.1 attiva dal primo passo, specchio coerente, record narrativi intatti', () => {
  const g = boot();
  assert.equal(g.qs.quest.id, 'm1.1'); assert.equal(g.qs.step.id, 'anelli-faro'); assert.equal(g.qs.st.ring, 0);
  assert.deepEqual(g.gs.story.active, { missionId: 'm1.1', stepId: 'anelli-faro', stepState: {}, checkpoint: { stepId: 'anelli-faro', stepState: {} } });
  assert.deepEqual(mirrorOf(g.gs.story), { completed: g.gs.s.completed, active: g.gs.s.active });
  assert.equal(g.qs.objective().progress, '0/' + g.qs.step.points.length);
  // la migrazione non tocca gli altri record anche con zero completamenti, ed è idempotente
  const story = { ...createStoryState({ contentVersion: 'x' }), flags: { 'brace.met': true }, vars: { trust: 3 }, ledger: { 'R|dialogue:a/b#c': { t: 1, run: 1 } }, seenDialogues: ['d1'] };
  const r = adoptStoryAuthority(newState(), story, REG);
  for (const k of ['flags', 'vars', 'ledger', 'seenDialogues', 'run', 'meta', 'contentVersion']) assert.deepEqual(r.story[k], story[k], k);
  const r2 = adoptStoryAuthority(r.game, r.story, REG);
  assert.deepEqual(r2.story, r.story); assert.deepEqual(r2.game, r.game);
});

test('missione m1.1 completa: ricompensa e avvisi identici al motore storico, una sola volta, poi m1.2', () => {
  const g = boot(); g.gs.save();
  const expect = legacyReward(g.gs, QuestCore.byId('m1.1'));
  playMission(g);
  assert.equal(g.gs.s.coins, expect.s.coins); assert.equal(g.gs.s.xp, expect.s.xp); assert.equal(g.gs.s.level, expect.s.level);
  assert.deepEqual(g.gs.s.materials, expect.s.materials); assert.deepEqual(g.gs.s.dragon, expect.s.dragon);
  assert.deepEqual(g.toasts.map((t) => t[1]), ['Completata: Primo volo', 'Missione: Il fiume di Selvafonda']);
  assert.equal(g.toasts[0][2], `+${expect.coins} monete · +${expect.mats.legno} legno · +${expect.mats.ferro} ferro`);
  assert.deepEqual(g.sounds.filter((s) => s !== 'ring'), ['questDone']);
  assert.ok(g.events.some(([ev, d]) => ev === 'xp' && d.reason === 'Primo volo'), 'motivo dei PE come prima');
  assert.equal(g.qs.quest.id, 'm1.2'); assert.deepEqual(g.gs.s.completed, ['m1.1']); assert.equal(g.gs.s.active, 'm1.2');
  assert.equal(g.qs.dir.state, g.gs.story, 'un solo stato narrativo in memoria'); assert.ok(g.gs.story.flags['legacy.veteran'], 'decisione A come prima');
  // stesso documento: risorse, completate, specchio, ledger
  const d = docOf(g.st);
  assert.equal(d.game.coins, g.gs.s.coins); assert.deepEqual(d.story.completed, ['m1.1']); assert.equal(d.game.active, 'm1.2'); assert.equal(d.story.active.missionId, 'm1.2');
  assert.ok(d.story.ledger['R|mission:m1.1#ricompensa']);
  const coins = g.gs.s.coins; g.qs.start('m1.1'); assert.equal(g.gs.s.coins, coins, 'completata: non riparte e non paga di nuovo');
});

test('passi intermedi: avviso "Obiettivo completato" come prima; riavvio a metà → si riparte dal primo passo (checkpoint)', () => {
  const g = boot(); playMission(g); g.toasts.length = 0;
  assert.equal(g.qs.quest.id, 'm1.2'); playStep(g); // sorgente → fiume
  assert.equal(g.qs.step.id, 'fiume'); assert.deepEqual(g.toasts.at(-1), ['quest', 'Obiettivo completato', 'Vola basso lungo il fiume']);
  at(g, g.qs.step.points[0]); assert.equal(g.qs.st.ring, 1);
  g.gs.save();
  const r = boot(g.st); // riavvio
  assert.equal(r.qs.quest.id, 'm1.2'); assert.equal(r.qs.step.id, 'sorgente', 'come il motore storico: dal primo passo');
  assert.equal(r.gs.s.coins, g.gs.s.coins);
});

test('morte: il passo corrente ricomincia (anelli da capo), nessuna ricompensa; tempo scaduto: avviso e corsa da capo', () => {
  const g = boot(); g.gs.save();
  at(g, g.qs.step.points[0]); at(g, g.qs.step.points[1]); assert.equal(g.qs.st.ring, 2);
  const coins = g.gs.s.coins;
  assert.ok(g.qs.beginStep()); assert.equal(g.qs.st.ring, 0); assert.equal(g.qs.step.id, 'anelli-faro'); assert.equal(g.gs.s.coins, coins);
  assert.equal([...g.view.items.values()].filter((m) => m.kind === 'ring' && m.visible).length, 3, 'segnalini ricreati');
  // corsa a tempo
  g.qs.dir.state = { ...g.qs.dir.state, completed: ['m1.1'] }; g.qs.start('s.corsa1');
  const lim = g.qs.step.timeLimit; at(g, g.qs.step.points[0]); assert.equal(g.qs.st.ring, 1);
  assert.ok(g.qs.objective().timer > 0);
  for (let t = 0; t <= lim * 60 + 2; t++) at(g, [0, -999, 0]);
  assert.equal(g.qs.st.ring, 0); assert.ok(g.toasts.some((t) => t[1] === 'Tempo scaduto!')); assert.ok(g.sounds.includes('fail'));
});

test('interruzione: abbandono e ripresa; avvio di un\'altra missione sostituisce la precedente', () => {
  const g = boot(); g.gs.save();
  at(g, g.qs.step.points[0]);
  assert.ok(g.qs.abandon()); assert.equal(g.qs.quest, null); assert.equal(g.gs.s.active, null); assert.equal(g.view.items.size, 0);
  assert.equal(boot(g.st).qs.quest, null, 'abbandono persistito');
  assert.ok(g.qs.start('m1.1')); assert.equal(g.qs.st.ring, 0);
  assert.ok(g.qs.start('s.corsa1')); assert.equal(g.qs.quest.id, 's.corsa1'); assert.equal(g.gs.s.active, 's.corsa1');
  assert.equal(g.qs.start('m1.2'), false, 'bloccata: non parte'); assert.equal(g.qs.quest.id, 's.corsa1');
  assert.equal(g.qs.start('zz'), false); assert.equal(g.qs.quest, null, 'missione inesistente: come prima annulla l\'attiva');
});

test('riavvio PRIMA del commit (scrittura fallita al completamento): nulla adottato, poi una sola ricompensa', () => {
  const g = boot(); g.gs.save(); const coins0 = g.gs.s.coins;
  g.st.hooks.beforeSet = () => { throw new Error('crash'); };
  playMission(g);
  assert.equal(g.qs.quest.id, 'm1.1', 'commit rifiutato: missione ancora in corso'); assert.equal(g.gs.s.coins, coins0);
  assert.ok(g.events.some(([ev, d]) => ev === 'save' && d.error === 'write'));
  g.st.hooks.beforeSet = undefined;
  const r = boot(g.st); // il gioco si chiude e riparte
  assert.equal(r.gs.s.coins, coins0); assert.deepEqual(r.gs.s.completed, []); assert.equal(r.qs.quest.id, 'm1.1');
  const expect = legacyReward(r.gs, QuestCore.byId('m1.1')).s.coins;
  playMission(r);
  assert.equal(r.gs.s.coins, expect); assert.deepEqual(r.gs.s.completed, ['m1.1']);
  assert.equal(boot(r.st).gs.s.coins, expect);
});

test('riavvio DOPO il commit: completata, ricompensa non ripetuta, missione successiva conservata', () => {
  const g = boot(); g.gs.save(); playMission(g);
  const coins = g.gs.s.coins, r = boot(g.st);
  assert.equal(r.gs.s.coins, coins); assert.deepEqual(r.gs.s.completed, ['m1.1']); assert.equal(r.qs.quest.id, 'm1.2');
  r.qs.checkGlobal(); r.qs.start('m1.1'); assert.equal(r.gs.s.coins, coins);
});

test('scrittura ambigua al completamento + riconciliazione in un autosalvataggio (DT-6): eventi e passaggio alla missione successiva', () => {
  const g = boot(); g.gs.save(); const coins0 = g.gs.s.coins;
  const target = g.saves.latest === 'a' ? 'b' : 'a';
  g.st.hooks.get = (k, v) => { if (k === KEYS.slot(target)) throw new Error('lettura interrotta'); return v; };
  playMission(g);
  assert.equal(g.saves.pending?.op, 'transaction'); assert.equal(g.gs.s.coins, coins0); assert.equal(g.qs.quest.id, 'm1.1');
  at(g, [0, -999, 0]); // il giocatore si allontana: il passo non è più "fatto"? (anelli: resta fatto, ritenta ma è bloccato)
  g.st.hooks.get = undefined;
  g.gs.save(); // autosalvataggio → riconciliazione: persistita → adottata e consegnata al director
  assert.equal(g.qs.quest.id, 'm1.2', 'il director ha adottato lo stato e il gioco è passato alla missione successiva');
  assert.deepEqual(g.gs.s.completed, ['m1.1']);
  assert.equal(g.toasts.filter((t) => t[1] === 'Completata: Primo volo').length, 1);
  const coins = g.gs.s.coins; assert.ok(coins > coins0);
  for (let i = 0; i < 5; i++) at(g, [0, -999, 0]);
  assert.equal(g.gs.s.coins, coins, 'nessuna seconda ricompensa');
  const r = boot(g.st); assert.equal(r.gs.s.coins, coins); assert.equal(r.qs.quest.id, 'm1.2');
});

test('DT-7: archivio incoerente (scrittura avvenuta, letture vuote) → falso "non persistita": nessuna ricompensa doppia, né in memoria né su disco né al riavvio', () => {
  const g = boot(); g.gs.save(); const coins0 = g.gs.s.coins, expect = legacyReward(g.gs, QuestCore.byId('m1.1')).s.coins;
  const target = g.saves.latest === 'a' ? 'b' : 'a';
  let cleared = 0; const rec = g.saves.reconcile.bind(g.saves);
  g.saves.reconcile = () => { const r = rec(); if (r.state === 'clear' && r.tx) cleared++; return r; };
  g.st.hooks.get = (k, v) => (k === KEYS.slot(target) ? null : v); // set() riuscito, ma ogni lettura dello slot lo nega
  playMission(g); for (let i = 0; i < 6; i++) at(g, [0, -999, 0]);
  assert.ok(cleared >= 1, 'la riconciliazione ha concluso (a torto) "non persistita"');
  assert.equal(g.gs.s.coins, coins0, 'in memoria nessuna ricompensa finché non è verificata');
  const onDisk = JSON.parse(JSON.parse(g.st.map.get(KEYS.slot(target))).payload);
  assert.equal(onDisk.game.coins, expect, 'su disco la ricompensa compare una sola volta'); assert.deepEqual(onDisk.story.completed, ['m1.1']);
  // a) chiusura ora: il riavvio carica la transazione, una sola ricompensa
  const crash = memoryStorage({ data: Object.fromEntries(g.st.map) });
  const r = boot(crash); assert.equal(r.gs.s.coins, expect); assert.equal(r.qs.quest.id, 'm1.2');
  playMission(r); assert.equal(r.gs.story.completed.filter((x) => x === 'm1.1').length, 1);
  // b) il gioco continua e l'archivio torna coerente: adozione, una sola ricompensa
  g.st.hooks.get = undefined; at(g, [0, -999, 0]); g.gs.save();
  assert.equal(g.gs.s.coins, expect); assert.equal(g.qs.quest.id, 'm1.2');
  assert.equal(g.toasts.filter((t) => t[1] === 'Completata: Primo volo').length, 1);
  assert.equal(boot(g.st).gs.s.coins, expect);
});

test('missioni sempre attive: uova completate anche bloccate e senza tracciamento, una sola volta; poi parte la principale', () => {
  const g = boot(); g.gs.save(); g.qs.abandon();
  for (const e of g.world.eggs) at(g, [e.position.x, e.position.y, e.position.z]);
  assert.ok(g.qs.isDone('s.uova')); assert.equal(g.qs.isUnlocked(QuestCore.byId('s.uova')), false, 'atto 2: ancora bloccata, come prima');
  assert.deepEqual(g.toasts.map((t) => t[1]), ['Completata: Le Uova Perdute', 'Missione: Primo volo']);
  const coins = g.gs.s.coins; g.qs.checkGlobal(); g.qs.complete(QuestCore.byId('s.uova')); assert.equal(g.gs.s.coins, coins);
  // con un'altra missione attiva: si completa senza cambiare la missione attiva
  g.gs.s.towers = [0, 1, 2, 3, 4]; g.qs.checkGlobal();
  assert.ok(g.qs.isDone('s.torri')); assert.equal(g.qs.quest.id, 'm1.1');
  // contratto storico di complete(q): anche le altre missioni si possono completare direttamente (vedi test dedicati)
  assert.equal(g.qs.complete(QuestCore.byId('m1.2')), true); assert.equal(g.qs.quest.id, 'm1.1');
});

test('senza archivio (memoria): il gioco prosegue come prima, senza salvare', () => {
  const g = boot(null); assert.equal(g.boot.status, 'memory');
  playMission(g);
  assert.deepEqual(g.gs.s.completed, ['m1.1']); assert.equal(g.qs.quest.id, 'm1.2');
  assert.ok(g.events.some(([ev, d]) => ev === 'save' && !d.ok && d.error === 'memory'));
});

test('salvataggi precedenti: v1 nuovo, v1 a metà, veterano; salvataggio F1.4 con missione attiva', () => {
  const n = boot(withV1(V1_NEW)); assert.equal(n.qs.quest.id, 'm1.1');
  const m = boot(withV1(V1_MID)); assert.equal(m.qs.quest.id, 'm1.1'); assert.deepEqual(m.gs.s.completed, ['s.corsa1']); assert.equal(m.gs.s.coins, 777);
  assert.ok(m.gs.story.ledger['R|mission:s.corsa1#ricompensa']); m.qs.start('s.corsa1'); assert.equal(m.gs.s.coins, 777);
  const v = boot(withV1(V1_VET)); const c = v.gs.s.coins;
  assert.equal(v.qs.quest, null); assert.equal(v.gs.s.completed.length, 9); v.qs.checkGlobal(); assert.equal(v.gs.s.coins, c, 'uova e torri già pagate');
  assert.ok(v.gs.story.flags['legacy.veteran']);
  // salvataggio scritto da F1.2–F1.4: game.active è la verità, story.active vuoto
  const st = memoryStorage(), s0 = mgr(st); s0.load();
  const game = { ...newState(), completed: ['m1.1'], active: 'm1.2', coins: 500 };
  s0.save({ game, story: { ...createStoryState({ contentVersion: '0.1.0' }), completed: ['m1.1'], ledger: { 'R|mission:m1.1#ricompensa': { t: 0, run: 1, src: 'legacy' } } } });
  const f = boot(st); assert.equal(f.qs.quest.id, 'm1.2'); assert.equal(f.gs.s.coins, 500); assert.ok(f.qs.bootNotes.some((x) => /importata/.test(x)));
  // ritorno a una versione precedente dell'app che cambia game.active: al riavvio vale il dato più recente
  f.gs.save(); const d = docOf(st); d.game.active = 's.corsa1';
  const st2 = memoryStorage(); mgr(st2).save({ game: d.game, story: d.story });
  assert.equal(boot(st2).qs.quest.id, 's.corsa1');
});

test('revisione: uova completate durante un errore di scrittura → ritentate; stessa missione riavviata in un commit; nessun tentativo a ogni fotogramma', () => {
  const g = boot(); g.gs.save(); g.qs.abandon();
  const orig = g.saves.commit.bind(g.saves); let fail = true, calls = 0;
  g.saves.commit = (p) => { calls++; return fail ? { ok: false, error: 'quota', persisted: false } : orig(p); };
  for (const e of g.world.eggs) at(g, [e.position.x, e.position.y, e.position.z]);
  assert.equal(g.qs.isDone('s.uova'), false);
  fail = false; at(g, [0, -999, 0]);
  assert.ok(g.qs.isDone('s.uova'), 'completata al primo tentativo riuscito'); assert.equal(g.gs.s.eggs.length, 10);
  // retryMs: con errori continui (anche durante una verifica in sospeso) un solo tentativo per finestra
  let t = 0; const h = createStoryHost({ gs: g.gs, saves: g.saves, retryMs: 1000, now: () => t });
  fail = true; calls = 0;
  const tx = { story: structuredClone(g.gs.story), outbox: [], reason: 'prova' };
  for (let i = 0; i < 60; i++) h.commit(tx);
  assert.equal(calls, 1); t = 1001; h.commit(tx); assert.equal(calls, 2);
  // riavvio della stessa missione: un solo commit, si riparte dal primo anello
  const k = boot(); k.gs.save(); at(k, k.qs.step.points[0]); const before = k.st.writes.length;
  assert.ok(k.qs.start('m1.1')); assert.equal(k.qs.st.ring, 0); assert.equal(k.st.writes.length - before, 1);
});

// Contratto pubblico storico di complete(q): qualsiasi missione, ricompensa una sola volta, concatenazione come prima
test('complete(q) sulla missione attiva: ricompensa e avvisi come il motore storico, segnalini tolti, poi la successiva; una sola volta anche al riavvio', () => {
  const g = boot(); g.gs.save(); at(g, [0, 0, 0]);
  const q = QuestCore.byId('m1.1'), expect = legacyReward(g.gs, q);
  assert.ok([...g.view.items.keys()].some((k) => k.startsWith('m1.1/')), 'segnalini di m1.1 presenti');
  assert.equal(g.qs.complete(q), true);
  assert.equal(g.gs.s.coins, expect.s.coins); assert.equal(g.gs.s.xp, expect.s.xp); assert.deepEqual(g.gs.s.materials, expect.s.materials); assert.deepEqual(g.gs.s.dragon, expect.s.dragon);
  assert.deepEqual(g.toasts.map((t) => t[1]), ['Completata: Primo volo', 'Missione: Il fiume di Selvafonda']);
  assert.ok(![...g.view.items.keys()].some((k) => k.startsWith('m1.1/')), 'segnalini di m1.1 rimossi');
  assert.equal(g.qs.quest.id, 'm1.2'); assert.equal(g.qs.step.id, REG.mission('m1.2').steps[0].id);
  assert.deepEqual(g.gs.s.completed, ['m1.1']); assert.equal(g.gs.s.active, 'm1.2');
  const coins = g.gs.s.coins, n = g.toasts.length;
  assert.equal(g.qs.complete(q), false, 'già completata'); assert.equal(g.gs.s.coins, coins); assert.equal(g.toasts.length, n);
  const r = boot(g.st);
  assert.equal(r.gs.s.coins, coins); assert.deepEqual(r.gs.s.completed, ['m1.1']); assert.equal(r.qs.quest.id, 'm1.2');
  assert.equal(r.qs.complete(q), false); assert.equal(r.gs.s.coins, coins, 'nessuna ricompensa doppia dopo il riavvio');
  playMission(r); assert.deepEqual(r.gs.s.completed, ['m1.1', 'm1.2'], 'la successiva si gioca normalmente');
});

test('complete(q) su una missione non attiva, anche bloccata o senza passi: completata e pagata una volta, la missione attiva resta com\'è', () => {
  const g = boot(); g.gs.save();
  // missione attiva a un passo intermedio (prima principale con più passi)
  while (REG.mission(g.qs.quest.id).steps.length < 2) playMission(g);
  playStep(g); const act = g.qs.quest.id, stepId = g.qs.step.id; assert.notEqual(stepId, REG.mission(act).steps[0].id);
  const pre = [...g.gs.s.completed];
  const locked = MAIN_QUESTS.find((q) => !g.qs.isUnlocked(q) && !g.qs.isPlayable(q));
  const side = SIDE_QUESTS.find((q) => g.qs.isPlayable(q) && !REG.mission(q.id).globalCompletion);
  assert.ok(locked && side);
  for (const q of [locked, side]) {
    const expect = legacyReward(g.gs, q);
    assert.equal(g.qs.complete(q), true, q.id);
    assert.equal(g.gs.s.coins, expect.s.coins, q.id); assert.equal(g.gs.s.xp, expect.s.xp, q.id);
    assert.equal(g.qs.quest.id, act); assert.equal(g.qs.step.id, stepId, 'passo corrente conservato');
  }
  const n = g.toasts.length;
  assert.deepEqual(g.gs.s.completed, [...pre, locked.id, side.id]); assert.equal(g.gs.s.active, act);
  assert.equal(g.qs.complete(side), false); assert.equal(g.toasts.length, n);
  const d = docOf(g.st); assert.deepEqual(d.story.completed, [...pre, locked.id, side.id]); assert.equal(d.story.active.stepId, stepId);
  assert.equal(g.qs.start(side.id), false, 'completata: non riparte'); assert.equal(g.qs.quest, null, 'come prima: start su completata annulla la tracciata');
});

test('complete(q) senza missione attiva: parte la successiva principale (stesso commit); in fondo ai contenuti l\'avviso "Fine del prototipo"', () => {
  const g = boot(); g.gs.save(); g.qs.abandon(); assert.equal(g.qs.quest, null);
  assert.equal(g.qs.complete(QuestCore.byId('m1.1')), true);
  assert.equal(g.qs.quest.id, 'm1.2'); assert.equal(docOf(g.st).story.active.missionId, 'm1.2', 'avvio salvato insieme al completamento');
  for (let k = 0; k < 20 && g.qs.quest?.kind === 'main'; k++) g.qs.complete(g.qs.quest);
  const last = g.toasts.at(-1);
  assert.equal(last[1], 'Fine del prototipo della storia'); assert.equal(g.qs.quest, null); assert.equal(g.gs.s.active, null);
  const done = MAIN_QUESTS.filter((q) => g.qs.isDone(q.id));
  assert.ok(done.length && done.every((q) => g.qs.isPlayable(q)), 'solo le principali giocabili completate per concatenazione');
  assert.equal(g.toasts.filter((t) => t[1].startsWith('Completata:')).length, done.length, 'una ricompensa per missione');
});

test('complete(q) con scrittura fallita: nulla cambia, poi un solo completamento; API interne non esposte', () => {
  const g = boot(); g.gs.save();
  const orig = g.saves.commit.bind(g.saves); let fail = true;
  g.saves.commit = (p) => (fail ? { ok: false, error: 'quota', persisted: false } : orig(p));
  const coins = g.gs.s.coins, q = QuestCore.byId('m1.1');
  assert.equal(g.qs.complete(q), false);
  assert.equal(g.gs.s.coins, coins); assert.deepEqual(g.gs.s.completed, []); assert.equal(g.qs.quest.id, 'm1.1');
  assert.equal(g.toasts.filter((t) => t[1].startsWith('Completata:')).length, 0);
  fail = false;
  assert.equal(g.qs.complete(q), true); assert.equal(g.qs.complete(q), false);
  assert.equal(g.toasts.filter((t) => t[1] === 'Completata: Primo volo').length, 1);
  const r = boot(g.st); assert.equal(r.gs.s.coins, g.gs.s.coins); assert.deepEqual(r.gs.s.completed, ['m1.1']);
  for (const k of ['nextStep', 'clear', 'refreshRings', 'completeMission']) assert.equal(typeof g.qs[k], 'undefined', `${k} non pubblico`);
});
