// P1 — terreno a tessere: fusione dei blocchi di disegno e scelta dei LOD (Node, senza browser).
// terrainMesh.js importa 'three' come nel gioco (importmap): qui lo si risolve sulla copia in game/vendor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
const three = new URL('../../game/vendor/three.module.js', import.meta.url).href;
register(`data:text/javascript,export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : n(s, c); }`);
const THREE = await import('three');
const { createTerrain, BLOCK } = await import('../../game/src/terrainMesh.js');
const { TILES, LODS, buildTile } = await import('../../game/src/terrainTiles.js');

const NB = TILES / BLOCK;
const CAMS = [[-2300, 30, 2600], [0, 1200, 0], [3900, 60, -3900], [-3999, 400, 3999], [1500, 300, -150]];

// ogni blocco = esattamente le geometrie correnti delle sue 4 tessere, con indici spostati e riquadro che le contiene
function checkBlocks(T) {
  assert.equal(T.blocks.length, NB * NB);
  assert.equal(T.group.children.length, NB * NB, 'una draw call per blocco, non per tessera');
  for (const bl of T.blocks) {
    assert.equal(bl.dirty, false);
    const g = bl.mesh.geometry, P = g.attributes.position.array, I = g.index.array, bb = g.boundingBox;
    let ov = 0, oi = 0;
    for (const t of bl.tiles) {
      const b = t.buf[t.lod];
      assert.ok(b, `tessera ${t.tx},${t.tz} mostrata con un LOD non costruito`);
      for (let k = 0; k < b.position.length; k++) assert.equal(P[ov * 3 + k], Math.fround(b.position[k]));
      for (let k = 0; k < b.index.length; k++) assert.equal(I[oi + k], b.index[k] + ov);
      ov += b.vertices; oi += b.index.length;
    }
    assert.equal(ov, g.attributes.position.count); assert.equal(oi, I.length);
    for (let k = 0; k < I.length; k++) assert.ok(I[k] < ov);
    for (let k = 0; k < ov; k++) {
      assert.ok(P[k * 3] >= bb.min.x - 1e-3 && P[k * 3] <= bb.max.x + 1e-3 && P[k * 3 + 2] >= bb.min.z - 1e-3 && P[k * 3 + 2] <= bb.max.z + 1e-3);
      assert.ok(P[k * 3 + 1] >= bb.min.y - 1e-3 && P[k * 3 + 1] <= bb.max.y + 1e-3, 'vertice fuori dal riquadro: il blocco sparirebbe a torto');
    }
  }
}

test('blocchi: fusione corretta delle tessere, anche con LOD misti', () => {
  const T = createTerrain(new THREE.MeshBasicMaterial(), 16, { budgetMs: 1e9 });
  checkBlocks(T);
  let mixed = 0;
  for (const [x, y, z] of CAMS) {
    T.update({ x, y, z }); checkBlocks(T);
    for (const t of T.tiles) assert.equal(t.lod, t.want, 'con tempo illimitato ogni tessera ha il LOD voluto');
    for (const bl of T.blocks) if (new Set(bl.tiles.map((t) => t.lod)).size > 1) mixed++;
  }
  assert.ok(mixed > 0, 'il caso dei LOD misti nello stesso blocco è stato provato');
});

test('blocchi: dopo un salto di posizione le tessere vicine sono subito al LOD voluto', () => {
  const T = createTerrain(new THREE.MeshBasicMaterial(), 16); // tetto di tempo normale
  for (const [x, y, z] of CAMS) {
    T.update({ x, y, z }); // primo aggiornamento o teletrasporto: niente terreno grossolano sotto il giocatore
    for (const t of T.tiles) if (t.dist < 600) assert.equal(t.lod, t.want, `tessera ${t.tx},${t.tz} a ${t.dist.toFixed(0)} m`);
    checkBlocks(T);
  }
  assert.equal(T.stats().jumps, CAMS.length);
  // spostamento normale (volo a 8 m per fotogramma): non è un salto
  for (let i = 1; i <= 20; i++) T.update({ x: 1500 + i * 8, y: 300, z: -150 });
  assert.equal(T.stats().jumps, CAMS.length);
});

test('memoria: i LOD 0 e 1 lontani si liberano, il LOD 2 resta sempre', () => {
  const T = createTerrain(new THREE.MeshBasicMaterial(), 16, { budgetMs: 1e9 });
  T.update({ x: -3500, y: 60, z: -3500 }); T.update({ x: 3500, y: 60, z: 3500 });
  let freed = 0;
  for (const t of T.tiles) {
    assert.ok(t.buf[LODS - 1], 'LOD 2 sempre presente');
    // le soglie sono per tessera: quelle di cresta restano dettagliate più lontano
    if (t.lod !== 0 && t.dist > Math.max(1800, t.th[0] + 800)) { assert.equal(t.buf[0], null); freed++; }
    if (t.lod === 2 && t.dist > t.th[1] + 800) assert.equal(t.buf[1], null);
  }
  assert.ok(freed > 0 && T.stats().disposed > 0, 'qualcosa è stato davvero liberato');
  checkBlocks(T);
});

test('errore dei LOD: misurato sui triangoli veri della mesh, non supera err della tessera', () => {
  const T = createTerrain(new THREE.MeshBasicMaterial(), 16);
  for (const t of T.tiles.filter((_, k) => k % 7 === 0)) {
    const b0 = buildTile(T.grid, t.tx, t.tz, 0, t.skirt), n0 = b0.n;
    for (let lod = 1; lod < LODS; lod++) {
      const b = buildTile(T.grid, t.tx, t.tz, lod, t.skirt), n = b.n, s = n0 / n, P = b.position, V = n + 1;
      let worst = 0;
      for (let j = 0; j <= n0; j++) for (let i = 0; i <= n0; i++) {
        // punto del LOD 0 proiettato sul triangolo del LOD che lo contiene (indici di buildTile)
        const ci = Math.min(Math.floor(i / s), n - 1), cj = Math.min(Math.floor(j / s), n - 1), fx = i / s - ci, fz = j / s - cj;
        const y = (a, c) => P[((cj + c) * V + ci + a) * 3 + 1];
        const v = fx + fz <= 1 ? y(0, 0) + (y(1, 0) - y(0, 0)) * fx + (y(0, 1) - y(0, 0)) * fz
          : y(1, 1) + (y(0, 1) - y(1, 1)) * (1 - fx) + (y(1, 0) - y(1, 1)) * (1 - fz);
        worst = Math.max(worst, Math.abs(v - b0.position[(j * (n0 + 1) + i) * 3 + 1]));
      }
      assert.ok(worst <= t.err[lod] + 1e-3, `tessera ${t.tx},${t.tz} LOD ${lod}: ${worst} > ${t.err[lod]}`);
    }
  }
});
