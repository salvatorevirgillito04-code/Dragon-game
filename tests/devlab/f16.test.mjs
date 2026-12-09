// F1.6 — missione tecnica di prova con il passo "Parla" (laboratorio, solo con ?dev=chars).
// Completamento, dialogo sbagliato o interrotto, riapertura e duplicati, morte e ripresa, persistenza prima e dopo
// il completamento, isolamento dai salvataggi normali, validazione, effetti dei dialoghi sempre disabilitati.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Lab, createLabRegistry } from '../../game/src/devlab/lab.js';
import { createTalkLog } from '../../game/src/devlab/talklog.js';
import { prefixedStorage, LAB_PREFIX } from '../../game/src/devlab/storage.js';
import { LAB_MISSION, LAB_DIALOGUE, LAB_REWARD, labMission } from '../../game/src/devlab/content.js';
import { talk } from '../../game/src/story/steps/talk.js';
import { createStoryRegistry, LEGACY_STEP_TYPES } from '../../game/src/story/index.js';
import { CONTENT_VERSION } from '../../game/src/story/content/version.js';
import { DialogueSession } from '../../game/src/dialogue/session.js';
import { pilotDialogue, PILOT_PACK } from '../../game/src/dialogue/pilot.js';
import { dialogueEffectsCount, DialogueRunner } from '../../game/src/dialogue/runner.js';
import { GameState } from '../../game/src/state.js';
import { QuestCore } from '../../game/src/questcore.js';
import { mgr, memoryStorage, withV1, V1_MID, KEYS } from '../save/helpers.mjs';

const H = () => 12;
const OTHER = { id: 'prova.altro', start: 'a', nodes: { a: { speaker: 'dagna', text: 'Ciao.', next: null } } };
const GUNNAR_OTHER = { id: 'prova.gunnar.altro', start: 'a', nodes: { a: { speaker: 'gunnar', text: 'Altro.', next: null } } };

// Laboratorio + sessione di dialogo vera collegata al registro delle conversazioni (come main.js)
function setup(base = memoryStorage(), { resolve = null } = {}) {
  const talkLog = createTalkLog(), toasts = [];
  const lab = new Lab({ storage: prefixedStorage(base), h: H, talkLog, hooks: { toast: (t, x) => toasts.push(`${t}|${x}`) } });
  let t = 0;
  const session = new DialogueSession({
    resolve: resolve || ((id) => (id === 'gunnar' ? pilotDialogue(LAB_DIALOGUE) : id === 'dagna' ? OTHER : null)),
    name: (id) => id, getState: () => ({}), panel: null, now: () => ++t,
    onOpen: (i) => talkLog.opened(i), onClose: (i) => talkLog.closed(i),
  });
  return { base, lab, session, talkLog, toasts };
}
const pos = (p) => ({ x: p[0], y: p[1], z: p[2] });
const M = labMission(H), FORGE = M.steps[0].pos, HALL = M.steps[2].pos;
const go = (g, p) => g.lab.update(1 / 60, pos(p));
const tick = (g) => g.lab.update(1 / 60, pos(FORGE));
// dialogo pilota fino in fondo: saluto → arin → offerta → scelta → ultima battuta
function finishPilot(s, choice = 'chiedi') {
  assert.ok(s.open('gunnar'));
  s.action('advance'); s.action('advance'); s.action('choose', { choice }); s.action('advance');
  assert.equal(s.isOpen, false); assert.equal(s.log.at(-1).reason, 'finito');
}
const toTalk = (g) => { g.lab.start(); go(g, FORGE); assert.equal(g.lab.active.stepId, 'parla'); };
const labKeys = (st) => [...st.map.keys()].filter((k) => k.startsWith(LAB_PREFIX));
const normalKeys = (st) => Object.fromEntries([...st.map].filter(([k]) => !k.startsWith(LAB_PREFIX)));

