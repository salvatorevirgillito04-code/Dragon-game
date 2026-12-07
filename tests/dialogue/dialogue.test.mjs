// F1.4 — motore dialoghi: runner, sessione, dialogo pilota (logica pura, senza browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DialogueRunner, dialogueEffectsCount } from '../../game/src/dialogue/runner.js';
import { DialogueSession, DIALOG_KEYS } from '../../game/src/dialogue/session.js';
import { PILOT_PACK, PILOT_BY_CHARACTER, pilotDialogue } from '../../game/src/dialogue/pilot.js';
import { createStoryRegistry } from '../../game/src/story/index.js';
import { MANIFEST } from '../../game/src/story/content/manifest.js';

const PILOT = pilotDialogue(PILOT_BY_CHARACTER.gunnar);

test('dialogo pilota: formato e validatore esistenti, zero errori, 4–5 nodi, nessun effetto', () => {
  const { registry, report } = createStoryRegistry({ extraPacks: [PILOT_PACK] });
  assert.deepEqual(report.errors, []);
  assert.ok(registry.dialogues.has(PILOT.id));
  const n = Object.keys(PILOT.nodes).length; assert.ok(n >= 4 && n <= 5, `nodi: ${n}`);
  assert.equal(dialogueEffectsCount(PILOT), 0);
  assert.equal(PILOT.nodes[PILOT.start].speaker, 'gunnar');
});

test('il pilota resta fuori dal manifest: registro di base senza dialoghi', () => {
  const { registry, report } = createStoryRegistry();
  assert.deepEqual(report.errors, []);
  assert.equal(registry.dialogues.size, 0);
  assert.ok(MANIFEST.packs.every((p) => !(p.dialogues || []).length));
});

test('il validatore esistente rifiuta un dialogo rotto (nodo inesistente, ciclo senza uscita)', () => {
  const bad = { id: 'dev-bad', dialogues: [{ id: 'bad.d', start: 'a', nodes: { a: { speaker: 'gunnar', text: 'x', next: 'b' }, b: { speaker: 'gunnar', text: 'y', next: 'a' }, c: { text: 'z', next: 'zz' } } }] };
  const { report } = createStoryRegistry({ extraPacks: [bad] });
  assert.ok(report.errors.some((e) => e.includes('non può terminare')));
  assert.ok(report.errors.some((e) => e.includes('nodo inesistente')));
});

test('runner: battute in ordine, scelta obbligatoria, fine', () => {
  const r = new DialogueRunner(PILOT);
  assert.equal(r.nodeId, 'saluto'); assert.equal(r.speaker, 'gunnar');
  assert.ok(r.advance().ok); assert.equal(r.nodeId, 'arin');
  assert.ok(r.advance().ok); assert.equal(r.nodeId, 'offerta');
  assert.deepEqual(r.advance(), { ok: false, why: 'serve una scelta' });
  assert.deepEqual(r.choices.map((c) => c.id), ['chiedi', 'saluta']);
  assert.ok(r.choose('chiedi').ok); assert.equal(r.nodeId, 'lavoro'); assert.ok(r.isLast);
  assert.deepEqual(r.advance(), { ok: true, done: true }); assert.ok(r.done);
  assert.equal(r.advance().ok, false);
});

test('runner: lo stesso input non avanza due volte; due input distinti sì', () => {
  const r = new DialogueRunner(PILOT);
  const s = r.step;
  assert.ok(r.advance(s).ok);
  assert.deepEqual(r.advance(s), { ok: false, why: 'già avanzato' });
  assert.ok(r.advance(r.step).ok);
  assert.equal(r.nodeId, 'offerta');
});

test('runner: effetti rifiutati con il director scollegato; dialogo non valido rifiutato', () => {
  const withFx = { id: 'fx', start: 'a', nodes: { a: { text: 'x', next: null, effects: [{ id: 'e1', type: 'flag', flag: 'met.gunnar', value: true }] } } };
  assert.throws(() => new DialogueRunner(withFx), /effetti non ammessi/);
  assert.throws(() => new DialogueRunner({ id: 'x', start: 'no', nodes: {} }), /non valido/);
});

test('runner: condizioni sulle scelte lette su una copia congelata; lo stato originale non cambia', () => {
  const d = { id: 'c', start: 'a', nodes: { a: { text: 'x', choices: [{ id: 'si', text: 's', next: null, condition: { flag: 'f1' } }, { id: 'no', text: 'n', next: null }] } } };
  const st = { flags: { f1: false }, completed: [], vars: {} }, before = JSON.stringify(st);
  const r = new DialogueRunner(d, st);
  assert.deepEqual(r.choices.map((c) => c.id), ['no']);
  assert.ok(Object.isFrozen(r.state.flags));
  st.flags.f1 = true; assert.deepEqual(r.choices.map((c) => c.id), ['no']); // la copia non segue lo stato
  st.flags.f1 = false; r.choose('no');
  assert.equal(JSON.stringify(st), before);
});

function mkSession() {
  let t = 1000; const shown = [], ends = [];
  const panel = { show: (v) => shown.push(v), hide: () => shown.push('hide') };
  const s = new DialogueSession({ resolve: (id) => (id === 'gunnar' ? PILOT : null), name: (id) => id.toUpperCase(), getState: () => ({ flags: {} }), panel, onEnd: (r, id) => ends.push([r, id]), now: () => t });
  return { s, shown, ends, tick: (ms = 16) => (t += ms), get t() { return t; } };
}

