// P1 — terreno a tessere: prestazioni e confronto visivo nel browser (Chromium headless, grafica SOFTWARE).
// Stesse scene e stesse telecamere prima e dopo una modifica. NON sono prestazioni Android (collaudo su telefono: F1.7/P13).
// Uso: TAG=prima|dopo [QUALITA=bassa,media,alta] [FRAMES=240] node tests/browser/terrain.cjs
//   → terrain-<TAG>.json e terrain-<TAG>-<qualità>-<vista>.png in OUT.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { outDir } = require('./serve.cjs');
const { open } = require('./charsKit.cjs');
const OUT = outDir(), TAG = process.env.TAG || 'run';
const FRAMES = +(process.env.FRAMES || 240);
const QS = (process.env.QUALITA || 'bassa,media,alta').split(',');
// viste fisse (posizione, punto guardato): villaggio, picchi, lago, vulcano, radente sui bordi delle tessere
const VIEWS = {
  corvaldo: [[-2300, 260, 2600], [-2300, 30, 1800]],
  picchi: [[-500, 700, -1200], [-500, 300, -3200]],
  lago: [[1500, 300, 1200], [1500, 0, -150]],
  vulcano: [[800, 500, 800], [2750, 200, 2900]],
  radente: [[-2010, 45, 2010], [-1500, 15, 1500]],
};

(async () => {
  const browser = await chromium.launch({ args: ['--js-flags=--expose-gc', '--enable-precise-memory-info'] });
  const report = { tag: TAG, frames: FRAMES, note: 'Chromium headless con grafica software: solo confronto relativo prima/dopo, non Android' };
  for (const q of QS) {
    const t0 = Date.now();
    const p = await open(browser, { quality: q });
    const loadMs = Date.now() - t0;
    const r = await p.evaluate(async ([n, views]) => {
      const t = window.__t, g = t.g, R = g.renderer;
      window.gc?.();
      const heapLoad = performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null;
      // misura su n fotogrammi; step(i) muove la telecamera o il drago
      const run = async (step) => {
        const ft = [], calls = [], tris = []; let prev = performance.now();
        await new Promise((res) => { let i = 0; const f = (now) => { ft.push(now - prev); prev = now; calls.push(R.info.render.calls); tris.push(R.info.render.triangles); step(i++); if (ft.length < n) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
        ft.shift(); const s = [...ft].sort((a, b) => b - a), avg = ft.reduce((a, b) => a + b, 0) / ft.length;
        const k = Math.max(1, Math.round(ft.length * 0.01)), low = s.slice(0, k).reduce((a, b) => a + b, 0) / k;
        const mean = (a) => Math.round(a.reduce((x, y) => x + y, 0) / a.length);
        return { fpsAvg: +(1000 / avg).toFixed(2), low1: +(1000 / low).toFixed(2), maxMs: +s[0].toFixed(1), p99Ms: +s[Math.floor(ft.length * 0.01)].toFixed(1),
          calls: mean(calls), triangles: mean(tris), geometries: R.info.memory.geometries,
          heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null };
      };
      const out = { heapLoadMB: heapLoad, terrain: g.world.terrainStats ? g.world.terrainStats() : null };
      // A — a piedi a Corvaldo, telecamera che ruota
      t.walkAt(-2290, 2110, 0.3); await t.wait(3000);
      out.piedi = await run(() => { g.ground.camYaw += 0.0131; });
      // B — in volo alto sopra il centro, rotazione
      t.fly(0, 600, 0); await t.wait(1500);
      out.volo_alto = await run(() => { g.flight.yaw += 0.0131; g.flight.pos.set(0, 600, 0); });
      // C — volo veloce: 400 m/s attraverso la mappa (8 m per fotogramma a 50 fps), cambio continuo di tessere
      t.fly(-3600, 320, 1200); await t.wait(500);
      out.volo_veloce = await run((i) => { g.flight.yaw = -Math.PI / 2; g.flight.pos.set(-3600 + i * 8 * 3, 320, 1200 - i * 4); });
      out.terrainAfter = g.world.terrainStats ? g.world.terrainStats() : null;
      // viste fisse per il confronto visivo
      t.walkAt(-2290, 2110, 0.3); await t.wait(500);
      return out;
    }, [FRAMES, VIEWS]);
    for (const [name, [pos, look]] of Object.entries(VIEWS)) {
      await p.evaluate(async ([pos, look]) => { const t = window.__t; t.walkAt(pos[0], pos[2], 0); t.freeCam(pos, look); await t.wait(1500); }, [pos, look]);
      await p.screenshot({ path: path.join(OUT, `terrain-${TAG}-${q}-${name}.png`) });
    }
    r.loadMs = loadMs; r.errors = p.errs;
    report[q] = r;
    fs.writeFileSync(path.join(OUT, `terrain-${TAG}-${q}.json`), JSON.stringify({ tag: TAG, frames: FRAMES, [q]: r }, null, 1));
    console.log(`${q}: carico ${loadMs} ms, heap ${r.heapLoadMB} MB`); console.table({ piedi: r.piedi, volo_alto: r.volo_alto, volo_veloce: r.volo_veloce });
    if (r.terrain) console.log('terreno', JSON.stringify(r.terrainAfter));
    if (p.errs.length) console.log('ERRORI', p.errs);
    await p.context().close();
  }
  fs.writeFileSync(path.join(OUT, `terrain-${TAG}.json`), JSON.stringify(report, null, 1));
  await browser.close();
})();
