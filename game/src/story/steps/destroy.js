// Passo "destroy": abbatti tutti i bersagli di un gruppo del mondo (galeone, torri).
import { timeUp, timer, checkTime } from './common.js';

export const destroy = {
  type: 'destroy',
  validate: (s) => [...(typeof s.group === 'string' && s.group ? [] : ['group mancante']), ...checkTime(s)],
  update(ctx, dt) {
    if (timeUp(ctx, dt)) return 'fail';
    return ctx.port.world.targets(ctx.step.group).every((t) => !t.alive) ? 'done' : 'running';
  },
  objective(ctx) {
    const ts = ctx.port.world.targets(ctx.step.group);
    return { label: ctx.step.label, target: null, progress: `${ts.filter((t) => !t.alive).length}/${ts.length}`, targets: ts.filter((t) => t.alive).map((t) => t.pos), ...timer(ctx) };
  },
};