test('validazione: registro di prova valido; registro e versione dei contenuti del gioco invariati', () => {
  const { registry, report } = createLabRegistry(H);
  assert.deepEqual(report.errors, []); assert.deepEqual(report.warnings, []);
  assert.deepEqual([...registry.missions.keys()], [LAB_MISSION]);
  assert.ok(registry.stepTypes.has('talk')); assert.ok(registry.dialogues.has(LAB_DIALOGUE));
  const game = createStoryRegistry();
  assert.equal(game.registry.stepTypes.has('talk'), false, 'il passo Parla non è nel gioco normale');
  assert.equal(game.registry.mission(LAB_MISSION), undefined);
  assert.deepEqual(LEGACY_STEP_TYPES.map((t) => t.type), ['rings', 'reach', 'altitude', 'collect', 'destroy']);
  assert.equal(CONTENT_VERSION, '0.2.0'); assert.equal(game.registry.missions.size, 96);
  assert.equal(game.registry.dialogues.size, 0, 'dialogo pilota sempre fuori dal manifest');
  // validazione del passo
  assert.deepEqual(talk.validate({ character: 'gunnar', dialogue: LAB_DIALOGUE }), []);
  assert.equal(talk.validate({ dialogue: LAB_DIALOGUE }).length, 1);
  assert.equal(talk.validate({ character: 'gunnar', dialogue: 'X Y', pos: [1, 2] }).length, 2);
  assert.equal(talk.validate({ character: 'gunnar', dialogue: LAB_DIALOGUE, timeLimit: 5 }).length, 1);
  const bad = labMission(H); bad.steps[1] = { id: 'parla', type: 'talk', dialogue: 3 };
  const reg2 = createStoryRegistry({ manifest: { contentVersion: 'x', packs: [{ id: 'p', missions: [bad] }] }, stepTypes: [talk] });
  assert.ok(reg2.report.errors.some((e) => /parla/.test(e)), 'il validatore usa la validazione del passo');
});

test('effetti dei dialoghi sempre disabilitati: il dialogo della prova non ne ha, il runner li rifiuta ancora', () => {
  assert.equal(dialogueEffectsCount(pilotDialogue(LAB_DIALOGUE)), 0);
  for (const d of PILOT_PACK.dialogues) assert.equal(dialogueEffectsCount(d), 0);
  const withFx = { id: 'x', start: 'a', nodes: { a: { text: 'x', effects: [{ id: 'f', type: 'setFlag', flag: 'brace.met' }], next: null } } };
  assert.throws(() => new DialogueRunner(withFx), /effetti non ammessi/);
});

test('completamento: fucina → dialogo con Gunnar concluso → Sala; ricompensa di prova una sola volta, nello stato del laboratorio', () => {
  const g = setup();
  assert.equal(g.lab.bootStatus, 'new'); assert.equal(g.lab.start(), true); assert.equal(g.lab.start(), false, 'già in corso');
  go(g, [0, 0, 0]); assert.equal(g.lab.active.stepId, 'fucina', 'lontano dalla fucina non avanza');
  go(g, FORGE); assert.equal(g.lab.active.stepId, 'parla');
  for (let i = 0; i < 30; i++) tick(g);
  assert.equal(g.lab.active.stepId, 'parla', 'senza dialogo resta su Parla');
  finishPilot(g.session, 'saluta'); tick(g);
  assert.equal(g.lab.active.stepId, 'sala');
  go(g, HALL);
  assert.equal(g.lab.done, true); assert.equal(g.lab.active, null);
  assert.equal(g.lab.gs.s.coins, 100 + LAB_REWARD.coins);
  assert.ok(g.lab.story.ledger[`R|mission:${LAB_MISSION}#ricompensa-prova`]);
  assert.deepEqual(g.toasts, [
    '[prova] Missione tecnica|Raggiungi la fucina di Gunnar', '[prova] Obiettivo completato|Parla con Gunnar fino alla fine',
    '[prova] Obiettivo completato|Torna alla Sala Grande', `[prova] Completata|+${LAB_REWARD.coins} monete di prova`]);
  assert.equal(g.lab.start(), false, 'completata: non riparte');
  finishPilot(g.session); go(g, HALL); assert.equal(g.lab.gs.s.coins, 100 + LAB_REWARD.coins, 'nessun duplicato');
});

test('non contano: chiusura, Indietro, focus perso, background, chiusura dal gestore (pausa, volo, distanza), errore', () => {
  for (const close of [
    (s) => s.action('close'), (s) => s.close('indietro'), (s) => s.close('focus perso'), (s) => s.close('app in background'),
    (s) => s.close('distanza', { fromOwner: true }), (s) => s.close('volo', { fromOwner: true }), (s) => s.close('pausa', { fromOwner: true }),
  ]) {
    const g = setup(); toTalk(g);
    assert.ok(g.session.open('gunnar')); g.session.action('advance'); g.session.action('advance');
    close(g.session); tick(g);
    assert.equal(g.lab.active.stepId, 'parla');
    assert.equal(g.talkLog.done.length, 0);
  }
  // dialogo con un errore (nodo inesistente): la sessione di F1.4 lo ignora e resta aperta; chiuso, non conta
  const broken = { ...pilotDialogue(LAB_DIALOGUE), nodes: { ...pilotDialogue(LAB_DIALOGUE).nodes, saluto: { speaker: 'gunnar', text: 'x', next: 'manca' } } };
  const g = setup(memoryStorage(), { resolve: () => broken }); toTalk(g);
  assert.ok(g.session.open('gunnar')); g.session.action('advance'); g.session.action('close');
  assert.notEqual(g.session.log.at(-1).reason, 'finito'); tick(g); assert.equal(g.lab.active.stepId, 'parla');
  assert.equal(g.talkLog.done.length, 0);
});

