// Passo "reach": raggiungi un punto (colonna di luce).
import { dist, isVec3, timeUp, timer, checkTime, markerId } from './common.js';

export const reach = {
  type: 'reach',
  validate: (s) => [...(isVec3(s.pos) ? [] : ['pos non valida']), ...(s.radius > 0 ? [] : ['radius non valido']), ...checkTime(s)],
  enter(ctx) { ctx.port.marker?.add(markerId(ctx, 'beacon'), { kind: 'beacon', pos: ctx.step.pos, radius: ctx.step.radius }); },
  update(ctx, dt) {
    if (timeUp(ctx, dt)) return 'fail';
    return dist(ctx.port.playerPos(), ctx.step.pos) < ctx.step.radius ? 'done' : 'running';
  },
  exit(ctx) { ctx.port.marker?.remove(markerId(ctx, 'beacon')); },
  objective: (ctx) => ({ label: ctx.step.label, target: ctx.step.pos, progress: '', ...timer(ctx) }),
};
