// Il validatore rileva i contenuti rotti.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { basePack, validate, makeRegistry, waitStep } from './helpers.mjs';
import { validateContent } from '../../game/src/story/core/validate.js';

const has = (r, re) => assert.ok(r.errors.some((e) => re.test(e)), `atteso errore ${re}, trovati: ${r.errors.join(' | ')}`);
const withMissions = (fn) => { const p = basePack(); p.missions = fn(p.missions); return p; };
const dlg = (nodes, start = 'n1') => basePack({ dialogues: [{ id: 'd1', start, nodes }] });

test('pacchetto di prova valido', () => assert.deepEqual(validate(basePack()).errors, []));

test('id duplicati e non validi', () => {
  has(validate(withMissions((ms) => [...ms, ms[0]])), /id duplicato in missions: q1/);
  has(validate(withMissions((ms) => [{ ...ms[0], steps: [ms[0].steps[0], ms[0].steps[0]] }, ms[1]])), /id del passo duplicato/);
  has(validate(withMissions((ms) => [{ ...ms[0], steps: [{ type: 'test.wait', frames: 1 }] }, ms[1]])), /id del passo mancante/);
  has(validate(withMissions((ms) => [{ ...ms[0], onComplete: [{ id: 'x', type: 'setFlag', flag: 'f.a' }, { id: 'x', type: 'setFlag', flag: 'f.b' }] }, ms[1]])), /id effetto duplicato/);
});

test('riferimenti mancanti', () => {
  has(validate(withMissions((ms) => [ms[0], { ...ms[1], requires: { completed: 'nessuna' } }])), /missione inesistente/);
  has(validate(withMissions((ms) => [{ ...ms[0], requires: { flag: 'non.dichiarato' } }, ms[1]])), /flag non dichiarato/);
  has(validate(withMissions((ms) => [{ ...ms[0], onStart: [{ id: 'v', type: 'addVar', name: 'boh', delta: 1 }] }, ms[1]])), /variabile non dichiarata/);
  has(validate(withMissions((ms) => [{ ...ms[0], act: 9 }, ms[1]])), /atto inesistente/);
  has(validate(withMissions((ms) => [{ ...ms[0], characters: ['nessuno'] }, ms[1]])), /personaggio inesistente/);
  has(validate(withMissions((ms) => [{ ...ms[0], steps: [{ id: 'a', type: 'test.wait', frames: 1, dialogue: 'manca' }] }, ms[1]])), /dialogo inesistente/);
});

test('tipi di passo non registrati e parametri non validi', () => {
  has(validate(withMissions((ms) => [{ ...ms[0], steps: [{ id: 'a', type: 'volo' }] }, ms[1]])), /tipo di passo non registrato "volo"/);
  has(validate(withMissions((ms) => [{ ...ms[0], steps: [{ id: 'a', type: 'test.wait', frames: 0 }] }, ms[1]])), /frames deve essere/);
  has(validate(withMissions((ms) => [{ ...ms[0], steps: [{ id: 'a', type: 'test.wait', frames: 1, onFail: 'boh' }] }, ms[1]])), /onFail non valido/);
});

test('condizioni strutturalmente non valide', () => {
  has(validate(withMissions((ms) => [{ ...ms[0], requires: { all: [] } }, ms[1]])), /elenco non vuoto/);
  has(validate(withMissions((ms) => [{ ...ms[0], requires: { flag: 'f.a', completed: 'q2' } }, ms[1]])), /esattamente un operatore/);
});

test('dipendenze circolari', () => {
  has(validate(withMissions((ms) => [{ ...ms[0], requires: { completed: 'q2' } }, ms[1]])), /dipendenza circolare: (q1 → q2 → q1|q2 → q1 → q2)/);
});

test('missioni irraggiungibili (flag mai impostato, var mai modificata)', () => {
  const p = basePack();
  p.missions.push({ id: 'q3', kind: 'side', act: 1, requires: { flag: 'f.c' }, steps: [], onComplete: [] });
  p.missions.push({ id: 'q4', kind: 'side', act: 1, requires: { var: { name: 'trust', gte: 90 } }, steps: [], onComplete: [] });
  const r = validate(p);
  has(r, /missione q3: irraggiungibile/);
  assert.ok(!r.errors.some((e) => /q4/.test(e)), 'q4 è raggiungibile: q1 modifica trust');
  p.missions[0].steps[0].effects = [];
  has(validate(p), /missione q4: irraggiungibile/);
});

test('flag legacy considerati raggiungibili (impostati dalla migrazione)', () => {
  const p = basePack();
  p.missions.push({ id: 'q5', kind: 'side', act: 1, requires: { flag: 'legacy.veteran' }, steps: [], onComplete: [] });
  assert.deepEqual(validate(p).errors, []);
});

test('dialoghi: nodi inesistenti, irraggiungibili, cicli senza uscita, scelte', () => {
  assert.deepEqual(validate(dlg({ n1: { speaker: 'arin', text: 'Ciao', next: 'n2' }, n2: { speaker: 'brace', text: '…', choices: [{ id: 'si', text: 'Sì', next: null }, { id: 'no', text: 'No', next: 'n1' }] } })).errors, []);
  has(validate(dlg({ n1: { text: 'a', next: 'x' } })), /nodo inesistente "x"/);
  has(validate(dlg({ n1: { text: 'a' } }, 'zz')), /nodo iniziale/);
  has(validate(dlg({ n1: { text: 'a' }, n2: { text: 'b' } })), /nodo irraggiungibile "n2"/);
  has(validate(dlg({ n1: { text: 'a', next: 'n2' }, n2: { text: 'b', next: 'n1' } })), /non può terminare/);
  has(validate(dlg({ n1: { speaker: 'chi', text: 'a' } })), /personaggio inesistente/);
  has(validate(dlg({ n1: { text: 'a', choices: [{ id: 'x', text: 'A' }, { id: 'x', text: 'B' }] } })), /id scelta duplicato/);
  has(validate(dlg({ n1: { text: 'a', choices: [{ id: 'x', text: 'A', condition: { boh: 1 } }] } })), /esattamente un operatore/);
  has(validate(dlg({ n1: { text: '' } })), /testo mancante/);
});

test('i flag impostati dai dialoghi rendono raggiungibili le missioni', () => {
  const p = dlg({ n1: { text: 'a', choices: [{ id: 'x', text: 'A', effects: [{ id: 'e', type: 'setFlag', flag: 'f.c' }] }] } });
  p.missions[1] = { ...p.missions[1], steps: [{ id: 'solo', type: 'test.wait', frames: 1, dialogue: 'd1' }] };
  p.missions.push({ id: 'q3', kind: 'side', act: 1, requires: { flag: 'f.c' }, steps: [], onComplete: [] });
  assert.deepEqual(validateContent(makeRegistry(p, [waitStep])).errors, []);
});
