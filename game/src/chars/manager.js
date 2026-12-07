// Personaggi principali a runtime (F1.3): presenza, comportamento, movimento, vista provvisoria, interazione.
// Separazione: identità (registry) · presenza (presence, pura) · autorità (brain, pura) · attività (activities, pura)
// · navigazione (nav, pura) · interazione (interact, pura) · qui solo l'orchestrazione e la grafica.
// Non scrive nulla nello stato di gioco né nei salvataggi. Gli abitanti anonimi (npcs.js) restano separati.
import * as THREE from 'three';
import { loadAnimated, fitAnimated } from '../models.js';
import { charById, isSpawnable } from './registry.js';
import { presentIds, displayName } from './presence.js';
import { Brain } from './brain.js';
import { createNav } from './nav.js';
import { SCHEDULES, resolveSpots, ActivityRunner } from './activities.js';
import { TALK, classifyGesture, pickAt, interactBlock } from './interact.js';

export const LIMITS = Object.freeze({ show: 260, anim: 140, shadow: 90, suspend: 600, reveal: 200, revealMax: 3, area: 420, turn: 3.5, animWalk: 2.0 });
const TIERS = [[60, 0.1], [160, 0.25], [LIMITS.show, 0.5], [Infinity, 1]];
const CAP = { bassa: 8, media: 12, alta: 16 };
const FACE_X = -Math.PI / 2; // i modelli Tripo guardano verso +X
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const POSE = { // piegamento in avanti (x) e rotazione del busto (y), in radianti: piccoli, proporzionati
  forge: (t) => [0.1 + 0.08 * Math.max(0, Math.sin(t * 7)), 0],
  gather: (t) => [0.15 + 0.13 * (0.5 + 0.5 * Math.sin(t * 2)), 0],
  train: (t) => [0.06, 0.35 * Math.sin(t * 2.4)],
  watch: (t) => [0, 0.5 * Math.sin(t * 0.5)],
  oversee: (t) => [0, 0.2 * Math.sin(t * 0.4)],
  trade: (t) => [0.05, 0.15 * Math.sin(t * 0.8)],
  tend: (t) => [0.12 + 0.05 * Math.sin(t * 1.2), 0],
};

