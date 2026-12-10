// Terreno a tessere (P1): 16×16 tessere da 500 m, 3 livelli di dettaglio (LOD) e bordi abbassati.
// Modulo puro (nessun Three.js): restituisce gli array dei vertici; world.js li trasforma in mesh.
// L'altezza viene SEMPRE da heightAt: geografia, collisioni e misure non cambiano.
// Ogni punto è indicizzato su un reticolo globale (gx, gz) → coordinate identiche tra tessere vicine e tra LOD:
// stessa quota, stessa normale e stesso colore sui bordi condivisi.
import { heightAt, riverX, WORLD } from './terrain.js';
import { createNoise2D, smoothstep } from './noise.js';

export const TILES = 16;                   // tessere per lato
export const TILE_SIZE = WORLD.size / TILES; // 500 m
export const LODS = 3;                     // 0 = pieno dettaglio, 1 = metà, 2 = un quarto

const HALF = WORLD.size / 2;
const cn = createNoise2D(5);

// Colore del bioma e pesi (sabbia, ghiaia, neve) di un vertice: stessa logica del terreno precedente (world.js 0.8.2).
// out: [r, g, b, sabbia, ghiaia, neve]
export function vertexTint(x, y, z, ny, out) {
  const v = cn(x * 0.01, z * 0.01) * 0.5 + 0.5;
  const dv = Math.hypot(x - WORLD.volcano.x, z - WORLD.volcano.z);
  const dr = Math.abs(x - riverX(z));
  const big = cn(x * 0.0011 + 40, z * 0.0011) * 0.5 + 0.5;
  let r, g, b, s0 = 0, s1 = 0, s2 = 0;
  const lerp = (tr, tg, tb, a) => { r += (tr - r) * a; g += (tg - g) * a; b += (tb - b) * a; };
  if (y < 2.5) { r = 0.72; g = 0.67; b = 0.5; s0 = 1; }
  else {
    r = 0.24 + v * 0.07; g = 0.40 + v * 0.09; b = 0.16;
    lerp(0.47, 0.5, 0.24, smoothstep(0.62, 0.85, big) * 0.7);   // prati dorati
    lerp(0.12, 0.24, 0.12, smoothstep(0.35, 0.12, big) * 0.6);  // sottobosco scuro
    if (x > 300 && z > -1800) lerp(0.42, 0.36, 0.26, smoothstep(0.5, 0.8, big) * 0.45); // brughiere
  }
  if (x < 300 && y > 3) lerp(0.17, 0.3, 0.14, 0.5); // Selvafonda più scura
  if (z > WORLD.riverStart && dr < 75 && y > -8 && y < 20) { r = 0.55 + v * 0.08; g = 0.53 + v * 0.06; b = 0.47; s1 = 1; } // ghiaia
  if (ny < 0.78) lerp(0.43, 0.41, 0.39, smoothstep(0.78, 0.6, ny));
  if (y > 330 + v * 90 && ny > 0.55) { r = 0.93; g = 0.95; b = 0.98; s2 = 1; }
  if (dv < WORLD.volcano.r) {
    lerp(0.16, 0.14, 0.13, smoothstep(WORLD.volcano.r, WORLD.volcano.r * 0.7, dv));
    if (dv < 200 && y > 300) { r = 0.55; g = 0.18; b = 0.06; }
  }
  if (y < -3) { r = 0.32; g = 0.34; b = 0.3; s0 = 1; s1 = 0; }
  out[0] = r; out[1] = g; out[2] = b; out[3] = s0; out[4] = s1; out[5] = s2;
  return out;
}

// Reticolo globale: seg suddivisioni per tessera al LOD 0 (deve essere multiplo di 4).
export function createTerrainGrid(seg) {
  if (seg % 4) throw new Error('seg deve essere multiplo di 4');
  const N = TILES * seg;            // passi per lato del mondo
  const d = WORLD.size / N;         // passo del LOD 0 in metri
  const coord = (gi) => gi * d - HALF; // coordinata da indice intero: identica per tutte le tessere
  return { seg, N, d, coord };
}

