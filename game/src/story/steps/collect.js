// Passo "collect": raccogli oggetti del passo (points) oppure un gruppo del mondo (group: 'eggs',
// raccolti dal gioco anche fuori dalle missioni: qui si legge soltanto il conteggio).
import { dist, isPoints, timeUp, timer, checkTime, markerId } from './common.js';

export const collect = {
  type: 'collect',
  validate: (s) => [...(s.group ? (s.group === 'eggs' ? [] : [`gruppo sconosciuto "${s.group}"`]) : [...(isPoints(s.points) ? [] : ['points non validi']), ...(s.radius > 0 ? [] : ['radius non valido'])]), ...checkTime(s)],
  enter(ctx) {
    if (ctx.step.group) return;
    ctx.data.got ??= [];
    ctx.step.points.forEach((p, i) => ctx.port.marker?.add(markerId(ctx, i), { kind: 'crystal', pos: p, visible: !ctx.data.got.includes(i) }));
  },
  update(ctx, dt) {
    const s = ctx.step, d = ctx.data;
    if (s.group === 'eggs') { const w = ctx.port.world.eggs(); return w.taken >= w.total ? 'done' : timeUp(ctx, dt) ? 'fail' : 'running'; }
    if (d.got.length >= s.points.length) return 'done';
    if (timeUp(ctx, dt)) return 'fail';
    const pos = ctx.port.playerPos();
    s.points.forEach((p, i) => {
      if (!d.got.includes(i) && dist(pos, p) < s.radius) { d.got.push(i); ctx.port.marker?.update(markerId(ctx, i), { visible: false }); ctx.port.sound?.('pickup'); }
    });
    return d.got.length >= s.points.length ? 'done' : 'running';
  },
  exit(ctx) { if (!ctx.step.group) ctx.step.points.forEach((p, i) => ctx.port.marker?.remove(markerId(ctx, i))); },
  objective(ctx) {
    const s = ctx.step, d = ctx.data, out = { label: s.label, target: null, ...timer(ctx) };
    if (s.group === 'eggs') { const w = ctx.port.world.eggs(); return { ...out, progress: `${w.taken}/${w.total}`, targets: w.left, hideTargets: true }; }
    return { ...out, progress: `${d.got.length}/${s.points.length}`, targets: s.points.filter((p, i) => !d.got.includes(i)) };
  },
};
