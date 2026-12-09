// Passo "rings": attraversa gli anelli in ordine (visibili il corrente e i due successivi).
import { dist, isPoints, timeUp, timer, checkTime, markerId } from './common.js';

const show = (ctx) => ctx.step.points.forEach((p, i) => ctx.port.marker?.update(markerId(ctx, i), {
  visible: i >= ctx.data.ring && i < ctx.data.ring + 3, current: i === ctx.data.ring,
}));

export const rings = {
  type: 'rings',
  validate: (s) => [...(isPoints(s.points) ? [] : ['points non validi']), ...(s.radius > 0 ? [] : ['radius non valido']), ...checkTime(s)],
  enter(ctx) {
    ctx.data.ring ??= 0;
    const pts = ctx.step.points;
    pts.forEach((p, i) => ctx.port.marker?.add(markerId(ctx, i), { kind: 'ring', pos: p, radius: ctx.step.radius, look: pts[i + 1] || pts[i - 1] || null, current: i === 0 }));
    show(ctx);
  },
  update(ctx, dt) {
    const s = ctx.step, d = ctx.data;
    if (d.ring >= s.points.length) return 'done';
    if (timeUp(ctx, dt)) return 'fail';
    const p = s.points[d.ring];
    if (dist(ctx.port.playerPos(), p) < s.radius * 1.15) {
      d.ring++; ctx.port.sound?.('ring'); ctx.port.fx?.('ring', p);
      if (d.ring >= s.points.length) return 'done';
      show(ctx);
    }
    return 'running';
  },
  exit(ctx) { ctx.step.points.forEach((p, i) => ctx.port.marker?.remove(markerId(ctx, i))); },
  objective: (ctx) => ({ label: ctx.step.label, target: ctx.step.points[ctx.data.ring] ?? null, progress: `${ctx.data.ring}/${ctx.step.points.length}`, ...timer(ctx) }),
};