// Geometria di una tessera (tx, tz in 0..15) al livello lod. Normali da differenze centrali con il passo del LOD 0,
// per tutti i LOD: sui punti condivisi sono identiche. skirt = profondità dei bordi abbassati (metri).
export function buildTile(grid, tx, tz, lod, skirt) {
  const { seg, d, coord } = grid, st = 1 << lod, n = seg / st, V = n + 1;
  const gx0 = tx * seg, gz0 = tz * seg;
  // quote con un anello esterno al passo del LOD 0 (servono alle normali)
  const hAt = (gx, gz) => heightAt(coord(gx), coord(gz));
  let hl = null, W = 0;
  if (lod === 0) { // il LOD 0 riusa i vicini del reticolo: (V+2)² chiamate invece di 5 per vertice
    W = V + 2; hl = new Float64Array(W * W);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) hl[j * W + i] = hAt(gx0 + i - 1, gz0 + j - 1);
  }
  const H = (i, j) => (hl ? hl[(j + 1) * W + (i + 1)] : null);
  const vtx = V * V, edge = 4 * n, total = vtx + edge;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3), spl = new Uint8Array(total * 3);
  const tint = new Array(6);
  let minY = Infinity, maxY = -Infinity;
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const gx = gx0 + i * st, gz = gz0 + j * st, x = coord(gx), z = coord(gz);
    let y, hL, hR, hU, hD;
    if (hl) { const ii = i * st, jj = j * st; y = H(ii, jj); hL = H(ii - 1, jj); hR = H(ii + 1, jj); hU = H(ii, jj - 1); hD = H(ii, jj + 1); }
    else { y = hAt(gx, gz); hL = hAt(gx - 1, gz); hR = hAt(gx + 1, gz); hU = hAt(gx, gz - 1); hD = hAt(gx, gz + 1); }
    let nx = (hL - hR) / (2 * d), ny = 1, nz = (hU - hD) / (2 * d);
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const k = j * V + i;
    pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
    nor[k * 3] = nx; nor[k * 3 + 1] = ny; nor[k * 3 + 2] = nz;
    vertexTint(x, y, z, ny, tint);
    col[k * 3] = tint[0]; col[k * 3 + 1] = tint[1]; col[k * 3 + 2] = tint[2];
    spl[k * 3] = tint[3]; spl[k * 3 + 1] = tint[4]; spl[k * 3 + 2] = tint[5];
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  // bordo: perimetro in senso orario, ogni vertice duplicato più in basso di `skirt`
  const ring = [];
  for (let i = 0; i < n; i++) ring.push([i, 0]);
  for (let j = 0; j < n; j++) ring.push([n, j]);
  for (let i = n; i > 0; i--) ring.push([i, n]);
  for (let j = n; j > 0; j--) ring.push([0, j]);
  ring.forEach(([i, j], e) => {
    const s = j * V + i, k = vtx + e;
    for (let c = 0; c < 3; c++) { pos[k * 3 + c] = pos[s * 3 + c]; nor[k * 3 + c] = nor[s * 3 + c]; col[k * 3 + c] = col[s * 3 + c]; spl[k * 3 + c] = spl[s * 3 + c]; }
    pos[k * 3 + 1] -= skirt;
  });
  // triangoli: stessa diagonale di PlaneGeometry (a,b,d · b,c,d) e stesso verso (normali verso l'alto)
  const idx = new Uint16Array(n * n * 6 + edge * 6);
  let q = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * V + i, b = (j + 1) * V + i, c = (j + 1) * V + i + 1, e = j * V + i + 1;
    idx[q++] = a; idx[q++] = b; idx[q++] = e; idx[q++] = b; idx[q++] = c; idx[q++] = e;
  }
  for (let e = 0; e < edge; e++) {
    const [i0, j0] = ring[e], [i1, j1] = ring[(e + 1) % edge];
    const a = j0 * V + i0, b = j1 * V + i1, a2 = vtx + e, b2 = vtx + (e + 1) % edge;
    // parete verticale rivolta verso l'esterno della tessera
    idx[q++] = a; idx[q++] = b; idx[q++] = a2; idx[q++] = b; idx[q++] = b2; idx[q++] = a2;
  }
  return { position: pos, normal: nor, color: col, splat: spl, index: idx, minY: minY - skirt, maxY, n, vertices: total,
    x0: coord(gx0), z0: coord(gz0), x1: coord(gx0 + seg), z1: coord(gz0 + seg) };
}

