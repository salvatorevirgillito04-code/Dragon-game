// Mesh del terreno a tessere (P1).
// - Tessere logiche: 16×16 da 500 m (terrainTiles.js), ognuna con il suo LOD, scelto per distanza ed errore.
// - Disegno: a blocchi di 2×2 tessere (64 blocchi, come i 64 gruppi del terreno precedente). Un blocco unisce le
//   geometrie delle sue 4 tessere, anche con LOD diversi (i bordi abbassati chiudono le fessure), e si ricostruisce
//   solo quando una di esse cambia LOD. Le draw call del terreno restano al massimo 64.
// - I LOD 0 e 1 si costruiscono quando servono, con un tetto di tempo per fotogramma; il LOD 2 di tutte le tessere
//   esiste sempre: il terreno non ha mai buchi, al massimo è meno dettagliato per pochi fotogrammi.
import * as THREE from 'three';
import { TILES, LODS, LOD_DIST, createTerrainGrid, buildTile, tileInfo, tileDistance, wantedLod } from './terrainTiles.js';

export const BLOCK = 2; // tessere per lato di un blocco di disegno

// jumpDist: spostamento oltre il quale (e al primo aggiornamento) le tessere vicine si costruiscono tutte subito,
// senza tetto: dopo un caricamento o un teletrasporto il terreno sotto il giocatore non resta grossolano.
export function createTerrain(material, seg, { budgetMs = 3, urgentDist = 600, maxUrgent = 2, dropDist = LOD_DIST[0] + 800, jumpDist = 400 } = {}) {
  const grid = createTerrainGrid(seg);
  const group = new THREE.Group(); group.name = 'terrain';
  const st = { built: [0, 0, 0], ms: [0, 0, 0], maxMs: [0, 0, 0], disposed: 0, jumps: 0, initMs: 0, rebuilds: 0, rebuildMs: 0, rebuildMaxMs: 0 };
  const tiles = [], blocks = [];

  const make = (t, lod) => {
    const a = performance.now();
    t.buf[lod] = buildTile(grid, t.tx, t.tz, lod, t.skirt);
    const ms = performance.now() - a;
    st.built[lod]++; st.ms[lod] += ms; st.maxMs[lod] = Math.max(st.maxMs[lod], ms);
  };
  const show = (t, lod) => { if (t.lod !== lod) { t.lod = lod; t.block.dirty = true; } };

  // Unisce le geometrie correnti delle tessere di un blocco in una sola mesh.
  function rebuild(bl) {
    const a = performance.now();
    let nv = 0, ni = 0;
    for (const t of bl.tiles) { const b = t.buf[t.lod]; nv += b.vertices; ni += b.index.length; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), spl = new Uint8Array(nv * 3);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let ov = 0, oi = 0, minY = Infinity, maxY = -Infinity;
    for (const t of bl.tiles) {
      const b = t.buf[t.lod];
      pos.set(b.position, ov * 3); nor.set(b.normal, ov * 3); col.set(b.color, ov * 3); spl.set(b.splat, ov * 3);
      for (let k = 0; k < b.index.length; k++) idx[oi + k] = b.index[k] + ov;
      ov += b.vertices; oi += b.index.length;
      minY = Math.min(minY, b.minY); maxY = Math.max(maxY, b.maxY);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('splat', new THREE.BufferAttribute(spl, 3)); // 0/1 in byte: nello shader arrivano come 0.0/1.0
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingBox = new THREE.Box3(new THREE.Vector3(bl.x0, minY, bl.z0), new THREE.Vector3(bl.x1, maxY, bl.z1));
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    if (bl.mesh) { bl.mesh.geometry.dispose(); bl.mesh.geometry = g; }
    else {
      bl.mesh = new THREE.Mesh(g, material);
      bl.mesh.receiveShadow = true; bl.mesh.matrixAutoUpdate = false; bl.mesh.name = `terreno ${bl.bx},${bl.bz}`;
      group.add(bl.mesh);
    }
    bl.vertices = nv; bl.dirty = false;
    const ms = performance.now() - a;
    st.rebuilds++; st.rebuildMs += ms; st.rebuildMaxMs = Math.max(st.rebuildMaxMs, ms);
  }

  const t0 = performance.now();
  const NB = TILES / BLOCK;
  for (let bz = 0; bz < NB; bz++) for (let bx = 0; bx < NB; bx++) {
    const c = (gi) => grid.coord(gi * seg * BLOCK);
    blocks.push({ bx, bz, tiles: [], mesh: null, dirty: true, vertices: 0, x0: c(bx), z0: c(bz), x1: c(bx + 1), z1: c(bz + 1) });
  }
  for (let tz = 0; tz < TILES; tz++) for (let tx = 0; tx < TILES; tx++) {
    const info = tileInfo(grid, tx, tz);
    const t = { tx, tz, skirt: info.skirt, maxY: info.maxY, th: info.th, err: info.err, buf: new Array(LODS).fill(null), lod: LODS - 1,
      dist: 0, want: LODS - 1,
      x0: grid.coord(tx * seg), z0: grid.coord(tz * seg), x1: grid.coord((tx + 1) * seg), z1: grid.coord((tz + 1) * seg),
      block: blocks[Math.floor(tz / BLOCK) * NB + Math.floor(tx / BLOCK)] };
    make(t, LODS - 1);
    t.block.tiles.push(t); tiles.push(t);
  }
  for (const bl of blocks) rebuild(bl);
  st.initMs = performance.now() - t0;

  const queue = []; let pending = 0, last = null;
  function update(cam) {
    const a = performance.now();
    queue.length = 0;
    const jump = !last || Math.hypot(cam.x - last.x, cam.y - last.y, cam.z - last.z) > jumpDist;
    if (jump) st.jumps++;
    last = { x: cam.x, y: cam.y, z: cam.z };
    for (const t of tiles) {
      t.dist = tileDistance(t, cam.x, cam.y, cam.z);
      t.want = wantedLod(t.dist, t.lod, 80, t.th);
      if (t.buf[t.want]) show(t, t.want); else queue.push(t);
    }
    queue.sort((p, q) => p.dist - q.dist);
    let done = 0, urgent = 0;
    for (const t of queue) {
      // vicino alla telecamera: fino a maxUrgent tessere anche oltre il tetto di tempo; le altre restano col LOD già pronto
      const isUrgent = t.dist < urgentDist && (jump || urgent < maxUrgent);
      if (!isUrgent && done > 0 && performance.now() - a > budgetMs) break;
      make(t, t.want); show(t, t.want); done++; if (isUrgent) urgent++;
    }
    pending = queue.length - done;
    // i LOD 0 e 1 lontani dalla telecamera si liberano (il LOD 2 resta sempre): la memoria resta limitata
    for (const t of tiles) {
      if (t.buf[0] && t.lod !== 0 && t.dist > Math.max(dropDist, t.th[0] + 800)) { t.buf[0] = null; st.disposed++; }
      if (t.buf[1] && t.lod === 2 && t.dist > t.th[1] + 800) { t.buf[1] = null; st.disposed++; }
    }
    for (const bl of blocks) if (bl.dirty) rebuild(bl);
  }

  function stats() {
    const visible = [0, 0, 0], live = [0, 0, 0]; let verts = 0, drawn = 0;
    for (const t of tiles) { visible[t.lod]++; for (let l = 0; l < LODS; l++) if (t.buf[l]) { live[l]++; verts += t.buf[l].vertices; } }
    for (const bl of blocks) drawn += bl.vertices;
    const th = (l) => tiles.map((t) => t.th[l]);
    return { tiles: tiles.length, blocks: blocks.length, seg, passoM: +grid.d.toFixed(2), lodDist: LOD_DIST, initMs: +st.initMs.toFixed(1),
      built: st.built, avgMs: st.ms.map((m, l) => +(m / Math.max(1, st.built[l])).toFixed(2)), maxMs: st.maxMs.map((m) => +m.toFixed(2)),
      rebuilds: st.rebuilds, rebuildAvgMs: +(st.rebuildMs / Math.max(1, st.rebuilds)).toFixed(2), rebuildMaxMs: +st.rebuildMaxMs.toFixed(2),
      inUse: visible, live, liveVertices: verts, drawnVertices: drawn, disposed: st.disposed, jumps: st.jumps, pending,
      soglieLod1M: { min: Math.round(Math.min(...th(0))), max: Math.round(Math.max(...th(0))) },
      soglieLod2M: { min: Math.round(Math.min(...th(1))), max: Math.round(Math.max(...th(1))) },
      skirtM: { min: +Math.min(...tiles.map((t) => t.skirt)).toFixed(1), max: +Math.max(...tiles.map((t) => t.skirt)).toFixed(1) } };
  }
  return { group, update, stats, tiles, blocks, grid };
}
