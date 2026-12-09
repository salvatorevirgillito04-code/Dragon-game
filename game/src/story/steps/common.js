// Utilità comuni dei tipi di passo. Logica pura: il gioco si raggiunge SOLO tramite ctx.port
// (playerPos, marker, sound, toast, fx, world). Nessun riferimento a Three.js.
export const dist = (p, q) => { const dx = p.x - q[0], dy = p.y - q[1], dz = p.z - q[2]; return Math.sqrt(dx * dx + dy * dy + dz * dz); };
export const isVec3 = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
export const isPoints = (a) => Array.isArray(a) && a.length > 0 && a.every(isVec3);

// Limite di tempo (corse): stesso comportamento del motore storico. Allo scadere: avviso, suono e
// fallimento del passo (politica retryStep: si riparte dal primo anello del passo).
export function timeUp(ctx, dt) {
  const s = ctx.step, d = ctx.data;
  d.elapsed = (d.elapsed || 0) + dt;
  if (!s.timeLimit || d.elapsed <= s.timeLimit) return false;
  ctx.port.toast?.('Tempo scaduto!', 'Riprova: la corsa ricomincia dal primo anello.', 'fail');
  ctx.port.sound?.('fail');
  return true;
}
export const timer = (ctx) => (ctx.step.timeLimit ? { timer: Math.max(0, ctx.step.timeLimit - (ctx.data.elapsed || 0)) } : {});
export const checkTime = (s) => (s.timeLimit === undefined || (Number.isFinite(s.timeLimit) && s.timeLimit > 0) ? [] : ['timeLimit non valido']);
export const markerId = (ctx, k) => `${ctx.mission.id}/${ctx.step.id}/${k}`;
