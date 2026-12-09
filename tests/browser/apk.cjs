// Prova del pacchetto Android nel browser (Chromium con profilo Pixel 7, stessa origine della WebView):
// richiede prima la build (android/build.sh), che lascia gli asset in android/build/assets.
// NON sostituisce il collaudo su dispositivo reale (DT-2). Uso: node tests/browser/apk.cjs
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path');
const { REPO, serve, outDir } = require('./serve.cjs');
const ROOT = path.join(REPO, 'android', 'build', 'assets');
const OUT = outDir();
if (!fs.existsSync(path.join(ROOT, 'www', 'index.html'))) { console.error('Asset assenti: eseguire prima android/build.sh'); process.exit(2); }
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Pixel 7'], viewport: { width: 915, height: 412 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); const errs = [];
  await serve(p, 'https://appassets.androidplatform.net', ROOT);
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(() => { if (!localStorage.getItem('vaelmar-save-v1')) localStorage.setItem('vaelmar-save-v1', JSON.stringify({ settings: { quality: 'bassa' } })); });
  await p.goto('https://appassets.androidplatform.net/www/index.html');
  await p.waitForFunction(() => !document.getElementById('play').disabled || /Errore/.test(document.getElementById('loading').textContent), null, { timeout: 120000 });
  console.log(await p.textContent('#loading'));
  await p.tap('#play'); await p.waitForTimeout(1500);
  await p.evaluate(() => { const f = window.__game.flight; f.pos.set(-1500, 60, -800); f.yaw = 0.4; f.pitch = -0.15; window.__game.chase.init = false; });
  await p.waitForTimeout(3000);
  console.log('canvas px:', await p.evaluate(() => { const c = document.querySelector('canvas'); return c.width + 'x' + c.height; }));
  await p.screenshot({ path: path.join(OUT, 'apk-lago.png') });
  await p.evaluate(() => { const f = window.__game.flight; f.pos.set(-2330, 60, 1990); f.yaw = 0.6; f.pitch = 0; f.speed = 30; window.__game.chase.init = false; });
  await p.waitForTimeout(400);
  await p.tap('#btn-mount'); await p.waitForTimeout(6000);
  console.log('a piedi:', await p.evaluate(() => [window.__game.ground.phase, document.getElementById('btn-mount').textContent, document.getElementById('btn-boost').textContent, getComputedStyle(document.getElementById('btn-fire')).display]));
  await p.screenshot({ path: path.join(OUT, 'apk-a-piedi.png') });
  await p.tap('#btn-mount'); await p.waitForTimeout(800);
  console.log('di nuovo in volo:', await p.evaluate(() => [window.__game.ground.phase, document.getElementById('btn-mount').textContent]));
  await p.evaluate(() => window.__game.onBack()); await p.waitForTimeout(300);
  console.log('menu dopo Indietro:', await p.evaluate(() => window.__game.ui.isOpen), 'qualità:', await p.evaluate(() => window.__game.qName));
  console.log('versione:', await p.evaluate(() => window.__game.saves?.app));
  // F1.3: nell'APK l'interruttore dei personaggi non si accende nemmeno con ?dev=chars
  const p2 = await ctx.newPage();
  await serve(p2, 'https://appassets.androidplatform.net', ROOT);
  p2.on('pageerror', (e) => errs.push(e.message));
  await p2.goto('https://appassets.androidplatform.net/www/index.html?dev=chars');
  await p2.waitForFunction(() => !document.getElementById('play').disabled || /Errore/.test(document.getElementById('loading').textContent), null, { timeout: 120000 });
  await p2.tap('#play'); await p2.waitForTimeout(800);
  const devChars = await p2.evaluate(() => window.__game.chars);
  // F1.4: nemmeno il motore dialoghi né il pannello
  const devDlg = await p2.evaluate(() => ({ dialogue: window.__game.dialogue, panel: document.getElementById('dlg')?.classList.contains('on') }));
  console.log('dialoghi di prova nell\'APK con ?dev=chars:', devDlg.dialogue === null && !devDlg.panel ? 'spenti' : 'ACCESI');
  console.log('personaggi di prova nell\'APK con ?dev=chars:', devChars === null ? 'spenti' : 'ACCESI');
  if (devChars !== null) errs.push('interruttore dei personaggi acceso nell\'APK');
  if (devDlg.dialogue !== null || devDlg.panel) errs.push('motore dialoghi acceso nell\'APK');
  // F1.6: nemmeno il laboratorio (missione tecnica, passo Parla) né il suo archivio
  const devLab = await p2.evaluate(() => ({ lab: window.__game.lab, keys: Object.keys(localStorage).filter((k) => k.startsWith('vaelmar-lab-f1.6/')) }));
  console.log('laboratorio F1.6 nell\'APK con ?dev=chars:', devLab.lab === null && !devLab.keys.length ? 'spento' : 'ACCESO');
  if (devLab.lab !== null || devLab.keys.length) errs.push('laboratorio F1.6 acceso nell\'APK');
  console.log('errors:', errs.join(' | ') || 'none');
  await b.close();
  if (errs.length) process.exitCode = 1;
})();
