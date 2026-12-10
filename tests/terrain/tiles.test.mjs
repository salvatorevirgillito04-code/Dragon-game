// P1 — terreno a tessere: geometria pura (Node, senza browser).
import test from 'node:test';
import assert from 'node:assert/strict';
import { heightAt, riverX, WORLD } from '../../game/src/terrain.js';
import { createNoise2D, smoothstep } from '../../game/src/noise.js';
import { TILES, TILE_SIZE, LODS, createTerrainGrid, buildTile, skirtDepth, vertexTint, tileDistance, wantedLod, LOD_DIST, tileInfo } from '../../game/src/terrainTiles.js';
import * as THREE from '../../game/vendor/three.module.js';

const SEGS = [16, 24]; // media/bassa, alta
const SAMPLE = [[0, 0], [3, 12], [7, 8], [8, 7], [15, 15], [12, 3], [5, 14]];
const top = (b) => (b.n + 1) ** 2;
const v3 = (a, k) => [a[k * 3], a[k * 3 + 1], a[k * 3 + 2]];

test('16×16 tessere da 500 m coprono esattamente il mondo (±4000 m)', () => {
  assert.equal(TILES, 16); assert.equal(TILE_SIZE, 500);
  for (const seg of SEGS) {
    const g = createTerrainGrid(seg);
    assert.equal(g.coord(0), -WORLD.size / 2); assert.equal(g.coord(TILES * seg), WORLD.size / 2);
  }
});

test('ogni vertice del terreno ha la quota di heightAt (geografia invariata)', () => {
  for (const seg of SEGS) {
    const g = createTerrainGrid(seg);
    for (const [tx, tz] of SAMPLE) for (let lod = 0; lod < LODS; lod++) {
      const b = buildTile(g, tx, tz, lod, 5);
      const st = 1 << lod, V = b.n + 1;
      for (let k = 0; k < top(b); k++) {
        const gx = tx * seg + (k % V) * st, gz = tz * seg + Math.floor(k / V) * st;
        assert.equal(b.position[k * 3 + 1], Math.fround(heightAt(g.coord(gx), g.coord(gz))), `seg ${seg} t${tx},${tz} lod${lod} v${k}`);
        assert.equal(b.position[k * 3], Math.fround(g.coord(gx))); assert.equal(b.position[k * 3 + 2], Math.fround(g.coord(gz)));
      }
    }
  }
});

test('bordi condivisi identici tra tessere vicine e tra LOD (quota, normale, colore, pesi)', () => {
  for (const seg of SEGS) {
    const g = createTerrainGrid(seg);
    const key = (b, k) => v3(b.position, k).slice(0, 1).concat(v3(b.position, k)[2]).join(',');
    for (const [tx, tz] of [[3, 4], [10, 9], [7, 7]]) for (const la of [0, 1, 2]) for (const lb of [0, 1, 2]) {
      const A = buildTile(g, tx, tz, la, 5), B = buildTile(g, tx + 1, tz, lb, 5), C = buildTile(g, tx, tz + 1, lb, 5);
      for (const N of [B, C]) {
        const map = new Map(); for (let k = 0; k < top(N); k++) map.set(key(N, k), k);
        let shared = 0;
        for (let k = 0; k < top(A); k++) {
          const o = map.get(key(A, k)); if (o === undefined) continue; shared++;
          assert.deepEqual(v3(A.position, k), v3(N.position, o)); assert.deepEqual(v3(A.normal, k), v3(N.normal, o));
          assert.deepEqual(v3(A.color, k), v3(N.color, o)); assert.deepEqual(v3(A.splat, k), v3(N.splat, o));
        }
        assert.ok(shared >= seg / 4 + 1, `punti condivisi ${shared}`);
      }
    }
  }
});

