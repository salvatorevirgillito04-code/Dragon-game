// Partenza e risveglio EFFETTIVI nel gioco (Chromium headless, profilo temporaneo, nessun dato reale).
// Confronta con baseline.json → partenza_risveglio_sorgente. NON è un collaudo Android.
// Uso: node tests/map/runtime.cjs   (OUT=cartella per il rapporto, come gli altri test nel browser)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { REPO, serve, outDir } = require('../browser/serve.cjs');
const BASE = require('./baseline.json');
const ROOT = path.join(REPO, 'game'), OUT = outDir();
let failed = 0; const report = { checks: [] };
const check = (name, ok, info) => { report.checks.push({ name, ok: !!ok, info }); if (!ok) failed++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} — ${JSON.stringify(info)}`); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage(); const errs = [];
  await serve(p, 'http://game.local', ROOT);
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://game.local/index.html');
  await p.waitForFunction(() => !document.getElementById('play').disabled || /Errore/.test(document.getElementById('loading').textContent), null, { timeout: 180000 });
  const before = await p.evaluate(() => { const g = window.__game; return { x: g.flight.pos.x, y: g.flight.pos.y, z: g.flight.pos.z, phase: g.ground.phase, saved: g.gs.s.pos }; });
  await p.click('#play', { timeout: 300000 }); await p.waitForTimeout(300); // grafica software: il primo fotogramma può superare i 30 s
  const start = await p.evaluate(() => { const g = window.__game; return { x: g.flight.pos.x, y: g.flight.pos.y, z: g.flight.pos.z, phase: g.ground.phase, walking: g.ground.walking }; });
  const S = BASE.partenza_risveglio_sorgente;
  check('partita nuova: nessuna posizione salvata', before.saved === null, before.saved);
  check('partenza effettiva = partenza da sorgente (±60 m: 0,3 s di volo a 50 m/s)', near(start.x, S.partenza.x, 60) && near(start.z, S.partenza.z, 60) && near(start.y, S.partenza.y, 30), start);
  check('partenza effettiva in volo (difetto documentato, non requisito)', !start.walking, start.phase);
  await p.evaluate(() => { const g = window.__game; g.flight.pos.set(1500, 700, -150); g.flight.hp = -1000; });
  await p.waitForTimeout(250);
  const re = await p.evaluate(() => { const g = window.__game; return { x: g.flight.pos.x, y: g.flight.pos.y, z: g.flight.pos.z, hp: g.flight.hp }; });
  check('risveglio effettivo = risveglio da sorgente (±60 m)', near(re.x, S.risveglio.x, 60) && near(re.z, S.risveglio.z, 60) && near(re.y, S.risveglio.y, 30) && re.hp > 0, re);
  check('nessun errore JS', errs.length === 0, errs);
  report.start = start; report.respawn = re;
  fs.writeFileSync(path.join(OUT, 'map-runtime.json'), JSON.stringify(report, null, 1));
  await browser.close();
  console.log(`${report.checks.length - failed}/${report.checks.length} controlli superati`);
  process.exitCode = failed ? 1 : 0;
})();
