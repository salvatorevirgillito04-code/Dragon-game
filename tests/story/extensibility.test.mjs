// Aggiungere missioni, personaggi, dialoghi e tipi di passo senza toccare il motore.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStoryRegistry, Director, createStoryState } from '../../game/src/story/index.js';
import { createTestPort } from '../../game/src/story/port.js';
import { waitStep } from './helpers.mjs';

test('un pacchetto aggiuntivo con personaggio, dialogo, flag, missione e un nuovo tipo di passo', () => {
  const extra = {
    id: 'prova',
    characters: [{ id: 'pescatore', name: 'Pescatore' }],
    flags: [{ id: 'prova.ok', kind: 'story' }],
    dialogues: [{ id: 'd.prova', start: 'a', nodes: { a: { speaker: 'pescatore', text: 'Ehi!', effects: [{ id: 'f', type: 'setFlag', flag: 'prova.ok' }] } } }],
    missions: [{ id: 'x.prova', kind: 'side', act: 1, requires: null, steps: [{ id: 'aspetta', type: 'test.wait', frames: 1, dialogue: 'd.prova' }], onComplete: [] },
      { id: 'x.dopo', kind: 'side', act: 1, requires: { flag: 'prova.ok' }, steps: [], onComplete: [] }],
  };
  const { registry, report } = createStoryRegistry({ extraPacks: [extra], stepTypes: [waitStep] });
  assert.deepEqual(report.errors, []);
  const dir = new Director({ registry, port: createTestPort(), state: createStoryState() });
  assert.ok(dir.start('x.prova')); dir.update(0);
  assert.deepEqual(dir.state.completed, ['x.prova']);
});

test('un tipo di passo non può essere registrato due volte', () => {
  assert.throws(() => createStoryRegistry({ stepTypes: [waitStep, waitStep] }), /già registrato/);
});