function textSprite(text, w, h, sx, sy, bg) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d');
  if (bg) { c.fillStyle = bg; c.beginPath(); if (c.roundRect) c.roundRect(4, 4, w - 8, h - 8, h / 2.6); else c.rect(4, 4, w - 8, h - 8); c.fill(); }
  c.fillStyle = bg ? '#222' : '#fff'; c.font = `700 ${Math.round(h * (bg ? 0.62 : 0.5))}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle';
  if (!bg) { c.shadowColor = '#000'; c.shadowBlur = 6; }
  c.fillText(text, w / 2, h / 2 + (bg ? -h * 0.08 : 0));
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(sx, sy, 1); s.visible = false; return s;
}

export class Characters {
  // buildings: { id: {x,z,r} } degli edifici di Corvaldo · reflectHide: elenco di oggetti da non riflettere nell'acqua
  constructor({ scene, colliders, heightAt, region, village, buildings, quality = 'media', story = null, dev = false, reflectHide = null, rnd = Math.random }) {
    Object.assign(this, { scene, heightAt, region, story, dev, reflectHide, rnd });
    this.cap = CAP[quality] ?? 12; this.shadows = quality !== 'bassa';
    this.nav = createNav({ heightAt, colliders, area: { x: village.x, z: village.z, r: LIMITS.area } });
    // percorsi fra spot calcolati una volta e riusati (anche i "nessun percorso"); si azzerano se cambiano gli ostacoli
    this.colliders = colliders; this.pathCache = new Map(); this.cacheN = colliders.length;
    const r = resolveSpots(buildings, (x, z) => this.nav.walkable(x, z));
    this.spots = r.spots; this.issues = [...r.issues];
    this.actors = new Map();
    this.active = null; this.held = false; this.cool = 0; this.candidate = null; this.candT = 0; this.hint = ''; this.canTalk = false;
    this.pendingTap = null; this.pendingButton = false; this.lastEnd = ''; this.refreshT = 0; this.regionT = 0; this.playerRegion = '';
    this.gestures = { tap: 0, drag: 0, long: 0, multi: 0 };
    // punti d'aggancio per F1.4+ (dialoghi, missioni, scene): vuoti in F1.3, nessun effetto sul gioco
    this.hooks = { interactStart: null, interactEnd: null };
    this.metrics = { frames: 0, logicMs: 0, animMs: 0, lastLogic: 0, lastAnim: 0, active: 0, visible: 0, animated: 0, suspended: 0,
      repositions: 0, replans: 0, skips: 0, blocked: 0, forcedReveals: 0, interactions: 0, ended: {}, refused: {}, spawned: 0, despawned: 0 };
    this.frustum = new THREE.Frustum(); this.m4 = new THREE.Matrix4(); this.sphere = new THREE.Sphere(new THREE.Vector3(), 2);
    this.bubble = textSprite('…', 128, 64, 1.5, 0.75, 'rgba(255,255,255,0.92)'); scene.add(this.bubble);
    this.refresh(story);
  }

  // ---------- presenza ----------
  refresh(story = this.story) {
    this.story = story;
    const want = new Set(presentIds(story, { dev: this.dev }));
    for (const id of [...this.actors.keys()]) if (!want.has(id)) this.despawn(id);
    for (const id of want) if (!this.actors.has(id)) this.spawn(id);
  }

  spawn(id) {
    if (this.actors.has(id) || !isSpawnable(id)) return false; // un solo esemplare per personaggio unico
    const spec = charById(id), steps = (SCHEDULES[spec.schedule] || []).filter((s) => this.spots[s.to]);
    if (!steps.length) { this.issues.push(`${id}: nessuna attività valida`); return false; }
    const home = this.spots[steps[0].to];
    const a = { id, spec, steps, brain: new Brain(), runner: new ActivityRunner(steps, this.rnd), alive: true,
      pos: new THREE.Vector3(home.x, this.heightAt(home.x, home.z), home.z), yaw: home.faceYaw, speed: 0, path: null, wp: 0,
      acc: 0, dist: Infinity, atSpot: steps[0].to, revealed: false, visible: false, inView: false, suspended: false, shadow: null, state: 'idle',
      stuck: { t: 0, x: home.x, z: home.z }, replans: 0, repositions: 0, talkT: 0, losT: 0, poseT: this.rnd() * 10,
      group: new THREE.Group(), holder: null, anim: null, label: null };
    a.runner.arrived(); a.brain.claim('activity');
    a.group.visible = false; a.group.position.copy(a.pos); a.group.rotation.y = a.yaw;
    this.scene.add(a.group); this.reflectHide?.push(a.group);
    this.actors.set(id, a); this.metrics.spawned++;
    loadAnimated(spec.model).then((g) => {
      if (!g || !a.alive) return;
      a.holder = fitAnimated(g.scene, { height: spec.height }, FACE_X); a.group.add(a.holder);
      // il modello può arrivare dopo la prima decisione sulle ombre: applica lo stato corrente
      { const sh = !!a.shadow; a.holder.traverse((o) => { if (o.isMesh) o.castShadow = sh; }); }
      const mixer = new THREE.AnimationMixer(g.scene), acts = {};
      for (const n of ['idle', 'walk']) {
        const c = g.animations.find((x) => x.name.toLowerCase().includes(n)); if (!c) continue;
        acts[n] = mixer.clipAction(c); acts[n].play(); acts[n].setEffectiveWeight(n === 'idle' ? 1 : 0);
      }
      a.anim = { mixer, root: g.scene, ...acts };
      const name = displayName(spec, this.story, { dev: this.dev });
      if (name) { a.label = textSprite(name, 384, 56, 3.4, 0.5); a.label.position.y = spec.height + 0.7; a.label.visible = true; a.group.add(a.label); }
    });
    return true;
  }

  despawn(id) {
    const a = this.actors.get(id); if (!a) return false;
    if (this.active === id) this.endInteraction('rimosso');
    a.alive = false;
    if (a.anim) {
      a.anim.mixer.stopAllAction(); a.anim.mixer.uncacheRoot(a.anim.root);
      // ogni copia animata ha il suo scheletro (e la sua texture delle ossa): va liberato, la geometria è condivisa
      a.anim.root.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.dispose(); });
    }
    if (a.label) { a.label.material.map.dispose(); a.label.material.dispose(); }
    this.scene.remove(a.group); a.group.clear();
    if (this.reflectHide) { const i = this.reflectHide.indexOf(a.group); if (i >= 0) this.reflectHide.splice(i, 1); }
    this.actors.delete(id); this.metrics.despawned++;
    return true;
  }

  // ---------- input touch ----------
  attachInput({ canvas, input, talkButton }) {
    const ptrs = new Map();
    this._inputAbort?.abort(); this._inputAbort = new AbortController();
    const sig = this._inputAbort.signal;
    const busy = () => input.touch.active || Object.values(input.buttons).some(Boolean);
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      const multi = ptrs.size > 0 || busy();
      for (const p of ptrs.values()) p.multi = true;
      // orario dell'evento (non dell'elaborazione): un fotogramma lento non trasforma un tocco in pressione lunga
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp, multi });
    }, { passive: true, signal: sig });
    const up = (e, cancel) => {
      const p = ptrs.get(e.pointerId); if (!p) return; ptrs.delete(e.pointerId);
      if (cancel) return;
      const kind = classifyGesture({ ms: e.timeStamp - p.t, dx: e.clientX - p.x, dy: e.clientY - p.y, pointers: p.multi ? 2 : 1, busy: busy() });
      this.gestures[kind]++;
      if (kind === 'tap') this.pendingTap = { x: e.clientX, y: e.clientY };
    };
    canvas.addEventListener('pointerup', (e) => up(e, false), { passive: true, signal: sig });
    canvas.addEventListener('pointercancel', (e) => up(e, true), { passive: true, signal: sig });
    if (talkButton) {
      talkButton.addEventListener('touchstart', (e) => { this.pendingButton = true; talkButton.classList.add('on'); e.preventDefault(); e.stopPropagation(); }, { passive: false, signal: sig });
      const off = () => talkButton.classList.remove('on');
      talkButton.addEventListener('touchend', off, { signal: sig }); talkButton.addEventListener('touchcancel', off, { signal: sig });
    }
  }

  // ---------- ciclo ----------
  // ctx: { player (Vector3, piedi o drago), phase ('fly'|'landing'|'walk'), camera, uiOpen, paused, talkKey }
  update(dt, ctx) {
    const t0 = performance.now();
    if (ctx.paused || ctx.uiOpen) { if (this.active) this.endInteraction(ctx.paused ? 'pausa' : 'menu aperto'); this.pendingTap = null; this.pendingButton = false; this._setCanTalk(false); this.hint = ''; return; }
    this.cool -= dt;
    this.refreshT -= dt; if (this.refreshT <= 0) { this.refreshT = 2; this.refresh(); }
    this.regionT -= dt; if (this.regionT <= 0) { this.regionT = 0.5; this.playerRegion = this.region(ctx.player.x, ctx.player.z); }
    this.player = ctx.player;
    ctx.camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse));
    this._interaction(dt, ctx);
    let vis = 0, sus = 0;
    for (const a of this.actors.values()) { this._actor(a, dt, ctx); if (a.visible) vis++; if (a.suspended) sus++; }
    const t1 = performance.now();
    let animated = 0;
    for (const a of this.actors.values()) {
      if (!a.visible || !a.anim || a.dist > LIMITS.anim || animated >= this.cap) continue;
      animated++; this._animate(a, dt);
    }
    const t2 = performance.now(), m = this.metrics;
    m.frames++; m.lastLogic = t1 - t0; m.lastAnim = t2 - t1; m.logicMs += m.lastLogic; m.animMs += m.lastAnim;
    m.active = this.actors.size; m.visible = vis; m.suspended = sus; m.animated = animated;
  }

  _ptInView(p, h, player = this.player) {
    if (player && Math.hypot(p.x - player.x, p.z - player.z) >= LIMITS.show) return false;
    const y = this.heightAt(p.x, p.z);
    this.sphere.center.set(p.x, y + h * 0.5, p.z); this.sphere.radius = h;
    return this.frustum.intersectsSphere(this.sphere);
  }

  _inView(a) {
    this.sphere.center.set(a.pos.x, a.pos.y + a.spec.height * 0.5, a.pos.z); this.sphere.radius = a.spec.height;
    return this.frustum.intersectsSphere(this.sphere);
  }

  _actor(a, dt, ctx) {
    a.dist = a.pos.distanceTo(ctx.player);
    const sus = a.dist > LIMITS.suspend;
    if (sus !== a.suspended) { a.suspended = sus; if (sus) { a.visible = a.group.visible = false; } }
    if (sus) return; // sospeso: nessuna logica né grafica finché il giocatore non torna vicino
    const inFrustum = this._inView(a);
    // la prima comparsa avviene solo fuori visuale o lontano (niente "pop" davanti al giocatore)
    // ...ma mai più di LIMITS.revealMax secondi: un personaggio necessario non può restare nascosto se la telecamera lo fissa
    if (!a.revealed && a.anim) {
      a.hideT = (a.hideT || 0) + dt;
      if (!inFrustum || a.dist > LIMITS.reveal || a.hideT >= LIMITS.revealMax) { a.revealed = true; if (a.hideT >= LIMITS.revealMax && inFrustum) this.metrics.forcedReveals++; }
    }
    a.visible = a.revealed && a.dist < LIMITS.show; a.group.visible = a.visible;
    a.inView = a.group.visible && inFrustum;
    const sh = this.shadows && a.visible && a.dist < LIMITS.shadow;
    if (a.shadow !== sh) { a.shadow = sh; a.group.traverse((o) => { if (o.isMesh) o.castShadow = sh; }); }
    a.acc += dt;
    const rate = (TIERS.find(([d]) => a.dist < d) || TIERS[TIERS.length - 1])[1];
    let thought = 0;
    if (a.acc >= rate) { thought = a.acc; this._think(a, a.acc); a.acc = 0; }
    // movimento a ogni fotogramma se visibile o vicino al limite di visibilità (niente passi lunghi che poi si vedono);
    // lontano e invisibile: a passi ridotti, insieme alle decisioni
    if (a.visible || a.dist < LIMITS.show + 15) this._move(a, dt, ctx); else if (thought) this._move(a, thought, ctx);
  }

  // decisioni (a frequenza ridotta in base alla distanza)
  _think(a, dt) {
    if (!this.nav.walkable(a.pos.x, a.pos.z, 0.2) && !a.brain.has('safety')) a.brain.claim('safety', { reason: 'posizione non valida' });
    const owner = a.brain.owner;
    if (owner === 'safety') return this._safety(a);
    if (owner !== 'activity') return; // interazione o controllo narrativo: l'attività resta sospesa, non persa
    const r = a.runner; r.tick(dt);
    if (r.waiting) { a.path = null; return; }
    if (r.phase !== 'travel') return;
    if (!a.path) {
      const s = this.spots[r.step.to];
      if (Math.hypot(s.x - a.pos.x, s.z - a.pos.z) < 1) { r.arrived(); a.atSpot = r.step.to; return; }
      const p = this._plan(a, s, r.step.to);
      if (!p) { this.metrics.skips++; r.skip(); return; } // percorso impossibile: si cambia attività in sicurezza
      a.path = p; a.wp = 0; a.atSpot = null; a.stuck.t = 0; a.stuck.x = a.pos.x; a.stuck.z = a.pos.z;
      return;
    }
    a.stuck.t += dt;
    if (a.stuck.t >= 2.5) {
      if (Math.hypot(a.pos.x - a.stuck.x, a.pos.z - a.stuck.z) < 0.6) {
        a.replans++; this.metrics.replans++; a.path = null;
        if (a.replans > 2) a.brain.claim('safety', { reason: 'bloccato' });
      }
      a.stuck.t = 0; a.stuck.x = a.pos.x; a.stuck.z = a.pos.z;
    }
  }

  _plan(a, s, to) {
    if (this.cacheN !== this.colliders.length) { this.pathCache.clear(); this.cacheN = this.colliders.length; }
    const from = a.atSpot && this.spots[a.atSpot];
    // il percorso in cache vale solo se il personaggio è davvero sullo spot di partenza
    if (!from || Math.hypot(from.x - a.pos.x, from.z - a.pos.z) > 1.5) return this.nav.plan(a.pos, s);
    const key = a.atSpot + '>' + to;
    if (!this.pathCache.has(key)) this.pathCache.set(key, this.nav.plan(from, s));
    return this.pathCache.get(key);
  }

  // sicurezza: fuori visuale si riposiziona sullo spot; in vista si ferma e cambia attività (mai teletrasporto visibile)
  _safety(a) {
    const r = a.runner;
    // riposizionamento solo se il personaggio è fuori visuale E anche il punto d'arrivo lo è
    let tgt = null; const i0 = r.i;
    if (!a.inView) for (let k = 0; k < r.steps.length && !tgt; k++) {
      r.i = (i0 + k) % r.steps.length;
      const p = this.nav.nearestWalkable(this.spots[r.step.to]);
      if (p && !this._ptInView(p, a.spec.height)) tgt = p;
    }
    if (!tgt) r.i = i0;
    if (tgt) {
      a.pos.set(tgt.x, this.heightAt(tgt.x, tgt.z), tgt.z); a.group.position.copy(a.pos);
      a.path = null; r.arrived(); a.atSpot = r.step.to; a.repositions++; this.metrics.repositions++;
    } else { a.speed = 0; a.path = null; r.skip(); this.metrics.skips++; }
    a.replans = 0; a.brain.release('safety');
  }

  _move(a, dt, ctx) {
    const owner = a.brain.owner, r = a.runner, step = r.step;
    let targetYaw = null, want = 0, state = 'idle';
    if (owner === 'interact') { targetYaw = Math.atan2(ctx.player.x - a.pos.x, ctx.player.z - a.pos.z); state = 'interact'; a.speed = 0; }
    else if (owner === 'activity' && !r.waiting && r.phase === 'travel' && a.path) {
      const w = a.path[a.wp], dx = w.x - a.pos.x, dz = w.z - a.pos.z;
      // raggio d'arrivo almeno pari al passo: con passi lunghi (lontano, ~1 s) non si oscilla attorno al punto
      if (Math.hypot(dx, dz) < Math.max(0.7, a.spec.speed * dt * 1.05)) { if (++a.wp >= a.path.length) { a.path = null; a.replans = 0; r.arrived(); a.atSpot = step.to; } }
      else { targetYaw = Math.atan2(dx, dz); want = a.spec.speed; }
      state = step.act === 'patrol' ? 'patrol' : 'walk';
    } else if (owner === 'activity' && !r.waiting && r.phase === 'perform') {
      targetYaw = this.spots[step.to].faceYaw; state = step.act;
    } else if (owner === 'scripted') state = 'scripted';
    a.state = state;
    let err = 0;
    if (targetYaw !== null) { err = wrap(targetYaw - a.yaw); a.yaw = wrap(a.yaw + Math.max(-LIMITS.turn * dt, Math.min(LIMITS.turn * dt, err))); }
    const v = want * Math.max(0, Math.min(1, 1.2 - Math.abs(err) / 1.2));
    a.speed += (v - a.speed) * Math.min(1, dt * 3);
    if (a.speed > 0.02) {
      const nx = a.pos.x + Math.sin(a.yaw) * a.speed * dt, nz = a.pos.z + Math.cos(a.yaw) * a.speed * dt;
      if (this.nav.walkable(nx, nz, 0.4)) { a.pos.x = nx; a.pos.z = nz; } else { a.speed = 0; this.metrics.blocked++; }
    }
    // il giocatore non viene attraversato; lo spostamento è annullato se porterebbe dentro un ostacolo
    const px = a.pos.x - ctx.player.x, pz = a.pos.z - ctx.player.z, pd = Math.hypot(px, pz);
    // (spinta graduale, al massimo 3 m/s: nessuno scatto visibile)
    if (ctx.phase === 'walk' && pd < 1.8 && pd > 0.001) {
      const k = Math.min(1.8 - pd, 3 * dt), cx = a.pos.x + px / pd * k, cz = a.pos.z + pz / pd * k;
      if (this.nav.walkable(cx, cz, 0.4)) { a.pos.x = cx; a.pos.z = cz; }
    }
    a.pos.y = this.heightAt(a.pos.x, a.pos.z);
    a.group.position.copy(a.pos); a.group.rotation.y = a.yaw;
  }

  _animate(a, dt) {
    const an = a.anim, w = Math.min(1, a.speed / Math.max(0.5, a.spec.speed));
    an.walk?.setEffectiveWeight(w); an.idle?.setEffectiveWeight(1 - w);
    if (an.walk) an.walk.timeScale = Math.max(0.5, a.speed / LIMITS.animWalk);
    an.mixer.update(dt);
    a.poseT += dt;
    const f = a.state === 'work' || a.state === 'patrol' ? POSE[a.runner.step.anim] : null;
    const [px, py] = f && a.runner.phase === 'perform' ? f(a.poseT) : [0, 0];
    const k = Math.min(1, dt * 6);
    a.holder.rotation.x += (px - a.holder.rotation.x) * k; a.holder.rotation.y += (py - a.holder.rotation.y) * k;
  }

  // ---------- interazione ----------
  _check(a, ctx, maxDist, los) {
    return interactBlock({ phase: ctx.phase, uiOpen: ctx.uiOpen, paused: ctx.paused, busyId: this.active, id: a.id, dist: a.dist,
      maxDist, los, owner: a.brain.owner, suspended: a.suspended || !a.visible || this.playerRegion !== 'Corvaldo' });
  }
  _eye(p) { return { x: p.x, y: p.y, z: p.z }; }

  _interaction(dt, ctx) {
    for (const a of this.actors.values()) a.dist = a.pos.distanceTo(ctx.player);
    this.candT -= dt;
    if (this.candT <= 0) {
      this.candT = 0.2; this.candidate = null;
      if (ctx.phase === 'walk' && !this.active) {
        let bd = TALK.button;
        for (const a of this.actors.values()) if (a.dist <= bd && !this._check(a, ctx, TALK.button, this.nav.los(this._eye(ctx.player), this._eye(a.pos)))) { bd = a.dist; this.candidate = a.id; }
      }
    }
    this._setCanTalk(!!this.candidate && !this.active && ctx.phase === 'walk');
    this.hint = this.canTalk && !ctx.isTouch ? 'Premi T per interagire' : '';
    let req = null;
    if (ctx.talkKey || this.pendingButton) req = this.candidate ? { id: this.candidate, source: 'button' } : { id: null, source: 'button' };
    if (!req && this.pendingTap) req = { id: this._pick(this.pendingTap, ctx.camera), source: 'tap' };
    this.pendingTap = null; this.pendingButton = false;
    if (req) this.startInteraction(req.id, req.source, ctx);
    if (this.active) {
      const a = this.actors.get(this.active);
      if (!a) return this.endInteraction('rimosso');
      a.talkT += dt; a.losT -= dt;
      if (a.losT <= 0) { a.losT = 0.25; a.losOk = this.nav.los(this._eye(ctx.player), this._eye(a.pos)); }
      const why = a.brain.owner !== 'interact' ? 'priorità superiore' : this._check(a, ctx, TALK.keep, a.losOk);
      if (why) return this.endInteraction(why);
      // con un dialogo aperto (held) la durata non scade: la chiusura spetta al dialogo o alle cause di sicurezza sopra
      if (!this.held && a.talkT >= TALK.dur) return this.endInteraction('concluso');
      this._bubbleAt(a);
    }
  }

  _pick(tap, camera) {
    const v = new THREE.Vector3(), pts = [];
    for (const a of this.actors.values()) {
      if (!a.visible || a.dist > TALK.tap) continue;
      v.set(a.pos.x, a.pos.y + a.spec.height * 0.6, a.pos.z).project(camera);
      pts.push({ id: a.id, x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, onScreen: v.z > -1 && v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 });
    }
    return pickAt(pts, tap.x, tap.y);
  }

  // Avvio: distanza, visibilità e disponibilità sono verificate di nuovo in questo istante
  startInteraction(id, source, ctx) {
    const refuse = (why) => { this.metrics.refused[why] = (this.metrics.refused[why] || 0) + 1; return false; };
    if (!id) return refuse('nessun personaggio');
    // una sola interazione alla volta, anche con lo stesso personaggio (un nuovo tocco non la riavvia)
    if (this.active) return refuse('altra interazione in corso');
    if (this.cool > 0) return refuse('attesa');
    const a = this.actors.get(id); if (!a) return refuse('assente');
    a.dist = a.pos.distanceTo(ctx.player);
    const why = this._check(a, ctx, source === 'tap' ? TALK.tap : TALK.button, this.nav.los(this._eye(ctx.player), this._eye(a.pos)));
    if (why) return refuse(why);
    if (!a.brain.claim('interact', { source })) { a.brain.release('interact'); return refuse('non disponibile'); }
    this.active = id; a.talkT = 0; a.losT = 0.25; a.losOk = true; this.metrics.interactions++;
    this._setCanTalk(false);
    // il nome si nasconde durante l'interazione: il "…" prende il suo posto (nessuna sovrapposizione)
    if (a.label) a.label.visible = false;
    // se un dialogo si apre (F1.4) l'interazione resta "trattenuta" finché il dialogo non si chiude, e il "…" non serve
    this.held = false;
    try { this.held = !!this.hooks.interactStart?.({ id, source }); } catch (e) { console.warn(e); }
    this.bubble.visible = !this.held; this._bubbleAt(a);
    return true;
  }

  endInteraction(reason) {
    const id = this.active, a = this.actors.get(id);
    if (a) { a.brain.release('interact'); if (a.runner.phase === 'travel') a.path = null; if (a.label) a.label.visible = true; }
    this.active = null; this.held = false; this.bubble.visible = false; this.cool = TALK.cooldown; this.lastEnd = reason;
    this.metrics.ended[reason] = (this.metrics.ended[reason] || 0) + 1;
    // l'aggancio è chiamato anche se l'attore non c'è più: nessun dialogo resta orfano
    if (id) this.hooks.interactEnd?.({ id, reason });
  }

  // il "…" sta all'altezza dell'etichetta del nome (nascosta durante l'interazione)
  _bubbleAt(a) { this.bubble.position.set(a.pos.x, a.pos.y + a.spec.height + 0.7, a.pos.z); }

  _setCanTalk(on) {
    if (on === this.canTalk) return;
    this.canTalk = on;
    if (typeof document !== 'undefined') document.body.classList.toggle('cantalk', on);
  }

  dispose() {
    for (const id of [...this.actors.keys()]) this.despawn(id);
    this.scene.remove(this.bubble); this.bubble.material.map.dispose(); this.bubble.material.dispose();
    this._setCanTalk(false);
    this._inputAbort?.abort(); this._inputAbort = null; this.pendingTap = null; this.pendingButton = false;
  }
}