test('bordi abbassati: coprono lo scarto massimo tra LOD su tutti i lati', () => {
  for (const seg of SEGS) {
    const g = createTerrainGrid(seg);
    for (let tz = 0; tz < TILES; tz += 3) for (let tx = 0; tx < TILES; tx += 3) {
      const s = skirtDepth(g, tx, tz);
      assert.ok(s >= 1 && Number.isFinite(s));
      // scarto reale: profilo del LOD 1 e 2 interpolato contro il LOD 0 lungo i 4 lati
      const b0 = buildTile(g, tx, tz, 0, s), b1 = buildTile(g, tx, tz, 1, s), b2 = buildTile(g, tx, tz, 2, s);
      const side = (b, k) => { const r = []; for (let i = 0; i <= b.n; i++) { const [c, w] = [[i, 0], [i, b.n], [0, i], [b.n, i]][k]; r.push(b.position[(w * (b.n + 1) + c) * 3 + 1]); } return r; };
      for (let k = 0; k < 4; k++) for (const bl of [b1, b2]) {
        const r0 = side(b0, k), rl = side(bl, k), st = b0.n / bl.n;
        for (let i = 0; i <= b0.n; i++) { const a = Math.floor(i / st), f = i / st - a, h = a < bl.n ? rl[a] + (rl[a + 1] - rl[a]) * f : rl[a]; assert.ok(Math.abs(h - r0[i]) <= s, `t${tx},${tz} lato ${k} scarto ${Math.abs(h - r0[i])} > ${s}`); }
      }
      // ogni vertice del bordo è sotto il suo vertice superiore di esattamente s; triangoli del bordo rivolti verso l'esterno
      for (const b of [b0, b1, b2]) {
        const P = b.position, I = b.index, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
        for (let q = b.n * b.n * 6; q < I.length; q += 3) {
          const v = [I[q], I[q + 1], I[q + 2]].map((j) => [P[j * 3], P[j * 3 + 1], P[j * 3 + 2]]);
          const u = v[1].map((x, j) => x - v[0][j]), w = v[2].map((x, j) => x - v[0][j]);
          const nx = u[1] * w[2] - u[2] * w[1], nz = u[0] * w[1] - u[1] * w[0];
          const mx = (v[0][0] + v[1][0] + v[2][0]) / 3 - cx, mz = (v[0][2] + v[1][2] + v[2][2]) / 3 - cz;
          assert.ok(nx * mx + nz * mz > 0, `t${tx},${tz} triangolo del bordo rivolto verso l'interno`);
        }
        const tops = new Map(); for (let k = 0; k < top(b); k++) tops.set(b.position[k * 3] + ',' + b.position[k * 3 + 2], b.position[k * 3 + 1]);
        assert.equal(b.vertices - top(b), 4 * b.n);
        for (let k = top(b); k < b.vertices; k++) {
          const y0 = tops.get(b.position[k * 3] + ',' + b.position[k * 3 + 2]);
          assert.ok(y0 !== undefined, 'vertice del bordo fuori dal perimetro'); assert.ok(Math.abs(y0 - s - b.position[k * 3 + 1]) < 1e-3);
        }
      }
    }
  }
});

test('triangoli: superficie rivolta verso l\'alto, normali unitarie', () => {
  const g = createTerrainGrid(16);
  for (const [tx, tz] of SAMPLE) for (let lod = 0; lod < LODS; lod++) {
    const b = buildTile(g, tx, tz, lod, 5), P = b.position, I = b.index, nTop = b.n * b.n * 6;
    for (let q = 0; q < nTop; q += 3) {
      const [a, c, d] = [I[q], I[q + 1], I[q + 2]].map((k) => v3(P, k));
      const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      assert.ok(u[2] * w[0] - u[0] * w[2] > 0, 'triangolo capovolto');
    }
    for (let k = 0; k < b.vertices; k++) { const [x, y, z] = v3(b.normal, k); assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-5 && y > 0); }
    assert.ok(Math.max(...I) < b.vertices);
  }
});

