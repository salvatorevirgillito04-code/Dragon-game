// F1.3 — collaudo dei personaggi principali nel browser (Chromium headless, grafica software).
// Interruttore (spento/acceso), unicità, attività, navigazione sicura, interazione (tastiera e touch),
// cambi di regione, comparsa/rimozione ripetute, invarianza dello stato narrativo, prestazioni comparative.
// Uscita: screenshot e chars-report.json in OUT (vedi serve.cjs). Uso: node tests/browser/chars.cjs
// Le prestazioni misurate qui NON sono prestazioni Android reali (collaudo su dispositivo: F1.7).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { REPO, serve, outDir } = require('./serve.cjs');
const ROOT = path.join(REPO, 'game');
const OUT = outDir();
const report = { checks: [], perf: {}, memory: {}, shots: [] };
let failed = 0;
const check = (name, ok, info) => { report.checks.push({ name, ok: !!ok, info }); if (!ok) failed++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info !== undefined ? ' — ' + JSON.stringify(info) : ''}`); };

const { open } = require('./charsKit.cjs');
const shot = async (p, name) => { const f = path.join(OUT, name); await p.screenshot({ path: f }); report.shots.push(f); };

(async () => {
  const browser = await chromium.launch({ args: ['--js-flags=--expose-gc', '--enable-precise-memory-info'] });

  const ONLY = process.env.ONLY || '';
  if (ONLY !== 'touch') {
  // ===== 1. Interruttore spento (comportamento invariato) =====
  {
    const p = await open(browser, { dev: false });
    const r = await p.evaluate(async () => {
      const t = window.__t, g = t.g;
      t.walkAt(-2300, 2110, Math.PI);
      await t.wait(1500);
      return { chars: g.chars, villagers: g.villagers.list.length, talkBtn: getComputedStyle(document.getElementById('btn-talk')).display,
        cantalk: document.body.classList.contains('cantalk'), labels: g.scene.children.filter((o) => o.isSprite).length, story: JSON.stringify(g.gs.story) };
    });
    check('interruttore spento: nessun gestore dei personaggi', r.chars === null, r.chars);
    check('interruttore spento: abitanti anonimi come prima (9 in qualità bassa: 2+1+2+1+2+1)', r.villagers === 9, r.villagers);
    check('interruttore spento: nessun pulsante PARLA, nessuno sprite', r.talkBtn === 'none' && !r.cantalk && r.labels === 0, r);
    await p.keyboard.press('KeyT'); await p.waitForTimeout(200);
    check('interruttore spento: errori JS assenti', p.errs.length === 0, p.errs);
    report.storyOff = r.story;
    await p.context().close();
  }

  // ===== 2. Interruttore acceso: presenza, unicità, attività, screenshot =====
  const p = await open(browser, { dev: true });
  const storyStart = await p.evaluate(() => JSON.stringify(window.__t.g.gs.story));
  {
    const r = await p.evaluate(async () => {
      const t = window.__t, c = t.g.chars;
      for (let i = 0; i < 60 && [...c.actors.values()].some((a) => !a.anim); i++) await t.wait(250);
      const ids = [...c.actors.keys()];
      const dup = [c.spawn('gunnar'), c.spawn('arin'), c.spawn('brace'), c.spawn('edric'), c.spawn('morven'), c.spawn('seren'), c.spawn('ytharis')];
      return { ids, dup, size: c.actors.size, issues: c.issues, loaded: [...c.actors.values()].every((a) => a.anim), states: [...c.actors.values()].map((a) => [a.id, a.brain.owner, a.runner.phase]) };
    });
    check('acceso: i quattro personaggi presenti, ciascuno una volta', JSON.stringify(r.ids.sort()) === '["dagna","gunnar","hakon","ilse"]' && r.size === 4, r.ids);
    check('nessun duplicato e nessuna comparsa di Arin, Brace, Edric, Morven, Seren, Ytharis', r.dup.every((x) => x === false), r.dup);
    check('punti di attività risolti senza problemi e modelli caricati', r.issues.length === 0 && r.loaded, r.issues);
    check('all\'avvio ognuno lavora sotto l\'autorità "activity"', r.states.every((s) => s[1] === 'activity' && s[2] === 'perform'), r.states);
  }
  // screenshot delle attività (telecamera libera, Arin lontano dall'inquadratura)
  for (const [id, label] of [['gunnar', 'fucina'], ['dagna', 'addestramento'], ['hakon', 'sala'], ['ilse', 'focolare']]) {
    const info = await p.evaluate(async (id) => {
      const t = window.__t, a = t.actor(id);
      // inquadratura di tre quarti dal lato dell'edificio/attività; Arin (e Brace) a 60 m di lato, fuori campo
      const y = a.yaw + 0.9, cx = a.pos.x + Math.sin(y) * 9, cz = a.pos.z + Math.cos(y) * 9;
      t.walkAt(a.pos.x + Math.sin(y - 1.6) * 60, a.pos.z + Math.cos(y - 1.6) * 60, y);
      t.freeCam([cx, a.pos.y + 2.6, cz], [a.pos.x, a.pos.y + 1.5, a.pos.z]);
      await t.wait(900);
      return { state: a.state, phase: a.runner.phase, anim: a.runner.step.anim, visible: a.group.visible, ground: +(a.group.position.y - t.H(a.pos.x, a.pos.z)).toFixed(3) };
    }, id);
    await shot(p, `chars-${id}-${label}.png`);
    check(`screenshot ${id}: ${info.state}/${info.anim}, visibile, appoggiato al terreno`, info.visible && ['work', 'patrol', 'idle'].includes(info.state) && Math.abs(info.ground) < 0.01, info);
  }
  // Gunnar in cammino verso la legnaia
  {
    const info = await p.evaluate(async () => {
      const t = window.__t, a = t.actor('gunnar'); a.runner.t = 0;
      await t.wait(1600);
      const y = a.yaw + 1.2;
      t.freeCam([a.pos.x + Math.sin(y) * 7, a.pos.y + 2.4, a.pos.z + Math.cos(y) * 7], [a.pos.x, a.pos.y + 1.5, a.pos.z]);
      await t.wait(500);
      return { state: a.state, speed: +a.speed.toFixed(2), step: a.runner.step.to };
    });
    await shot(p, 'chars-gunnar-cammino.png');
    check('Gunnar cammina verso il passo successivo (stato walk)', info.state === 'walk' && info.speed > 0.5, info);
  }
  await p.evaluate(() => window.__t.restoreCam());

  // ===== 3. Interazione (tastiera / PARLA) — Dagna: interazione provvisoria F1.3 (Gunnar apre il dialogo pilota, F1.4) =====
  {
    const r = await p.evaluate(async () => {
      const t = window.__t, g = t.g, c = g.chars, out = {};
      const near = (id, dist = 4) => t.approach(id, dist, 0);
      const press = async () => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyT' })); await t.wait(80); };
      let a = await near('dagna');
      out.candidate = c.candidate; out.hint = c.hint;
      // Arin di lato, così Dagna deve girarsi
      { const dx = g.ground.pos.x - a.pos.x, dz = g.ground.pos.z - a.pos.z; a.yaw = Math.atan2(dx, dz) + 1.6; } // Dagna girata di lato
      await t.wait(400);
      await press(); await t.wait(1200);
      const fy = Math.atan2(g.ground.pos.x - a.pos.x, g.ground.pos.z - a.pos.z);
      let d = fy - a.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      out.start = { active: c.active, owner: a.brain.owner, bubble: c.bubble.visible, speed: +a.speed.toFixed(3), faceErr: +Math.abs(d).toFixed(3), state: a.state };
      out.concurrent = c.startInteraction('hakon', 'button', t.ctx()); out.refusedBusy = c.metrics.refused['altra interazione in corso'] || 0;
      await t.wait(2300);
      out.end = { active: c.active, owner: a.brain.owner, bubble: c.bubble.visible, last: c.lastEnd, phase: a.runner.phase };
      // annullamenti
      const cancel = async (fn, wait = 500) => { await t.wait(800); await press(); await t.wait(200); const ok = c.active === 'dagna'; await fn(); await t.wait(wait); return { started: ok, active: c.active, last: c.lastEnd, owner: a.brain.owner }; };
      out.away = await cancel(async () => { const dx = g.ground.pos.x - a.pos.x, dz = g.ground.pos.z - a.pos.z, L = Math.hypot(dx, dz); g.ground.pos.x = a.pos.x + dx / L * 12; g.ground.pos.z = a.pos.z + dz / L * 12; });
      a = await near('dagna');
      out.menu = await cancel(async () => { g.ui.open('diario'); }, 300); g.ui.close();
      a = await near('dagna');
      out.mount = await cancel(async () => { g.ground.mount(g.flight); }, 300);
      a = await near('dagna');
      out.scripted = await cancel(async () => { a.brain.claim('scripted'); }, 300);
      out.scriptedOwner = a.brain.owner; a.brain.release('scripted'); await t.wait(200); out.resumed = a.brain.owner;
      a = await near('dagna');
      out.despawn = await cancel(async () => { c.despawn('dagna'); }, 300);
      c.refresh(); await t.wait(1500); out.respawned = !!t.actor('dagna') && c.actors.size === 4;
      // troppo lontano: niente candidato, richiesta rifiutata
      a = await near('dagna', 7.5); await t.wait(400);
      const before = c.metrics.interactions, cand0 = c.candidate, d0 = +a.dist.toFixed(2); await press(); await t.wait(300);
      out.far = { candidate: cand0, dist: d0, started: c.metrics.interactions > before, active: c.active, refused: { ...c.metrics.refused } };
      // in volo
      t.fly(a.pos.x, a.pos.y + 6, a.pos.z); await t.wait(300);
      const b2 = c.metrics.interactions; c.startInteraction('dagna', 'button', t.ctx()); out.flyRefused = c.metrics.interactions === b2 && !!c.metrics.refused['non a piedi'];
      return out;
    });
    check('PARLA/T disponibile solo vicino (candidato, suggerimento PC)', r.candidate === 'dagna' && /T/.test(r.hint), [r.candidate, r.hint]);
    check('interazione avviata: si ferma, si gira verso Arin, fumetto "…"', r.start.active === 'dagna' && r.start.owner === 'interact' && r.start.bubble && r.start.speed < 0.05 && r.start.faceErr < 0.15, r.start);
    check('una sola interazione alla volta', r.concurrent === false && r.refusedBusy >= 1, [r.concurrent, r.refusedBusy]);
    check('fine dopo 3 s e ripresa dell\'attività', r.end.active === null && r.end.owner === 'activity' && !r.end.bubble && r.end.last === 'concluso', r.end);
    check('annullata allontanandosi', r.away.started && r.away.active === null && r.away.last === 'troppo lontano' && r.away.owner === 'activity', r.away);
    check('annullata aprendo il menu', r.menu.started && r.menu.active === null && /menu|pausa/.test(r.menu.last), r.menu);
    check('annullata risalendo sul drago', r.mount.started && r.mount.active === null && r.mount.last === 'non a piedi', r.mount);
    check('controllo narrativo (scripted) ha la precedenza e poi l\'attività riprende', r.scripted.started && r.scripted.last === 'priorità superiore' && r.scriptedOwner === 'scripted' && r.resumed === 'activity', r.scripted);
    check('rimozione del personaggio durante l\'interazione: chiusura pulita e ricomparsa unica', r.despawn.started && r.despawn.active === null && r.despawn.last === 'rimosso' && r.respawned, r.despawn);
    check('oltre 6 m nessuna interazione', !r.far.candidate && !r.far.started, r.far);
    check('in volo nessuna interazione', r.flyRefused, r.flyRefused);
  }
  // screenshot dell'interazione con la telecamera normale
  {
    await p.evaluate(async () => {
      const t = window.__t, g = t.g, c = g.chars, a = t.actor('dagna');
      a.runner.i = 0; await t.approach('dagna', 4.5, 0.25);
      await t.wait(1200); c.startInteraction('dagna', 'button', t.ctx()); await t.wait(1100);
    });
    await shot(p, 'chars-interazione-dagna.png');
  }

  // ===== 4. Navigazione: niente ostacoli/acqua, niente scatti in vista, percorsi impossibili, riposizionamento =====
  {
    const r = await p.evaluate(async () => {
      const t = window.__t, g = t.g, c = g.chars, out = {};
      await t.wait(3200);
      t.walkAt(-2290, 2110, 0.3);
      t.startRec();
      const churn = setInterval(() => { for (const a of c.actors.values()) if (a.runner.phase === 'perform') a.runner.t = Math.min(a.runner.t, 0.4); }, 400);
      for (let i = 0; i < 60; i++) { g.ground.camYaw += 0.105; await t.wait(250); }
      // percorso impossibile: destinazione fuori dall'area percorribile
      const gn = t.actor('gunnar'), saved = c.spots['mercato:banco'];
      c.spots['mercato:banco'] = { x: -1200, z: 2050, faceYaw: 0 };
      const sk0 = c.metrics.skips; gn.runner.i = 3; gn.runner.phase = 'travel'; gn.runner.t = 0; gn.path = null;
      await t.wait(800); out.impossible = { skips: c.metrics.skips - sk0, step: gn.runner.i, owner: gn.brain.owner };
      c.spots['mercato:banco'] = saved;
      clearInterval(churn);
      // personaggio chiuso dentro un ostacolo mentre è in vista: nessun teletrasporto
      const hk = t.actor('hakon'); hk.runner.arrived(); hk.path = null;
      const hs = c.spots[hk.runner.step.to]; t.place(hk, hs.x, hs.z);
      t.walkAt(hk.pos.x + 40, hk.pos.z + 40, Math.atan2(-40, -40));
      t.freeCam([hk.pos.x + 12, hk.pos.y + 4, hk.pos.z + 12], [hk.pos.x, hk.pos.y + 1, hk.pos.z]);
      await t.wait(700);
      const box = { x: hk.pos.x, z: hk.pos.z, r: 2.5 }; g.world.colliders.push(box); t.test.add(box);
      const rp0 = c.metrics.repositions, p0 = hk.pos.clone();
      await t.wait(2500);
      out.inView = { repositions: c.metrics.repositions - rp0, moved: +hk.pos.distanceTo(p0).toFixed(2), inView: hk.inView };
      // la telecamera si gira: ora può riposizionarsi
      t.freeCam([hk.pos.x + 12, hk.pos.y + 4, hk.pos.z + 12], [hk.pos.x + 40, hk.pos.y + 1, hk.pos.z + 40]);
      await t.wait(2500);
      out.outView = { repositions: c.metrics.repositions - rp0, valid: c.nav.walkable(hk.pos.x, hk.pos.z), inView: hk.inView };
      g.world.colliders.splice(g.world.colliders.indexOf(box), 1);
      t.restoreCam();
      // ostacolo improvviso sul percorso: ripianificazione, mai attraversato
      t.walkAt(gn.pos.x + 25, gn.pos.z - 25, 0);
      gn.runner.i = 0; gn.runner.next(); gn.path = null;
      for (let k = 0; k < 20 && !gn.path; k++) await t.wait(100);
      const w = gn.path?.[gn.wp];
      let block = null;
      if (w) { const dx = w.x - gn.pos.x, dz = w.z - gn.pos.z, L = Math.hypot(dx, dz); block = { x: gn.pos.x + dx / L * 6, z: gn.pos.z + dz / L * 6, r: 2 }; g.world.colliders.push(block); t.test.add(block); }
      const rpl0 = c.metrics.replans, bl0 = c.metrics.blocked;
      await t.wait(6000);
      out.obstacle = { planned: !!w, replans: c.metrics.replans - rpl0, blocked: c.metrics.blocked - bl0, inside: block ? Math.hypot(gn.pos.x - block.x, gn.pos.z - block.z) < block.r : null, owner: gn.brain.owner };
      if (block) g.world.colliders.splice(g.world.colliders.indexOf(block), 1);
      out.rec = t.stopRec();
      out.metrics = { ...c.metrics, ended: undefined, refused: undefined };
      return out;
    });
    check('mai dentro edifici/ostacoli né in acqua (per fotogramma)', r.rec.invalidN === 0, { frames: r.rec.frames, invalid: r.rec.invalid });
    check('nessuno spostamento brusco in vista (>0,6 m per fotogramma)', r.rec.jumpsN === 0, { jumps: r.rec.jumps, maxStep: r.rec.maxStep });
    check('percorso impossibile: attività cambiata in sicurezza', r.impossible.skips >= 1 && r.impossible.step !== 3 && r.impossible.owner === 'activity', r.impossible);
    check('bloccato in vista: nessun riposizionamento', r.inView.repositions === 0 && r.inView.moved < 0.05, r.inView);
    check('bloccato fuori visuale: riposizionamento su punto valido', r.outView.repositions >= 1 && r.outView.valid && !r.outView.inView, r.outView);
    check('ostacolo improvviso: mai attraversato', r.obstacle.planned && r.obstacle.inside === false, r.obstacle);
    report.navMetrics = r.metrics;
  }

  // ===== 5. Cambi di regione ripetuti e comparsa/rimozione ripetute (risorse) =====
  {
    const r = await p.evaluate(async () => {
      const t = window.__t, g = t.g, c = g.chars;
      const snap = () => { window.gc?.(); return { heap: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, geo: g.renderer.info.memory.geometries, tex: g.renderer.info.memory.textures, children: g.scene.children.length, reflect: g.world.reflectHide.length }; };
      t.fly(-2300, 120, 2050); await t.wait(1500);
      const m0 = snap(), out = { region: [], m0 };
      for (let i = 0; i < 20; i++) {
        t.fly(400, 260, -3200); await t.wait(650);
        const far = { region: c.playerRegion, susp: c.metrics.suspended, vis: c.metrics.visible, size: c.actors.size };
        t.fly(-2300, 120, 2050); await t.wait(650);
        out.region.push([far, { region: c.playerRegion, susp: c.metrics.suspended, size: c.actors.size }]);
      }
      out.m1 = snap();
      for (let i = 0; i < 30; i++) { for (const id of [...c.actors.keys()]) c.despawn(id); c.refresh(); await t.wait(120); }
      for (let i = 0; i < 40 && [...c.actors.values()].some((a) => !a.anim); i++) await t.wait(100);
      await t.wait(800);
      out.m2 = snap(); out.size = c.actors.size; out.spawned = c.metrics.spawned; out.despawned = c.metrics.despawned;
      // comparsa di riserva: un personaggio fissato dalla telecamera da vicino non resta nascosto oltre LIMITS.revealMax
      // prima la telecamera sul punto di nascita, poi la ricomparsa: il personaggio non è mai fuori inquadratura
      c.despawn('gunnar'); c.refresh(); const h = t.actor('gunnar').pos.clone();
      t.walkAt(h.x + 9, h.z + 9, 0);
      t.freeCam([h.x + 7, h.y + 2.5, h.z + 7], [h.x, h.y + 1.5, h.z]); await t.wait(300);
      c.despawn('gunnar'); c.refresh();
      const gu = t.actor('gunnar'); for (let i = 0; i < 40 && !gu.anim; i++) await t.wait(50);
      const fr0 = c.metrics.forcedReveals;
      await t.wait(1000); const early = gu.revealed;
      await t.wait(2600); out.reveal = { early, late: gu.revealed, visible: gu.group.visible, forced: c.metrics.forcedReveals - fr0, inView: gu.inView };
      await t.wait(600); out.m3 = snap(); t.restoreCam();
      return out;
    });
    const farOk = r.region.every(([f, n]) => f.region !== 'Corvaldo' && f.susp === 4 && f.vis === 0 && f.size === 4 && n.region === 'Corvaldo' && n.susp === 0 && n.size === 4);
    check('20 cambi di regione: sospesi lontano, ripresi a Corvaldo, sempre 4', farOk, r.region[0]);
    check('risorse grafiche stabili dopo regioni e 30 cicli di comparsa/rimozione', r.m2.geo <= r.m0.geo && r.m2.tex <= r.m0.tex && r.m2.children === r.m0.children && r.m2.reflect === r.m0.reflect && r.size === 4, { m0: r.m0, m1: r.m1, m2: r.m2 });
    check('memoria JS senza crescita significativa (<5 MB)', r.m2.heap === null || r.m2.heap - r.m0.heap < 5, [r.m0.heap, r.m1.heap, r.m2.heap]);
    report.memory = { m0: r.m0, m1: r.m1, m2: r.m2, m3: r.m3, spawned: r.spawned, despawned: r.despawned };
    check('comparsa fuori visuale non blocca un personaggio necessario: nascosto a 1 s, visibile entro 3,6 s anche se inquadrato', r.reveal.early === false && r.reveal.late && r.reveal.visible && r.reveal.forced === 1, r.reveal);
    // risorse condivise (geometrie e texture dei modelli) non liberate: dopo la ricomparsa e il disegno i conti tornano, senza crescere
    check('risorse condivise intatte: dopo il disegno geometrie uguali e texture non oltre l\'inizio', r.m3.geo === r.m0.geo && r.m3.tex <= r.m0.tex && r.m3.tex >= r.m2.tex, { m0: r.m0, m2: r.m2, m3: r.m3 });
  }

  // ===== 6. Stato narrativo e salvataggi invariati =====
  {
    const r = await p.evaluate(() => ({ story: JSON.stringify(window.__t.g.gs.story), keys: [...window.__keys], extra: Object.keys(window.__t.g.gs.s).filter((k) => /char|npc/i.test(k)) }));
    check('nessuna scrittura nello stato narrativo', r.story === storyStart, null);
    check('nessuna chiave nuova in localStorage, nessun campo nuovo nel salvataggio', r.keys.every((k) => /vaelmar/.test(k)) && r.extra.length === 0, r.keys);
    check('nessun errore JS (acceso)', p.errs.length === 0, p.errs);
  }
  await p.context().close();
  }

  // ===== 7. Touch: PARLA, tocco sul personaggio, trascinamento, multitouch, joystick =====
  if (ONLY !== 'main') {
    const p2 = await open(browser, { dev: true, touch: true });
    // attende alcuni fotogrammi del gioco (la grafica software può andare a ~1 fps)
    const frames = (n = 4) => p2.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
    const cdp = await p2.context().newCDPSession(p2);
    // orari espliciti degli eventi: la durata del gesto non dipende dalla lentezza della grafica software
    let clock = Date.now() / 1000;
    // il primo dito di un gesto parte da "adesso"; gli eventi successivi dello stesso gesto seguono a +dt
    const touch = (type, pts, dt = 0.06) => { clock = type === 'touchStart' && pts.length === 1 ? Math.max(clock + dt, Date.now() / 1000) : clock + dt; return cdp.send('Input.dispatchTouchEvent', { type, timestamp: clock, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) }); };
    const setup = async () => p2.evaluate(async () => {
      const t = window.__t, c = t.g.chars, a = t.actor('gunnar');
      for (let i = 0; i < 40 && !a.anim; i++) await t.wait(250);
      a.runner.i = 0; await t.approach('gunnar', 5, 0.35); await t.wait(500);
      const v = a.pos.clone(); v.y += a.spec.height * 0.6; v.project(t.cam);
      return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, n: c.metrics.interactions, btn: getComputedStyle(document.getElementById('btn-talk')).display };
    });
    const state = () => p2.evaluate(() => { const c = window.__t.g.chars; return { active: c.active, n: c.metrics.interactions, g: { ...c.gestures }, cam: window.__t.g.ground.camYaw }; });
    let s = await setup();
    check('touch: pulsante PARLA visibile solo vicino a un personaggio', s.btn === 'grid', s.btn);
    await shot(p2, 'chars-touch-parla.png');
    const bt = await p2.evaluate(() => { const r = document.getElementById('btn-talk').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await touch('touchStart', [bt]); await touch('touchEnd', []); await frames();
    let st = await state();
    check('touch: PARLA avvia l\'interazione', st.active === 'gunnar' && st.n === s.n + 1, st);
    s = await setup();
    await touch('touchStart', [[s.x, s.y]]); await touch('touchEnd', []); await frames();
    st = await state();
    check('touch: tocco sul personaggio avvia l\'interazione', st.active === 'gunnar' && st.n === s.n + 1 && st.g.tap >= 1, st);
    s = await setup();
    const cam0 = (await state()).cam;
    await touch('touchStart', [[s.x, s.y]]); await touch('touchMove', [[s.x + 20, s.y]]); await touch('touchMove', [[s.x + 60, s.y]]); await touch('touchEnd', []);
    await frames(); st = await state();
    check('touch: trascinare sul personaggio non avvia interazioni (e gira la telecamera se a destra)', st.active === null && st.n === s.n && st.g.drag >= 1 && (s.x < 0.4 * 1280 || st.cam !== cam0), { st, x: s.x });
    s = await setup();
    await touch('touchStart', [[s.x, s.y]]); await touch('touchStart', [[s.x, s.y], [s.x + 200, s.y + 50]]); await touch('touchEnd', []);
    await frames(); st = await state();
    check('touch: multitouch non avvia interazioni', st.active === null && st.n === s.n && st.g.multi >= 1, st);
    s = await setup();
    const joy = await p2.evaluate(() => { const r = document.getElementById('joy').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await touch('touchStart', [joy]); await touch('touchMove', [[joy[0], joy[1] - 30]]);
    await touch('touchStart', [[joy[0], joy[1] - 30], [s.x, s.y]]);
    const moving = await p2.evaluate(() => window.__t.g.input.touch.active);
    await touch('touchEnd', []); await frames(); st = await state();
    check('touch: tocco mentre si usa il joystick non avvia interazioni; il joystick resta attivo', st.active === null && st.n === s.n && moving === true, { st, moving });
    s = await setup();
    await touch('touchStart', [[s.x, s.y]]); await touch('touchEnd', [], 0.5); await frames(); st = await state();
    check('touch: pressione lunga non avvia interazioni', st.active === null && st.n === s.n && st.g.long >= 1, st);
    s = await setup();
    await p2.evaluate(() => window.__t.g.ui.open('diario')); await p2.waitForTimeout(200);
    await p2.evaluate(() => window.__t.g.ui.close());
    await p2.evaluate(async () => { const t = window.__t; t.fly(t.g.ground.pos.x, t.g.ground.pos.y + 8, t.g.ground.pos.z); await t.wait(400); });
    await touch('touchStart', [[640, 360]]); await touch('touchEnd', []); await frames();
    st = await state();
    const btnFly = await p2.evaluate(() => getComputedStyle(document.getElementById('btn-talk')).display);
    check('touch: in volo nessuna interazione e PARLA nascosto (FUOCO al suo posto)', st.active === null && st.n === s.n && btnFly === 'none', { st, btnFly });
    check('touch: nessun errore JS', p2.errs.length === 0, p2.errs);
    await p2.context().close();
  }

  fs.writeFileSync(path.join(OUT, 'chars-report.json'), JSON.stringify(report, null, 1));
  console.log(`\n${report.checks.length - failed}/${report.checks.length} controlli superati · report: ${path.join(OUT, 'chars-report.json')}`);
  await browser.close();
  if (failed) process.exitCode = 1;
})();