test('sessione: una sola conversazione; NPC senza dialogo non apre nulla', () => {
  const k = mkSession();
  assert.equal(k.s.open('dagna'), false);
  assert.ok(k.s.open('gunnar'));
  assert.equal(k.s.open('gunnar'), false);
  assert.equal(k.s.metrics.opened, 1);
  assert.equal(k.shown[0].speaker, 'GUNNAR'); assert.equal(k.shown[0].text, PILOT.nodes.saluto.text);
});

test('sessione: l\'input che ha aperto il dialogo non salta la prima battuta; T non avanza', () => {
  const k = mkSession(); const t0 = k.t; k.tick();
  k.s.open('gunnar');
  assert.equal(k.s.action('advance', { at: t0 }), false); // evento nato prima dell'apertura
  assert.equal(k.s.key('KeyT'), false);
  assert.ok(!DIALOG_KEYS.advance.includes('KeyT'));
  assert.equal(k.s.runner.nodeId, 'saluto');
  k.tick(); assert.ok(k.s.key('Space')); assert.equal(k.s.runner.nodeId, 'arin');
});

test('sessione: ripetizione automatica ignorata; tocco doppio sullo stesso passo = un\'azione; due tocchi = due', () => {
  const k = mkSession(); k.s.open('gunnar'); k.tick();
  assert.equal(k.s.key('Space', { repeat: true }), false);
  const step = k.s.runner.step;
  assert.ok(k.s.action('advance', { step, source: 'touch' }));
  assert.equal(k.s.action('advance', { step, source: 'mouse' }), false); // stesso gesto consegnato due volte
  assert.ok(k.s.action('advance', { step: k.s.runner.step, source: 'touch' }));
  assert.equal(k.s.runner.nodeId, 'offerta');
});

test('sessione: scelte da tasto e da pannello, fine -> chiusura unica con onEnd', () => {
  const k = mkSession(); k.s.open('gunnar'); k.tick();
  k.s.key('Enter'); k.s.key('KeyE');
  assert.equal(k.s.key('Space'), false); // serve una scelta
  assert.ok(k.s.key('Digit2')); assert.equal(k.s.runner.nodeId, 'congedo');
  assert.ok(k.s.action('advance'));
  assert.equal(k.s.isOpen, false); assert.deepEqual(k.ends, [['finito', 'gunnar']]);
  assert.equal(k.shown.at(-1), 'hide');
});

test('sessione: due cause di chiusura nello stesso fotogramma -> vale la prima, una sola chiusura', () => {
  const k = mkSession(); k.s.open('gunnar');
  assert.ok(k.s.key('Escape'));
  assert.equal(k.s.close('pausa', { fromOwner: true }), false);
  assert.equal(k.s.close('focus perso'), false);
  assert.deepEqual(k.ends, [['chiuso', 'gunnar']]);
  assert.deepEqual(k.s.metrics.closed, { chiuso: 1 });
  // chiusura decisa dal gestore dei personaggi: nessun richiamo all'indietro
  const k2 = mkSession(); k2.s.open('gunnar'); k2.s.close('menu aperto', { fromOwner: true });
  assert.deepEqual(k2.ends, []);
  // dopo la chiusura nessuna azione ha effetto e si può riaprire
  assert.equal(k2.s.action('advance'), false); assert.equal(k2.s.key('Space'), false);
  assert.ok(k2.s.open('gunnar')); assert.equal(k2.s.runner.nodeId, 'saluto');
});

test('sessione: movimento sospeso durante il dialogo e finché i comandi tenuti non vengono rilasciati', () => {
  const k = mkSession(); const inp = { keys: new Set(), touch: { active: false } };
  assert.equal(k.s.blocksMove(inp), false);
  k.s.open('gunnar'); inp.keys.add('KeyW');
  assert.equal(k.s.blocksMove(inp), true);
  k.s.close('chiuso');
  assert.equal(k.s.blocksMove(inp), true);   // W ancora premuto: non passa al gioco
  inp.keys.delete('KeyW'); inp.touch.active = true;
  assert.equal(k.s.blocksMove(inp), true);   // joystick tenuto
  inp.touch.active = false;
  assert.equal(k.s.blocksMove(inp), false);  // rilasciato: si torna normali
  inp.keys.add('KeyW'); assert.equal(k.s.blocksMove(inp), false); // nuova pressione: movimento normale
});

test('sessione: il dialogo non scrive nello stato narrativo', () => {
  const story = { flags: { a: true }, completed: ['m1.1'], vars: { x: 1 }, extra: { deep: [1, 2] } }, before = JSON.stringify(story);
  const s = new DialogueSession({ resolve: () => PILOT, name: (x) => x, getState: () => story, panel: null });
  s.open('gunnar'); s.key('Space'); s.key('Space'); s.key('Digit1'); s.key('Space');
  assert.equal(s.isOpen, false);
  assert.equal(JSON.stringify(story), before);
});

test('il modulo di collegamento al gioco si carica (import statico: un errore qui bloccherebbe l\'avvio anche a interruttore spento)', async () => {
  const m = await import('../../game/src/dialogue/index.js');
  assert.equal(typeof m.createDialogue, 'function');
  await import('../../game/src/dialogue/panel.js');
});