test('colori e pesi dei materiali uguali al terreno precedente (stessa formula di world.js 0.8.2)', () => {
  // copia letterale del calcolo precedente, con THREE.Color
  const cn = createNoise2D(5), c = new THREE.Color();
  const old = (x, y, z, ny) => {
    const splat = [0, 0, 0];
    const v = cn(x * 0.01, z * 0.01) * 0.5 + 0.5, dv = Math.hypot(x - WORLD.volcano.x, z - WORLD.volcano.z), dr = Math.abs(x - riverX(z));
    const big = cn(x * 0.0011 + 40, z * 0.0011) * 0.5 + 0.5;
    if (y < 2.5) { c.setRGB(0.72, 0.67, 0.5); splat[0] = 1; }
    else {
      c.setRGB(0.24 + v * 0.07, 0.40 + v * 0.09, 0.16);
      c.lerp(new THREE.Color(0.47, 0.5, 0.24), smoothstep(0.62, 0.85, big) * 0.7);
      c.lerp(new THREE.Color(0.12, 0.24, 0.12), smoothstep(0.35, 0.12, big) * 0.6);
      if (x > 300 && z > -1800) c.lerp(new THREE.Color(0.42, 0.36, 0.26), smoothstep(0.5, 0.8, big) * 0.45);
    }
    if (x < 300 && y > 3) c.lerp(new THREE.Color(0.17, 0.3, 0.14), 0.5);
    if (z > WORLD.riverStart && dr < 75 && y > -8 && y < 20) { c.setRGB(0.55 + v * 0.08, 0.53 + v * 0.06, 0.47); splat[1] = 1; }
    if (ny < 0.78) c.lerp(new THREE.Color(0.43, 0.41, 0.39), smoothstep(0.78, 0.6, ny));
    if (y > 330 + v * 90 && ny > 0.55) { c.setRGB(0.93, 0.95, 0.98); splat[2] = 1; }
    if (dv < WORLD.volcano.r) { c.lerp(new THREE.Color(0.16, 0.14, 0.13), smoothstep(WORLD.volcano.r, WORLD.volcano.r * 0.7, dv)); if (dv < 200 && y > 300) c.setRGB(0.55, 0.18, 0.06); }
    if (y < -3) { c.setRGB(0.32, 0.34, 0.3); splat[0] = 1; splat[1] = 0; }
    return [c.r, c.g, c.b, ...splat];
  };
  const out = new Array(6);
  let n = 0;
  for (let x = -4000; x <= 4000; x += 97) for (let z = -4000; z <= 4000; z += 89) for (const ny of [0.5, 0.7, 0.9, 1]) {
    const y = heightAt(x, z); vertexTint(x, y, z, ny, out); assert.deepEqual(out, old(x, y, z, ny), `${x},${z}`); n++;
  }
  assert.ok(n > 25000);
});

test('scelta del LOD con isteresi e distanza dal riquadro', () => {
  assert.equal(wantedLod(0, 2), 0); assert.equal(wantedLod(LOD_DIST[0] + 50, 0), 0); assert.equal(wantedLod(LOD_DIST[0] + 50, 1), 1);
  assert.equal(wantedLod(LOD_DIST[0] - 50, 1), 1); assert.equal(wantedLod(LOD_DIST[0] - 100, 1), 0);
  assert.equal(wantedLod(LOD_DIST[1] + 200, 0), 2); assert.equal(wantedLod(99999, 0), 2);
  const t = { x0: 0, z0: 0, x1: 500, z1: 500, maxY: 100 };
  assert.equal(tileDistance(t, 250, 50, 250), 0); assert.equal(tileDistance(t, -300, 100, 250), 300); assert.equal(tileDistance(t, 250, 500, 250), 400);
});

test('dati per tessera: quota massima vera, soglie dei LOD coerenti con l\'errore', () => {
  for (const seg of [16, 24]) {
    const g = createTerrainGrid(seg);
    for (const [tx, tz] of [[0, 0], [4, 12], [8, 1], [7, 1], [13, 13], [15, 15]]) {
      const info = tileInfo(g, tx, tz), b = buildTile(g, tx, tz, 0, info.skirt);
      assert.equal(info.skirt, skirtDepth(g, tx, tz));
      assert.ok(Math.abs(info.maxY - b.maxY) < 1e-3, `maxY ${tx},${tz}`);
      assert.ok(info.th[0] >= LOD_DIST[0] && info.th[1] >= LOD_DIST[1] && info.th[1] >= info.th[0]);
      assert.ok(info.err[1] >= 0 && info.err[2] >= 0);
      // l'errore del LOD accettato, visto dalla soglia, resta entro 4 px sullo schermo di riferimento (540 px di focale)
      for (const l of [1, 2]) assert.ok(info.err[l] * 540 / info.th[l - 1] <= 4 + 1e-9);
    }
  }
  const th = [3000, 5000];
  assert.equal(wantedLod(2000, 0, 80, th), 0); assert.equal(wantedLod(4000, 0, 80, th), 1); assert.equal(wantedLod(6000, 0, 80, th), 2);
});
