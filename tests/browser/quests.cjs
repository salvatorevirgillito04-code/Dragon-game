// Regressione del gioco (game/): percorre le missioni giocabili teletrasportando il drago sugli obiettivi e
// stampa livello, PE e monete dopo ogni missione (confronto con i valori di riferimento in docs/TEST.md).
// Uscita: log e screenshot in OUT (vedi serve.cjs). Uso: node tests/browser/quests.cjs
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { REPO, serve, outDir } = require('./serve.cjs');
const ROOT = path.join(REPO, 'game');
const OUT = outDir(), LOG = path.join(OUT, 'quests-log.txt');
fs.writeFileSync(LOG, '');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await serve(p, 'http://game.local', ROOT);
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  p.on('console', (m) => { if (m.text().startsWith('T:')) fs.appendFileSync(LOG, m.text() + '\n'); });
  p.on('pageerror', (e) => errs.push('PAGEERR: ' + e.message));
  const t0 = Date.now();
  await p.addInitScript(() => { if (!localStorage.getItem('vaelmar-save-v1')) localStorage.setItem('vaelmar-save-v1', JSON.stringify({ settings: { quality: 'bassa' } })); });
  await p.goto('http://game.local/index.html');
  await p.waitForFunction(() => !document.getElementById('play').disabled || /Errore/.test(document.getElementById('loading').textContent), null, { timeout: 180000 });
  fs.appendFileSync(LOG, 'loaded\n'); console.log('load ms', Date.now() - t0, await p.textContent('#loading'));
  await p.screenshot({ path: path.join(OUT, 'quests-title.png') });
  await p.evaluate(() => document.getElementById('play').click());
  await p.waitForTimeout(1500);
  // Percorre le missioni giocabili teletrasportando il drago sugli obiettivi
  const log = await p.evaluate(async () => {
    const g = window.__game, out = [];
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const goto = async (x, y, z) => { g.flight.pos.set(x, y, z); g.flight.speed = 60; await wait(120); };
    for (let guard = 0; guard < 12 && g.qs.quest; guard++) {
      const q = g.qs.quest; out.push('START ' + q.id); console.log('T: START ' + q.id);
      while (g.qs.quest === q) {
        const s = g.qs.step; console.log('T: step ' + s.type + ' ' + (g.qs.st.ring||0) + ' pos ' + g.flight.pos.toArray().map(Math.round));
        if (s.type === 'rings') { const pnt = s.points[g.qs.st.ring]; await goto(...pnt); }
        else if (s.type === 'reach') await goto(...s.pos);
        else if (s.type === 'altitude') await goto(g.flight.pos.x, s.y + 5, g.flight.pos.z);
        else if (s.type === 'collect' && !s.group) { for (const pt of s.points) await goto(...pt); }
        else if (s.type === 'collect') { for (const e of g.world.eggs) await goto(e.position.x, e.position.y, e.position.z); }
        else if (s.type === 'destroy') {
          for (const t of g.world.targets.filter((t) => t.group === s.group && t.alive)) {
            // posizionati dietro il bersaglio e soffia
            for (let k = 0; k < 40 && t.alive; k++) {
              const yaw = 0.3; g.flight.yaw = yaw; g.flight.pitch = -0.25; g.flight.speed = 30;
              g.flight.pos.set(t.pos.x - Math.sin(yaw) * 60, t.pos.y + 15, t.pos.z - Math.cos(yaw) * 60);
              g.flight.hp = 100; g.input.buttons.fire = true; await wait(150); if (k % 10 === 0) console.log('T: shoot hp ' + t.hp.toFixed(1) + ' shots ' + g.gs.s.stats.fireballs);
            }
            g.input.buttons.fire = false;
            if (t.alive) { out.push('FAILED to destroy target'); return out; }
          }
        }
        await wait(100);
      }
      out.push('DONE ' + q.id + ' lvl ' + g.gs.s.level + ' xp ' + g.gs.s.xp + ' coins ' + g.gs.s.coins);
      if (!g.qs.quest) {
        const next = ['s.corsa1', 's.corsa2', 's.corsa3', 's.torri', 's.uova'].find((id) => !g.qs.isDone(id) && g.qs.isUnlocked(window.__game.qs.constructor.byId(id)));
        if (next) g.qs.start(next);
      }
    }
    out.push('completed: ' + g.gs.s.completed.join(','));
    out.push('dragon lvl ' + g.gs.s.dragon.level + ' eggs ' + g.gs.s.eggs.length + ' towers ' + g.gs.s.towers.length + ' unlocked ' + g.gs.s.dragon.unlocked.join(','));
    return out;
  });
  console.log(log.join('\n'));
  await p.screenshot({ path: path.join(OUT, 'quests-after.png') });
  const st = await p.evaluate(() => { const g = window.__game; return { pos: g.flight.pos.toArray().map(Math.round), speed: Math.round(g.flight.speed), hp: Math.round(g.flight.hp), active: g.gs.s.active }; });
  console.log(JSON.stringify(st));
  console.log('errors:', errs.slice(0, 20).join('\n') || 'none');
  await b.close();
  if (errs.some((e) => e.startsWith('PAGEERR'))) process.exitCode = 1;
})();
