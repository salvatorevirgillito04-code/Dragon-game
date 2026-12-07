// Utilità comuni dei test del nucleo narrativo.
import { Registry } from '../../game/src/story/core/registry.js';
import { validateContent } from '../../game/src/story/core/validate.js';
import { Director } from '../../game/src/story/core/director.js';
import { createStoryState } from '../../game/src/story/core/state.js';
import { createTestPort } from '../../game/src/story/port.js';

// Passo di prova: termina dopo `frames` aggiornamenti; conta enter/exit e salva il progresso.
export const waitStep = {
  type: 'test.wait',
  validate: (s) => (Number.isInteger(s.frames) && s.frames > 0 ? [] : ['frames deve essere un intero > 0']),
  enter: (ctx) => { ctx.data.n ??= 0; ctx.data.enters = (ctx.data.enters || 0) + 1; },
  update: (ctx) => (++ctx.data.n >= ctx.step.frames ? 'done' : ctx.step.failAt === ctx.data.n ? 'fail' : 'running'),
  save: (ctx) => ({ n: ctx.data.n }),
  restore: (ctx, saved) => { ctx.data.n = saved.n; },
};

export const basePack = (over = {}) => ({
  id: 'test',
  acts: [{ id: 'act1', n: 1, title: 'Prova' }],
  characters: [{ id: 'arin', name: 'Arin' }, { id: 'brace', name: 'Brace' }],
  flags: [{ id: 'f.a', kind: 'story' }, { id: 'f.b', kind: 'story' }, { id: 'f.c', kind: 'choice' }, { id: 'legacy.veteran', kind: 'legacy' }],
  vars: [{ id: 'trust', initial: 0, min: 0, max: 100 }],
  missions: [
    { id: 'q1', kind: 'main', act: 1, requires: null, onStart: [{ id: 'avvio', type: 'setFlag', flag: 'f.a' }],
      steps: [{ id: 'uno', type: 'test.wait', frames: 2, effects: [{ id: 'fiducia', type: 'addVar', name: 'trust', delta: 5 }] },
              { id: 'due', type: 'test.wait', frames: 3 }],
      onComplete: [{ id: 'fine', type: 'setFlag', flag: 'f.b' }, { id: 'premio', type: 'grant', reward: { coins: 100 } }] },
    { id: 'q2', kind: 'main', act: 1, requires: { completed: 'q1' }, steps: [{ id: 'solo', type: 'test.wait', frames: 1 }], onComplete: [] },
  ],
  dialogues: [], cutscenes: [], ...over,
});

export function makeRegistry(pack = basePack(), steps = [waitStep]) {
  const reg = new Registry().loadPack(pack);
  for (const s of steps) reg.registerStepType(s);
  return reg;
}
export const validate = (pack) => validateContent(makeRegistry(pack));

export function makeDirector({ pack, reject, state } = {}) {
  const registry = makeRegistry(pack);
  const port = createTestPort({ reject });
  const dir = new Director({ registry, port, state: state || createStoryState({ contentVersion: 't' }), now: () => 1 });
  return { dir, port, registry };
}
export const run = (dir, n) => { for (let i = 0; i < n; i++) dir.update(1 / 60); };
