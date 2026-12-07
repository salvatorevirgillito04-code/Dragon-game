// Supporto comune ai test dei personaggi (F1.3): apertura della pagina e funzioni iniettate (window.__t).
const path = require('path');
const { REPO, serve } = require('./serve.cjs');
const ROOT = path.join(REPO, 'game');

// funzioni di supporto iniettate nella pagina
const HELPERS = async () => {
  const T = await import('./src/terrain.js');
  const g = window.__game, H = T.heightAt;
  const t = window.__t = { g, H, T, cam: g.chase.cam };
  // attese in tempo di GIOCO (la grafica software va a pochi fps e il passo è limitato a 50 ms); in pausa: tempo reale
  const real = (ms) => new Promise((r) => setTimeout(r, ms));
  t.wait = async (ms) => {
    const st = g.gs.s.stats, t0 = st.playTime, end = performance.now() + Math.max(20000, ms * 20);
    if (g.paused) return real(ms);
    while (st.playTime - t0 < ms / 1000 && performance.now() < end && !g.paused) await real(25);
  };
  t.THREE = await import('three');
  t.test = new Set(); // collider aggiunti dal test (esclusi dal registratore)
  // Arin a piedi in (x,z), rivolto verso yaw
  t.walkAt = (x, z, yaw) => {
    const f = g.flight;
    if (g.ground.phase !== 'walk') { f.yaw = yaw; g.ground.landTo.set(x - Math.sin(yaw) * 14, H(x, z), z - Math.cos(yaw) * 14); g.ground.dismount(f); }
    g.ground.pos.set(x, H(x, z), z); g.ground.yaw = yaw; g.ground.camYaw = yaw; g.ground.camPitch = 0.22; g.ground.speed = 0;
    g.ground.petPos.set(x - Math.sin(yaw) * 14, H(x, z), z - Math.cos(yaw) * 14); g.ground.cam.init = false;
    document.body.classList.add('onfoot'); // come updateMountButton() dopo un atterraggio vero
  };
  t.fly = (x, y, z) => { if (g.ground.phase === 'walk') g.ground.mount(g.flight); document.body.classList.remove('onfoot'); g.flight.pos.set(x, y, z); g.flight.speed = 40; g.chase.init = false; };
  // telecamera libera (solo per gli screenshot): sostituisce temporaneamente quella a piedi
  t.freeCam = (pos, look) => { t._uc ||= g.ground.updateCamera; g.ground.updateCamera = (dt, cam) => { cam.position.set(...pos); cam.up.set(0, 1, 0); cam.lookAt(...look); }; };
  t.restoreCam = () => { if (t._uc) { g.ground.updateCamera = t._uc; t._uc = null; g.ground.cam.init = false; } };
  t.actor = (id) => g.chars?.actors.get(id);
  // registratore per fotogramma: posizioni non valide e spostamenti bruschi in vista
  t.startRec = () => {
    const rec = t.rec = { on: true, frames: 0, invalid: [], jumps: [], last: new Map(), maxStep: 0 };
    const cam = t.cam, nav = g.chars.nav, fr = new t.THREE.Frustum(), m4 = new t.THREE.Matrix4(), sp = new t.THREE.Sphere();
    const proj = (p) => { m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(m4); sp.center.set(p.x, p.y + 1.6, p.z); sp.radius = 1.8; const pl = g.ground.walking ? g.ground.pos : g.flight.pos; return Math.hypot(p.x - pl.x, p.z - pl.z) < 260 && fr.intersectsSphere(sp); };
    const tick = () => {
      if (!rec.on) return;
      rec.frames++;
      for (const a of g.chars.actors.values()) {
        if (!a.anim) continue;
        const ins = nav.inCollider(a.pos.x, a.pos.z, 0), inside = ins && !t.test.has(ins) ? ins : null;
        if (inside || H(a.pos.x, a.pos.z) < 4) rec.invalid.push({ id: a.id, x: a.pos.x, z: a.pos.z, collider: !!inside });
        const l = rec.last.get(a.id);
        if (l) {
          const d = Math.hypot(a.pos.x - l.x, a.pos.z - l.z);
          const seen = proj(a.pos); // stessa regola del disegno: entro 260 m dal giocatore e dentro l'inquadratura
          if (seen) rec.maxStep = Math.max(rec.maxStep, d);
          // brusco = più di 0,6 m in un fotogramma con il punto di partenza O quello d'arrivo in vista
          if (d > 0.6 && (seen || proj({ x: l.x, y: H(l.x, l.z), z: l.z }))) rec.jumps.push({ id: a.id, d, state: a.state });
        }
        rec.last.set(a.id, { x: a.pos.x, z: a.pos.z });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  // porta il personaggio sullo spot del passo corrente (in attività) e Arin a `dist` metri, su terreno libero,
  // in vista e con lo spazio della telecamera (14 m) libero da edifici; Arin guarda il personaggio (leggermente di lato)
  t.approach = async (id, dist = 4, side = 0.2) => {
    const c = g.chars, a = t.actor(id);
    if (c.active) c.endInteraction('test'); c.cool = 0;
    a.runner.arrived(); a.path = null;
    const s = c.spots[a.runner.step.to]; a.pos.set(s.x, H(s.x, s.z), s.z); a.group.position.copy(a.pos);
    let y = a.yaw;
    for (let k = 0; k < 24; k++) {
      const yy = a.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 12;
      const ax = a.pos.x + Math.sin(yy) * dist, az = a.pos.z + Math.cos(yy) * dist, cx = a.pos.x + Math.sin(yy) * (dist + 10), cz = a.pos.z + Math.cos(yy) * (dist + 10);
      if (c.nav.walkable(ax, az, 1.5) && c.nav.walkable(cx, cz, 3) && c.nav.los({ x: cx, y: H(cx, cz), z: cz }, a.pos)) { y = yy; break; }
    }
    t.walkAt(a.pos.x + Math.sin(y) * dist, a.pos.z + Math.cos(y) * dist, y + Math.PI + side);
    // prima comparsa solo fuori visuale: se il personaggio non è ancora apparso, Arin guarda un attimo altrove
    if (!a.revealed) { g.ground.camYaw += Math.PI; g.ground.cam.init = false; for (let k = 0; k < 40 && !a.revealed; k++) await t.wait(50); g.ground.camYaw -= Math.PI; g.ground.cam.init = false; }
    await t.wait(700);
    return a;
  };
  // spostamento fatto dal TEST (non dal gioco): non conta come scatto
  t.place = (a, x, z) => { a.pos.set(x, H(x, z), z); a.group.position.copy(a.pos); t.rec?.last.set(a.id, { x, z }); };
  t.stopRec = () => { t.rec.on = false; const r = t.rec; return { frames: r.frames, invalid: r.invalid.slice(0, 5), invalidN: r.invalid.length, jumps: r.jumps.slice(0, 5), jumpsN: r.jumps.length, maxStep: +r.maxStep.toFixed(3) }; };
  // contesto per chiamate dirette al gestore
  t.ctx = () => ({ player: g.ground.walking ? g.ground.pos : g.flight.pos, phase: g.ground.phase, camera: t.cam, uiOpen: g.ui.isOpen, paused: g.paused, talkKey: false, isTouch: g.input.isTouch });
  // misura dei fotogrammi
  t.measure = async (n) => {
    const ft = []; let prev = performance.now(), vl = 0, vlN = 0;
    const ou = g.villagers.update.bind(g.villagers);
    g.villagers.update = (dt, p) => { const a = performance.now(); ou(dt, p); vl += performance.now() - a; vlN++; };
    const m0 = g.chars ? { ...g.chars.metrics } : null;
    await new Promise((res) => { const f = (now) => { ft.push(now - prev); prev = now; g.ground.camYaw += 0.0131; if (ft.length < n) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    g.villagers.update = ou;
    ft.shift(); const s = [...ft].sort((a, b) => a - b), q = (k) => s[Math.min(s.length - 1, Math.floor(k * s.length))];
    const avg = ft.reduce((a, b) => a + b, 0) / ft.length;
    const m = g.chars?.metrics, fr = m ? m.frames - m0.frames : 0;
    window.gc?.();
    return { frames: ft.length, fpsAvg: +(1000 / avg).toFixed(1), medianMs: +q(0.5).toFixed(2), p95Ms: +q(0.95).toFixed(2), p99Ms: +q(0.99).toFixed(2),
      villagersMs: +(vl / Math.max(1, vlN)).toFixed(4), charsLogicMs: m ? +((m.logicMs - m0.logicMs) / fr).toFixed(4) : 0, charsAnimMs: m ? +((m.animMs - m0.animMs) / fr).toFixed(4) : 0,
      heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      geometries: g.renderer.info.memory.geometries, textures: g.renderer.info.memory.textures, calls: g.renderer.info.render.calls,
      npcVillagers: g.villagers.list.length + (t.extra ? t.extra.list.length : 0), npcChars: g.chars ? g.chars.actors.size : 0 };
  };
};

async function open(browser, { dev = false, touch = false, quality = 'bassa' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, hasTouch: touch });
  const p = await ctx.newPage();
  await serve(p, 'http://game.local', ROOT);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') p.errs.push(m.text()); });
  await p.addInitScript((q) => {
    localStorage.setItem('vaelmar-save-v1', JSON.stringify({ settings: { quality: q } }));
    window.__keys = new Set(); const si = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { window.__keys.add(k); return si.call(this, k, v); };
  }, quality);
  await p.goto('http://game.local/index.html' + (dev ? '?dev=chars' : ''));
  await p.waitForFunction(() => !document.getElementById('play').disabled || /Errore/.test(document.getElementById('loading').textContent), null, { timeout: 180000 });
  await p.evaluate(() => document.getElementById('play').click());
  await p.evaluate(HELPERS);
  await p.waitForTimeout(800);
  return p;
}
module.exports = { open, HELPERS };
