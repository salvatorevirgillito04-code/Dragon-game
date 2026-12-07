// F1.3 — prestazioni comparative dei personaggi nel browser (Chromium headless, grafica SOFTWARE).
// Stessa scena e stessa rotazione della telecamera; per qualità: A spento · B spento + 4 abitanti anonimi in più
// (stesso numero di NPC di C) · C acceso con i 4 personaggi. NON sono prestazioni Android (collaudo su telefono: F1.7).
// Uso: node tests/browser/chars-perf.cjs  → tabella e chars-perf.json in OUT.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { outDir } = require('./serve.cjs');
const { open } = require('./charsKit.cjs');
const OUT = outDir(), report = {};
const FRAMES = +(process.env.FRAMES || 400);
(async () => {
  const browser = await chromium.launch({ args: ['--js-flags=--expose-gc', '--enable-precise-memory-info'] });
  for (const q of ['bassa', 'media']) {
    const runs = {};
    for (const sc of ['A_spento', 'B_spento_piu4anonimi', 'C_acceso_4personaggi']) {
      const pp = await open(browser, { dev: sc.startsWith('C'), quality: q });
      runs[sc] = await pp.evaluate(async ([sc, n]) => {
        const t = window.__t, g = t.g;
        if (sc.startsWith('B')) {
          const { Villagers } = await import('./src/npcs.js');
          const extra = t.extra = new Villagers(g.scene, g.world.colliders, g.qName);
          for (const v of extra.list.splice(4)) g.scene.remove(v.group);
          const ou = g.villagers.update.bind(g.villagers); g.villagers.update = (dt, p) => { ou(dt, p); extra.update(dt, p); };
        }
        t.walkAt(-2290, 2110, 0.3);
        await t.wait(5000);
        return t.measure(n);
      }, [sc, FRAMES]);
      await pp.context().close();
    }
    report[q] = runs;
    console.log(`prestazioni (${q}):`); console.table(runs);
  }

  fs.writeFileSync(path.join(OUT, 'chars-perf.json'), JSON.stringify(report, null, 1));
  await browser.close();
})();
