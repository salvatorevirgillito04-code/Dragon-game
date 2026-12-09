// F1.6 — collaudo nel browser della missione tecnica (laboratorio, solo ?dev=chars), con il passo "Parla".
// Una sola scheda/archivio per tutto il percorso: partita normale → prova → normale → prova, per dimostrare che
// i salvataggi normali non cambiano passando da una modalità all'altra e che l'archivio di prova persiste.
// Grafica software (Chromium headless). NON sostituisce la prova su telefono (F1.7).
// Uso: node tests/browser/lab.cjs
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { REPO, serve, outDir } = require('./serve.cjs');
const { HELPERS } = require('./charsKit.cjs');
const ROOT = path.join(REPO, 'game');
const OUT = outDir();
const PREFIX = 'vaelmar-lab-f1.6/';
const report = { checks: [] };
let failed = 0;
const check = (name, ok, info) => { report.checks.push({ name, ok: !!ok, info }); if (!ok) failed++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info !== undefined ? ' — ' + JSON.stringify(info) : ''}`); };

// documento normale più recente (slot v2), chiavi del laboratorio e loro valori
const SNAP = (prefix) => {
  const pick = (s) => { const v = localStorage.getItem(`vaelmar-save-v2.${s}`); return v ? JSON.parse(v) : null; };
  const d = [pick('a'), pick('b')].filter(Boolean).sort((x, y) => y.meta.seq - x.meta.seq)[0];
  const doc = d ? JSON.parse(d.payload) : null;
  const lab = Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith(prefix)).map((k) => [k, localStorage.getItem(k)]));
  return { doc, lab, v1: localStorage.getItem('vaelmar-save-v1') };
};
// campi del gioco che cambiano col solo giocare (posizione, tempo, distanza, PE del drago per il movimento): esclusi
const STABLE = (g) => { const c = JSON.parse(JSON.stringify(g)); delete c.pos; delete c.stats; delete c.v; /* v: newState nasce 1, ogni caricamento v2 lo porta allo schema 2 (migrateGame), già prima di F1.6 */ if (c.dragon) delete c.dragon.xp; return JSON.stringify(c); };
const DIFF = (a, b, p = '') => { // percorsi diversi, dopo l'esclusione dei campi di STABLE, con i due valori
  if (!p) { a = JSON.parse(STABLE(a)); b = JSON.parse(STABLE(b)); }
  if (a && b && typeof a === 'object' && typeof b === 'object') return Object.keys({ ...a, ...b }).flatMap((k) => DIFF(a[k], b[k], p + '.' + k));
  return JSON.stringify(a) === JSON.stringify(b) ? [] : [`${p}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`];
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  await serve(p, 'http://game.local', ROOT);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(() => { if (!localStorage.getItem('vaelmar-save-v1')) localStorage.setItem('vaelmar-save-v1', JSON.stringify({ settings: { quality: 'bassa' } })); });
  const load = async (dev) => {
    await p.goto('http://game.local/index.html' + (dev ? '?dev=chars' : ''));
    await p.waitForFunction(() => !document.getElementById('play').disabled || /Errore/.test(document.getElementById('loading').textContent), null, { timeout: 180000 });
    await p.evaluate(() => { window.__toasts = []; const g = window.__game, o = g.ui.toast.bind(g.ui); g.ui.toast = (a, b, c) => { window.__toasts.push(`${a}|${b}`); return o(a, b, c); }; });
    await p.evaluate(() => document.getElementById('play').click());
    await p.evaluate(HELPERS);
    await p.waitForTimeout(500);
  };
  const W = (ms) => p.evaluate((ms) => window.__t.wait(ms), ms);
  const L = () => p.evaluate(() => { const l = window.__game.lab; return l && { step: l.active?.stepId ?? null, done: l.done, coins: l.gs.s.coins, status: l.bootStatus, rev: l.story.rev, ledger: Object.keys(l.story.ledger) }; });
  const toasts = () => p.evaluate(() => window.__toasts.filter((t) => t.startsWith('[prova]')));
  const save = () => p.evaluate(() => { const g = window.__game; g.gs.s.pos = g.flight.pos.toArray(); g.gs.save(); });
  const snap = () => p.evaluate(SNAP, PREFIX);
  // Arin a piedi vicino a un edificio (fuori dal suo ingombro)
  const walkNear = (b, dz = 16) => p.evaluate(([b, dz]) => { const t = window.__t; const B = { fucina: [-2440, 1930], sala: [-2300, 2050] }[b]; t.walkAt(B[0], B[1] + dz, Math.PI); }, [b, dz]);
  // dialogo con Gunnar: T apre; Spazio, Spazio, 1, Spazio = fino in fondo (n azioni: interrotto prima)
  const talk = async (n = 4) => {
    // come t.ready della prova dialoghi: interazione precedente chiusa, Arin a 4 m da Gunnar, attesa scaduta
    const cand = await p.evaluate(async () => {
      const t = window.__t, g = t.g, c = g.chars; if (g.dialogue.session.isOpen) g.dialogue.session.close('test');
      if (c.active) c.endInteraction('test');
      await t.approach('gunnar', 4, 0); c.cool = 0; await t.wait(300); return c.candidate;
    });
    await p.keyboard.press('KeyT'); await W(300);
    const keys = ['Space', 'Space', 'Digit1', 'Space'];
    for (let i = 0; i < n; i++) { await p.keyboard.press(keys[i]); await W(250); }
    return { cand, open: await p.evaluate(() => window.__game.dialogue.session.isOpen), last: await p.evaluate(() => window.__game.dialogue.session.log.at(-1)) };
  };

  // ===== 1. Partita normale: nessun laboratorio, nessuna chiave di prova =====
  await load(false);
  // stessi spostamenti della prova (fucina, Sala): esplorazione e regioni scoperte sono gioco normale, non laboratorio
  await walkNear('fucina'); await W(800); await walkNear('sala', 18); await W(800);
  await save();
  const n1 = await snap();
  check('modalità normale: laboratorio assente, nessuna chiave di prova', (await p.evaluate(() => window.__game.lab)) === null && Object.keys(n1.lab).length === 0, Object.keys(n1.lab));
  check('modalità normale: salvataggio v2 presente (riferimento)', !!n1.doc, n1.doc && { completed: n1.doc.game.completed, active: n1.doc.game.active, rev: n1.doc.story.rev });

  // ===== 2. Modalità prova: avvio, fucina, dialogo interrotto, persistenza su Parla =====
  await load(true);
  let l = await L();
  check('prova: archivio di prova nuovo, missione tecnica avviata sulla fucina', l && l.status === 'new' && l.step === 'fucina' && !l.done, l);
  check('prova: segnalino (colonna di luce) della fucina', await p.evaluate(() => window.__game.lab.view.items.size === 1));
  await walkNear('fucina'); await W(600);
  l = await L(); check('raggiunta la fucina → passo Parla, con avviso [prova]', l.step === 'parla' && (await toasts()).includes('[prova] Obiettivo completato|Parla con Gunnar fino alla fine'), { l, t: await toasts() });
  await p.screenshot({ path: path.join(OUT, 'lab-fucina.png') });
  let r = await talk(2); await p.keyboard.press('Escape'); await W(400);
  l = await L(); check('dialogo interrotto con Esc a metà: non conta', r.cand === 'gunnar' && l.step === 'parla', { r, l });
  r = await talk(1); await p.evaluate(() => window.__game.dialogue.back()); await W(300);
  l = await L(); check('dialogo chiuso con Indietro: non conta', l.step === 'parla', l);
  r = await talk(1); await p.evaluate(() => window.__game.lab.playerDown()); await p.keyboard.press('Space'); await p.keyboard.press('Digit1'); await W(200); await p.keyboard.press('Space'); await W(400);
  l = await L(); check('morte durante il dialogo (passo ripreso): la conversazione iniziata prima non conta', l.step === 'parla' && r.cand === 'gunnar', { l, last: await p.evaluate(() => window.__game.dialogue.session.log.at(-1)) });
  await save(); const mid = await snap();
  // riavvio a metà: si riprende da Parla
  await load(true);
  l = await L(); check('riavvio a metà: archivio di prova letto, ripresa dal passo Parla', l.status === 'ok' && l.step === 'parla', l);
  r = await talk(4); await W(400);
  l = await L(); check('dialogo concluso normalmente → passo Sala', r.last?.reason === 'finito' && l.step === 'sala', { last: r.last, l });
  await p.screenshot({ path: path.join(OUT, 'lab-dopo-dialogo.png') });
  r = await talk(4); await W(300); l = await L(); check('secondo dialogo concluso: nessun avanzamento in più', l.step === 'sala' && l.rev === 4, l);
  await walkNear('sala', 18); await W(800);
  l = await L();
  check('Sala raggiunta → missione tecnica completata, ricompensa di prova una volta (monete del laboratorio)', l.done && l.step === null && l.coins === 125 && l.ledger.length === 1, l);
  const tt = await toasts();
  check('avvisi di prova marcati [prova], in ordine, una sola volta (dopo il riavvio a metà)', JSON.stringify(tt) === JSON.stringify(['[prova] Obiettivo completato|Torna alla Sala Grande', '[prova] Completata|+25 monete di prova']), tt);
  await p.screenshot({ path: path.join(OUT, 'lab-completata.png') });
  check('prova: lo stato narrativo della partita non contiene nulla del laboratorio', await p.evaluate(() => !JSON.stringify(window.__game.gs.story).includes('lab')));
  await save(); const d1 = await snap();
  check('prova: lo stato narrativo salvato della partita è identico a quello della modalità normale', JSON.stringify(d1.doc.story) === JSON.stringify(n1.doc.story));
  check('prova: progressi del gioco salvati identici (esclusi posizione, tempo/distanza, PE del drago per il movimento)', STABLE(d1.doc.game) === STABLE(n1.doc.game), DIFF(n1.doc.game, d1.doc.game));

  // riavvio dopo il completamento
  await load(true);
  l = await L(); const t2 = await toasts();
  check('riavvio dopo il completamento: completata, nessuna ricompensa né avviso in più', l.done && l.coins === 125 && l.ledger.length === 1 && t2.length === 0, { l, t2 });

  // ===== 3. Di nuovo normale: salvataggi normali invariati, archivio di prova intatto =====
  const labBefore = (await snap()).lab;
  await load(false);
  await save();
  const n2 = await snap();
  check('ritorno alla modalità normale: stato narrativo identico', JSON.stringify(n2.doc.story) === JSON.stringify(n1.doc.story), { rev1: n1.doc.story.rev, rev2: n2.doc.story.rev });
  check('ritorno alla modalità normale: progressi del gioco identici (stessi campi esclusi)', STABLE(n2.doc.game) === STABLE(n1.doc.game), DIFF(n1.doc.game, n2.doc.game));
  check('ritorno alla modalità normale: nessuna moneta, flag o missione di prova', n2.doc.game.coins === n1.doc.game.coins && !JSON.stringify(n2.doc).includes('lab.f16'));
  check('modalità normale: archivio di prova non letto né scritto', JSON.stringify(n2.lab) === JSON.stringify(labBefore) && (await p.evaluate(() => window.__game.lab)) === null);
  check('v1 mai toccata', n2.v1 === n1.v1);

  // ===== 4. Di nuovo prova: persistenza; morte vera collegata al laboratorio =====
  await load(true);
  l = await L(); check('di nuovo in prova: missione tecnica ancora completata', l.done && l.coins === 125, l);
  const death = await p.evaluate(async () => {
    const g = window.__game, t = window.__t; let n = 0; const o = g.lab.playerDown.bind(g.lab); g.lab.playerDown = () => { n++; return o(); };
    t.fly(g.flight.pos.x, 300, g.flight.pos.z); g.flight.hp = -1000; await t.wait(400); return n;
  });
  check('morte vera (Brace cade) inoltrata al laboratorio una volta', death === 1, death);
  check('nessun errore JS', errs.length === 0, errs);
  void mid; void d1;
  fs.writeFileSync(path.join(OUT, 'lab-report.json'), JSON.stringify(report, null, 1));
  console.log(`\n${report.checks.length - failed}/${report.checks.length} controlli superati`);
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