// Profondità dei bordi: scarto massimo, lungo i 4 lati, tra il profilo dei LOD 1 e 2 (interpolato) e il LOD 0, più 1 m.
// Con bordi di questa profondità su entrambe le tessere nessuna fessura resta aperta tra LOD diversi.
export function skirtDepth(grid, tx, tz) {
  const { seg, coord } = grid, gx0 = tx * seg, gz0 = tz * seg;
  const sides = [[(t) => [gx0 + t, gz0]], [(t) => [gx0 + seg, gz0 + t]], [(t) => [gx0 + t, gz0 + seg]], [(t) => [gx0, gz0 + t]]];
  let err = 0;
  for (const [p] of sides) {
    const h = []; for (let t = 0; t <= seg; t++) { const [gx, gz] = p(t); h.push(heightAt(coord(gx), coord(gz))); }
    for (let lod = 1; lod < LODS; lod++) {
      const st = 1 << lod;
      for (let t = 0; t <= seg; t++) { const a = Math.floor(t / st) * st, b = Math.min(seg, a + st), f = b > a ? (t - a) / (b - a) : 0; err = Math.max(err, Math.abs(h[a] + (h[b] - h[a]) * f - h[t])); }
    }
  }
  return err + 1;
}

// Dati di una tessera calcolati una volta all'avvio, sulle quote del LOD 0 (stesso costo del terreno di prima):
// - skirt: profondità dei bordi abbassati (come skirtDepth);
// - maxY: quota massima vera (serve alla distanza dalla telecamera);
// - err[l]: scarto massimo tra la superficie del LOD l (i suoi triangoli) e i punti del LOD 0;
// - th[l-1]: distanza minima a cui il LOD l è accettato: almeno LOD_DIST, e tale che err[l] resti sotto
//   ERR_PX pixel su uno schermo di riferimento (focale FOCAL_PX). Le tessere di cresta restano dettagliate più a lungo:
//   niente "salti" di centinaia di metri delle cime al cambio di LOD.
export const FOCAL_PX = 540;  // 720 px di altezza con campo visivo verticale di 68° (main.js)
export const ERR_PX = 4;
export function tileInfo(grid, tx, tz) {
  const { seg, coord } = grid, gx0 = tx * seg, gz0 = tz * seg, N = seg + 1;
  const h = new Float64Array(N * N); let maxY = -Infinity;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const y = heightAt(coord(gx0 + i), coord(gz0 + j)); h[j * N + i] = y; if (y > maxY) maxY = y; }
  const err = [0, 0, 0];
  for (let lod = 1; lod < LODS; lod++) {
    const s = 1 << lod;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const i0 = Math.min(Math.floor(i / s) * s, seg - s), j0 = Math.min(Math.floor(j / s) * s, seg - s), fx = (i - i0) / s, fz = (j - j0) / s;
      const a = h[j0 * N + i0], b = h[j0 * N + i0 + s], c = h[(j0 + s) * N + i0], e = h[(j0 + s) * N + i0 + s];
      // superficie reale del LOD: i due triangoli del quadrato, con la stessa diagonale di buildTile
      // (a = i0,j0 · b = i0+s,j0 · c = i0,j0+s · e = i0+s,j0+s; diagonale tra b e c)
      const v = fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : e + (c - e) * (1 - fx) + (b - e) * (1 - fz);
      err[lod] = Math.max(err[lod], Math.abs(v - h[j * N + i]));
    }
  }
  const th = [Math.max(LOD_DIST[0], err[1] * FOCAL_PX / ERR_PX), 0];
  th[1] = Math.max(LOD_DIST[1], err[2] * FOCAL_PX / ERR_PX, th[0]);
  return { skirt: skirtDepth(grid, tx, tz), maxY, err, th };
}

// Distanza della telecamera dal riquadro della tessera (in pianta, più il dislivello sopra la cima).
export function tileDistance(t, cx, cy, cz) {
  const dx = Math.max(t.x0 - cx, 0, cx - t.x1), dz = Math.max(t.z0 - cz, 0, cz - t.z1);
  return Math.hypot(dx, dz, Math.max(0, cy - t.maxY));
}

// LOD voluto alla distanza dist, con isteresi rispetto al LOD attuale (niente scambi continui sul confine).
// th: soglie della tessera (tileInfo); per difetto quelle comuni.
export const LOD_DIST = [1000, 2400];
export function wantedLod(dist, current, hyst = 80, th = LOD_DIST) {
  let l = 0;
  while (l < th.length && dist > th[l] + (current > l ? -hyst : hyst)) l++;
  return l;
}