test('non contano: altro personaggio, altro dialogo dello stesso personaggio; poi quello giusto conta una volta', () => {
  const g = setup(memoryStorage(), { resolve: (id) => (id === 'dagna' ? OTHER : g.which) }); toTalk(g);
  assert.ok(g.session.open('dagna')); g.session.action('advance'); assert.equal(g.session.log.at(-1).reason, 'finito');
  tick(g); assert.equal(g.lab.active.stepId, 'parla', 'altro personaggio');
  g.which = GUNNAR_OTHER; assert.ok(g.session.open('gunnar')); g.session.action('advance');
  tick(g); assert.equal(g.lab.active.stepId, 'parla', 'altro dialogo di Gunnar');
  g.which = pilotDialogue(LAB_DIALOGUE); finishPilot(g.session); tick(g);
  assert.equal(g.lab.active.stepId, 'sala');
});

test('riapertura e duplicati: una conversazione aperta prima del passo non conta; due conclusioni = un solo avanzamento', () => {
  const g = setup(); g.lab.start();
  // aperto mentre il passo è ancora "fucina", concluso dopo l'ingresso in "parla"
  assert.ok(g.session.open('gunnar')); g.session.action('advance'); go(g, FORGE);
  assert.equal(g.lab.active.stepId, 'parla');
  g.session.action('advance'); g.session.action('choose', { choice: 'saluta' }); g.session.action('advance');
  assert.equal(g.session.log.at(-1).reason, 'finito'); tick(g);
  assert.equal(g.lab.active.stepId, 'parla', 'aperto prima del passo: non conta');
  // riapertura chiusa a metà: non conta; secondo tentativo completo: conta
  assert.ok(g.session.open('gunnar')); g.session.action('close'); tick(g); assert.equal(g.lab.active.stepId, 'parla');
  assert.equal(g.session.open('gunnar'), true); assert.equal(g.session.open('gunnar'), false, 'una sola conversazione alla volta');
  g.session.action('close'); finishPilot(g.session); finishPilot(g.session); tick(g); tick(g);
  assert.equal(g.lab.active.stepId, 'sala'); assert.equal(g.lab.story.rev, 3, 'avvio + 2 passi: nessun commit in più');
  // una conclusione registrata mentre si è già oltre non fa nulla
  go(g, [0, 0, 0]); assert.equal(g.lab.active.stepId, 'sala');
});

test('morte e ripresa: il passo Parla ricomincia e la conversazione iniziata prima non conta; morte dopo → passo corrente', () => {
  const g = setup(); toTalk(g);
  assert.ok(g.session.open('gunnar')); g.session.action('advance');
  assert.equal(g.lab.playerDown(), true);
  g.session.action('advance'); g.session.action('choose', { choice: 'chiedi' }); g.session.action('advance');
  tick(g); assert.equal(g.lab.active.stepId, 'parla', 'iniziata prima della morte: non conta');
  finishPilot(g.session); tick(g); assert.equal(g.lab.active.stepId, 'sala');
  g.lab.playerDown(); assert.equal(g.lab.active.stepId, 'sala', 'si riprova il passo corrente, non si torna indietro');
  assert.equal(g.lab.gs.s.coins, 100); go(g, HALL); assert.equal(g.lab.gs.s.coins, 100 + LAB_REWARD.coins);
});

test('persistenza: riavvio a ogni passo riprende dal checkpoint; dopo il completamento resta completata senza ricompensa doppia', () => {
  const base = memoryStorage(); let g = setup(base); g.lab.start();
  g = setup(base); assert.equal(g.lab.bootStatus, 'ok'); assert.equal(g.lab.active.stepId, 'fucina'); go(g, FORGE);
  g = setup(base); assert.equal(g.lab.active.stepId, 'parla', 'ripresa su Parla');
  // conversazione conclusa nella sessione precedente non conta dopo il riavvio (registro nuovo, passo ripreso)
  finishPilot(g.session); g = setup(base); tick(g); assert.equal(g.lab.active.stepId, 'parla');
  finishPilot(g.session); tick(g); assert.equal(g.lab.active.stepId, 'sala');
  g = setup(base); assert.equal(g.lab.active.stepId, 'sala'); go(g, HALL);
  const coins = g.lab.gs.s.coins; assert.equal(coins, 100 + LAB_REWARD.coins);
  g = setup(base); assert.equal(g.lab.done, true); assert.equal(g.lab.active, null); assert.equal(g.lab.gs.s.coins, coins);
  assert.equal(g.lab.start(), false); go(g, HALL); assert.equal(g.lab.gs.s.coins, coins);
});

