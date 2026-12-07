// Navigazione a terra dei personaggi. Pura: riceve heightAt e i collider (cerchi) dall'esterno.
// Regole: niente acqua o terreno troppo basso, niente pendenze ripide, niente edifici, dentro l'area del villaggio.
// plan() restituisce una lista di punti {x,z} oppure null se non esiste un percorso valido: il chiamante
// deve interrompere o cambiare attività (nessuna garanzia di sblocco a tempo).
export const NAV = Object.freeze({ minH: 4, maxSlope: 0.9, step: 1.25, clear: 0.9, detour: 2.6, depth: 3 });

export function createNav({ heightAt, colliders, area, minH = NAV.minH }) {
  const inCollider = (x, z, m) => {
    for (const c of colliders) { const dx = x - c.x, dz = z - c.z, r = c.r + m; if (dx * dx + dz * dz < r * r) return c; }
    return null;
  };
  const inArea = (x, z) => !area || Math.hypot(x - area.x, z - area.z) <= area.r;
  const walkable = (x, z, m = NAV.clear) => inArea(x, z) && heightAt(x, z) >= minH && !inCollider(x, z, m);

  // segmento percorribile? (il punto di partenza non viene controllato: ci si può sempre allontanare)
  function segmentClear(a, b) {
    const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(L / NAV.step));
    let ph = heightAt(a.x, a.z);
    for (let i = 1; i <= n; i++) {
      const k = i / n, x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
      if (!walkable(x, z)) return false;
      const h = heightAt(x, z);
      if (Math.abs(h - ph) / (L / n) > NAV.maxSlope) return false;
      ph = h;
    }
    return true;
  }
  // primo collider che taglia il segmento (con margine)
  function firstBlocker(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1;
    let best = null, bt = Infinity;
    for (const c of colliders) {
      const t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / L2));
      const px = a.x + dx * t - c.x, pz = a.z + dz * t - c.z, r = c.r + NAV.clear;
      if (px * px + pz * pz < r * r && t < bt) { bt = t; best = c; }
    }
    return best;
  }
  const len = (p, pts) => { let s = 0, q = p; for (const r of pts) { s += Math.hypot(r.x - q.x, r.z - q.z); q = r; } return s; };

  function plan(a, b, depth = NAV.depth) {
    if (!walkable(b.x, b.z)) return null;
    if (segmentClear(a, b)) return [{ x: b.x, z: b.z }];
    if (depth <= 0) return null;
    const c = firstBlocker(a, b);
    if (!c) return null; // bloccato dal terreno (acqua, pendenza): nessuna deviazione affidabile
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
    let best = null;
    for (const side of [1, -1]) for (const extra of [0, 1.5]) {
      const r = c.r + NAV.detour * (1 + extra);
      const d = { x: c.x + nx * side * r, z: c.z + nz * side * r };
      if (!walkable(d.x, d.z) || !segmentClear(a, d)) continue;
      const rest = plan(d, b, depth - 1);
      if (rest) { const p = [d, ...rest]; if (!best || len(a, p) < len(a, best)) best = p; break; }
    }
    return best;
  }

  // linea di vista tra due punti all'altezza degli occhi (edifici e rilievi la bloccano)
  function los(a, b, eye = 1.6) {
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
    for (const c of colliders) {
      const L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / L2));
      const px = a.x + dx * t - c.x, pz = a.z + dz * t - c.z;
      if (px * px + pz * pz < c.r * c.r && t > 0 && t < 1) return false;
    }
    const n = Math.max(1, Math.ceil(L / 2)), ya = (a.y ?? heightAt(a.x, a.z)) + eye, yb = (b.y ?? heightAt(b.x, b.z)) + eye;
    for (let i = 1; i < n; i++) { const k = i / n; if (heightAt(a.x + dx * k, a.z + dz * k) > ya + (yb - ya) * k) return false; }
    return true;
  }

  // punto percorribile più vicino (ricerca a spirale), per i riposizionamenti fuori visuale
  function nearestWalkable(p, maxR = 30) {
    if (walkable(p.x, p.z)) return { x: p.x, z: p.z };
    for (let r = 1.5; r <= maxR; r += 1.5) for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      if (walkable(x, z)) return { x, z };
    }
    return null;
  }
  return { walkable, segmentClear, plan, los, nearestWalkable, inCollider };
}
