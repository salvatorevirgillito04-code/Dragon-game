// Passo "altitude": sali oltre una quota.
import { timeUp, timer, checkTime } from './common.js';

export const altitude = {
  type: 'altitude',
  validate: (s) => [...(Number.isFinite(s.y) ? [] : ['y non valida']), ...checkTime(s)],
  update(ctx, dt) {
    if (timeUp(ctx, dt)) return 'fail';
    return ctx.port.playerPos().y >= ctx.step.y ? 'done' : 'running';
  },
  objective: (ctx) => ({ label: ctx.step.label, target: null, progress: `quota obiettivo ${ctx.step.y} m`, ...timer(ctx) }),
};
