// F1.4 — collaudo del motore dialoghi nel browser (Chromium headless, grafica software).
// Apertura (T, PARLA, tocco sul personaggio) senza saltare la prima battuta; un gesto = un'azione;
// scorciatoie e conflitti con il gioco; tutte le vie di chiusura (anche due cause insieme); stato degli
// input dopo la chiusura; fumetto/nome; interruttore spento; stato narrativo e salvataggi non toccati.
// NON sostituisce la prova su telefono (tasto Indietro reale, latenza, leggibilità: F1.7).
// Uso: node tests/browser/dialogue.cjs   (ONLY=desk | touch | off per una sola parte)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { outDir } = require('./serve.cjs');
const { open } = require('./charsKit.cjs');
const OUT = outDir();
const report = { checks: [], shots: [] };
let failed = 0;
const check = (name, ok, info) => { report.checks.push({ name, ok: !!ok, info }); if (!ok) failed++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info !== undefined ? ' — ' + JSON.stringify(info) : ''}`); };
const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02;
const shot = async (p, name) => { const f = path.join(OUT, name); await p.screenshot({ path: f }); report.shots.push(f); };

// funzioni di supporto per i dialoghi, iniettate nella pagina dopo quelle dei personaggi
const DHELP = () => {
  const t = window.__t, g = t.g;
  t.dlg = (id = 'gunnar') => {
    const s = g.dialogue.session, c = g.chars, a = t.actor(id), el = document.getElementById('dlg');
    return { open: s.isOpen, node: s.runner?.nodeId ?? null, panel: el.classList.contains('on'), bodyDialog: document.body.classList.contains('dialog'),
      name: el.querySelector('.dlg-name')?.textContent, text: el.querySelector('.dlg-text')?.textContent,
      active: c.active, held: c.held, bubble: c.bubble.visible, label: a?.label ? a.label.visible : null, owner: a?.brain.owner,
      closed: { ...s.metrics.closed }, adv: s.metrics.advances, ch: s.metrics.choices, opened: s.metrics.opened, last: c.lastEnd,
      joy: g.input.touch.active, walking: g.ground.walking, phase: g.ground.phase, paused: g.paused, ui: g.ui.isOpen };
  };
  // vicino a Gunnar, pronto a parlare (interazione precedente chiusa, attesa scaduta)
  t.ready = async (id = 'gunnar', dist = 4) => {
    const c = g.chars; if (g.dialogue.session.isOpen) g.dialogue.session.close('test');
    if (c.active) c.endInteraction('test');
    await t.approach(id, dist, 0); c.cool = 0; await t.wait(300);
    return c.candidate;
  };
  t.story = () => JSON.stringify(g.gs.story);
  t.pos = () => [+g.ground.pos.x.toFixed(3), +g.ground.pos.z.toFixed(3)];
  t.rect = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, l: r.left, r: r.right, b: r.bottom, t: r.top }; };
  t.hits = (sel) => { const c = t.rect(sel), e = document.elementFromPoint(c.x, c.y); return !!e && !!e.closest('#dlg'); };
};

(async () => {
  const browser = await chromium.launch();
  const ONLY = process.env.ONLY || '';
  const SAVE_KEYS = ['__vaelmar_probe', 'vaelmar-save-v2.a', 'vaelmar-save-v2.b'];

  // ===== 1. Computer: tastiera, mouse, conflitti, chiusure =====
  if (!ONLY || ONLY === 'desk') {
    const p = await open(browser, { dev: true });
    await p.evaluate(DHELP);
    const story0 = await p.evaluate(() => window.__t.story());
    const W = (ms) => p.evaluate((ms) => window.__t.wait(ms), ms);
    const D = () => p.evaluate(() => window.__t.dlg());

    // apertura con T: prima battuta, pannello leggibile, nome nascosto, niente "…"
    let cand = await p.evaluate(() => window.__t.ready());
    await p.keyboard.press('KeyT'); await W(300);
    let d = await D();
    check('T apre il dialogo dalla prima battuta (nessun salto)', cand === 'gunnar' && d.open && d.node === 'saluto' && d.panel && /Attento alle scintille/.test(d.text), { cand, d });
    check('nome nel pannello con marcatura di prova; sopra il personaggio né nome né "…" (nessuna sovrapposizione)', d.name === '[prova] Gunnar' && d.label === false && d.bubble === false, d);
    await shot(p, 'dialogo-pc-gunnar.png');
    await W(4000); d = await D();
    check('il dialogo non scade da solo (l\'interazione resta trattenuta)', d.open && d.active === 'gunnar' && d.held && d.node === 'saluto', d);
    await p.keyboard.press('KeyT'); await W(200); d = await D();
    check('T con il dialogo aperto non avanza né apre un secondo dialogo', d.node === 'saluto' && d.opened === 1, d);

    // un tasto = un'azione; la ripetizione automatica non conta
    await p.keyboard.down('Enter'); await p.keyboard.down('Enter'); await p.keyboard.down('Enter'); await p.keyboard.up('Enter'); await W(200);
    d = await D();
    check('Invio tenuto premuto (ripetizione automatica) = un solo avanzamento', d.node === 'arin' && d.adv === 1, d);
    // clic sul pannello (puntatore libero): un clic = un'azione anche se il browser genera pointer, mouse e click
    let r = await p.evaluate(() => window.__t.rect('#dlg .dlg-text'));
    await p.mouse.click(r.x, r.y); await W(200); d = await D();
    check('un clic (mouse bloccato o libero) = un solo avanzamento', d.node === 'offerta' && d.adv === 2, d);
    await p.keyboard.press('Space'); await W(150); d = await D();
    check('con le scelte a schermo Spazio non salta la scelta', d.node === 'offerta' && d.adv === 2, d);
    await p.keyboard.press('Digit1'); await W(200); d = await D();
    check('scelta con il tasto 1', d.node === 'lavoro' && d.ch === 1, d);
    await p.keyboard.press('KeyE'); await W(400); d = await D();
    check('ultima battuta + E: dialogo finito, interazione rilasciata, nome di nuovo visibile, attività ripresa', !d.open && !d.panel && !d.bodyDialog && d.active === null && !d.held && d.label === true && d.owner === 'activity' && d.closed['finito'] === 1, d);

    // due clic distinti e ravvicinati = due azioni
    await p.evaluate(() => window.__t.ready()); await p.keyboard.press('KeyT'); await W(300);
    r = await p.evaluate(() => window.__t.rect('#dlg .dlg-text'));
    await p.mouse.click(r.x, r.y); await p.mouse.click(r.x, r.y); await W(200); d = await D();
    check('due clic distinti = due avanzamenti (la scelta appena comparsa non viene presa)', d.node === 'offerta', d);
    // mouse bloccato sul gioco (pointer lock): il clic va al canvas e avanza soltanto, non sceglie mai a caso
    const locked = await p.evaluate(() => document.pointerLockElement === document.getElementById('c'));
    r = await p.evaluate(() => window.__t.rect('#dlg .dlg-choice:nth-child(2)'));
    await p.mouse.click(r.x, r.y); await W(200); d = await D();
    check('mouse bloccato: un clic su una scelta non la seleziona (scelte con 1–3)', !locked || (d.node === 'offerta' && d.ch === 1), { locked, d });
    // mouse libero: la scelta si clicca sul pannello
    await p.evaluate(() => document.exitPointerLock()); await W(300);
    r = await p.evaluate(() => window.__t.rect('#dlg .dlg-choice:nth-child(2)'));
    await p.mouse.click(r.x, r.y); await W(200); d = await D();
    check('mouse libero: scelta con un clic sul pannello', d.node === 'congedo' && d.ch === 2, d);

    // conflitti con il gioco durante il dialogo: W non muove, G non monta, la telecamera resta libera
    const c1 = await p.evaluate(async () => {
      const t = window.__t, g = t.g; const p0 = t.pos(), yaw0 = g.ground.camYaw;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); await t.wait(600);
      const p1 = t.pos();
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyG' })); await t.wait(400);
      g.input.mouse.dx += 120; await t.wait(300);
      return { p0, p1, walking: g.ground.walking, phase: g.ground.phase, yawMoved: Math.abs(g.ground.camYaw - yaw0) > 0.05, d: t.dlg() };
    });
    check('dialogo aperto: W non muove Arin, G non fa salire sul drago, la telecamera gira', same(c1.p0, c1.p1) && c1.walking && c1.phase === 'walk' && c1.yawMoved && c1.d.open, c1);
    // chiusura con Esc tenendo W: W non passa al gioco finché non viene rilasciato
    const c2 = await p.evaluate(async () => {
      const t = window.__t, g = t.g;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape' }));
      await t.wait(600); const after = { d: t.dlg(), p: t.pos() };
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); await t.wait(200); const p2 = t.pos();
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); await t.wait(700); const p3 = t.pos();
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); await t.wait(200);
      return { after, p2, p3, ui: g.ui.isOpen };
    });
    const moved = Math.hypot(c2.p3[0] - c2.p2[0], c2.p3[1] - c2.p2[1]);
    check('Esc chiude il dialogo (senza aprire il menu); W tenuto non muove Arin finché non si rilascia', !c2.after.d.open && c2.after.d.closed['chiuso'] === 1 && !c2.ui && same(c2.after.p, c1.p1) && same(c2.p2, c1.p1) && moved > 0.3, { c2, moved });

    // tutte le altre vie di chiusura
    const ways = await p.evaluate(async () => {
      const t = window.__t, g = t.g, c = g.chars, s = g.dialogue.session, out = {};
      const run = async (name, fn, wait = 400) => {
        await t.ready(); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyT' }));
        await t.wait(300); const opened = s.isOpen;
        const c0 = Object.values(s.metrics.closed).reduce((a, b) => a + b, 0);
        await fn(); await t.wait(wait);
        const d = t.dlg(); out[name] = { opened, closedNow: Object.values(s.metrics.closed).reduce((a, b) => a + b, 0) - c0, open: d.open, panel: d.panel, bodyDialog: d.bodyDialog, active: d.active, held: d.held, label: d.label, last: d.last, joy: d.joy, ui: d.ui, paused: d.paused };
        if (g.ui.isOpen) g.ui.close();
        if (!g.ground.walking) { t.walkAt(g.ground.pos.x, g.ground.pos.z, 0); await t.wait(300); }
      };
      await run('menu', async () => g.ui.open('diario'));
      await run('indietro', async () => g.onBack());
      await run('focus', async () => window.dispatchEvent(new Event('blur')));
      await run('volo', async () => g.ground.mount(g.flight));
      await run('distanza', async () => { const a = t.actor('gunnar'), dx = g.ground.pos.x - a.pos.x, dz = g.ground.pos.z - a.pos.z, L = Math.hypot(dx, dz); g.ground.pos.x = a.pos.x + dx / L * 12; g.ground.pos.z = a.pos.z + dz / L * 12; });
      await run('scripted', async () => { t.actor('gunnar').brain.claim('scripted'); });
      t.actor('gunnar').brain.release('scripted');
      await run('rimozione', async () => { c.despawn('gunnar'); });
      c.refresh(); for (let i = 0; i < 40 && !t.actor('gunnar')?.anim; i++) await t.wait(100);
      // due cause nello stesso fotogramma (Esc + menu + focus perso, sincrone)
      await run('doppia', async () => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape' }));
        g.ui.open('diario'); window.dispatchEvent(new Event('blur'));
      });
      out.closed = { ...s.metrics.closed }; out.ended = { ...c.metrics.ended };
      return out;
    });
    const clean = (w) => w.opened && w.closedNow === 1 && !w.open && !w.panel && !w.bodyDialog && w.active === null && !w.held && !w.joy;
    check('chiusura dal menu (pausa): una sola chiusura, stato pulito', clean(ways.menu) && /pausa|menu/.test(ways.menu.last), ways.menu);
    check('chiusura con Indietro (Android, simulato): chiude il dialogo e NON apre il diario', clean(ways.indietro) && !ways.indietro.ui && /indietro/.test(ways.indietro.last), ways.indietro);
    check('chiusura per perdita di focus', clean(ways.focus) && /focus/.test(ways.focus.last), ways.focus);
    check('chiusura salendo sul drago', clean(ways.volo) && ways.volo.last === 'non a piedi', ways.volo);
    check('chiusura allontanandosi', clean(ways.distanza) && ways.distanza.last === 'troppo lontano' && ways.distanza.label === true, ways.distanza);
    check('chiusura per controllo narrativo superiore', clean(ways.scripted) && ways.scripted.last === 'priorità superiore', ways.scripted);
    check('chiusura per rimozione del personaggio', clean(ways.rimozione) && ways.rimozione.last === 'rimosso', ways.rimozione);
    check('tre cause nello stesso fotogramma: una sola chiusura, nessun errore, menu aperto come richiesto', clean(ways.doppia) && ways.doppia.ui === true, ways.doppia);
    report.closed = ways.closed; report.ended = ways.ended;

    // Dagna non ha dialogo: interazione provvisoria F1.3 con "…" al posto del nome
    const dg = await p.evaluate(async () => {
      const t = window.__t, g = t.g, c = g.chars; await t.ready('dagna');
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyT' })); await t.wait(400);
      const a = t.actor('dagna');
      return { active: c.active, dlg: g.dialogue.session.isOpen, bubble: c.bubble.visible, label: a.label.visible, by: +c.bubble.position.y.toFixed(2), ly: +(a.pos.y + a.label.position.y).toFixed(2) };
    });
    check('personaggio senza dialogo: "…" all\'altezza del nome, nome nascosto (nessuna sovrapposizione)', dg.active === 'dagna' && !dg.dlg && dg.bubble && dg.label === false && Math.abs(dg.by - dg.ly) < 0.05, dg);
    await shot(p, 'dialogo-dagna-fumetto.png');

    // stato narrativo e salvataggi
    const fin = await p.evaluate(() => ({ story: window.__t.story(), keys: [...window.__keys].sort() }));
    check('il dialogo non scrive nello stato narrativo', fin.story === story0, fin.story === story0 ? 'uguale' : { story0, now: fin.story });
    // F1.6: in modalità prova il laboratorio ha il SUO archivio (prefisso vaelmar-lab-f1.6/); nessun'altra chiave nuova
    check('nessuna chiave di salvataggio nuova (oltre all\'archivio isolato del laboratorio)', fin.keys.every((k) => SAVE_KEYS.includes(k) || k.startsWith('vaelmar-lab-f1.6/')), fin.keys);
    check('computer: nessun errore JS', p.errs.length === 0, p.errs);
    await p.context().close();
  }

  // ===== 2. Touch: PARLA, tocco sul personaggio, pannello, joystick =====
  if (!ONLY || ONLY === 'touch') {
    const p2 = await open(browser, { dev: true, touch: true });
    await p2.evaluate(DHELP);
    const frames = (n = 4) => p2.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
    const cdp = await p2.context().newCDPSession(p2);
    let clock = Date.now() / 1000;
    const touch = (type, pts, dt = 0.06) => { clock = type === 'touchStart' && pts.length === 1 ? Math.max(clock + dt, Date.now() / 1000) : clock + dt; return cdp.send('Input.dispatchTouchEvent', { type, timestamp: clock, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) }); };
    const tap = async (x, y) => { await touch('touchStart', [[x, y]]); await touch('touchEnd', []); };
    const D = () => p2.evaluate(() => window.__t.dlg());
    const R = (sel) => p2.evaluate((s) => window.__t.rect(s), sel);

    await p2.evaluate(() => window.__t.ready());
    const bt = await R('#btn-talk');
    await tap(bt.x, bt.y); await frames(6);
    let d = await D();
    check('touch: PARLA apre il dialogo dalla prima battuta (il tocco su PARLA non avanza)', d.open && d.node === 'saluto' && d.adv === 0, d);
    const lay = await p2.evaluate(() => ({ dlg: window.__t.rect('#dlg'), joy: window.__t.rect('#joy'), vw: innerWidth, vh: innerHeight, hitText: window.__t.hits('#dlg .dlg-text'), hitX: window.__t.hits('#dlg .dlg-x'), font: getComputedStyle(document.querySelector('#dlg .dlg-text')).fontSize, xSize: window.__t.rect('#dlg .dlg-x') }));
    check('touch: pannello dentro lo schermo, non sopra il joystick, testo ≥ 16 px, ✕ ≥ 44 px, nessun pulsante sopra', lay.dlg.l >= lay.joy.r && lay.dlg.b <= lay.vh && lay.dlg.r <= lay.vw && parseFloat(lay.font) >= 16 && lay.xSize.w >= 44 && lay.hitText && lay.hitX, lay);
    await p2.screenshot({ path: path.join(OUT, 'dialogo-touch-gunnar.png') }); report.shots.push(path.join(OUT, 'dialogo-touch-gunnar.png'));
    let r = await R('#dlg .dlg-text');
    await tap(r.x, r.y); await frames(); d = await D();
    check('touch: un tocco sul pannello = un solo avanzamento (touch + mouse + click non raddoppiano)', d.node === 'arin' && d.adv === 1, d);
    // protezione delle scelte: un secondo tocco arrivato subito dopo la comparsa delle scelte (stesso istante,
    // prima di qualsiasi disegno) non ne seleziona una. Eventi generati nella pagina per controllare i tempi.
    const guard = await p2.evaluate(() => {
      const el = document.getElementById('dlg'), pan = window.__game.dialogue.panel, i0 = pan.ignored;
      const fire = (sel, id) => { const r = document.querySelector(sel).getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, o = { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true };
        document.elementFromPoint(x, y).dispatchEvent(new PointerEvent('pointerdown', o)); document.elementFromPoint(x, y).dispatchEvent(new PointerEvent('pointerup', o)); };
      fire('#dlg .dlg-text', 91);                    // arin -> offerta (compaiono le scelte)
      fire('#dlg .dlg-choice:nth-child(1)', 92);     // tocco immediato su una scelta: ignorato
      return { ignored: pan.ignored - i0, node: window.__game.dialogue.session.runner.nodeId, ch: window.__game.dialogue.session.metrics.choices };
    });
    d = await D();
    check('touch: una scelta appena comparsa non viene presa da un tocco immediato', guard.node === 'offerta' && guard.ignored === 1 && guard.ch === 0 && d.adv === 2, { guard, adv: d.adv });
    r = await R('#dlg .dlg-text'); // le scelte hanno allargato il pannello: posizione aggiornata del testo
    await tap(r.x, r.y); await frames(); d = await D();
    check('touch: un tocco sul testo non salta la scelta', d.node === 'offerta' && d.adv === 2, d);
    r = await R('#dlg .dlg-choice:nth-child(1)');
    await tap(r.x, r.y); await frames(); d = await D();
    check('touch: scelta con un tocco', d.node === 'lavoro' && d.ch === 1, d);
    // trascinamento sul pannello: nessuna azione e nessuna rotazione della telecamera "trasferita"
    r = await R('#dlg .dlg-text');
    const yaw0 = await p2.evaluate(() => window.__t.g.ground.camYaw);
    await touch('touchStart', [[r.x, r.y]]); await touch('touchMove', [[r.x + 80, r.y]]); await touch('touchEnd', []); await frames();
    d = await D(); const yaw1 = await p2.evaluate(() => window.__t.g.ground.camYaw);
    check('touch: trascinare sul pannello non avanza e non gira la telecamera', Math.abs(yaw1 - yaw0) < 1e-6 && d.node === 'lavoro' && d.open, { yaw0, yaw1, node: d.node });
    // dito premuto sulla ✕ e rilasciato fuori dal pannello: nessuna chiusura
    r = await R('#dlg .dlg-x');
    await touch('touchStart', [[r.x, r.y]]); await touch('touchMove', [[r.x, r.y - 6]]); await touch('touchMove', [[r.x, r.y - 120]]); await touch('touchEnd', []); await frames(); d = await D();
    check('touch: premere ✕ e rilasciare fuori dal pannello non chiude', d.open && d.node === 'lavoro', d);
    r = await R('#dlg .dlg-x');
    await tap(r.x, r.y); await frames(6); d = await D();
    check('touch: ✕ chiude; stato pulito e PARLA di nuovo disponibile', !d.open && !d.bodyDialog && d.active === null && !d.held && d.closed['chiuso'] >= 1, d);

    // due tocchi distinti e ravvicinati su due battute senza scelte = due avanzamenti
    await p2.evaluate(() => window.__t.ready()); const bt2 = await R('#btn-talk');
    await tap(bt2.x, bt2.y); await frames(6);
    const a0 = (await D()).adv; r = await R('#dlg .dlg-text');
    await tap(r.x, r.y); await tap(r.x, r.y); await frames(); d = await D();
    check('touch: due tocchi distinti e ravvicinati = due avanzamenti', d.open && d.node === 'offerta' && d.adv === a0 + 2, { d, a0 });
    // tocco sul personaggio
    const s = await p2.evaluate(async () => { const t = window.__t, a = t.actor('gunnar'); await t.ready(); const v = a.pos.clone(); v.y += a.spec.height * 0.6; v.project(t.cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; });
    await tap(s.x, s.y); await frames(6); d = await D();
    check('touch: tocco sul personaggio apre il dialogo dalla prima battuta', d.open && d.node === 'saluto', d);
    // nuovo tocco sul personaggio con il dialogo aperto: non riavvia l'interazione, il dialogo non scade
    await tap(s.x, s.y); await frames(4);
    await p2.evaluate(() => window.__t.wait(3600)); d = await D();
    check('touch: toccare di nuovo il personaggio a dialogo aperto non lo chiude né lo riavvia (dopo 3,6 s ancora aperto)', d.open && d.node === 'saluto' && d.held && !d.bubble && d.opened >= 2, d);

    // joystick tenuto durante il dialogo e alla chiusura: Arin fermo finché non si rilascia
    const joy = await R('#joy');
    const p0 = await p2.evaluate(() => window.__t.pos());
    await touch('touchStart', [[joy.x, joy.y]]); await touch('touchMove', [[joy.x, joy.y - 45]]); await frames(8);
    const p1 = await p2.evaluate(() => window.__t.pos());
    await p2.evaluate(() => window.__t.g.onBack()); await frames(8);
    const p3 = await p2.evaluate(() => ({ pos: window.__t.pos(), d: window.__t.dlg() }));
    await touch('touchEnd', []); await frames(4);
    await touch('touchStart', [[joy.x, joy.y]]); await touch('touchMove', [[joy.x, joy.y - 45]]); await frames(10);
    const p4 = await p2.evaluate(() => ({ pos: window.__t.pos(), joy: window.__t.g.input.touch.active }));
    await touch('touchEnd', []); await frames(4);
    const j5 = await p2.evaluate(() => window.__t.g.input.touch.active);
    const mv = Math.hypot(p4.pos[0] - p3.pos[0], p4.pos[1] - p3.pos[1]);
    check('touch: joystick tenuto non muove Arin durante il dialogo né dopo Indietro; rilasciato e ripreso funziona', same(p1, p0) && !p3.d.open && same(p3.pos, p0) && mv > 0.2 && p4.joy && !j5, { p0, p1, p3: p3.pos, p4, mv, j5 });
    check('touch: nessun errore JS', p2.errs.length === 0, p2.errs);
    await p2.context().close();
  }

  // ===== 2b. App in background (visibilitychange), separata dalla perdita di focus =====
  // SIMULATO: Chromium di test (anche con finestra su display virtuale) non cambia visibilityState
  // né con cambio scheda né riducendo a icona; si imposta document.hidden e si invia l'evento (isTrusted = false).
  if (!ONLY || ONLY === 'vis') {
    const pv = await open(browser, { dev: true });
    await pv.evaluate(DHELP);
    const v = await pv.evaluate(async () => {
      const t = window.__t, g = t.g, s = g.dialogue.session;
      let blurs = 0; addEventListener('blur', () => blurs++);
      await t.ready(); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyT' }));
      await t.wait(300); const opened = s.isOpen;
      // visibile: l'evento non chiude nulla
      document.dispatchEvent(new Event('visibilitychange')); const stillOpen = s.isOpen;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      const ev = new Event('visibilitychange'); document.dispatchEvent(ev);
      const closedSync = !s.isOpen;
      delete document.hidden; delete document.visibilityState;
      await t.wait(400);
      const d = t.dlg();
      return { opened, stillOpen, closedSync, trusted: ev.isTrusted, blurs, closed: d.closed, last: d.last, active: d.active, held: d.held, panel: d.panel, body: d.bodyDialog, hiddenNow: document.hidden };
    });
    check('app in background (visibilitychange SIMULATO): chiude con la sua causa, non tramite la perdita di focus; stato pulito', v.opened && v.stillOpen && v.closedSync && !v.trusted && v.blurs === 0 && v.closed['app in background'] === 1 && !v.closed['focus perso'] && /app in background/.test(v.last) && v.active === null && !v.held && !v.panel && !v.body && v.hiddenNow === false, v);
    check('app in background: nessun errore JS', pv.errs.length === 0, pv.errs);
    await pv.context().close();
  }

  // ===== 3. Interruttore spento: gioco invariato =====
  if (!ONLY || ONLY === 'off') {
    const p3 = await open(browser, { dev: false });
    const r = await p3.evaluate(async () => {
      const g = window.__game; const st0 = JSON.stringify(g.gs.story);
      const wait = (ms) => new Promise((res) => setTimeout(res, ms));
      for (const code of ['KeyT', 'Space', 'KeyE', 'Enter', 'Digit1', 'Escape']) { window.dispatchEvent(new KeyboardEvent('keydown', { code })); window.dispatchEvent(new KeyboardEvent('keyup', { code })); await wait(60); }
      const back = g.onBack(); await wait(200); const uiAfterBack = g.ui.isOpen; if (g.ui.isOpen) g.ui.close();
      return { dialogue: g.dialogue, chars: g.chars, panel: document.getElementById('dlg').classList.contains('on'), body: document.body.classList.contains('dialog'), story: JSON.stringify(g.gs.story) === st0, uiAfterBack };
    });
    check('interruttore spento: nessun motore dialoghi, pannello mai mostrato, stato invariato', r.dialogue === null && r.chars === null && !r.panel && !r.body && r.story, r);
    check('interruttore spento: Indietro si comporta come prima (apre il diario)', r.uiAfterBack === true, r.uiAfterBack);
    check('interruttore spento: nessun errore JS', p3.errs.length === 0, p3.errs);
    await p3.context().close();
  }

  fs.writeFileSync(path.join(OUT, 'dialogue-report.json'), JSON.stringify(report, null, 1));
  console.log(`\n${report.checks.length - failed}/${report.checks.length} controlli superati · report: ${path.join(OUT, 'dialogue-report.json')}`);
  await browser.close();
  if (failed) process.exitCode = 1;
})();
