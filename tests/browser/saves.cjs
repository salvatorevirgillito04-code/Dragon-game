// Test nel browser (Chromium + localStorage reale) dei salvataggi F1.2: scenari B1–B8.
// Uscita: esiti in OUT/saves-results.txt (vedi serve.cjs); codice di uscita 1 se un caso fallisce.
// Uso: node tests/browser/saves.cjs
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { REPO, serve, outDir } = require('./serve.cjs');
const ROOT = path.join(REPO, 'game');
const V1 = 'vaelmar-save-v1', A = 'vaelmar-save-v2.a', B = 'vaelmar-save-v2.b';
const results = [];
const ok = (name, cond, info = '') => { results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${info ? ' — ' + info : ''}`); console.log(results.at(-1)); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  await serve(ctx, 'http://game.local', ROOT, (u) => (u.pathname === '/blank' ? { status: 200, contentType: 'text/html', body: '<html></html>' } : null));
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const dialogs = []; p.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });
  const setLS = async (obj) => { await p.goto('http://game.local/blank'); await p.evaluate((o) => { localStorage.clear(); for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); }, obj); };
  const LS = () => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
  const open = async () => {
    await p.goto('http://game.local/index.html');
    await p.waitForFunction(() => document.getElementById('savechoice') || !document.getElementById('play').disabled || /Errore/.test(document.getElementById('loading').textContent), null, { timeout: 180000 });
  };
  const ready = () => p.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 180000 });
  const base = { level: 10, xp: 742, coins: 1923, skillPoints: 3, name: 'Arin', materials: { legno: 50, ferro: 30, cristalli: 9 }, inventory: [], cosmetics: [], titles: [], abilities: [],
    dragon: { species: 'ombravento', level: 4, xp: 1, unlocked: ['ombravento'], upgrades: { ali: 0, polmoni: 0, fiamma: 0 } },
    city: { sala: 1, stalle: 1, fucina: 1, mercato: 1, torre: 1, porto: 1 }, completed: ['m1.1', 'm1.2', 'm1.3', 'm2.1'], active: 's.corsa1', eggs: [], towers: [], regions: [],
    galleonDown: true, stats: { distance: 0, playTime: 0, fireballs: 0 }, settings: { invertY: false, music: false, quality: 'bassa' }, pos: null, v: 1 };
  const V1RAW = JSON.stringify(base);

  // B1 migrazione veterano nel browser
  await setLS({ [V1]: V1RAW }); await open(); await ready();
  let ls = await LS();
  let st = await p.evaluate(() => ({ coins: __game.gs.s.coins, vet: __game.gs.story.flags['legacy.veteran'], status: __game.saves.status, seq: __game.saves.seq }));
  ok('B1 migrazione v1 → v2 (veterano)', ls[V1] === V1RAW && !!ls[A] && !!ls['vaelmar-v1-archive'] && st.coins === 1923 && st.vet === true, JSON.stringify(st));

  // B2 riavvio: nessuna nuova migrazione; dopo un autosalvataggio lo slot B è usato
  await p.evaluate(() => __game.gs.save()); await open(); await ready();
  ls = await LS(); st = await p.evaluate(() => ({ seq: __game.saves.seq, latest: __game.saves.latest }));
  ok('B2 riavvio senza nuova migrazione', ls[V1] === V1RAW && st.seq === 2 && st.latest === 'b', JSON.stringify(st));

  // B3 prestazioni (localStorage reale): salvataggio normale e con ledger da 10.000 voci
  const perf = await p.evaluate(() => {
    const g = __game, out = {};
    for (let i = 0; i < 20; i++) g.gs.save();
    const t = g.saves.timings.slice(-20), avg = (k) => +(t.reduce((a, x) => a + x[k], 0) / t.length).toFixed(3), max = (k) => Math.max(...t.map((x) => x[k]));
    out.normale = { bytes: t[0].bytes, serialize: avg('serialize'), checksum: avg('checksum'), write: avg('write'), verify: avg('verify'), maxTotal: Math.max(...t.map((x) => x.serialize + x.checksum + x.write + x.verify)) };
    const story = JSON.parse(JSON.stringify(g.gs.story)); for (let i = 0; i < 10000; i++) story.ledger[`R|mission:x${i}#ricompensa`] = { t: i, run: 1 };
    const r = g.saves.save({ game: g.gs.s, story }); out.ledger10k = r.timing;
    g.gs.save(); // torna al documento normale
    return out;
  });
  ok('B3 prestazioni misurate', true, JSON.stringify(perf));

  // B4 entrambi gli slot danneggiati → scelta; recupero dalla v1
  ls = await LS(); await setLS({ ...ls, [A]: ls[A].slice(0, 100), [B]: 'xx' }); await open();
  const choices = await p.$$eval('#savechoice [data-choice]', (bs) => bs.map((x) => x.dataset.choice));
  await p.click('#savechoice [data-choice="v1"]'); await ready();
  ls = await LS(); st = await p.evaluate(() => ({ coins: __game.gs.s.coins, q: __game.saves.quarantineKeys().length }));
  ok('B4 slot danneggiati: scelta del giocatore e recupero dalla v1', choices.join() === 'v1,new,cancel' && st.coins === 1923 && st.q === 1 && ls[V1] === V1RAW, `${choices} ${JSON.stringify(st)}`);

  // B5 recupero annullato: nessun dato toccato, nemmeno dagli autosalvataggi
  ls = await LS(); const damaged = { ...ls, [A]: 'rotto', [B]: 'rotto' }; await setLS(damaged); await open();
  await p.click('#savechoice [data-choice="cancel"]'); await ready();
  await p.evaluate(() => document.getElementById('play').click()); await p.waitForTimeout(6000);
  ok('B5 recupero annullato: archivio invariato dopo 6 s di gioco', JSON.stringify(await LS()) === JSON.stringify(damaged));

  // B6 salvataggio di una versione futura → avviso, nessuna scrittura
  await setLS(ls); await open(); await ready(); await p.evaluate(() => __game.gs.save());
  ls = await LS(); const latestKey = JSON.parse(ls[A]).meta.seq > JSON.parse(ls[B]).meta.seq ? A : B;
  const fut = JSON.parse(ls[latestKey]); fut.fmt = 3; const futLS = { ...ls, [latestKey]: JSON.stringify(fut) };
  await setLS(futLS); await open();
  const futText = await p.textContent('#savechoice'); await p.click('#savechoice [data-choice="memory"]'); await ready();
  await p.evaluate(() => document.getElementById('play').click()); await p.waitForTimeout(6000);
  const afterFut = await LS(), changed = [...new Set([...Object.keys(afterFut), ...Object.keys(futLS)])].filter((k) => afterFut[k] !== futLS[k]);
  ok('B6 formato futuro: avviso e zero scritture', /più recente/.test(futText) && changed.length === 0, changed.length ? `chiavi cambiate: ${changed.join(', ')}` : '');

  // B7 Nuova partita (conferma) → copia; ripristino da Opzioni → stato tornato; riavvio
  await setLS(ls); await open(); await ready();
  dialogs.length = 0; await p.click('#newgame'); await p.waitForTimeout(500); await open(); await ready();
  st = await p.evaluate(() => ({ coins: __game.gs.s.coins, backups: __game.saves.listBackups().length }));
  ok('B7a Nuova partita con conferma e copia di sicurezza', /copia di sicurezza/.test(dialogs[0] || '') && st.coins === 100 && st.backups === 1, `${dialogs[0]} ${JSON.stringify(st)}`);
  await p.evaluate(() => document.getElementById('play').click()); await p.waitForTimeout(800);
  await p.evaluate(() => { __game.ui.open('opzioni'); });
  await p.click('[data-restore]'); await p.waitForTimeout(500); await open(); await ready();
  st = await p.evaluate(() => ({ coins: __game.gs.s.coins, backups: __game.saves.listBackups().map((b) => b.summary.reason) }));
  ok('B7b ripristino da Opzioni (stato corrente conservato) e riavvio', st.coins === 1923 && st.backups.includes('prima del ripristino'), JSON.stringify(st));

  // B8 memoria piena simulata nel browser: avviso visibile, gioco che continua
  await p.evaluate(() => { const orig = Storage.prototype.setItem; window.__restoreSet = () => { Storage.prototype.setItem = orig; };
    Storage.prototype.setItem = function () { const e = new Error('pieno'); e.name = 'QuotaExceededError'; throw e; }; });
  await p.evaluate(() => document.getElementById('play').click()); await p.evaluate(() => __game.gs.save()); await p.waitForTimeout(300);
  const toast = await p.evaluate(() => document.body.innerText.includes('Salvataggio non riuscito'));
  await p.evaluate(() => { window.__restoreSet(); __game.gs.save(); }); await p.waitForTimeout(300);
  const back = await p.evaluate(() => document.body.innerText.includes('Salvataggio riuscito'));
  ok('B8 memoria piena: avviso e ripresa', toast && back);

  ok('nessun errore JavaScript', errs.length === 0, errs.join(' | '));
  fs.writeFileSync(path.join(outDir(), 'saves-results.txt'), results.join('\n'));
  if (results.some((r) => r.startsWith('FAIL'))) process.exitCode = 1;
  await b.close();
})().catch((e) => { console.log('ERRORE', e.message); process.exit(1); });