test('persistenza: scrittura fallita al completamento → nulla adottato, riavvio dalla Sala, una sola ricompensa', () => {
  const base = memoryStorage(); let g = setup(base); toTalk(g); finishPilot(g.session); tick(g);
  const orig = g.lab.saves.commit.bind(g.lab.saves); let fail = true;
  g.lab.saves.commit = (p) => (fail ? { ok: false, error: 'quota', persisted: false } : orig(p));
  go(g, HALL); go(g, HALL);
  assert.equal(g.lab.done, false); assert.equal(g.lab.gs.s.coins, 100); assert.equal(g.lab.active.stepId, 'sala');
  g = setup(base); assert.equal(g.lab.active.stepId, 'sala', 'riavvio prima del commit');
  go(g, HALL); assert.equal(g.lab.gs.s.coins, 100 + LAB_REWARD.coins);
  g = setup(base); assert.equal(g.lab.gs.s.coins, 100 + LAB_REWARD.coins, 'riavvio dopo il commit'); go(g, HALL);
  assert.equal(Object.keys(g.lab.story.ledger).length, 1);
  void fail;
});

test('isolamento: i salvataggi normali (anche con una v1) restano byte per byte identici passando da una modalità all\'altra', () => {
  const base = withV1(V1_MID);
  // 1. partita normale: avvio e salvataggio come il gioco
  const saves = mgr(base), b = saves.load(), gs = new GameState(() => {}, saves, b);
  const qs = new QuestCore({ world: { eggs: [], targets: [] }, gs, hooks: { toast() {}, sound() {}, egg() {}, ring() {} } });
  gs.save(); const before = normalKeys(base); const story = JSON.stringify(gs.story);
  // 2. laboratorio sullo stesso archivio: missione completa, riavvii
  let g = setup(base); assert.equal(g.lab.bootStatus, 'new', 'la v1 normale non viene migrata nel laboratorio');
  toTalk(g); finishPilot(g.session); tick(g); g = setup(base); go(g, HALL);
  assert.equal(g.lab.done, true);
  assert.deepEqual(normalKeys(base), before, 'nessuna chiave normale scritta, cambiata o tolta');
  assert.ok(labKeys(base).length > 0 && labKeys(base).every((k) => k.startsWith(LAB_PREFIX)));
  // 3. di nuovo la partita normale: stesso stato, nessuna traccia della prova (missione, flag, ledger, monete)
  const s2 = mgr(base), b2 = s2.load(), gs2 = new GameState(() => {}, s2, b2);
  const qs2 = new QuestCore({ world: { eggs: [], targets: [] }, gs: gs2, hooks: { toast() {}, sound() {}, egg() {}, ring() {} } });
  assert.equal(JSON.stringify(gs2.story), story); assert.equal(gs2.s.coins, gs.s.coins);
  assert.equal(JSON.stringify(gs2.story).includes('lab'), false);
  assert.deepEqual(qs2.story.completed, qs.story.completed); assert.equal(qs2.quest?.id, qs.quest?.id);
  // 4. e di nuovo il laboratorio: completata, nessuna ricompensa in più
  g = setup(base); assert.equal(g.lab.done, true); assert.equal(g.lab.gs.s.coins, 100 + LAB_REWARD.coins);
  assert.equal(base.get(KEYS.v1), V1_MID, 'v1 intatta');
});

test('archivio di prova danneggiato o assente: si prosegue senza salvare, nessun dato toccato', () => {
  const base = memoryStorage(); setup(base).lab.start();
  for (const k of labKeys(base)) base.map.set(k, '{rotto');
  const snap = base.snapshot(), g = setup(base);
  assert.equal(g.lab.bootStatus, 'memory'); toTalk(g); finishPilot(g.session); tick(g); go(g, HALL);
  assert.equal(g.lab.done, true, 'si gioca in memoria'); assert.deepEqual(base.snapshot(), snap, 'nessuna scrittura');
  const m = new Lab({ storage: prefixedStorage(null), h: H }); assert.equal(m.bootStatus, 'memory'); assert.equal(m.start(), true);
});
