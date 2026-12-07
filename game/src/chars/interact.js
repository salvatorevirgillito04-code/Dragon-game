// Regole pure dell'interazione touch (provvisoria: il personaggio si gira verso Arin e mostra "…").
export const TALK = Object.freeze({ button: 6, tap: 8, keep: 9, dur: 3, cooldown: 0.6, tapMs: 280, tapPx: 12, pickPx: 56 });

// Classifica un gesto: solo un tocco breve, quasi fermo e con un unico dito è intenzionale.
export function classifyGesture({ ms, dx, dy, pointers = 1, busy = false }) {
  if (pointers > 1 || busy) return 'multi';
  if (Math.hypot(dx, dy) > TALK.tapPx) return 'drag';
  if (ms > TALK.tapMs) return 'long';
  return 'tap';
}

// Il personaggio più vicino al punto toccato (coordinate schermo), entro pickPx
export function pickAt(points, x, y, radius = TALK.pickPx) {
  let best = null, bd = radius;
  for (const p of points) { if (!p.onScreen) continue; const d = Math.hypot(p.x - x, p.y - y); if (d <= bd) { bd = d; best = p.id; } }
  return best;
}

// Si può iniziare (o continuare) un'interazione? Restituisce null oppure il motivo del rifiuto.
export function interactBlock({ phase, uiOpen, paused, busyId, id, dist, maxDist, los, owner, suspended }) {
  if (paused) return 'pausa';
  if (phase !== 'walk') return 'non a piedi';
  if (uiOpen) return 'menu aperto';
  if (busyId && busyId !== id) return 'altra interazione in corso';
  if (suspended) return 'personaggio sospeso';
  if (!(dist <= maxDist)) return 'troppo lontano';
  if (!los) return 'non visibile';
  if (owner !== 'activity' && owner !== 'idle' && owner !== 'interact') return 'non disponibile';
  return null;
}
